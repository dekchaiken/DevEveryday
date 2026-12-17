import { SKY_THEMES, type SkyStyle } from "@/lib/christmas/skyStyle";
// ชนิดข้อมูลของต้นคริสต์มาสร่วมกัน ใช้ร่วมกันทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์

import type { Social } from "@/lib/christmas/social";
import type { GiantLook } from "@/lib/christmas/giant";

// สีสำเร็จรูป (ลำดับเดิม 6 สีแรกห้ามย้าย ข้อมูลเก่าอ้างชื่อเหล่านี้) ผู้ใช้กำหนดสีเองได้ผ่าน hex
export const ORNAMENT_COLORS = ["gold", "red", "blue", "pink", "white", "green", "silver", "rose", "champagne", "orange", "wine", "purple", "navy", "teal", "mint", "black"] as const;
export type OrnamentColor = (typeof ORNAMENT_COLORS)[number];

export const ORNAMENT_SHAPES = ["ball", "star", "bell", "gift", "heart", "snowflake", "cane", "drop", "tree", "crystal", "lantern", "comet", "wreath"] as const;
// รูปทรงพิเศษ: ไม่มีให้เลือกตั้งแต่แรก ต้องแลกด้วยเหรียญเทศกาลที่ตลาดคริสต์มาสก่อน
// ปลดล็อกครั้งเดียวใช้ได้ทุกห้องตลอดงาน และคนอื่นเห็นด้วยเพราะเก็บไปกับตัวลูกบอล
export const SPECIAL_SHAPES = ["lantern", "comet", "wreath"] as const;
export const SPECIAL_PRICE: Record<(typeof SPECIAL_SHAPES)[number], number> = { lantern: 200, comet: 260, wreath: 220 };
export const isSpecialShape = (s: string): s is (typeof SPECIAL_SHAPES)[number] => (SPECIAL_SHAPES as readonly string[]).includes(s);
// ผิวลูกบอล: เงาเคลือบแก้ว ด้านแบบกำมะหยี่ และกากเพชรระยิบระยับ
export const ORNAMENT_FINISHES = ["gloss", "matte", "glitter"] as const;
export type OrnamentFinish = (typeof ORNAMENT_FINISHES)[number];
// จำนวนคำอวยพรที่ต้นคริสต์มาสหนึ่งต้นรับได้ (ครบแล้ว = 100% และฉลองทั้งห้อง)
export const TREE_CAPACITY = 999; // หนึ่งต้นจุได้เท่านี้
// ต้นเต็มแล้วไม่ตัน: ห้องจะปลูกต้นใหม่ข้าง ๆ แล้วแขวนต่อ
export const MAX_TREES = 20; // เพดานกันพลาดของทั้งห้อง (เกือบสองหมื่นลูกต่อจังหวัด)

// แยกยอดรวมเป็น "เต็มไปแล้วกี่ต้น" กับ "ต้นที่กำลังแขวนมีกี่ลูก"
export function treesOf(grand: number) {
  const rounds = Math.floor(grand / TREE_CAPACITY);
  return { rounds, hung: grand - rounds * TREE_CAPACITY };
}
// ลูกบอลคำอวยพรต่อคนต่อห้อง (นับที่เซิร์ฟเวอร์)
export const ORNAMENTS_PER_PERSON = 3;
export type OrnamentShape = (typeof ORNAMENT_SHAPES)[number];

// ลูกบอลหรือของตกแต่งหนึ่งชิ้นบนต้น
// เก็บตำแหน่งเป็นค่าสัดส่วน (height 0..1 จากโคนถึงยอด, angle เป็นเรเดียน)
// เพื่อให้ทุกหน้าจอแสดงตำแหน่งเดียวกันโดยไม่ขึ้นกับขนาดจอ
export type Ornament = {
  id: string;
  name: string;
  wish: string;
  color: OrnamentColor;
  hex?: string; // สีที่ผู้ใช้กำหนดเอง (#rrggbb) ถ้ามีจะใช้แทน color
  finish?: OrnamentFinish; // ไม่มี = เงา (ข้อมูลเก่า)
  shape: OrnamentShape;
  height: number;
  angle: number;
  createdAt: number;
  social?: Social; // ลิงก์โซเชียลของผู้แขวน (ไม่บังคับ)
};

