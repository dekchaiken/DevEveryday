// ที่เก็บตุ๊กตาของหมู่บ้านปั้นหิมะ แยกตามจังหวัด รองรับหลายพันตัวต่อจังหวัด
//
// คนหนึ่งคน (รหัสเครื่อง) มีตุ๊กตาได้หนึ่งตัวต่อหนึ่งหมู่บ้าน บันทึกซ้ำ = แก้ตัวเดิม ถูกใจที่ได้ไม่หาย
// แยกเก็บตามขนาดและการใช้งาน
//   meta   ชื่อ เวลา รุ่น IG (เล็ก ดึงเป็นช่วงด้วย HMGET)
//   order  ลำดับตามเวลาที่ตั้ง (ZSET) หน้าหมู่บ้านดึงทีละช่วง ไม่ต้องโหลดทั้งหมู่บ้าน
//   rank   อันดับตามยอดถูกใจ (ZSET) ทั้งรายจังหวัดและทั้งประเทศ
//   work   ลำดับแปรงกับของตกแต่ง (หลายสิบ KB ดึงทีละตัวเฉพาะตัวที่จะวาด)
//   thumb  รูปย่อ JPEG (ไม่กี่ KB)
// ยังไม่ได้ตั้งค่าฐานข้อมูลจะเก็บในหน่วยความจำ ใช้ตอนพัฒนาและทดสอบ (หายเมื่อรีสตาร์ต)
import { cmd, pipeline, storeConfigured, txn } from "../redis.ts";
import { VILLAGE_MAX, type SavedWork } from "./villageWork.ts";

export type SculptMeta = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  v: number; // เพิ่มทุกครั้งที่แก้ ใช้เป็นส่วนหนึ่งของลิงก์รูปย่อ แคชเก่าจะได้ไม่ค้าง
  ig?: string; // ชื่อผู้ใช้ Instagram จากโปรไฟล์ (ถ้ากรอก) ใช้ติดต่อผู้ชนะประกวด แสดงเป็นลิงก์เหมือนลูกบอลในลานหลัก
};
// ข้อมูลที่เก็บจริงมีรหัสเครื่องเจ้าของด้วย แต่ห้ามส่งออกไปให้คนอื่นเห็น
type Stored = SculptMeta & { own: string };
export type SculptEntry = SculptMeta & { likes: number };
export type RankEntry = SculptEntry & { room: string; rank: number };

const K = {
  meta: (room: string) => `xmas:${room}:vil:meta`, // HASH id -> JSON
  owner: (room: string) => `xmas:${room}:vil:owner`, // HASH clientId -> id
  order: (room: string) => `xmas:${room}:vil:order`, // ZSET id ตามเวลาที่ตั้ง
  rank: (room: string) => `xmas:${room}:vil:rank`, // ZSET id ตามยอดถูกใจ
  rankAll: () => `xmas:vil:rankall`, // ZSET "room|id" ตามยอดถูกใจ ทั้งประเทศ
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
// คะแนนในตารางอันดับ = ยอดถูกใจ + เศษที่บอกว่าตั้งก่อนหรือหลัง (ตั้งก่อน เศษมากกว่า)
// ยอดเท่ากันจึงเรียงให้ตัวที่ตั้งก่อนได้อันดับดีกว่าตามกติกา โดยไม่ต้องดึงทั้งตารางมาเรียงเอง
// เศษอยู่ระหว่าง 0-1 จนถึงราวปี ค.ศ. 2096 และละเอียดพอแยกคนที่ตั้งห่างกันหนึ่งวินาทีขึ้นไป
export const rankScore = (likes: number, createdAt: number) => likes + (1 - createdAt / 4e12);
const parse = (raw: string | null | undefined): Stored | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Stored;
  } catch {
    return null; // ข้อมูลเสียหายหนึ่งตัวไม่ควรทำให้ทั้งหมู่บ้านโหลดไม่ขึ้น
  }
};
// ลำดับในหน่วยความจำ: เวลาที่ตั้ง แล้วตามรหัส (เหมือน ZSET ที่เรียงคะแนนแล้วตามชื่อสมาชิก)
const memOrder = (room: string) => [...sub(mem.meta, room).values()].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));

