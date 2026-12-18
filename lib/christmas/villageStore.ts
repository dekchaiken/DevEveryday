// ที่เก็บตุ๊กตาของหมู่บ้านปั้นหิมะ แยกตามจังหวัด
//
// คนหนึ่งคน (รหัสเครื่อง) มีตุ๊กตาได้หนึ่งตัวต่อหนึ่งหมู่บ้าน บันทึกซ้ำ = แก้ตัวเดิม ถูกใจที่ได้ไม่หาย
// แยกเก็บเป็นสามก้อนเพราะขนาดต่างกันมาก
//   meta   ชื่อ เวลา รุ่น (เล็ก ดึงทั้งหมู่บ้านทีเดียวได้)
//   work   ลำดับแปรงกับของตกแต่ง (หลายสิบ KB ดึงทีละตัวเฉพาะตัวที่จะวาด)
//   thumb  รูปย่อ JPEG (ไม่กี่ KB ใช้ในรายชื่อและหน้าแอดมิน เบราว์เซอร์เก็บแคชได้นาน)
// ยังไม่ได้ตั้งค่าฐานข้อมูลจะเก็บในหน่วยความจำ ใช้ตอนพัฒนาและทดสอบ (หายเมื่อรีสตาร์ต)
import { cmd, pipeline, storeConfigured, txn } from "../redis.ts";
import { VILLAGE_MAX, type SavedWork } from "./villageWork.ts";

export type SculptMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  v: number; // เพิ่มทุกครั้งที่แก้ ใช้เป็นส่วนหนึ่งของลิงก์รูปย่อ แคชเก่าจะได้ไม่ค้าง
};
// ข้อมูลที่เก็บจริงมีรหัสเครื่องเจ้าของด้วย แต่ห้ามส่งออกไปให้คนอื่นเห็น
type Stored = SculptMeta & { own: string };
export type SculptEntry = SculptMeta & { likes: number };

const K = {
  meta: (room: string) => `xmas:${room}:vil:meta`, // HASH id -> JSON
  owner: (room: string) => `xmas:${room}:vil:owner`, // HASH clientId -> id
  work: (room: string, id: string) => `xmas:${room}:vil:w:${id}`, // STRING JSON
  thumb: (room: string, id: string) => `xmas:${room}:vil:t:${id}`, // STRING data URL
  likes: (room: string) => `xmas:${room}:vil:likes`, // HASH id -> จำนวน
  voters: (room: string, id: string) => `xmas:${room}:vil:lv:${id}`, // SET clientId
};

const mem = {
  meta: new Map<string, Map<string, Stored>>(),
  owner: new Map<string, Map<string, string>>(),
  work: new Map<string, string>(),
  thumb: new Map<string, string>(),
  likes: new Map<string, Map<string, number>>(),
  voters: new Map<string, Set<string>>(),
};
const sub = <V>(m: Map<string, Map<string, V>>, room: string) => {
  let x = m.get(room);
  if (!x) m.set(room, (x = new Map()));
  return x;
};
const strip = ({ own: _own, ...m }: Stored): SculptMeta => m;

export type SaveResult = { ok: true; id: string; created: boolean; v: number } | { ok: false; reason: "full" };

// บันทึกงาน: คนเดิมบันทึกซ้ำ = แก้ตัวเดิม คนใหม่ได้ตัวใหม่ถ้าหมู่บ้านยังไม่เต็ม
// การนับว่าเต็มไม่ได้ล็อก ถ้าหลายคนบันทึกพร้อมกันตอนเหลือที่ว่างตัวสุดท้าย อาจเกินเพดานได้ไม่กี่ตัว
// ซึ่งรับได้ (เพดานมีไว้กันฐานข้อมูลบวม ไม่ใช่นับที่นั่ง)
export async function saveSculpture(room: string, clientId: string, name: string, work: SavedWork, thumb: string, now = Date.now()): Promise<SaveResult> {
  const json = JSON.stringify(work);
  if (!storeConfigured()) {
    const meta = sub(mem.meta, room);
    const owner = sub(mem.owner, room);
    const had = owner.get(clientId);
    const prev = had ? meta.get(had) : undefined;
    if (!prev && meta.size >= VILLAGE_MAX) return { ok: false, reason: "full" };
    const id = prev?.id ?? crypto.randomUUID();
    const next: Stored = { id, name, createdAt: prev?.createdAt ?? now, updatedAt: now, v: (prev?.v ?? 0) + 1, own: clientId };
    meta.set(id, next);
    owner.set(clientId, id);
    mem.work.set(K.work(room, id), json);
    mem.thumb.set(K.thumb(room, id), thumb);
    return { ok: true, id, created: !prev, v: next.v };
  }
  const had = await cmd<string | null>("HGET", K.owner(room), clientId);
  const prevRaw = had ? await cmd<string | null>("HGET", K.meta(room), had) : null;
  const prev = prevRaw ? (JSON.parse(prevRaw) as Stored) : null;
  if (!prev) {
    const n = Number(await cmd<number>("HLEN", K.meta(room)));
    if (n >= VILLAGE_MAX) return { ok: false, reason: "full" };
  }
  const id = prev?.id ?? crypto.randomUUID();
  const next: Stored = { id, name, createdAt: prev?.createdAt ?? now, updatedAt: now, v: (prev?.v ?? 0) + 1, own: clientId };
  await txn([
    ["HSET", K.meta(room), id, JSON.stringify(next)],
    ["HSET", K.owner(room), clientId, id],
    ["SET", K.work(room, id), json],
    ["SET", K.thumb(room, id), thumb],
  ]);
  return { ok: true, id, created: !prev, v: next.v };
}

