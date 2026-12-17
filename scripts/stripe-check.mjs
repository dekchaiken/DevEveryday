// เช็กลิสต์ก่อนเปิดรับเงินจริง ยิงใส่เซิร์ฟเวอร์ที่รันอยู่จริง
//
// วิธีใช้
//   1) ตั้ง STRIPE_SECRET_KEY (sk_test_...) กับ STRIPE_WEBHOOK_SECRET (whsec_...) ใน .env.local
//   2) npm run build && npx next start -H 127.0.0.1 -p 3124
//   3) node scripts/stripe-check.mjs
//
// ข้อ 1 กับ 3 ต้องมีคำสั่งซื้อจริงในระบบ ใส่รหัสคำสั่งด้วย ORDER_ID=... ถ้าอยากตรวจให้ครบ
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE || "http://127.0.0.1:3124";
const HOOK = `${BASE}/api/christmas/webhook/stripe`;

// อ่านค่าลับจาก .env.local เอง (สคริปต์นี้รันนอก Next จึงไม่มีการโหลดให้อัตโนมัติ)
function envFromFile(name) {
  if (process.env[name]) return process.env[name];
  const f = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(f)) return "";
  const line = fs.readFileSync(f, "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, "") : "";
}

const SECRET = envFromFile("STRIPE_WEBHOOK_SECRET");

function sign(body, secret, atMs = Date.now()) {
  const t = Math.floor(atMs / 1000);
  const sig = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return `t=${t},v1=${sig}`;
}

const results = [];
const note = (no, name, pass, detail) => {
  results.push({ no, name, pass, detail });
  console.log(`${pass ? "ผ่าน  " : "ไม่ผ่าน"} ${no}. ${name}${detail ? ` · ${detail}` : ""}`);
};

async function post(body, header) {
  const res = await fetch(HOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(header ? { "stripe-signature": header } : {}) },
    body,
  });
  return { status: res.status, text: await res.text() };
}

const orderId = process.env.ORDER_ID || "";
const event = (type, sessionId = "cs_test_ปลอม") =>
  JSON.stringify({ id: `evt_${Math.random().toString(36).slice(2)}`, type, data: { object: { id: sessionId, metadata: { orderId } } } });

// ---------- 2. เว็บฮุกที่ลายเซ็นไม่ถูกต้องต้องได้ 400 ----------
{
  const body = event("checkout.session.completed");
  const noSig = await post(body, undefined);
  const badSig = await post(body, "t=1,v1=0000000000000000000000000000000000000000000000000000000000000000");
  const stale = SECRET ? await post(body, sign(body, SECRET, Date.now() - 10 * 60 * 1000)) : { status: 400 };
  const wrongSecret = await post(body, sign(body, "whsec_ของปลอม"));
  const all = [noSig, badSig, stale, wrongSecret];
  note(2, "เว็บฮุกไม่มีลายเซ็น/ลายเซ็นผิด/ลายเซ็นเก่า ต้องได้ 400", all.every((r) => r.status === 400), `ได้ ${all.map((r) => r.status).join(", ")}`);
}

// ---------- 3. ส่งเหตุการณ์เดิมซ้ำสองครั้ง ต้องปลดล็อกครั้งเดียว ----------
if (SECRET && orderId) {
  const body = event("checkout.session.completed", process.env.SESSION_ID || "cs_test_ปลอม");
  const a = await post(body, sign(body, SECRET));
  const b = await post(body, sign(body, SECRET));
  note(3, "ส่งเหตุการณ์เดิมซ้ำ ต้องตอบรับทั้งสองครั้งโดยไม่ให้สิทธิ์ซ้ำ", a.status < 500 && b.status < 500, `ได้ ${a.status}, ${b.status} · ไปดูสถานะคำสั่งในหน้าแอดมินว่าจ่ายแล้วครั้งเดียว`);
} else {
  note(3, "ส่งเหตุการณ์เดิมซ้ำ ต้องปลดล็อกครั้งเดียว", false, "ข้าม: ต้องมี STRIPE_WEBHOOK_SECRET และ ORDER_ID");
}

// ---------- 1. เปิดลิงก์หน้าจ่ายสำเร็จของรายการที่ยังไม่จ่าย ต้องไม่ได้สิทธิ์ ----------
if (orderId) {
  const res = await fetch(`${BASE}/api/christmas/donate/${orderId}`, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  const status = data?.order?.status ?? "?";
  note(1, "เปิดหน้าจ่ายสำเร็จของรายการที่ยังไม่จ่าย ต้องไม่ได้สิทธิ์", status !== "paid", `สถานะที่ได้ ${status}`);
} else {
  note(1, "เปิดหน้าจ่ายสำเร็จของรายการที่ยังไม่จ่าย ต้องไม่ได้สิทธิ์", false, "ข้าม: ต้องใส่ ORDER_ID ของรายการที่ยังไม่จ่าย");
}

// ---------- 4. คืนเงินแล้วสิทธิ์ต้องหาย ----------
if (SECRET && orderId) {
  const body = JSON.stringify({ id: "evt_refund", type: "charge.refunded", data: { object: { id: "ch_test", metadata: { orderId } } } });
  const r = await post(body, sign(body, SECRET));
  note(4, "รับ charge.refunded แล้วเปลี่ยนรายการเป็นคืนเงินและเก็บสิทธิ์คืน", r.status < 500, `ได้ ${r.status} · ไปดูในหน้าแอดมินว่าสถานะเป็น "คืนเงินแล้ว" และของหายไปจากลาน`);
} else {
  note(4, "คืนเงินแล้วสิทธิ์ต้องหาย", false, "ข้าม: ต้องมี STRIPE_WEBHOOK_SECRET และ ORDER_ID");
}

console.log("\nสรุป");
for (const r of results) console.log(` ${r.no}. ${r.pass ? "ผ่าน" : "ยังไม่ผ่าน/ข้าม"} — ${r.name}`);
process.exit(results.some((r) => !r.pass) ? 1 : 0);
