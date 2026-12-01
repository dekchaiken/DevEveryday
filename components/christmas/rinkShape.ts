// รูปทรงของลานสเก็ต: ใช้ร่วมกันระหว่างตัวฉาก (plazaFeatures) กับการเคลื่อนที่ของนักสเก็ต (skateRink)
//
// เดิมลานเป็นจานแบนรัศมี 5 ไถลได้จริงแค่ 4.55 ซึ่งแคบมาก รอบนี้ขยายเกือบสองเท่า
// และทำผิวน้ำแข็งให้มีความสูงไม่เท่ากัน: ขอบลานยกเป็นชามตื้น ๆ กับเนินเตี้ยสองลูกกลางลาน
// ไถลขึ้นเนินแล้วช้าลง ลงเนินแล้วเร่งเอง ไถลขึ้นขอบชามแล้วไหลกลับลงมาเองเหมือนลานสเก็ตบอร์ด
//
// ทั้งรูปทรงและความชันคิดจากฟังก์ชันเดียวกัน ภาพกับการเคลื่อนที่จึงตรงกันเสมอ

export const RINK_R = 9.6; // รัศมีขอบลาน (รั้วไม้)
export const ICE_R = 9.0; // รัศมีที่นักสเก็ตไถลได้ถึง
export const RINK_CLEAR = 10.2; // รัศมีที่กันไม่ให้คนในลานหรือของตกแต่งเข้ามาทับ

const BANK_FROM = 0.58; // เริ่มยกขอบที่กี่ส่วนของรัศมี
const BANK_H = 1.25; // ความสูงขอบชามที่ริมสุด

// เนินเตี้ยกลางลาน: [x, z, ความสูง, รัศมี]
const HUMPS: [number, number, number, number][] = [
  [-3.2, -2.4, 0.8, 3.4],
  [3.6, 2.8, 0.62, 3.0],
  [2.0, -4.6, 0.42, 2.4],
];

// ความสูงผิวน้ำแข็ง ณ จุดหนึ่ง (พิกัดเทียบจุดกลางลาน)
export function iceY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const u = Math.max(0, Math.min(1, (r / ICE_R - BANK_FROM) / (1 - BANK_FROM)));
  let h = BANK_H * u * u;
  for (const [hx, hz, hh, hr] of HUMPS) {
    const d = Math.hypot(x - hx, z - hz) / hr;
    if (d >= 1) continue;
    const k = Math.cos((d * Math.PI) / 2);
    h += hh * k * k;
  }
  return h;
}

// ความชันของผิว (คิดจากผลต่างรอบจุด) ใช้ดึงนักสเก็ตลงเนิน
export function iceSlope(x: number, z: number, out: { x: number; y: number }) {
  const e = 0.3;
  out.x = (iceY(x + e, z) - iceY(x - e, z)) / (2 * e);
  out.y = (iceY(x, z + e) - iceY(x, z - e)) / (2 * e);
  return out;
}
