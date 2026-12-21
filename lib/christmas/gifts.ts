// เก็บของขวัญใต้ต้นของแต่ละห้อง (ใหม่สุดอยู่หัว เก็บไว้ 300 กล่อง) และโควตาต่อคน
import { cmd, pipeline, storeConfigured } from "@/lib/redis";
import { clean, hasBlocked } from "@/lib/christmas/validate";
import { GIFT_BOWS, GIFT_BOXES, GIFT_PAPERS, GIFT_RIBBONS, type GiftBow, type GiftBox, type GiftRecord, type GiftSpec } from "@/lib/christmas/giftSpec";
import { blockedMessage, findBlocked } from "@/lib/christmas/validate";

const KEEP = 300;
const key = (room: string) => `xmas:${room}:gifts`;
const qkey = (room: string, client: string) => `xmas:${room}:gquota:${client}`;
const mem = new Map<string, GiftRecord[]>();
const memQ = new Map<string, number>();

export function parseGift(body: Record<string, unknown>, blocked: readonly string[]): { value: GiftSpec } | { error: string; blocked?: string } {
  const box = GIFT_BOXES.includes(body.box as GiftBox) ? (body.box as GiftBox) : null;
  const bow = GIFT_BOWS.includes(body.bow as GiftBow) ? (body.bow as GiftBow) : null;
  const paper = Number(body.paper);
  const ribbon = Number(body.ribbon);
  if (!box || !bow || !Number.isInteger(paper) || paper < 0 || paper >= GIFT_PAPERS.length || !Number.isInteger(ribbon) || ribbon < 0 || ribbon >= GIFT_RIBBONS.length) {
    return { error: "ตัวเลือกของขวัญไม่ถูกต้อง" };
  }
  const name = clean(body.name, 20);
  const to = clean(body.to, 20);
  const msg = clean(body.msg, 60);
  if (!name) return { error: "กรุณาใส่ชื่อผู้ให้บนป้าย" };
  const bad = [name, to, msg].map((s) => (s ? findBlocked(s, blocked) : null)).find((w): w is string => Boolean(w));
  if (bad) return { error: blockedMessage(bad, "ข้อความบนป้ายมีคำที่ไม่เหมาะสม"), blocked: bad };
  return { value: { box, bow, paper, ribbon, name, to, msg } };
}

export async function listGifts(room: string, n: number): Promise<{ gifts: GiftRecord[]; total: number }> {
  if (!storeConfigured()) {
    const l = mem.get(room) ?? [];
    return { gifts: l.slice(0, n), total: l.length };
  }
  const [raw, total] = await pipeline<string[] | number>([
    ["LRANGE", key(room), 0, n - 1],
    ["LLEN", key(room)],
  ]);
  return { gifts: ((raw as string[]) ?? []).map((s) => JSON.parse(s) as GiftRecord), total: Number(total ?? 0) };
}

export async function addGift(g: GiftRecord) {
  if (!storeConfigured()) {
    const l = mem.get(g.room) ?? [];
    l.unshift(g);
    mem.set(g.room, l.slice(0, KEEP));
    return;
  }
  await pipeline([
    ["LPUSH", key(g.room), JSON.stringify(g)],
    ["LTRIM", key(g.room), 0, KEEP - 1],
  ]);
}

export async function removeGift(room: string, id: string): Promise<boolean> {
  if (!storeConfigured()) {
    const l = mem.get(room) ?? [];
    const next = l.filter((g) => g.id !== id);
    mem.set(room, next);
    return next.length !== l.length;
  }
  const raw = (await cmd<string[]>("LRANGE", key(room), 0, KEEP - 1)) ?? [];
  const hit = raw.find((s) => (JSON.parse(s) as GiftRecord).id === id);
  if (!hit) return false;
  await cmd("LREM", key(room), 1, hit);
  return true;
}

export async function reserveGiftSlot(room: string, client: string, limit: number): Promise<boolean> {
  const k = qkey(room, client);
  if (!storeConfigured()) {
    const n = (memQ.get(k) ?? 0) + 1;
    if (n > limit) return false;
    memQ.set(k, n);
    return true;
  }
  const n = await cmd<number>("INCR", k);
  if (Number(n) > limit) {
    await cmd("DECR", k);
    return false;
  }
  return true;
}

export async function giftsLeft(room: string, client: string, limit: number): Promise<number> {
  if (!client) return limit;
  const used = storeConfigured() ? Number((await cmd<string | null>("GET", qkey(room, client))) ?? 0) : (memQ.get(qkey(room, client)) ?? 0);
  return Math.max(0, limit - used);
}