// รายชื่อตุ๊กตาทั้งหมู่บ้าน เรียงตามเวลาที่ตั้งครั้งแรก (ตัวแรกอยู่หัวถนน)
export async function listSculptures(room: string): Promise<SculptEntry[]> {
  let metas: Stored[];
  let likes: Record<string, number> = {};
  if (!storeConfigured()) {
    metas = [...sub(mem.meta, room).values()];
    for (const [id, n] of sub(mem.likes, room)) likes[id] = n;
  } else {
    const [rawMeta, rawLikes] = await pipeline<string[]>([
      ["HGETALL", K.meta(room)],
      ["HGETALL", K.likes(room)],
    ]);
    metas = [];
    const m = rawMeta ?? [];
    for (let i = 1; i < m.length; i += 2) {
      try {
        metas.push(JSON.parse(m[i]) as Stored);
      } catch {
        // ข้อมูลเสียหายหนึ่งตัวไม่ควรทำให้ทั้งหมู่บ้านโหลดไม่ขึ้น
      }
    }
    const l = rawLikes ?? [];
    for (let i = 0; i < l.length; i += 2) likes[l[i]] = Number(l[i + 1]) || 0;
  }
  return metas.map((m) => ({ ...strip(m), likes: likes[m.id] ?? 0 })).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

export async function getWork(room: string, id: string): Promise<SavedWork | null> {
  const raw = storeConfigured() ? await cmd<string | null>("GET", K.work(room, id)) : mem.work.get(K.work(room, id)) ?? null;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SavedWork;
  } catch {
    return null;
  }
}

export async function getThumb(room: string, id: string): Promise<string | null> {
  return storeConfigured() ? await cmd<string | null>("GET", K.thumb(room, id)) : mem.thumb.get(K.thumb(room, id)) ?? null;
}

// ตุ๊กตาของเครื่องนี้ในหมู่บ้านนี้ (ถ้ามี) ใช้โหลดงานเดิมกลับมาแก้ และพาไปดูตัวเองในหมู่บ้าน
export async function mySculpture(room: string, clientId: string): Promise<string | null> {
  if (!clientId) return null;
  if (!storeConfigured()) return sub(mem.owner, room).get(clientId) ?? null;
  return (await cmd<string | null>("HGET", K.owner(room), clientId)) ?? null;
}

// ถูกใจได้หนึ่งครั้งต่อเครื่องต่อตัว ถูกใจตัวเองไม่ได้
export async function likeSculpture(room: string, id: string, clientId: string): Promise<{ ok: boolean; likes: number; reason?: string }> {
  if (!storeConfigured()) {
    const meta = sub(mem.meta, room).get(id);
    if (!meta) return { ok: false, likes: 0, reason: "missing" };
    if (meta.own === clientId) return { ok: false, likes: sub(mem.likes, room).get(id) ?? 0, reason: "own" };
    const key = K.voters(room, id);
    const voters = mem.voters.get(key) ?? new Set<string>();
    mem.voters.set(key, voters);
    const likes = sub(mem.likes, room);
    if (!voters.has(clientId)) {
      voters.add(clientId);
      likes.set(id, (likes.get(id) ?? 0) + 1);
    }
    return { ok: true, likes: likes.get(id) ?? 0 };
  }
  const raw = await cmd<string | null>("HGET", K.meta(room), id);
  if (!raw) return { ok: false, likes: 0, reason: "missing" };
  const meta = JSON.parse(raw) as Stored;
  if (meta.own === clientId) {
    return { ok: false, likes: Number((await cmd<string | null>("HGET", K.likes(room), id)) ?? 0), reason: "own" };
  }
  const added = await cmd<number>("SADD", K.voters(room, id), clientId);
  if (Number(added) === 1) await cmd("HINCRBY", K.likes(room), id, 1);
  return { ok: true, likes: Number((await cmd<string | null>("HGET", K.likes(room), id)) ?? 0) };
}

// แอดมินลบตุ๊กตาหนึ่งตัว (ลบทุกก้อนที่เกี่ยวข้อง เจ้าของจะปั้นตัวใหม่ได้)
export async function removeSculpture(room: string, id: string): Promise<boolean> {
  if (!storeConfigured()) {
    const meta = sub(mem.meta, room);
    const m = meta.get(id);
    if (!m) return false;
    meta.delete(id);
    sub(mem.owner, room).delete(m.own);
    mem.work.delete(K.work(room, id));
    mem.thumb.delete(K.thumb(room, id));
    sub(mem.likes, room).delete(id);
    mem.voters.delete(K.voters(room, id));
    return true;
  }
  const raw = await cmd<string | null>("HGET", K.meta(room), id);
  if (!raw) return false;
  const m = JSON.parse(raw) as Stored;
  await txn([
    ["HDEL", K.meta(room), id],
    ["HDEL", K.owner(room), m.own],
    ["DEL", K.work(room, id)],
    ["DEL", K.thumb(room, id)],
    ["HDEL", K.likes(room), id],
    ["DEL", K.voters(room, id)],
  ]);
  return true;
}

// ล้างทั้งหมู่บ้าน ใช้ตอนแอดมินล้างห้อง
export async function clearVillage(room: string): Promise<number> {
  const all = await listSculptures(room);
  for (const s of all) await removeSculpture(room, s.id);
  return all.length;
}
