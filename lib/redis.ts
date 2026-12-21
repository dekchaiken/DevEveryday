// ชั้นเชื่อมต่อฐานข้อมูลกลางของเว็บ (ลูกบอล ของขวัญ การ์ด ออเดอร์ คนออนไลน์ ฯลฯ)
//
// รองรับสองที่เก็บ โดยเลือกจากตัวแปรสภาพแวดล้อมที่ตั้งไว้:
//  1) Supabase (Postgres) — ที่เก็บหลัก เรียกผ่านฟังก์ชัน redis_exec ดู supabase/migrations
//  2) Upstash Redis — ของเดิม ยังใช้ได้ถ้ายังไม่ได้ตั้งค่า Supabase
//
// รูปแบบคำสั่งเหมือนกันทั้งสองที่ โค้ดส่วนอื่นจึงไม่ต้องแก้
// คีย์ของ Supabase เป็นคีย์ฝั่งเซิร์ฟเวอร์ (service role) ห้ามนำไปใช้ในโค้ดฝั่งเบราว์เซอร์

type Arg = string | number;

const TIMEOUT_MS = 7000; // ต้องน้อยกว่าเวลาสูงสุดของฟังก์ชัน (10 วิ) ฟังก์ชันจะได้ตอบ error เองทัน ไม่ถูกตัดกลางทาง

function supabaseEnv() {
  return {
    url: (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, ""),
    key: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "",
  };
}

function redisEnv() {
  return {
    // รับได้ทุกชื่อที่ Upstash หรือ Vercel ใส่ให้ แล้วแต่ว่าตั้ง Connection Name ไว้ว่าอะไร
    //   สมัครเองที่ Upstash            UPSTASH_REDIS_REST_*
    //   ต่อผ่าน Vercel ตั้งชื่อ UPSTASH_REDIS  UPSTASH_REDIS_KV_REST_API_*
    //   ต่อผ่าน Vercel ไม่ตั้งชื่อ        KV_REST_API_*
    // ตัด "/" ท้าย URL และช่องว่างออก: ถ้าใส่ https://host/ มาจะกลายเป็น https://host//pipeline
    // ซึ่งเซิร์ฟเวอร์อ่านเป็นคนละ path แล้วทุกคำสั่งแบบชุดล้ม (หน้าเว็บพังทั้งหน้า)
    url: (process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_KV_REST_API_URL || process.env.KV_REST_API_URL || "").trim().replace(/\/+$/, ""),
    token: (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_REDIS_KV_REST_API_TOKEN || process.env.KV_REST_API_TOKEN || "").trim(),
  };
}

function useSupabase() {
  const { url, key } = supabaseEnv();
  return Boolean(url && key);
}

export function storeConfigured() {
  if (useSupabase()) return true;
  const { url, token } = redisEnv();
  return Boolean(url && token);
}

function timeout() {
  // ตัดการรอถ้าฐานข้อมูลไม่ตอบ เพื่อไม่ให้คำขอค้างจนหมดเวลาของเซิร์ฟเวอร์
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
}

// ---------- Supabase (Postgres) ----------
async function supabaseExec<T = unknown>(commands: Arg[][]): Promise<T[]> {
  const { url, key } = supabaseEnv();
  const res = await fetch(`${url}/rest/v1/rpc/redis_exec`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ cmds: commands }),
    cache: "no-store",
    signal: timeout(),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`ฐานข้อมูลตอบกลับผิดพลาด (${res.status}) ${detail.slice(0, 200)}`);
  }
  const json = (await res.json()) as T[] | { message?: string };
  if (!Array.isArray(json)) throw new Error(`ฐานข้อมูลตอบกลับผิดรูปแบบ ${JSON.stringify(json).slice(0, 200)}`);
  return json;
}

// ---------- Upstash Redis (ของเดิม) ----------
async function upstashOne<T = unknown>(args: Arg[]): Promise<T> {
  const { url, token } = redisEnv();
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: timeout(),
  });
  if (!res.ok) throw new Error(`ฐานข้อมูลตอบกลับผิดพลาด (${res.status})`);
  const json = (await res.json()) as { result?: T; error?: string };
  if (json.error) throw new Error(json.error);
  return json.result as T;
}

