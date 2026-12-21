// เก็บสถานะต้นคริสต์มาสแยกตามห้อง ใช้ฐานข้อมูลกลาง (Supabase หรือ Upstash ดู lib/redis.ts) ถ้าตั้งค่าไว้
// ถ้ายังไม่ได้ตั้งค่า จะใช้หน่วยความจำของเซิร์ฟเวอร์ (ใช้ได้เฉพาะตอนพัฒนาในเครื่อง)
import { cmd, pipeline, storeConfigured } from "@/lib/redis";
import { MAX_TREES, TREE_CAPACITY, treesOf, type ChristmasState, type Ornament, type ShowEvent } from "@/lib/christmas/types";
import { ROOM_CAPACITY, ROOMS } from "@/lib/christmas/rooms";
import { listGiants, listHeldSpots } from "@/lib/christmas/orders";

// ตุ๊กตายักษ์ที่ส่งให้หน้าเว็บ: ตัด orderId ออก (เป็นข้อมูลภายในของการชำระเงิน)
async function publicGiants(room: string) {
  return (await listGiants(room)).map(({ orderId: _orderId, ...g }) => g);
}

// ความจุของต้นหนึ่งต้น
const MAX_ORNAMENTS = TREE_CAPACITY;
// พอต้นหนึ่งเต็ม จะปลูกต้นใหม่ข้าง ๆ แล้วแขวนต่อ ไม่ได้ตันที่ 999
// รายการลูกบอลเก็บยาวต่อเนื่องไปเรื่อย ๆ (ใหม่สุดอยู่หัวรายการ) แล้วคำนวณเอาว่า
//   ต้นที่เต็มแล้ว = ยอดรวม ÷ 999 (ปัดลง) · ลูกบนต้นที่กำลังแขวน = ยอดรวม เศษ 999
// จึงไม่ต้องย้ายข้อมูลไปไหน และไม่มีคำอวยพรของใครหายไป
const HARD_CAP = MAX_ORNAMENTS * MAX_TREES;

const SHOW_MEMORY_MS = 10 * 60 * 1000; // เก็บเหตุการณ์ที่จบแล้วไว้สักพักก่อนลบ
const GAP_MS = 1500; // เว้นช่วงระหว่างพลุ/ข้อความ
// เวลานำหน้าก่อนเริ่มเล่น ต้องมากกว่าความล่าช้าของการโพลสถานะ (ประมาณ 3–4 วินาที)
const LEAD_MS = 5000;
const ONLINE_MS = 75 * 1000; // ถือว่าออนไลน์ถ้าส่ง heartbeat ภายในช่วงนี้ (หน้าเว็บส่งทุก 30 วินาที ช่วงไม่ได้แตะจอส่งทุก 60 วินาที)

// แคชในหน่วยความจำของเซิร์ฟเวอร์ (ต่ออินสแตนซ์) ลดจำนวนคำสั่งที่ยิงไปฐานข้อมูล
// คำขอที่มาพร้อมกันใช้ผลลัพธ์เดียวกัน ข้อมูลที่เปลี่ยนไม่บ่อย (บ้าน Exclusive จุดที่จองไว้) เก็บไว้นานกว่า
const memoStore = new Map<string, { at: number; p: Promise<unknown> }>();
function memo<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = memoStore.get(key);
  if (hit && now - hit.at < ttlMs) return hit.p as Promise<T>;
  const p = fn();
  memoStore.set(key, { at: now, p });
  p.catch(() => memoStore.delete(key));
  if (memoStore.size > 500) for (const [k, v] of memoStore) if (now - v.at > 60000) memoStore.delete(k);
  return p;
}

export const persistent = () => storeConfigured();

// ---------- หน่วยความจำสำรอง แยกตามห้อง ----------
type MemRoom = {
  ornaments: Ornament[];
  events: ShowEvent[];
  version: number;
  cut: number;
  online: Map<string, number>;
};
const mem = new Map<string, MemRoom>();
const hits = new Map<string, number[]>();
function memRoom(room: string): MemRoom {
  let r = mem.get(room);
  if (!r) {
    r = { ornaments: [], events: [], version: 0, cut: 0, online: new Map() };
    mem.set(room, r);
  }
  return r;
}