export type SaveResult = { ok: true; id: string; created: boolean; v: number } | { ok: false; reason: "full" };

// บันทึกงาน: คนเดิมบันทึกซ้ำ = แก้ตัวเดิม คนใหม่ได้ตัวใหม่ถ้าหมู่บ้านยังไม่เต็ม
// การนับว่าเต็มไม่ได้ล็อก ถ้าหลายคนบันทึกพร้อมกันตอนเหลือที่ว่างตัวสุดท้าย อาจเกินเพดานได้ไม่กี่ตัว
// ซึ่งรับได้ (เพดานมีไว้กันฐานข้อมูลบวม ไม่ใช่นับที่นั่ง)
export async function saveSculpture(
  room: string,
  clientId: string,
  name: string,
  work: SavedWork,
  thumb: string,
  ig?: string,
  now = Date.now(),
): Promise<SaveResult> {
  const json = JSON.stringify(work);
  const build = (prev: Stored | null, id: string): Stored => {
    const next: Stored = { id, name, createdAt: prev?.createdAt ?? now, updatedAt: now, v: (prev?.v ?? 0) + 1, own: clientId };
    if (ig) next.ig = ig;
    return next;
  };
  if (!storeConfigured()) {
    const meta = sub(mem.meta, room);
    const owner = sub(mem.owner, room);
    const had = owner.get(clientId);
    const prev = had ? meta.get(had) ?? null : null;
    if (!prev && meta.size >= VILLAGE_MAX) return { ok: false, reason: "full" };
    const id = prev?.id ?? crypto.randomUUID();
    const next = build(prev, id);
    meta.set(id, next);
    owner.set(clientId, id);
    mem.work.set(K.work(room, id), json);
    mem.thumb.set(K.thumb(room, id), thumb);
    return { ok: true, id, created: !prev, v: next.v };
  }
  await ensureIndex(room);
  const had = await cmd<string | null>("HGET", K.owner(room), clientId);
  const prev = had ? parse(await cmd<string | null>("HGET", K.meta(room), had)) : null;
  if (!prev) {
    const n = Number(await cmd<number>("ZCARD", K.order(room)));
    if (n >= VILLAGE_MAX) return { ok: false, reason: "full" };
  }
  const id = prev?.id ?? crypto.randomUUID();
  const next = build(prev, id);
  const cmds: (string | number)[][] = [
    ["HSET", K.meta(room), id, JSON.stringify(next)],
    ["HSET", K.owner(room), clientId, id],
    ["SET", K.work(room, id), json],
    ["SET", K.thumb(room, id), thumb],
  ];
  if (!prev) {
    cmds.push(["ZADD", K.order(room), next.createdAt, id]);
    // ตัวใหม่เข้าตารางอันดับที่ศูนย์ถูกใจ (NX ไม่ทับคะแนนเดิม)
    const sc = rankScore(0, next.createdAt);
    cmds.push(["ZADD", K.rank(room), "NX", sc, id]);
    cmds.push(["ZADD", K.rankAll(), "NX", sc, `${room}|${id}`]);
  }
  await txn(cmds);
  return { ok: true, id, created: !prev, v: next.v };
}

// ข้อมูลที่บันทึกก่อนมีตารางลำดับ: สร้างตารางลำดับและอันดับให้ครั้งเดียว
async function ensureIndex(room: string) {
  const [orderN, metaN] = await pipeline<number>([
    ["ZCARD", K.order(room)],
    ["HLEN", K.meta(room)],
  ]);
  if (Number(orderN) > 0 || Number(metaN) === 0) return;
  const raw = (await cmd<string[]>("HGETALL", K.meta(room))) ?? [];
  const likes = (await cmd<string[]>("HGETALL", K.likes(room))) ?? [];
  const lk: Record<string, number> = {};
  for (let i = 0; i < likes.length; i += 2) lk[likes[i]] = Number(likes[i + 1]) || 0;
  const cmds: (string | number)[][] = [];
  for (let i = 1; i < raw.length; i += 2) {
    const m = parse(raw[i]);
    if (!m) continue;
    const sc = rankScore(lk[m.id] ?? 0, m.createdAt);
    cmds.push(["ZADD", K.order(room), m.createdAt, m.id]);
    cmds.push(["ZADD", K.rank(room), sc, m.id]);
    cmds.push(["ZADD", K.rankAll(), sc, `${room}|${m.id}`]);
  }
  if (cmds.length) await pipeline(cmds);
}

