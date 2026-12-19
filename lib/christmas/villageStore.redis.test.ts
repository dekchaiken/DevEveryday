// รันที่เก็บหมู่บ้านผ่านเส้นทาง Upstash จริง (ไม่ใช่โหมดหน่วยความจำ) กับเซิร์ฟเวอร์จำลองในเครื่อง
// เซิร์ฟเวอร์จำลองทำตามความหมายของคำสั่ง Redis เฉพาะที่ที่เก็บใช้ จับบั๊กพวกลำดับอาร์กิวเมนต์ ชื่อคีย์ และ ZSET
// ไม่แตะฐานข้อมูลจริง: ตั้ง URL เป็น 127.0.0.1 เท่านั้น
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { packStrokes } from "./sculpt.ts";
import { parseWork } from "./villageWork.ts";

type Z = Map<string, number>;
const db = new Map<string, unknown>();
const num = (v: unknown) => Number(v);
const zsorted = (z: Z, rev = false) =>
  [...z.entries()].sort((a, b) => (rev ? b[1] - a[1] || (a[0] < b[0] ? 1 : -1) : a[1] - b[1] || (a[0] < b[0] ? -1 : 1)));
const range = (len: number, s: number, e: number) => {
  if (s < 0) s += len;
  if (e < 0) e += len;
  return [Math.max(0, s), Math.min(len - 1, e)];
};

function run(args: (string | number)[]): unknown {
  const [c, key, ...a] = args.map(String);
  const op = c.toUpperCase();
  const h = () => (db.get(key) as Map<string, string>) ?? (db.set(key, new Map()), db.get(key) as Map<string, string>);
  const z = () => (db.get(key) as Z) ?? (db.set(key, new Map()), db.get(key) as Z);
  switch (op) {
    case "GET": return (db.get(key) as string) ?? null;
    case "SET": db.set(key, a[0]); return "OK";
    case "DEL": return db.delete(key) ? 1 : 0;
    case "HGET": return h().get(a[0]) ?? null;
    case "HSET": { let n = 0; for (let i = 0; i < a.length; i += 2) { if (!h().has(a[i])) n++; h().set(a[i], a[i + 1]); } return n; }
    case "HDEL": return h().delete(a[0]) ? 1 : 0;
    case "HLEN": return h().size;
    case "HGETALL": return [...h().entries()].flat();
    case "HMGET": return a.map((f) => h().get(f) ?? null);
    case "HINCRBY": { const v = num(h().get(a[0]) ?? 0) + num(a[1]); h().set(a[0], String(v)); return v; }
    case "SADD": { const s = (db.get(key) as Set<string>) ?? new Set<string>(); db.set(key, s); const had = s.has(a[0]); s.add(a[0]); return had ? 0 : 1; }
    case "INCR": { const v = num(db.get(key) ?? 0) + 1; db.set(key, String(v)); return v; }
    case "EXPIRE": return 1;
    case "ZADD": {
      let i = 0; let nx = false;
      while (["NX", "XX", "GT", "LT", "CH"].includes(a[i]?.toUpperCase())) { if (a[i].toUpperCase() === "NX") nx = true; i++; }
      let n = 0;
      for (; i + 1 < a.length; i += 2) { if (nx && z().has(a[i + 1])) continue; if (!z().has(a[i + 1])) n++; z().set(a[i + 1], num(a[i])); }
      return n;
    }
    case "ZCARD": return z().size;
    case "ZREM": return z().delete(a[0]) ? 1 : 0;
    case "ZRANGE":
    case "ZREVRANGE": {
      const all = zsorted(z(), op === "ZREVRANGE");
      const [s, e] = range(all.length, num(a[0]), num(a[1]));
      return s > e ? [] : all.slice(s, e + 1).map(([m]) => m);
    }
    case "ZRANGEBYSCORE": {
      const lo = a[0] === "-inf" ? -Infinity : num(a[0]);
      const hi = a[1] === "+inf" ? Infinity : num(a[1]);
      return zsorted(z()).filter(([, sc]) => sc >= lo && sc <= hi).map(([m]) => m);
    }
    default: throw new Error(`fake redis: ไม่รองรับ ${op}`);
  }
}

