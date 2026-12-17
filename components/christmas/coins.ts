// เหรียญเทศกาลฝั่งหน้าเว็บ: รวบผลจากเกมแล้วส่งเป็นชุด ไม่ยิงทีละแต้ม
//
// เซิร์ฟเวอร์เป็นคนนับจริงเสมอ (ดู lib/christmas/coins.ts) ที่นี่แค่พักผลไว้ชั่วคราว
// แล้วส่งทุก 4 วินาที หรือทันทีตอนออกจากหน้า เพื่อไม่ให้ยิงคำขอถี่เกินจำเป็น
import { getClientId } from "./clientId";

export type CoinSource = "snow" | "skate" | "ring" | "gift" | "santa";

const pending: Record<CoinSource, number> = { snow: 0, skate: 0, ring: 0, gift: 0, santa: 0 };
let timer: number | null = null;
let balance = 0;
const listeners = new Set<(coins: number) => void>();

function tell(n: number) {
  balance = n;
  for (const f of listeners) f(n);
}

export function onCoins(f: (coins: number) => void) {
  listeners.add(f);
  f(balance);
  return () => listeners.delete(f);
}

export function coinsNow() {
  return balance;
}

export async function refreshCoins() {
  try {
    const res = await fetch(`/api/christmas/coins?clientId=${encodeURIComponent(getClientId())}`, { cache: "no-store" });
    const d = (await res.json()) as { coins?: number };
    if (typeof d.coins === "number") tell(d.coins);
  } catch {
    /* อ่านไม่ได้ก็ใช้ยอดเดิมไปก่อน */
  }
}

async function flushOne(source: CoinSource, units: number) {
  try {
    const res = await fetch("/api/christmas/coins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: getClientId(), source, units }),
      keepalive: true,
    });
    const d = (await res.json()) as { coins?: number };
    if (typeof d.coins === "number") tell(d.coins);
  } catch {
    /* ส่งไม่ได้ก็ปล่อยไป ไม่ต้องรบกวนผู้เล่นกลางเกม */
  }
}

export function flushCoins() {
  if (timer !== null) {
    window.clearTimeout(timer);
    timer = null;
  }
  for (const k of Object.keys(pending) as CoinSource[]) {
    const n = pending[k];
    if (n <= 0) continue;
    pending[k] = 0;
    void flushOne(k, n);
  }
}

// บันทึกผลจากเกมหนึ่งครั้ง (แต้มปาหิมะ ดาวสเก็ต ห่วงทอง หรือกล่องของขวัญ)
export function earnCoins(source: CoinSource, units: number) {
  if (units <= 0) return;
  pending[source] += units;
  if (timer === null) timer = window.setTimeout(flushCoins, 4000);
}
