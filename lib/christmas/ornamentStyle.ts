// ชื่อและค่าสีของลูกบอลคำอวยพร ใช้ร่วมกันทั้งฉาก 3 มิติ ตัวอย่าง SVG การ์ดแชร์ และฝั่งเซิร์ฟเวอร์
import type { OrnamentColor, OrnamentFinish, OrnamentShape } from "./types";

export const COLOR_INFO: Record<OrnamentColor, { label: string; hex: string }> = {
  gold: { label: "ทอง", hex: "#f5c542" },
  red: { label: "แดง", hex: "#dc2643" },
  blue: { label: "น้ำเงิน", hex: "#3b82f6" },
  pink: { label: "ชมพู", hex: "#f472b6" },
  white: { label: "ขาวหิมะ", hex: "#f4f6f8" },
  green: { label: "เขียว", hex: "#22c55e" },
  silver: { label: "เงิน", hex: "#c3cad3" },
  rose: { label: "โรสโกลด์", hex: "#e3a493" },
  champagne: { label: "แชมเปญ", hex: "#ecd7a6" },
  orange: { label: "ส้ม", hex: "#f97316" },
  wine: { label: "แดงไวน์", hex: "#8c1d3f" },
  purple: { label: "ม่วง", hex: "#8b5cf6" },
  navy: { label: "กรมท่า", hex: "#1e3a8a" },
  teal: { label: "เขียวหัวเป็ด", hex: "#0f766e" },
  mint: { label: "มิ้นต์", hex: "#6ee7b7" },
  black: { label: "ดำ", hex: "#22262c" },
};

export const SHAPE_LABEL: Record<OrnamentShape, string> = {
  ball: "ลูกบอล",
  star: "ดาว",
  bell: "กระดิ่ง",
  gift: "ของขวัญ",
  heart: "หัวใจ",
  snowflake: "เกล็ดหิมะ",
  cane: "ลูกกวาด",
  drop: "หยดน้ำ",
  tree: "ต้นสน",
  crystal: "คริสตัล",
  lantern: "โคมไทย",
  comet: "ดาวหาง",
  wreath: "พวงมาลัย",
};

export const FINISH_LABEL: Record<OrnamentFinish, string> = { gloss: "เงา", matte: "ด้าน", glitter: "กากเพชร" };

const HEX_RE = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX_RE.test(v);

// สีจริงของลูกบอล: สีที่กำหนดเองมาก่อน ไม่งั้นใช้สีสำเร็จรูป
export function ornamentHex(o: { color: OrnamentColor; hex?: string }): string {
  return isHex(o.hex) ? o.hex.toLowerCase() : (COLOR_INFO[o.color]?.hex ?? COLOR_INFO.gold.hex);
}
export const hexToNum = (hex: string) => parseInt(hex.slice(1), 16);
export function colorLabel(o: { color: OrnamentColor; hex?: string }): string {
  return isHex(o.hex) ? "สีของคุณ" : (COLOR_INFO[o.color]?.label ?? "ทอง");
}

// ปรับความสว่าง: k > 0 ผสมขาว, k < 0 ผสมดำ
export function shadeHex(hex: string, k: number): string {
  const n = hexToNum(hex);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