let server: Server;
before(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      const j = JSON.parse(body);
      const out = req.url === "/pipeline" || req.url === "/multi-exec" ? (j as (string | number)[][]).map((c) => ({ result: run(c) })) : { result: run(j) };
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(out));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  for (const k of ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "UPSTASH_REDIS_KV_REST_API_URL", "KV_REST_API_URL"]) delete process.env[k];
  process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${port}`;
  process.env.UPSTASH_REDIS_REST_TOKEN = "local-test";
});
after(() => {
  server.close();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

const THUMB = "data:image/jpeg;base64," + "A".repeat(100);
const work = () => {
  const r = parseWork({ strokes: packStrokes([{ k: "add", x: 0, y: 0.4, z: 0, r: 0.4, s: 1 }]), items: [] });
  if (!r.ok) throw new Error("bad work");
  return r.work;
};

test("ผ่าน Redis: บันทึก แก้ ดึงทีละช่วง ตำแหน่ง ถูกใจ อันดับ ลบ", async () => {
  const S = await import("./villageStore.ts");
  const room = "redis-a";
  const ids: string[] = [];
  for (let i = 0; i < 12; i++) {
    const r = await S.saveSculpture(room, `c${i}`, `n${i}`, work(), THUMB, i === 0 ? "first.ig" : undefined, 1000 + i);
    assert.ok(r.ok);
    if (r.ok) ids.push(r.id);
  }
  const again = await S.saveSculpture(room, "c0", "แก้", work(), THUMB, "first.ig", 5000);
  assert.ok(again.ok && !again.created && again.id === ids[0] && again.v === 2);

  const p = await S.listPage(room, 4, 3);
  assert.equal(p.total, 12);
  assert.deepEqual(p.items.map((x) => x.name), ["n4", "n5", "n6"]);
  assert.equal((await S.listPage(room, 0, 1)).items[0].ig, "first.ig");
  assert.equal("own" in (await S.listPage(room, 0, 1)).items[0], false);
  assert.equal(await S.indexOf(room, ids[9]), 9);
  assert.equal(await S.indexOf(room, ids[0]), 0, "แก้แล้วยังอยู่ตำแหน่งเดิม");

  for (const v of ["x", "y", "z"]) await S.likeSculpture(room, ids[7], v);
  await S.likeSculpture(room, ids[7], "x"); // ซ้ำ ไม่นับ
  await S.likeSculpture(room, ids[2], "x");
  assert.equal((await S.likeSculpture(room, ids[5], "c5")).reason, "own");
  const top = await S.topRank(room, 3);
  assert.deepEqual(top.map((x) => [x.rank, x.name, x.likes]), [[1, "n7", 3], [2, "n2", 1], [3, "แก้", 0]]);
  const all = await S.topRank("all", 1);
  assert.equal(all[0].room, room);
  assert.equal(all[0].name, "n7");

  assert.equal(await S.removeSculpture(room, ids[7]), true);
  assert.equal((await S.listPage(room, 0, 50)).total, 11);
  assert.notEqual((await S.topRank(room, 1))[0].name, "n7");
  assert.equal(await S.mySculpture(room, "c7"), null);
});

test("ผ่าน Redis: ข้อมูลที่บันทึกก่อนมีตารางลำดับ ถูกสร้างตารางให้เองครั้งแรกที่อ่าน", async () => {
  const S = await import("./villageStore.ts");
  const room = "redis-legacy";
  // จำลองข้อมูลรูปแบบเก่า: มีแต่ meta กับ likes ไม่มี order/rank
  db.set(`xmas:${room}:vil:meta`, new Map([
    ["b", JSON.stringify({ id: "b", name: "สอง", createdAt: 20, updatedAt: 20, v: 1, own: "o2" })],
    ["a", JSON.stringify({ id: "a", name: "หนึ่ง", createdAt: 10, updatedAt: 10, v: 1, own: "o1" })],
  ]));
  db.set(`xmas:${room}:vil:likes`, new Map([["b", "4"]]));
  const p = await S.listPage(room, 0, 10);
  assert.deepEqual(p.items.map((x) => x.name), ["หนึ่ง", "สอง"]);
  assert.equal((await S.topRank(room, 1))[0].name, "สอง");
});
