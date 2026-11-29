// โควตาลูกบอลคำอวยพร: คนละ N ลูกต่อห้อง (แอดมินตั้งได้ ค่าเริ่มต้น 3) (นับตามรหัสเครื่อง) นับแบบอะตอมิกด้วย INCR กันกดพร้อมกันเกินโควตา
// รีเฟรชหน้าก็ไม่ได้สิทธิ์ใหม่ เพราะนับที่เซิร์ฟเวอร์
import { cmd, storeConfigured } from "@/lib/redis";
import { ORNAMENTS_PER_PERSON } from "./types";

export { ORNAMENTS_PER_PERSON };
const mem = new Map<string, number>();
const key = (room: string, clientId: string) => `xmas:${room}:oquota:${clientId}`;

export async function reserveOrnamentSlot(room: string, clientId: string, limit = ORNAMENTS_PER_PERSON): Promise<boolean> {
  const k = key(room, clientId);
  if (!storeConfigured()) {
    const n = (mem.get(k) ?? 0) + 1;
    if (n > limit) return false;
    mem.set(k, n);
    return true;
  }
  const n = await cmd<number>("INCR", k);
  if (Number(n) > limit) {
    await cmd("DECR", k);
    return false;
  }
  return true;
}

export async function releaseOrnamentSlot(room: string, clientId: string) {
  const k = key(room, clientId);
  if (!storeConfigured()) {
    mem.set(k, Math.max(0, (mem.get(k) ?? 0) - 1));
    return;
  }
  await cmd("DECR", k);
}

export async function ornamentsLeft(room: string, clientId: string, limit = ORNAMENTS_PER_PERSON): Promise<number> {
  if (!clientId) return limit;
  const k = key(room, clientId);
  const used = storeConfigured() ? Number((await cmd<string | null>("GET", k)) ?? 0) : (mem.get(k) ?? 0);
  return Math.max(0, limit - used);
}