const K = {
  orn: (r: string) => `xmas:${r}:ornaments`, // LIST ของ JSON ใหม่สุดอยู่หัว
  evt: (r: string) => `xmas:${r}:events`, // ZSET score = endAt
  ver: (r: string) => `xmas:${r}:version`,
  cut: (r: string) => `xmas:${r}:cut`, // เพิ่มเมื่อมีการลบลูกบอล (หน้าเว็บต้องโหลดรายการใหม่ทั้งหมด)
  onl: (r: string) => `xmas:${r}:online`, // ZSET score = เวลา heartbeat ล่าสุด
};

// ---------- อ่านสถานะของห้อง ----------
// have/cut = จำนวนลูกบอลที่หน้าเว็บมีอยู่แล้ว และรอบการลบล่าสุดที่หน้าเว็บรู้
// ถ้าไม่มีการลบตั้งแต่นั้น ส่งเฉพาะลูกที่เพิ่มใหม่ (ปกติ 0–2 ลูก) แทนทั้งต้น 999 ลูก ประหยัดแบนด์วิดท์มาก
// fresh = ผู้ใช้เพิ่งชำระเงิน อยากเห็นของตัวเองขึ้นลานเลย: ข้ามแคชในเครื่องเซิร์ฟเวอร์ (เรียกแค่ไม่กี่ครั้งหลังจ่าย)
export async function readState(room: string, now: number, have?: number, knownCut?: number, fresh = false): Promise<ChristmasState> {
  if (!persistent()) {
    const m = memRoom(room);
    const { rounds, hung } = treesOf(m.ornaments.length);
    const delta = have !== undefined && knownCut === m.cut && have <= hung;
    return {
      version: m.version,
      cut: m.cut,
      total: hung,
      rounds,
      grand: m.ornaments.length,
      ...(delta ? { added: m.ornaments.slice(0, hung - have!), ornaments: [] } : { ornaments: m.ornaments.slice(0, hung) }),
      events: m.events.filter((e) => e.startAt + e.duration > now),
      giants: await publicGiants(room),
      holds: await listHeldSpots(room, now),
      persistent: false,
    };
  }
  const [[ver, cutRaw, len, evtRaw], giants, holds] = await Promise.all([
    memo(`st:${room}`, fresh ? 0 : 1500, () =>
      pipeline<string | number | string[] | null>([
        ["GET", K.ver(room)],
        ["GET", K.cut(room)],
        ["LLEN", K.orn(room)],
        ["ZRANGEBYSCORE", K.evt(room), now, "+inf"],
      ]),
    ),
    memo(`gi:${room}`, fresh ? 0 : 10000, () => publicGiants(room)),
    memo(`ho:${room}`, fresh ? 0 : 8000, () => listHeldSpots(room, now)),
  ]);
  const cut = Number(cutRaw ?? 0);
  const grand = Number(len ?? 0);
  // ส่งเฉพาะลูกบนต้นที่กำลังแขวน ต้นที่เต็มแล้วไม่ต้องส่งรายตัว (ฉากวาดเป็นต้นเต็มอยู่แล้ว)
  const { rounds, hung: total } = treesOf(grand);
  const delta = have !== undefined && knownCut === cut && have <= total;
  // เผื่อ 5 ลูกเผื่อมีคนแขวนเพิ่มระหว่างอ่าน หน้าเว็บตัดลูกซ้ำด้วย id
  const want = delta ? total - have! : total;
  const ornRaw = want > 0 ? ((await cmd<string[]>("LRANGE", K.orn(room), 0, Math.min(total, want + (delta ? 5 : 0)) - 1)) ?? []) : [];
  const list = ornRaw.map((s) => JSON.parse(s) as Ornament);
  return {
    version: Number(ver ?? 0),
    cut,
    total,
    rounds,
    grand,
    ...(delta ? { added: list, ornaments: [] } : { ornaments: list }),
    events: ((evtRaw as string[] | null) ?? []).map((s) => JSON.parse(s) as ShowEvent),
    giants,
    holds,
    persistent: true,
  };
}

