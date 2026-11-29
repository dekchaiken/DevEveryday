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
};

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
};

