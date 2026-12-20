// ห้องแชทรอบกองไฟ แยกตามจังหวัด เก็บเฉพาะข้อความล่าสุด (คุยเล่น ไม่ใช่ประวัติถาวร)
// ฐานข้อมูลกลาง: LIST ใหม่สุดอยู่หัว ตัดให้เหลือ KEEP ข้อความ หมดอายุเองถ้าไม่มีใครคุย 3 วัน
// ไม่มีฐานข้อมูล (พัฒนาในเครื่อง): เก็บในหน่วยความจำ
import { cmd, pipeline, storeConfigured } from "@/lib/redis";

export type ChatMsg = { id: string; name: string; text: string; at: number; cid: string };
export const CHAT_KEEP = 60;
export const CHAT_MAX_LEN = 140;
const TTL_S = 3 * 24 * 3600;
const key = (room: string) => `xmas:${room}:campfire`;
const mem = new Map<string, ChatMsg[]>();

export async function listChat(room: string): Promise<ChatMsg[]> {
  if (!storeConfigured()) return [...(mem.get(room) ?? [])];
  const raw = (await cmd<string[]>("LRANGE", key(room), 0, CHAT_KEEP - 1)) ?? [];
  const out: ChatMsg[] = [];
  for (const r of raw) {
    try {
      out.push(JSON.parse(r) as ChatMsg);
    } catch {
      /* ข้ามรายการเสีย */
    }
  }
  return out;
}

export async function addChat(room: string, m: ChatMsg): Promise<void> {
  if (!storeConfigured()) {
    const list = mem.get(room) ?? [];
    list.unshift(m);
    mem.set(room, list.slice(0, CHAT_KEEP));
    return;
  }
  await pipeline([
    ["LPUSH", key(room), JSON.stringify(m)],
    ["LTRIM", key(room), 0, CHAT_KEEP - 1],
    ["EXPIRE", key(room), TTL_S],
  ]);
}

// ข้อความที่ส่งให้หน้าเว็บ: ไม่ส่งรหัสเครื่องของคนอื่น บอกแค่ว่าข้อความไหนเป็นของเรา
export const publicChat = (list: ChatMsg[], cid: string) => list.map(({ cid: c, ...m }) => ({ ...m, mine: !!cid && c === cid }));