// ---------- เพิ่มลูกบอล ----------
// แขวนลูกบอลหนึ่งลูก คืน false ถ้าต้นเต็มแล้ว (ครบ TREE_CAPACITY)
// ใส่ก่อนแล้วตรวจความยาว ถ้าเกินให้เอาลูกที่เพิ่งใส่ออก ลูกเก่าไม่ถูกลบแม้มีคนแขวนพร้อมกัน
export async function addOrnament(room: string, o: Ornament): Promise<boolean> {
  if (!persistent()) {
    const m = memRoom(room);
    if (m.ornaments.length >= HARD_CAP) return false;
    m.ornaments.unshift(o);
    m.version++;
    if (m.ornaments.length % MAX_ORNAMENTS === 0) {
      m.cut++; // ต้นเต็มพอดี: ให้ทุกเครื่องโหลดรายการใหม่ จะได้เริ่มนับต้นถัดไปตรงกัน
      if (m.ornaments.length === MAX_ORNAMENTS) await recordChampion(room, o.createdAt);
    }
    return true;
  }
  const json = JSON.stringify(o);
  const len = Number(await cmd<number>("LPUSH", K.orn(room), json));
  if (len > HARD_CAP) {
    await cmd("LREM", K.orn(room), 1, json);
    return false;
  }
  await cmd("INCR", K.ver(room));
  if (len % MAX_ORNAMENTS === 0) {
    // ต้นเต็มพอดี: ขึ้นรอบใหม่ บวก cut เพื่อให้ทุกเครื่องโหลดรายการใหม่พร้อมกัน
    await cmd("INCR", K.cut(room));
    // ลูกที่ 999 ของต้นแรกเท่านั้นที่นับเป็นเวลาเข้าเส้นชัย (ใช้จัดอันดับแชมป์)
    if (len === MAX_ORNAMENTS) await recordChampion(room, o.createdAt);
  }
  return true;
}

// ---------- การแข่งขันระหว่างจังหวัด: ใครแขวนครบ 999 ก่อน ----------
// เก็บเวลาที่ครบครั้งแรกของแต่ละห้อง (ZADD NX ไม่เขียนทับ) เรียงจากเร็วไปช้า = อันดับแชมป์
const memChampions = new Map<string, number>();
const CHAMP_KEY = "xmas:race:champions";
export async function recordChampion(room: string, at: number) {
  if (!persistent()) {
    if (!memChampions.has(room)) memChampions.set(room, at);
    return;
  }
  await cmd("ZADD", CHAMP_KEY, "NX", at, room);
}
export async function champions(): Promise<{ room: string; at: number }[]> {
  if (!persistent()) return [...memChampions].map(([room, at]) => ({ room, at })).sort((a, b) => a.at - b.at);
  const raw = (await cmd<string[]>("ZRANGE", CHAMP_KEY, 0, -1, "WITHSCORES")) ?? [];
  const out: { room: string; at: number }[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) out.push({ room: raw[i], at: Number(raw[i + 1]) });
  return out;
}

// ---------- จัดคิวเหตุการณ์ของห้อง ----------
// เวลาเริ่มจริงคำนวณที่เซิร์ฟเวอร์ ต่อจากเหตุการณ์สุดท้ายในห้องนั้น
export async function enqueueEvent(room: string, ev: Omit<ShowEvent, "startAt" | "id">, now: number): Promise<ShowEvent> {
  let lastEnd = now;
  if (!persistent()) {
    const m = memRoom(room);
    for (const e of m.events) lastEnd = Math.max(lastEnd, e.startAt + e.duration);
  } else {
    const last = await cmd<string[]>("ZRANGE", K.evt(room), -1, -1, "WITHSCORES");
    if (last && last.length >= 2) lastEnd = Math.max(lastEnd, Number(last[1]));
  }
  const startAt = Math.max(lastEnd + GAP_MS, now + LEAD_MS);
  const full: ShowEvent = { ...ev, id: crypto.randomUUID(), startAt };
  const endAt = startAt + ev.duration;

  if (!persistent()) {
    const m = memRoom(room);
    m.events = m.events.filter((e) => e.startAt + e.duration > now - SHOW_MEMORY_MS);
    m.events.push(full);
    m.version++;
  } else {
    await cmd("ZADD", K.evt(room), endAt, JSON.stringify(full));
    await cmd("ZREMRANGEBYSCORE", K.evt(room), "-inf", now - SHOW_MEMORY_MS);
    await cmd("INCR", K.ver(room));
  }
  return full;
}

