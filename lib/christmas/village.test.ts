import { test } from "node:test";
import assert from "node:assert/strict";
import { packStrokes, STROKES_MAX, type Stroke } from "./sculpt.ts";
import { ITEMS_MAX, parseThumb, parseWork, VILLAGE_MAX, type Item } from "./villageWork.ts";
import {
  clearVillage, getThumb, getWork, indexOf, likeSculpture, listPage, listSculptures, mySculpture, removeSculpture, saveSculpture, topRank,
} from "./villageStore.ts";

// เทสนี้ต้องรันโดยไม่มีตัวแปรฐานข้อมูล ที่เก็บจะใช้หน่วยความจำ ไม่แตะฐานข้อมูลจริง
for (const k of ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_KV_REST_API_URL", "KV_REST_API_URL"]) delete process.env[k];

const doll: Stroke[] = [
  { k: "add", x: 0, y: 0.42, z: 0, r: 0.46, s: 1 },
  { k: "add", x: 0, y: 1.08, z: 0, r: 0.34, s: 1 },
  { k: "drill", x: 0.07, y: 1.6, z: 0.3, r: 0.04, s: 1, a: 0, b: 0, c: -1, l: 0.1 },
  { k: "paint", x: 0, y: 1.1, z: 0.3, r: 0.1, s: 1, l: 0xc0354c },
];
const hat: Item = { k: "hatSanta", x: 0, y: 1.8, z: 0, nx: 0, ny: 1, nz: 0, rot: 0, sc: 1 };
const body = (over: Record<string, unknown> = {}) => ({ strokes: packStrokes(doll), items: [hat], ...over });
const THUMB = "data:image/jpeg;base64," + "A".repeat(400);

test("งานปกติผ่าน และตัดช่องแปลกที่แนบมาทิ้ง", () => {
  const r = parseWork(body({ items: [{ ...hat, evil: "<script>" }] }));
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.strokes.length, doll.length);
    assert.deepEqual(Object.keys(r.work.items[0]).sort(), ["k", "nx", "ny", "nz", "rot", "sc", "x", "y", "z"]);
  }
});

test("งานผิดรูปแบบหรือเกินขอบเขตถูกปฏิเสธ", () => {
  const bad = (strokes: Stroke[]) => parseWork(body({ strokes: packStrokes(strokes) })).ok;
  assert.equal(parseWork(null).ok, false);
  assert.equal(parseWork({ strokes: { v: 99, s: [] } }).ok, false);
  assert.equal(bad([]), false, "งานว่าง");
  assert.equal(bad([{ k: "sub", x: 0, y: 1, z: 0, r: 0.1, s: 1 }]), false, "ขุดอย่างเดียวไม่มีหิมะ");
  assert.equal(bad([...doll, { k: "add", x: 50, y: 1, z: 0, r: 0.1, s: 1 }]), false, "นอกลาน");
  assert.equal(bad([...doll, { k: "add", x: 0, y: 1, z: 0, r: 5, s: 1 }]), false, "แปรงใหญ่เกิน");
  assert.equal(bad([...doll, { k: "drill", x: 0, y: 1, z: 0, r: 0.05, s: 1, a: 0, b: 0, c: -1, l: 40 }]), false, "เจาะยาวเกิน");
  assert.equal(bad([...doll, { k: "stamp", x: 0, y: 1, z: 0, r: 0.1, s: 1, a: 0, b: 0, c: 1, l: 9 }]), false, "แม่พิมพ์ไม่มีจริง");
  assert.equal(bad([...doll, { k: "cut", x: 0, y: 1, z: 0, r: 0, s: 1, a: 0, b: 7, c: 0 }]), false, "ทิศไม่ใช่เวกเตอร์หนึ่งหน่วย");
  const many = Array.from({ length: STROKES_MAX + 1 }, () => doll[0]);
  assert.equal(bad(many), false, "แปรงเกินเพดาน");
  assert.equal(parseWork(body({ items: [{ ...hat, k: "bomb" }] })).ok, false, "ของที่ไม่มีในถาด");
  assert.equal(parseWork(body({ items: [{ ...hat, sc: 99 }] })).ok, false, "ขยายเกิน");
  assert.equal(parseWork(body({ items: [{ ...hat, x: Number.NaN }] })).ok, false, "ตัวเลขไม่จริง");
  assert.equal(parseWork(body({ items: Array.from({ length: ITEMS_MAX + 1 }, () => hat) })).ok, false, "ของเกินเพดาน");
});

test("รูปย่อรับเฉพาะ JPEG ขนาดพอเหมาะ", () => {
  assert.equal(parseThumb(THUMB), THUMB);
  assert.equal(parseThumb("data:image/svg+xml;base64,PHN2Zz4="), null);
  assert.equal(parseThumb("data:image/jpeg;base64,AAA<script>"), null);
  assert.equal(parseThumb("data:image/jpeg;base64," + "A".repeat(50000)), null);
  assert.equal(parseThumb(42), null);
});

test("บันทึกซ้ำ = แก้ตัวเดิม ไม่สร้างตัวใหม่ และถูกใจไม่หาย", async () => {
  const room = "t-save";
  const w = parseWork(body());
  assert.ok(w.ok);
  if (!w.ok) return;
  const a = await saveSculpture(room, "me", "ฟ้า", w.work, THUMB, "fah.ig", 1000);
  assert.ok(a.ok && a.created);
  assert.equal(await mySculpture(room, "me"), a.ok ? a.id : "");
  if (!a.ok) return;
  await likeSculpture(room, a.id, "friend");
  const b = await saveSculpture(room, "me", "ฟ้าใส", w.work, THUMB, "fah.ig", 2000);
  assert.ok(b.ok && !b.created && b.id === a.id && b.v === 2);
  const list = await listSculptures(room);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, "ฟ้าใส");
  assert.equal(list[0].createdAt, 1000, "เวลาที่ตั้งครั้งแรกต้องไม่เปลี่ยน");
  assert.equal(list[0].likes, 1);
  assert.equal("own" in list[0], false, "ห้ามส่งรหัสเครื่องเจ้าของออกไป");
  assert.equal(list[0].ig, "fah.ig", "เก็บ IG ไว้ติดต่อผู้ชนะ");
  assert.deepEqual(await getWork(room, a.id), w.work);
  assert.equal(await getThumb(room, a.id), THUMB);
});

