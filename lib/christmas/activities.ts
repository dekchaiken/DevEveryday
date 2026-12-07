// ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และหน้าเว็บ (ไม่มีการเชื่อมต่อฐานข้อมูล)
// กิจกรรมในลานที่แอดมินเปิด/ปิดและปรับได้จากหน้า /admin/christmas
export type ActivityConfig = {
  crowd: boolean; // ผู้คนเดินเล่นในลาน
  crowdMax: number; // จำนวนคนสูงสุดในลาน (มือถือใช้ครึ่งหนึ่ง)
  greet: boolean; // แตะคนแล้วหันมาทักด้วยชื่อ
  giftHunt: boolean; // ล่าของขวัญประจำวัน
  huntCount: number; // จำนวนกล่องต่อวัน
  snowball: boolean; // เกมปาก้อนหิมะ
  snowTargets: boolean; // เป้ากวางเรนเดียร์ลอยรอบลาน
  snowThrowBack: boolean; // คนที่โดนปามีโอกาสปาคืน
  tutorial: boolean; // สอนวิธีเล่นครั้งแรก
  ornamentQuota: number; // ลูกบอลต่อคนต่อห้อง
  cardQuota: number; // การ์ดต่อคนต่อห้อง
  santa: boolean; // บ้านซานต้าและโรงงานห่อของขวัญ
  giftQuota: number; // ของขวัญที่ห่อแล้ววางใต้ต้นได้ต่อคนต่อห้อง
  rink: boolean; // เข้าไปไถลเล่นในลานสเก็ต
  observatory: boolean; // หอดูดาวบนเนิน (นับถอยหลังและพลุพร้อมกันทุกจังหวัด)
  ferris: boolean; // ชิงช้าสวรรค์ (ขึ้นไปนั่งชมวิวทั้งลาน)
  carousel: boolean; // ม้าหมุน (นั่งกวางเรนเดียร์คว้าห่วงทองแลกเหรียญ)
  market: boolean; // ตลาดคริสต์มาส (ร้านแลกสิทธิ์แขวนด้วยเหรียญเทศกาล)
  fireworksAt: number; // เวลาเริ่มพลุพร้อมกัน (ms ตามเวลาสากล)
  fireworksMinutes: number; // พลุยิงนานกี่นาที
};

// เที่ยงคืนวันคริสต์มาส ตามเวลาไทย (คืนวันที่ 24 ต่อ 25)
export const XMAS_SHOW_AT = Date.UTC(2026, 11, 24, 17, 0, 0);

export const DEFAULT_ACTIVITIES: ActivityConfig = {
  crowd: true,
  crowdMax: 40,
  greet: true,
  giftHunt: true,
  huntCount: 5,
  snowball: true,
  snowTargets: true,
  snowThrowBack: true,
  tutorial: true,
  ornamentQuota: 3,
  cardQuota: 3,
  santa: true,
  giftQuota: 2,
  rink: true,
  observatory: true,
  ferris: true,
  carousel: true,
  market: true,
  fireworksAt: Date.UTC(2026, 11, 24, 17, 0, 0),
  fireworksMinutes: 5,
};