async function metasFor(room: string, ids: string[]): Promise<SculptEntry[]> {
  if (!ids.length) return [];
  const [metas, likes] = await pipeline<(string | null)[]>([
    ["HMGET", K.meta(room), ...ids],
    ["HMGET", K.likes(room), ...ids],
  ]);
  const out: SculptEntry[] = [];
  ids.forEach((id, i) => {
    const m = parse(metas?.[i]);
    if (m) out.push({ ...strip(m), likes: Number(likes?.[i] ?? 0) || 0 });
  });
  return out;
}

// ตุ๊กตาช่วงหนึ่งตามลำดับที่ตั้ง (ตัวแรกอยู่หัวถนน) พร้อมจำนวนทั้งหมด
export async function listPage(room: string, offset: number, limit: number): Promise<{ total: number; offset: number; items: SculptEntry[] }> {
  offset = Math.max(0, Math.floor(offset));
  limit = Math.max(1, Math.min(300, Math.floor(limit)));
  if (!storeConfigured()) {
    const all = memOrder(room);
    const likes = sub(mem.likes, room);
    return { total: all.length, offset, items: all.slice(offset, offset + limit).map((m) => ({ ...strip(m), likes: likes.get(m.id) ?? 0 })) };
  }
  await ensureIndex(room);
  const [total, ids] = await pipeline<number | string[]>([
    ["ZCARD", K.order(room)],
    ["ZRANGE", K.order(room), offset, offset + limit - 1],
  ]);
  return { total: Number(total) || 0, offset, items: await metasFor(room, (ids as string[]) ?? []) };
}

// ตำแหน่งของตุ๊กตาตัวหนึ่งบนถนน (นับจาก 0) ใช้พาไปดูตัวเองหรือตัวที่กดจากตารางอันดับ
export async function indexOf(room: string, id: string): Promise<number> {
  if (!storeConfigured()) return memOrder(room).findIndex((m) => m.id === id);
  const m = parse(await cmd<string | null>("HGET", K.meta(room), id));
  if (!m) return -1;
  // นับตัวที่ตั้งก่อนหน้า (เวลาเท่ากันเรียงตามรหัส เหมือน ZSET)
  const before = (await cmd<string[]>("ZRANGEBYSCORE", K.order(room), "-inf", m.createdAt)) ?? [];
  const i = before.indexOf(id);
  return i >= 0 ? i : before.length;
}

// ตุ๊กตาทั้งหมู่บ้าน (ใช้ในหน้าแอดมินและตอนล้างห้อง) ไม่ใช้ในหน้าหมู่บ้าน
export async function listSculptures(room: string): Promise<SculptEntry[]> {
  const first = await listPage(room, 0, 300);
  const items = [...first.items];
  for (let off = 300; off < first.total; off += 300) items.push(...(await listPage(room, off, 300)).items);
  return items;
}