// ---------- ออนไลน์ในห้อง (heartbeat) ----------
// คืนค่า full = true ถ้าห้องเต็มและคนนี้ยังไม่ได้อยู่ในห้อง
export async function heartbeat(room: string, clientId: string, now: number): Promise<{ count: number; full: boolean }> {
  if (!persistent()) {
    const m = memRoom(room);
    for (const [id, t] of m.online) if (now - t > ONLINE_MS) m.online.delete(id);
    const known = m.online.has(clientId);
    if (!known && m.online.size >= ROOM_CAPACITY) return { count: m.online.size, full: true };
    m.online.set(clientId, now);
    return { count: m.online.size, full: false };
  }
  // ล้างคนที่หลุด + ถามว่าเคยอยู่ไหม + นับคน ในการเรียกครั้งเดียว (เดิม 4 รอบ)
  const [, known, cardRaw] = await pipeline<string | number | null>([
    ["ZREMRANGEBYSCORE", K.onl(room), "-inf", now - ONLINE_MS],
    ["ZSCORE", K.onl(room), clientId],
    ["ZCARD", K.onl(room)],
  ]);
  const card = Number(cardRaw ?? 0);
  if (known === null && card >= ROOM_CAPACITY) return { count: card, full: true };
  await cmd("ZADD", K.onl(room), now, clientId);
  return { count: known === null ? card + 1 : card, full: false };
}

// จำนวนคนออนไลน์ของทุกห้อง (ใช้แสดงบนหน้าเลือกห้อง)
export async function roomCounts(now: number): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!persistent()) {
    for (const r of ROOMS) {
      const m = memRoom(r.id);
      for (const [id, t] of m.online) if (now - t > ONLINE_MS) m.online.delete(id);
      out[r.id] = m.online.size;
    }
    return out;
  }
  // ทุกห้องในการเรียกฐานข้อมูลครั้งเดียว (77 จังหวัด ถ้าเรียกทีละห้องจะช้ามาก)
  const cmds: (string | number)[][] = [];
  for (const r of ROOMS) {
    cmds.push(["ZREMRANGEBYSCORE", K.onl(r.id), "-inf", now - ONLINE_MS]);
    cmds.push(["ZCARD", K.onl(r.id)]);
  }
  const res = await pipeline<number>(cmds);
  ROOMS.forEach((r, i) => (out[r.id] = Number(res[i * 2 + 1]) || 0));
  return out;
}

// จำนวนลูกบอลและบ้านหิมะของทุกห้อง (หน้าแอดมิน) อ่านในการเรียกฐานข้อมูลครั้งเดียว
export async function roomTotals(): Promise<Record<string, { ornaments: number; giants: number }>> {
  const out: Record<string, { ornaments: number; giants: number }> = {};
  if (!persistent()) {
    for (const r of ROOMS) out[r.id] = { ornaments: memRoom(r.id).ornaments.length, giants: (await publicGiants(r.id)).length };
    return out;
  }
  const cmds: (string | number)[][] = [];
  for (const r of ROOMS) {
    cmds.push(["LLEN", K.orn(r.id)]);
    cmds.push(["HLEN", `xmas:${r.id}:giants`]);
  }
  const res = await pipeline<number>(cmds);
  // ส่งยอดรวมทุกต้น ไม่ตัดที่ 999 เพราะกระดานต้องรู้ว่าจังหวัดนั้นเต็มไปแล้วกี่ต้น
  ROOMS.forEach((r, i) => (out[r.id] = { ornaments: Number(res[i * 2]) || 0, giants: Number(res[i * 2 + 1]) || 0 }));
  return out;
}

