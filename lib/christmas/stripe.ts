// เชื่อมต่อ Stripe Checkout (พร้อมเพย์และบัตร) แบบ hosted
// ข้อมูลบัตรไม่ผ่านระบบของเราเลย ลูกค้าไปจ่ายที่หน้าของ Stripe แล้วเด้งกลับมา
//
// ต้องตั้งค่าฝั่งเซิร์ฟเวอร์เท่านั้น ห้ามอยู่ในโค้ดฝั่งเบราว์เซอร์:
//   STRIPE_SECRET_KEY    คีย์ลับ (sk_test_... ตอนทดสอบ, sk_live_... ตอนใช้จริง)
//   STRIPE_WEBHOOK_SECRET  ลายเซ็นของเว็บฮุก (whsec_...) ของโหมดทดสอบกับโหมดจริงคนละตัว
//
// ไฟล์นี้ตั้งใจไม่ import อะไรจากโปรเจกต์ เพื่อให้เขียนเทสเรียกตรง ๆ ได้
const API = "https://api.stripe.com/v1";

export type StripeSession = {
  id: string;
  url?: string | null;
  status?: string; // open | complete | expired
  payment_status?: string; // unpaid | paid | no_payment_required
  amount_total?: number | null; // สตางค์
  currency?: string | null;
  payment_intent?: string | null;
  client_reference_id?: string | null;
  metadata?: Record<string, string> | null;
};

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripeWebhookConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET);
}

// โหมดทดสอบคือคีย์ที่ขึ้นต้นด้วย sk_test_ ใช้บอกแอดมินว่ายังไม่ได้รับเงินจริง
export function stripeTestMode(): boolean {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}

function key(): string {
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new Error("ยังไม่ได้ตั้งค่า STRIPE_SECRET_KEY");
  return k;
}

// Stripe รับพารามิเตอร์เป็นฟอร์มแบบมีวงเล็บ เช่น line_items[0][quantity]
function form(params: Record<string, string | number>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
}