// อันดับยอดถูกใจ ของจังหวัดเดียว หรือ "all" = ทั้งประเทศ (เท่ากันให้ตัวที่ตั้งก่อนได้อันดับดีกว่า)
export async function topRank(scope: string, limit = 50): Promise<RankEntry[]> {
  limit = Math.max(1, Math.min(100, Math.floor(limit)));
  if (!storeConfigured()) {
    const rows: RankEntry[] = [];
    const rooms = scope === "all" ? [...mem.meta.keys()] : [scope];
    for (const r of rooms) {
      const likes = sub(mem.likes, r);
      for (const m of sub(mem.meta, r).values()) rows.push({ ...strip(m), likes: likes.get(m.id) ?? 0, room: r, rank: 0 });
    }
    rows.sort((a, b) => b.likes - a.likes || a.createdAt - b.createdAt);
    return rows.slice(0, limit).map((x, i) => ({ ...x, rank: i + 1 }));
  }
  if (scope !== "all") await ensureIndex(scope);
  // คะแนนรวมเวลาที่ตั้งไว้แล้ว ลำดับจากตารางจึงถูกต้องตามกติกา ดึงแค่เท่าที่ต้องการ
  const raw = (await cmd<string[]>("ZREVRANGE", scope === "all" ? K.rankAll() : K.rank(scope), 0, limit - 1)) ?? [];
  const byRoom = new Map<string, string[]>();
  for (const m of raw) {
    const [room, id] = scope === "all" ? m.split("|") : [scope, m];
    if (!room || !id) continue;
    byRoom.set(room, [...(byRoom.get(room) ?? []), id]);
  }
  const rows: RankEntry[] = [];
  for (const [room, ids] of byRoom) for (const e of await metasFor(room, ids)) rows.push({ ...e, room, rank: 0 });
  rows.sort((a, b) => b.likes - a.likes || a.createdAt - b.createdAt);
  return rows.slice(0, limit).map((x, i) => ({ ...x, rank: i + 1 }));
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

export async function getEntry(room: string, id: string): Promise<SculptEntry | null> {
  if (!storeConfigured()) {
    const m = sub(mem.meta, room).get(id);
    return m ? { ...strip(m), likes: sub(mem.likes, room).get(id) ?? 0 } : null;
  }
  return (await metasFor(room, [id]))[0] ?? null;
}

// ตุ๊กตาของเครื่องนี้ในหมู่บ้านนี้ (ถ้ามี) ใช้โหลดงานเดิมกลับมาแก้ และพาไปดูตัวเองในหมู่บ้าน
export async function mySculpture(room: string, clientId: string): Promise<string | null> {
  if (!clientId) return null;
  if (!storeConfigured()) return sub(mem.owner, room).get(clientId) ?? null;
  return (await cmd<string | null>("HGET", K.owner(room), clientId)) ?? null;
}

// ถูกใจได้หนึ่งครั้งต่อเครื่องต่อตัว ถูกใจตัวเองไม่ได้ อัปเดตตารางอันดับทันที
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
  const meta = parse(await cmd<string | null>("HGET", K.meta(room), id));
  if (!meta) return { ok: false, likes: 0, reason: "missing" };
  if (meta.own === clientId) {
    return { ok: false, likes: Number((await cmd<string | null>("HGET", K.likes(room), id)) ?? 0), reason: "own" };
  }
  const added = await cmd<number>("SADD", K.voters(room, id), clientId);
  if (Number(added) === 1) {
    const n = Number(await cmd<number>("HINCRBY", K.likes(room), id, 1));
    // ตั้งคะแนนเท่ายอดจริงเสมอ (ไม่ใช่บวกเพิ่ม) ตารางอันดับจะไม่เพี้ยนแม้คำสั่งก่อนหน้าเคยล้ม
    const sc = rankScore(n, meta.createdAt);
    await pipeline([
      ["ZADD", K.rank(room), sc, id],
      ["ZADD", K.rankAll(), sc, `${room}|${id}`],
    ]);
    return { ok: true, likes: n };
  }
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
  const m = parse(await cmd<string | null>("HGET", K.meta(room), id));
  if (!m) return false;
  await txn([
    ["HDEL", K.meta(room), id],
    ["HDEL", K.owner(room), m.own],
    ["DEL", K.work(room, id)],
    ["DEL", K.thumb(room, id)],
    ["HDEL", K.likes(room), id],
    ["DEL", K.voters(room, id)],
    ["ZREM", K.order(room), id],
    ["ZREM", K.rank(room), id],
    ["ZREM", K.rankAll(), `${room}|${id}`],
  ]);
  return true;
}

// ล้างทั้งหมู่บ้าน ใช้ตอนแอดมินล้างห้อง
export async function clearVillage(room: string): Promise<number> {
  const all = await listSculptures(room);
  for (const s of all) await removeSculpture(room, s.id);
  return all.length;
}
