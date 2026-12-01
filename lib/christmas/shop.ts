// ร้านแลกของที่ตลาดคริสต์มาส: ใช้เหรียญเทศกาลแลกสิทธิ์แขวนลูกบอลเพิ่ม
//
// สมดุลที่ตั้งไว้: 1 สิทธิ์ = 120 เหรียญ ราว 5 นาทีของการเล่น
// ยิ่งแลกทีละมากยิ่งลดราคา (ให้รางวัลคนที่เล่นยาว) แต่มีเพดานวันละ 5 สิทธิ์ต่อห้อง
// เพดานนี้สำคัญ: ถ้าแลกได้ไม่อั้น คนขยันคนเดียวจะแขวนจนเต็มต้น ขัดกับจุดขาย "ทั้งจังหวัดช่วยกัน"
import { cmd, storeConfigured } from "@/lib/redis";
import { todayKey } from "./coins";

export const PACKS = [
  { slots: 1, price: 120, off: 0 },
  { slots: 3, price: 324, off: 10 },
  { slots: 5, price: 480, off: 20 },
] as const;
export const SLOT_PRICE = 120;
export const DAILY_SLOT_CAP = 5; // ซื้อได้วันละกี่สิทธิ์ต่อห้อง

const K = {
  bought: (room: string, c: string) => `xmas:${room}:obought:${c}`,
  today: (room: string, c: string, d: string) => `xmas:${room}:obuy:${c}:${d}`,
};
const mem = new Map<string, number>();
const num = async (k: string) => (storeConfigured() ? Number((await cmd<string | null>("GET", k)) ?? 0) || 0 : (mem.get(k) ?? 0));

// สิทธิ์แขวนที่ซื้อเพิ่มไว้ในห้องนี้ (บวกเข้ากับโควตาฟรี)
export async function boughtSlots(room: string, clientId: string): Promise<number> {
  if (!clientId) return 0;
  return num(K.bought(room, clientId));
}

export async function boughtToday(room: string, clientId: string): Promise<number> {
  if (!clientId) return 0;
  return num(K.today(room, clientId, todayKey()));
}

export async function addSlots(room: string, clientId: string, slots: number) {
  const kb = K.bought(room, clientId);
  const kt = K.today(room, clientId, todayKey());
  if (!storeConfigured()) {
    mem.set(kb, (mem.get(kb) ?? 0) + slots);
    mem.set(kt, (mem.get(kt) ?? 0) + slots);
    return;
  }
  await cmd("INCRBY", kb, slots);
  await cmd("INCRBY", kt, slots);
  await cmd("EXPIRE", kt, 172800);
}