async function call<T>(path: string, params?: Record<string, string | number>): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: params ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${key()}`,
      ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(params ? { body: form(params) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(data?.error?.message ?? `Stripe ตอบกลับ ${res.status}`);
  return data;
}

// สร้างหน้าจ่ายเงินของ Stripe หนึ่งหน้าต่อหนึ่งคำสั่งซื้อ
// ราคาที่ส่งไปมาจากเซิร์ฟเวอร์เสมอ (ผู้เรียกต้องคำนวณจากตารางราคาของระบบ ไม่ใช่จากหน้าเว็บ)
export async function createCheckoutSession(opts: {
  amountBaht: number;
  orderId: string;
  label: string;
  room: string;
  successUrl: string;
  cancelUrl: string;
  expiresInMs?: number;
  methods?: "both" | "card" | "promptpay"; // วิธีจ่ายที่เปิดให้เลือก (ตั้งได้ในหน้าแอดมิน)
  descriptor?: string; // ข้อความในรายการเดินบัญชีของผู้จ่าย
}): Promise<StripeSession> {
  // Stripe นับเงินบาทเป็นสตางค์ 99 บาท = 9900
  const satang = Math.round(opts.amountBaht * 100);
  // Stripe ให้ตั้งเวลาหมดอายุได้ระหว่าง 30 นาที ถึง 24 ชั่วโมง
  const ttl = Math.min(24 * 60 * 60 * 1000, Math.max(30 * 60 * 1000, opts.expiresInMs ?? 60 * 60 * 1000));
  const methods = opts.methods === "card" ? ["card"] : opts.methods === "promptpay" ? ["promptpay"] : ["card", "promptpay"];
  const params: Record<string, string | number> = {
    mode: "payment",
    "line_items[0][quantity]": 1,
    "line_items[0][price_data][currency]": "thb",
    "line_items[0][price_data][unit_amount]": satang,
    "line_items[0][price_data][product_data][name]": opts.label.slice(0, 120),
    client_reference_id: opts.orderId,
    "metadata[orderId]": opts.orderId,
    "metadata[room]": opts.room,
    "payment_intent_data[metadata][orderId]": opts.orderId,
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    expires_at: Math.floor((Date.now() + ttl) / 1000),
  };
  methods.forEach((m, i) => (params[`payment_method_types[${i}]`] = m));
  // ข้อความที่ขึ้นในรายการเดินบัญชีของผู้จ่าย ช่วยให้คนจำได้ว่าจ่ายอะไร ลดการทักว่าโดนหักเงินมั่ว
  if (opts.descriptor) params["payment_intent_data[statement_descriptor_suffix]"] = opts.descriptor.slice(0, 22);
  return call<StripeSession>("/checkout/sessions", params);
}

export async function retrieveCheckoutSession(id: string): Promise<StripeSession> {
  return call<StripeSession>(`/checkout/sessions/${encodeURIComponent(id)}`);
}

// ตรวจว่าหน้าจ่ายเงินนี้จ่ายแล้วจริง และตรงกับคำสั่งซื้อของเราทั้งรหัส ยอด และสกุลเงิน
// ยอดต้องเทียบเป็นสตางค์ ไม่งั้นคนแก้ราคาในหน้าเว็บจะจ่ายน้อยกว่าที่สั่งได้
export function sessionMatches(order: { id: string; amount: number }, s: StripeSession): boolean {
  if (s.payment_status !== "paid") return false;
  if (s.amount_total !== Math.round(order.amount * 100)) return false;
  if ((s.currency ?? "").toLowerCase() !== "thb") return false;
  const ref = s.metadata?.orderId ?? s.client_reference_id ?? "";
  return ref === order.id;
}

// ---------- ลายเซ็นของเว็บฮุก ----------
// Stripe ส่ง header: t=<เวลา>,v1=<ลายเซ็น>[,v1=<ลายเซ็นสำรอง>]
// ลายเซ็นคือ HMAC-SHA256 ของข้อความ "<t>.<body ดิบ>" ด้วย whsec_...
// ต้องเทียบจาก body ดิบก่อน parse ไม่งั้นลายเซ็นจะไม่ตรงเพราะช่องว่างเปลี่ยน
const encoder = new TextEncoder();

async function hmacHex(secret: string, payload: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, encoder.encode(payload));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type StripeSigResult = { ok: true } | { ok: false; reason: "no-secret" | "bad-header" | "stale" | "bad-signature" };

// toleranceSec: กันคนดักข้อความเก่าแล้วส่งซ้ำทีหลัง (replay) ค่าที่ Stripe แนะนำคือ 5 นาที
export async function verifyStripeSignature(rawBody: string, header: string | null, secret: string | undefined, nowMs = Date.now(), toleranceSec = 300): Promise<StripeSigResult> {
  if (!secret) return { ok: false, reason: "no-secret" };
  if (!header) return { ok: false, reason: "bad-header" };
  let t = "";
  const sigs: string[] = [];
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (name === "t") t = value;
    else if (name === "v1") sigs.push(value);
  }
  if (!t || !sigs.length) return { ok: false, reason: "bad-header" };
  const ts = Number(t);
  if (!Number.isFinite(ts)) return { ok: false, reason: "bad-header" };
  if (Math.abs(nowMs / 1000 - ts) > toleranceSec) return { ok: false, reason: "stale" };
  const expect = await hmacHex(secret, `${t}.${rawBody}`);
  return sigs.some((s) => safeEqual(s, expect)) ? { ok: true } : { ok: false, reason: "bad-signature" };
}

// ใช้ในเทสเท่านั้น: สร้าง header ลายเซ็นแบบเดียวกับที่ Stripe ส่งมา
export async function signForTest(rawBody: string, secret: string, nowMs = Date.now()): Promise<string> {
  const t = Math.floor(nowMs / 1000).toString();
  return `t=${t},v1=${await hmacHex(secret, `${t}.${rawBody}`)}`;
}