async function upstashMany<T = unknown>(path: "pipeline" | "multi-exec", commands: Arg[][]): Promise<T[]> {
  const { url, token } = redisEnv();
  const res = await fetch(`${url}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
    signal: timeout(),
  });
  if (!res.ok) throw new Error(`ฐานข้อมูลตอบกลับผิดพลาด (${res.status})`);
  const json = (await res.json()) as { result?: T; error?: string }[] | { error?: string };
  const items = Array.isArray(json) ? json : [json];
  const failed = items.find((r) => r && r.error);
  if (failed?.error) throw new Error(failed.error);
  return items.map((r) => (r as { result?: T }).result as T);
}

// ---------- คำสั่งที่โค้ดส่วนอื่นเรียกใช้ ----------
export async function cmd<T = unknown>(...args: Arg[]): Promise<T> {
  if (useSupabase()) return (await supabaseExec<T>([args]))[0];
  const { url, token } = redisEnv();
  if (!url || !token) throw new Error("ยังไม่ได้ตั้งค่าฐานข้อมูล");
  return upstashOne<T>(args);
}

// หลายคำสั่งในธุรกรรมเดียว ให้บันทึกข้อมูลที่ต้องไปด้วยกันสำเร็จพร้อมกันหรือไม่เลย
export async function txn(commands: Arg[][]): Promise<void> {
  if (commands.length === 0) return;
  if (useSupabase()) {
    await supabaseExec(commands); // ทุกคำสั่งอยู่ในธุรกรรมเดียวกันอยู่แล้ว
    return;
  }
  const { url, token } = redisEnv();
  if (!url || !token) throw new Error("ยังไม่ได้ตั้งค่าฐานข้อมูล");
  await upstashMany("multi-exec", commands);
}

// หลายคำสั่งในการเรียกครั้งเดียว ใช้อ่านค่าจำนวนมากพร้อมกัน เช่นจำนวนคนออนไลน์ของทุกห้อง
export async function pipeline<T = unknown>(commands: Arg[][]): Promise<T[]> {
  if (commands.length === 0) return [];
  if (useSupabase()) return supabaseExec<T>(commands);
  const { url, token } = redisEnv();
  if (!url || !token) throw new Error("ยังไม่ได้ตั้งค่าฐานข้อมูล");
  return upstashMany<T>("pipeline", commands);
}

// ---------- ข้อมูลอยู่ที่ไหน (หน้าแอดมินแสดงให้เห็น) ----------
// บอกแค่ชนิดและชื่อโฮสต์ ไม่เปิดเผยโทเคนหรือรหัสผ่านใด ๆ
export type StoreInfo = { kind: "upstash" | "vps" | "supabase" | "memory"; label: string; host: string };
export function storeInfo(): StoreInfo {
  const hostOf = (u: string) => {
    try {
      return new URL(u).host;
    } catch {
      return "";
    }
  };
  if (useSupabase()) return { kind: "supabase", label: "Supabase (Postgres)", host: hostOf(supabaseEnv().url) };
  const { url, token } = redisEnv();
  if (url && token) {
    const host = hostOf(url);
    return /\.upstash\.io$/i.test(host) ? { kind: "upstash", label: "Upstash Redis", host } : { kind: "vps", label: "เซิร์ฟเวอร์ KV ของทีม (VPS)", host };
  }
  return { kind: "memory", label: "หน่วยความจำชั่วคราว (ข้อมูลหายเมื่อรีสตาร์ท)", host: "" };
}

// ทดสอบว่าฐานข้อมูลตอบไหมและเร็วแค่ไหน (คำสั่ง PING 1 ครั้ง)
export async function pingStore(): Promise<{ ok: boolean; ms: number; error?: string }> {
  const t = Date.now();
  if (!storeConfigured()) return { ok: true, ms: 0 };
  try {
    await cmd("PING");
    return { ok: true, ms: Date.now() - t };
  } catch (err) {
    return { ok: false, ms: Date.now() - t, error: err instanceof Error ? err.message.slice(0, 160) : "ติดต่อไม่ได้" };
  }
}