// ---------- จำกัดความถี่ต่อ IP (นับเป็นนาที) ----------
export async function rateOk(ip: string, action: string, limit: number, now: number): Promise<boolean> {
  const bucket = Math.floor(now / 60000);
  if (!persistent()) {
    const key = `${action}:${ip}`;
    const recent = (hits.get(key) ?? []).filter((t) => now - t < 60000);
    if (recent.length >= limit) return false;
    recent.push(now);
    hits.set(key, recent);
    return true;
  }
  const key = `rl:xmas:${action}:${ip}:${bucket}`;
  // นับและตั้งอายุในการเรียกฐานข้อมูลครั้งเดียว
  const [n] = await pipeline<number>([
    ["INCR", key],
    ["EXPIRE", key, 70],
  ]);
  return Number(n) <= limit;
}

// เพดานรายวันต่อเครือข่าย (IP) กันสคริปต์ที่สุ่มรหัสเครื่องใหม่เพื่อหลบโควตาต่อคน
// ตั้งไว้สูงพอสำหรับเครือข่ายมือถือที่หลายคนใช้ IP เดียวกัน
const dayHits = new Map<string, number>();
export async function dailyOk(ip: string, action: string, limit: number, now: number): Promise<boolean> {
  const day = new Date(now + 7 * 3600_000).toISOString().slice(0, 10); // วันตามเวลาไทย
  const key = `rl:xmas:day:${action}:${ip}:${day}`;
  if (!persistent()) {
    const n = (dayHits.get(key) ?? 0) + 1;
    dayHits.set(key, n);
    return n <= limit;
  }
  const [n] = await pipeline<number>([
    ["INCR", key],
    ["EXPIRE", key, 26 * 3600],
  ]);
  return Number(n) <= limit;
}

// ---------- ผู้ดูแล: อ่านและลบข้อมูลของห้อง ----------
export async function adminOrnaments(room: string): Promise<Ornament[]> {
  if (!persistent()) return [...memRoom(room).ornaments];
  const raw = (await cmd<string[]>("LRANGE", K.orn(room), 0, MAX_ORNAMENTS - 1)) ?? [];
  return raw.map((r) => JSON.parse(r) as Ornament);
}

export async function adminEvents(room: string): Promise<ShowEvent[]> {
  if (!persistent()) return [...memRoom(room).events];
  const raw = (await cmd<string[]>("ZRANGE", K.evt(room), 0, -1)) ?? [];
  return raw.map((r) => JSON.parse(r) as ShowEvent);
}

export async function removeOrnament(room: string, id: string): Promise<boolean> {
  if (!persistent()) {
    const m = memRoom(room);
    const before = m.ornaments.length;
    m.ornaments = m.ornaments.filter((o) => o.id !== id);
    if (m.ornaments.length === before) return false;
    m.version++;
    m.cut++;
    return true;
  }
  const raw = (await cmd<string[]>("LRANGE", K.orn(room), 0, MAX_ORNAMENTS - 1)) ?? [];
  const keep = raw.filter((r) => (JSON.parse(r) as Ornament).id !== id);
  if (keep.length === raw.length) return false;
  await cmd("DEL", K.orn(room));
  if (keep.length) await cmd("RPUSH", K.orn(room), ...keep);
  await cmd("INCR", K.ver(room));
  await cmd("INCR", K.cut(room));
  return true;
}

export async function removeEvent(room: string, id: string): Promise<boolean> {
  if (!persistent()) {
    const m = memRoom(room);
    const before = m.events.length;
    m.events = m.events.filter((e) => e.id !== id);
    if (m.events.length === before) return false;
    m.version++;
    return true;
  }
  const raw = (await cmd<string[]>("ZRANGE", K.evt(room), 0, -1)) ?? [];
  const hit = raw.find((r) => (JSON.parse(r) as ShowEvent).id === id);
  if (!hit) return false;
  await cmd("ZREM", K.evt(room), hit);
  await cmd("INCR", K.ver(room));
  return true;
}

// ล้างลูกบอลและคิวเหตุการณ์ของห้อง (ตุ๊กตาหิมะจัดการแยกในไฟล์ decor)
export async function clearRoomStore(room: string) {
  if (!persistent()) {
    mem.delete(room);
    return;
  }
  await cmd("DEL", K.orn(room), K.evt(room));
  await cmd("INCR", K.ver(room));
  await cmd("INCR", K.cut(room));
}

