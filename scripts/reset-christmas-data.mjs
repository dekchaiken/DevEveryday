// ล้างข้อมูลทั้งหมดของระบบคริสต์มาส (การ์ด ตุ๊กตา Exclusive ออเดอร์ ล็อก และการตั้งค่า)
// ทุกคีย์ของระบบขึ้นต้นด้วย "xmas:" จึงลบเฉพาะส่วนนี้ ไม่กระทบข้อมูลอื่นของแอป (ลีด และการสั่งซื้อหน้าแรก)
//
// ใช้ได้ทั้งฐานข้อมูล Supabase และ Upstash โดยดูจากตัวแปรที่ตั้งไว้
//
// วิธีใช้ (Supabase):
//   ดูว่าเชื่อมต่อได้ไหม:  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/reset-christmas-data.mjs
//   ลบจริง:               ... node scripts/reset-christmas-data.mjs --confirm
//
// วิธีใช้ (Upstash):
//   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... node scripts/reset-christmas-data.mjs --confirm

const PREFIX = "xmas:";
const confirm = process.argv.includes("--confirm");

const supaUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const supaKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const redisUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_KV_REST_API_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_REDIS_KV_REST_API_TOKEN;

async function resetSupabase() {
  const call = async (fn, body) => {
    const res = await fetch(`${supaUrl}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${fn} ล้มเหลว (${res.status}) ${text.slice(0, 200)}`);
    return JSON.parse(text);
  };
  if (!confirm) {
    const got = await call("redis_exec", { cmds: [["PING"]] });
    if (!Array.isArray(got)) throw new Error("ฐานข้อมูลตอบกลับผิดรูปแบบ");
    console.log(`เชื่อมต่อ Supabase ได้แล้ว ยังไม่ได้ลบ ใส่ --confirm เพื่อลบข้อมูลที่ขึ้นต้นด้วย "${PREFIX}" จริง`);
    return;
  }
  const removed = await call("kv_delete_prefix", { prefix: PREFIX });
  console.log(`ลบแล้ว ${removed} แถว`);
}

async function resetUpstash() {
  const run = async (cmd) => {
    const res = await fetch(redisUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  };
  const keys = [];
  let cursor = "0";
  do {
    const [next, batch] = await run(["SCAN", cursor, "MATCH", `${PREFIX}*`, "COUNT", "500"]);
    keys.push(...batch);
    cursor = String(next);
  } while (cursor !== "0");

  console.log(`พบ ${keys.length} คีย์ของระบบคริสต์มาส`);
  if (!confirm) {
    console.log("ยังไม่ได้ลบ ใส่ --confirm เพื่อลบจริง");
    return;
  }
  let removed = 0;
  for (let i = 0; i < keys.length; i += 200) {
    removed += Number(await run(["DEL", ...keys.slice(i, i + 200)])) || 0;
  }
  console.log(`ลบแล้ว ${removed} คีย์`);
}

if (supaUrl && supaKey) {
  await resetSupabase();
} else if (redisUrl && redisToken) {
  await resetUpstash();
} else {
  console.error("ไม่พบค่าเชื่อมต่อฐานข้อมูล ตั้ง SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY หรือ UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN");
  process.exit(1);
}
