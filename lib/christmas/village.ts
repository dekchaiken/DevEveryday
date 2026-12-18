// หมู่บ้านปั้นหิมะ: โซนแยกจากลานหลัก มีตุ๊กตาที่ปั้นเองเป็นคอลเลกชันของตัวเอง
//
// ตุ๊กตาหนึ่งตัวประกอบด้วย
//   balls  ก้อนหิมะซ้อนกันตามแกนตั้ง เก็บแค่รัศมี ตำแหน่งคำนวณเอาเองจากลำดับ
//   items  ของตกแต่งที่แปะบนผิวก้อน เก็บว่าอยู่ก้อนไหนและตรงไหนบนผิวก้อนนั้น
//
// เก็บแค่รัศมีกับมุม ทำให้ข้อมูลเล็ก ส่งผ่านเครือข่ายเร็ว และไม่มีทางได้สภาพที่เป็นไปไม่ได้
// (เช่นก้อนลอยอยู่กลางอากาศ หรือของตกแต่งหลุดออกนอกตัว)

export const BALL_MIN = 0.18;
export const BALL_MAX = 0.62;
export const BALLS_MIN = 2;
export const BALLS_MAX = 4;
export const ITEMS_MAX = 16;
export const NAME_MAX = 20;
export const VILLAGE_SLOTS = 240; // ที่ยืนในหมู่บ้าน

export type BuildItem = {
  k: string; // ชนิดของตกแต่ง (ดูรายการใน villageProps.ts)
  b: number; // แปะอยู่ก้อนที่เท่าไร (0 = ก้อนล่างสุด)
  th: number; // มุมรอบแกนตั้งของก้อนนั้น (เรเดียน)
  ph: number; // มุมจากยอดก้อนลงมา (0 = ยอดพอดี, PI/2 = เส้นศูนย์สูตร)
  rot: number; // หมุนตัวของเอง (เรเดียน)
  sc: number; // ย่อขยาย
};

export type Build = {
  balls: number[]; // รัศมีของแต่ละก้อน เรียงจากล่างขึ้นบน
  items: BuildItem[];
};

export type VillageDoll = Build & {
  id: string;
  room: string;
  slot: number;
  name: string;
  createdAt: number;
  likes: number;
};

export const EMPTY_BUILD: Build = { balls: [], items: [] };

// ความสูงของจุดศูนย์กลางก้อนที่ i (ก้อนล่างสุดแตะพื้นพอดี ก้อนบนวางซ้อนโดยจมลงเล็กน้อยให้ดูติดกัน)
const SINK = 0.82; // ยิ่งน้อยยิ่งจมลึก
export function ballCenterY(balls: number[], i: number): number {
  let y = balls[0] ?? 0;
  for (let k = 1; k <= i; k++) y += (balls[k - 1] + balls[k]) * SINK;
  return y;
}

export function buildHeight(balls: number[]): number {
  if (!balls.length) return 0;
  const i = balls.length - 1;
  return ballCenterY(balls, i) + balls[i];
}

// ก้อนถัดไปต้องเล็กกว่าก้อนล่างเสมอ ไม่งั้นตุ๊กตาจะดูหัวทิ่ม
export function nextBallMax(balls: number[]): number {
  if (!balls.length) return BALL_MAX;
  return Math.max(BALL_MIN, balls[balls.length - 1] * 0.92);
}

export function canStack(balls: number[]): boolean {
  return balls.length < BALLS_MAX && nextBallMax(balls) > BALL_MIN;
}

const num = (v: unknown, lo: number, hi: number, dflt: number): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
};

// ตรวจข้อมูลที่ส่งมาจากหน้าเว็บก่อนเก็บ ไม่เชื่อค่าใด ๆ ที่มาจากฝั่งลูกค้า
export function parseBuild(input: unknown, isKnownItem: (k: string) => boolean): Build | null {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const rawBalls = Array.isArray(o.balls) ? o.balls : [];
  if (rawBalls.length < BALLS_MIN || rawBalls.length > BALLS_MAX) return null;

  const balls: number[] = [];
  for (const r of rawBalls) {
    const v = num(r, BALL_MIN, BALL_MAX, 0);
    if (!v) return null;
    // ก้อนบนต้องไม่ใหญ่กว่าก้อนล่าง เผื่อค่าปัดเศษไว้เล็กน้อย
    if (balls.length && v > balls[balls.length - 1] + 0.001) return null;
    balls.push(Math.round(v * 1000) / 1000);
  }

  const rawItems = Array.isArray(o.items) ? o.items : [];
  const items: BuildItem[] = [];
  for (const it of rawItems.slice(0, ITEMS_MAX)) {
    const x = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
    const k = typeof x.k === "string" ? x.k : "";
    if (!isKnownItem(k)) continue;
    const b = Math.round(num(x.b, 0, balls.length - 1, 0));
    items.push({
      k,
      b,
      th: Math.round(num(x.th, -Math.PI * 2, Math.PI * 2, 0) * 1000) / 1000,
      ph: Math.round(num(x.ph, 0, Math.PI, 0) * 1000) / 1000,
      rot: Math.round(num(x.rot, -Math.PI * 2, Math.PI * 2, 0) * 1000) / 1000,
      sc: Math.round(num(x.sc, 0.5, 1.8, 1) * 100) / 100,
    });
  }
  return { balls, items };
}
