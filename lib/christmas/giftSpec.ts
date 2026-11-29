// ของขวัญที่ห่อในโรงงานซานต้าแล้ววางใต้ต้น: ตัวเลือกที่ใช้ร่วมกันทั้งหน้าเว็บและเซิร์ฟเวอร์
export const GIFT_BOXES = ["cube", "tall", "flat", "round"] as const;
export type GiftBox = (typeof GIFT_BOXES)[number];
export const GIFT_BOWS = ["classic", "star", "pom"] as const;
export type GiftBow = (typeof GIFT_BOWS)[number];

// กระดาษห่อ: สีพื้น สีลาย และชนิดลาย (วาดเป็นภาพในหน้าเว็บ)
export const GIFT_PAPERS = [
  { name: "แดงลายทาง", base: "#b3162f", ink: "#f6efe2", pattern: "stripes" },
  { name: "เขียวจุด", base: "#1b6b42", ink: "#f2d27a", pattern: "dots" },
  { name: "น้ำเงินดาว", base: "#1f3d73", ink: "#f5d77a", pattern: "stars" },
  { name: "เกล็ดหิมะ", base: "#7fb2d9", ink: "#ffffff", pattern: "flakes" },
  { name: "ตาราง", base: "#8b1d2c", ink: "#2a5a3c", pattern: "plaid" },
  { name: "ลูกกวาด", base: "#f7f1e6", ink: "#d1283b", pattern: "candy" },
  { name: "ทองฟอยล์", base: "#c9962f", ink: "#f8e2a0", pattern: "foil" },
  { name: "คราฟต์", base: "#b98a5a", ink: "#6b4528", pattern: "kraft" },
] as const;
export const GIFT_RIBBONS = ["#f2c25a", "#d1283b", "#f6efe2", "#1b6b42", "#c0c7d6", "#8b5cf6"] as const;

export type GiftSpec = { box: GiftBox; paper: number; ribbon: number; bow: GiftBow; name: string; to: string; msg: string };
export type GiftRecord = GiftSpec & { id: string; room: string; createdAt: number };

export const GIFT_SHOWN = 48; // จำนวนกล่องที่แสดงใต้ต้น (ใหม่สุด)