test("ถูกใจได้ครั้งเดียวต่อเครื่อง และถูกใจตัวเองไม่ได้", async () => {
  const room = "t-like";
  const w = parseWork(body());
  if (!w.ok) return assert.fail();
  const s = await saveSculpture(room, "owner", "ก", w.work, THUMB);
  if (!s.ok) return assert.fail();
  assert.equal((await likeSculpture(room, s.id, "owner")).reason, "own");
  assert.equal((await likeSculpture(room, s.id, "x")).likes, 1);
  assert.equal((await likeSculpture(room, s.id, "x")).likes, 1);
  assert.equal((await likeSculpture(room, s.id, "y")).likes, 2);
  assert.equal((await likeSculpture(room, "nope", "y")).reason, "missing");
});

test("หมู่บ้านเต็มแล้วคนใหม่ตั้งไม่ได้ แต่คนเดิมยังแก้ตัวเองได้", async () => {
  const room = "t-full";
  const w = parseWork(body());
  if (!w.ok) return assert.fail();
  for (let i = 0; i < VILLAGE_MAX; i++) assert.ok((await saveSculpture(room, `c${i}`, "n", w.work, THUMB)).ok);
  assert.deepEqual(await saveSculpture(room, "late", "n", w.work, THUMB), { ok: false, reason: "full" });
  assert.ok((await saveSculpture(room, "c0", "แก้", w.work, THUMB)).ok);
});

test("แอดมินลบแล้วเจ้าของปั้นใหม่ได้ ล้างหมู่บ้านแล้วว่าง", async () => {
  const room = "t-rm";
  const w = parseWork(body());
  if (!w.ok) return assert.fail();
  const s = await saveSculpture(room, "me", "ก", w.work, THUMB);
  if (!s.ok) return assert.fail();
  assert.equal(await removeSculpture(room, s.id), true);
  assert.equal(await removeSculpture(room, s.id), false);
  assert.equal(await mySculpture(room, "me"), null);
  assert.equal(await getWork(room, s.id), null);
  await saveSculpture(room, "a", "ก", w.work, THUMB);
  await saveSculpture(room, "b", "ข", w.work, THUMB);
  assert.equal(await clearVillage(room), 2);
  assert.equal((await listSculptures(room)).length, 0);
});

test("ดึงทีละช่วงตามลำดับที่ตั้ง และหาตำแหน่งของตัวหนึ่งบนถนนได้", async () => {
  const room = "t-page";
  const w = parseWork(body());
  if (!w.ok) return assert.fail();
  const ids: string[] = [];
  for (let i = 0; i < 25; i++) {
    const r = await saveSculpture(room, `c${i}`, `n${i}`, w.work, THUMB, undefined, 1000 + i);
    if (r.ok) ids.push(r.id);
  }
  const p = await listPage(room, 10, 5);
  assert.equal(p.total, 25);
  assert.deepEqual(p.items.map((x) => x.name), ["n10", "n11", "n12", "n13", "n14"]);
  assert.equal((await listPage(room, 24, 10)).items.length, 1, "ช่วงท้ายสุดคืนเท่าที่มี");
  assert.equal(await indexOf(room, ids[17]), 17);
  assert.equal(await indexOf(room, "nope"), -1);
  // แก้ตัวเดิมต้องไม่ย้ายตำแหน่งบนถนน
  await saveSculpture(room, "c3", "แก้แล้ว", w.work, THUMB, undefined, 9999);
  assert.equal(await indexOf(room, ids[3]), 3);
  assert.equal((await listPage(room, 3, 1)).items[0].name, "แก้แล้ว");
});

test("อันดับเรียงตามยอดถูกใจ เท่ากันให้ตัวที่ตั้งก่อน มีทั้งรายจังหวัดและทั้งประเทศ", async () => {
  const w = parseWork(body());
  if (!w.ok) return assert.fail();
  const a = await saveSculpture("t-rank-a", "a1", "เอ", w.work, THUMB, undefined, 1);
  const b = await saveSculpture("t-rank-a", "a2", "บี", w.work, THUMB, undefined, 2);
  const c = await saveSculpture("t-rank-b", "b1", "ซี", w.work, THUMB, undefined, 3);
  if (!a.ok || !b.ok || !c.ok) return assert.fail();
  for (const v of ["v1", "v2"]) await likeSculpture("t-rank-a", b.id, v);
  for (const v of ["v1", "v2", "v3"]) await likeSculpture("t-rank-b", c.id, v);
  const local = await topRank("t-rank-a", 10);
  assert.deepEqual(local.map((x) => [x.rank, x.name, x.likes]), [[1, "บี", 2], [2, "เอ", 0]]);
  const all = await topRank("all", 3);
  assert.equal(all[0].name, "ซี");
  assert.equal(all[0].room, "t-rank-b");
  assert.equal(all[1].name, "บี");
  await removeSculpture("t-rank-b", c.id);
  assert.notEqual((await topRank("all", 3))[0]?.name, "ซี", "ลบแล้วต้องหายจากอันดับ");
});