// เหตุการณ์ที่เล่นให้ทุกคนเห็นพร้อมกันตามคิว
export const EVENT_KINDS = ["firework", "message"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

// ธีมการแสดงข้อความขอบคุณบนท้องฟ้า เห็นพร้อมกันทุกจอในห้อง
export const MESSAGE_THEMES = SKY_THEMES;
export type MessageTheme = (typeof MESSAGE_THEMES)[number];

export type ShowEvent = {
  id: string;
  kind: EventKind;
  text: string; // ข้อความ (ว่างได้สำหรับพลุ)
  by: string; // ชื่อผู้ส่ง
  color: OrnamentColor;
  theme: MessageTheme; // ธีมการแสดงของข้อความ
  style?: SkyStyle; // รูปแบบเต็ม (ฟอนต์ สี กรอบ การเปิดตัว) ข้อความเก่าไม่มี
  startAt: number; // เวลาเซิร์ฟเวอร์ (ms) ที่ทุกหน้าจอเริ่มเล่นพร้อมกัน
  duration: number; // ms
};

// ตุ๊กตาหิมะยักษ์ของห้อง (ป้ายจากการสนับสนุนที่จ่ายแล้วล่าสุด)
export type GiantSign = { name: string; message: string; amount: number; paidAt: number; spot: number; social?: Social; look?: GiantLook };

export type ChristmasState = {
  version: number;
  cut?: number; // รอบการลบลูกบอล (เปลี่ยน = ต้องโหลดใหม่ทั้งหมด)
  total?: number; // จำนวนลูกบอลบนต้นที่กำลังแขวนอยู่ (0..TREE_CAPACITY)
  rounds?: number; // จำนวนต้นที่แขวนเต็มไปแล้วในห้องนี้
  grand?: number; // ยอดรวมทุกต้นตั้งแต่เริ่ม
  added?: Ornament[]; // มีเมื่อขอแบบเฉพาะส่วนที่เพิ่ม: ลูกใหม่ (ใหม่สุดก่อน) และ ornaments จะว่าง
  ornaments: Ornament[];
  events: ShowEvent[]; // เฉพาะเหตุการณ์ที่ยังไม่จบ
  giants: GiantSign[]; // ตุ๊กตายักษ์ทุกตัวในห้อง
  holds?: number[]; // จุดที่มีคนกำลังจองอยู่ (รอชำระ) ยังไม่ใช่ของที่ซื้อแล้ว
  persistent: boolean; // false = ใช้หน่วยความจำชั่วคราว (ยังไม่ได้ตั้งค่า Redis)
};

// ข้อมูลคำสั่งสนับสนุนที่ส่งให้หน้าเว็บ (ไม่มีข้อมูลภายในของระบบ)
export type OrderPreview = {
  id: string;
  status: "awaiting_payment" | "paid" | "cancelled" | "refunded";
  amount: number;
  mode: "manual" | "gateway" | "paynoi" | "stripe";
  payUrl?: string; // ลิงก์หน้าจ่ายเงินของ Stripe (โหมด stripe)
  payAmount?: string; // ยอดที่ต้องโอนพร้อมสตางค์ (paynoi)
  kind?: string; // giant | decor | message | support
  name?: string;
  createdAt?: number;
  spot?: number; // ตำแหน่งบนลาน (บ้านหิมะ Exclusive)
  slot?: number; // ช่องตุ๊กตา (ตุ๊กตา Exclusive)
  qrPayload: string;
  qrImage: string;
};
