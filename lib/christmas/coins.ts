// เหรียญเทศกาล: สกุลเงินกลางของกิจกรรมในลาน ใช้แลกสิทธิ์แขวนลูกบอลเพิ่ม
//
// ทำไมต้องนับที่เซิร์ฟเวอร์: คะแนนเกมเดิมเก็บใน localStorage ล้วน ๆ ใครแก้ก็ได้
// พอเหรียญแลกเป็นสิทธิ์แขวนซึ่งเซิร์ฟเวอร์เป็นคนตัดสิน ของปลอมจะทะลุเข้ามาทันที
// จึงย้ายมานับที่นี่ และคุมสองชั้น: เพดานต่อนาที (กันยิงรัว) กับเพดานต่อวัน (กันสะสมข้ามคืน)
// โกงยังทำได้ แต่ต้องโกงช้าพอ ๆ กับคนเล่นจริง ซึ่งไม่คุ้มจะโกงแล้ว
import { cmd, pipeline, storeConfigured } from "@/lib/redis";

// อัตราแลกจากผลของแต่ละเกม คิดจากเวลาเล่นจริงให้ได้ราว 25 เหรียญต่อนาทีเท่ากันทุกเกม
// (ปาหิมะ ~25 แต้ม/นาที · สเก็ต ~8 ดาว/นาที · ห่วงทอง ~9 ห่วง/นาที · ของขวัญวันละ 5 กล่อง)
export const COIN_RATE = { snow: 1, skate: 3, ring: 3, gift: 10, santa: 4 } as const;
export type CoinSource = keyof typeof COIN_RATE;

export const COIN_PER_MIN = 90; // เพดานต่อนาที (สูงกว่าคนเล่นเก่งพอสมควร เผื่อเก็บของขวัญรวดเดียว)
export const COIN_PER_DAY = 1500; // เพดานต่อวัน (มากกว่าที่ซื้อได้ต่อวันอยู่แล้ว)

const K = {
  bal: (c: string) => `xmas:coins:${c}`,
  min: (c: string, m: number) => `xmas:coinmin:${c}:${m}`,
  day: (c: string, d: string) => `xmas:coinday:${c}:${d}`,
};
const mem = new Map<string, number>();
export const todayKey = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

async function getNum(k: string): Promise<number> {
  if (!storeConfigured()) return mem.get(k) ?? 0;
  return Number((await cmd<string | null>("GET", k)) ?? 0) || 0;
}

export async function coinBalance(clientId: string): Promise<number> {
  if (!clientId) return 0;
  return getNum(K.bal(clientId));
}

// เพิ่มเหรียญเท่าที่เพดานยังเหลือ คืนจำนวนที่ให้จริงกับยอดใหม่
export async function awardCoins(clientId: string, source: CoinSource, units: number): Promise<{ granted: number; coins: number }> {
  const want = Math.max(0, Math.min(500, Math.floor(units))) * COIN_RATE[source];
  if (!clientId || want <= 0) return { granted: 0, coins: await coinBalance(clientId) };
  const minute = Math.floor(Date.now() / 60000);
  const day = todayKey();
  const kMin = K.min(clientId, minute);
  const kDay = K.day(clientId, day);
  const [usedMin, usedDay] = storeConfigured()
    ? ((await pipeline<string | null>([
        ["GET", kMin],
        ["GET", kDay],
      ])) ?? []).map((v) => Number(v ?? 0) || 0)
    : [mem.get(kMin) ?? 0, mem.get(kDay) ?? 0];
  const granted = Math.max(0, Math.min(want, COIN_PER_MIN - usedMin, COIN_PER_DAY - usedDay));
  if (granted <= 0) return { granted: 0, coins: await coinBalance(clientId) };
  if (!storeConfigured()) {
    mem.set(kMin, usedMin + granted);
    mem.set(kDay, usedDay + granted);
    const next = (mem.get(K.bal(clientId)) ?? 0) + granted;
    mem.set(K.bal(clientId), next);
    return { granted, coins: next };
  }
  const res = await pipeline<number>([
    ["INCRBY", kMin, granted],
    ["EXPIRE", kMin, 120],
    ["INCRBY", kDay, granted],
    ["EXPIRE", kDay, 172800],
    ["INCRBY", K.bal(clientId), granted],
  ]);
  return { granted, coins: Number(res[4] ?? 0) || 0 };
}

// หักเหรียญแบบอะตอมิก ถ้าไม่พอจะคืนให้เท่าเดิมและตอบ false
export async function spendCoins(clientId: string, amount: number): Promise<{ ok: boolean; coins: number }> {
  if (!clientId || amount <= 0) return { ok: false, coins: await coinBalance(clientId) };
  if (!storeConfigured()) {
    const cur = mem.get(K.bal(clientId)) ?? 0;
    if (cur < amount) return { ok: false, coins: cur };
    mem.set(K.bal(clientId), cur - amount);
    return { ok: true, coins: cur - amount };
  }
  const left = Number(await cmd<number>("INCRBY", K.bal(clientId), -amount)) || 0;
  if (left < 0) {
    const back = Number(await cmd<number>("INCRBY", K.bal(clientId), amount)) || 0;
    return { ok: false, coins: back };
  }
  return { ok: true, coins: left };
}
