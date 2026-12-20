// งานปั้นหนึ่งชิ้นของหมู่บ้านปั้นหิมะ: ลำดับแปรง + ของตกแต่ง
// และรายชื่อของตกแต่งที่วางได้ (ไม่ใช้ three.js เซิร์ฟเวอร์จึงใช้ตรวจงานที่ส่งมาได้)
//
// ทุกอย่างที่เบราว์เซอร์ส่งมาผ่าน parseWork ก่อนเก็บ: ตัวเลขต้องเป็นตัวเลขจริง อยู่ในขอบเขตของลานปั้น
// และไม่เกินเพดาน ไม่งั้นคนแก้คำขอเองอาจส่งงานที่ทำให้เบราว์เซอร์คนอื่นค้างตอนเล่นแปรงซ้ำ
import { STROKES_MAX, packStrokes, unpackStrokes, type Packed, type Stroke } from "./sculpt.ts";

// ---------- ของตกแต่ง ----------
// align บอกว่าแปะแล้ววางตัวยังไง
//   "out"     แนบผิว แกน +Z ของโมเดลชี้ออกจากผิว +Y ชี้ขึ้นฟ้าให้มากที่สุด (ตา จมูก กระดุม)
//   "upright" ตั้งตรงเสมอ หันหน้าออกตามจุดที่แปะ (หมวก ของห้อย)
//   "axis"    อยู่กลางตัวที่ความสูงที่แตะ ขยายตามความกว้างของเนื้อตรงนั้น (ผ้าพันคอ แขน ที่ปิดหู)
export type PropAlign = "out" | "upright" | "axis";
export type PropSpec = {
  k: string;
  label: string;
  group: "หัว" | "หน้า" | "ตัว" | "ประดับ";
  align: PropAlign;
  r: number; // ขนาดโดยประมาณ ใช้วาดวงแหวนตอนเลือก
  tint?: boolean; // เปลี่ยนสีได้ (หมวก ผ้าพันคอ ถุงมือ ฯลฯ)
};

export const PROPS: PropSpec[] = [
  { k: "hatTop", label: "หมวกทรงสูง", group: "หัว", align: "upright", r: 0.3 },
  { k: "hatSanta", label: "หมวกซานตา", group: "หัว", align: "upright", r: 0.22, tint: true },
  { k: "hatBeanie", label: "หมวกไหมพรม", group: "หัว", align: "upright", r: 0.22, tint: true },
  { k: "earmuff", label: "ที่ปิดหู", group: "หัว", align: "axis", r: 0.22, tint: true },
  { k: "eyes", label: "ดวงตา", group: "หน้า", align: "out", r: 0.11 },
  { k: "nose", label: "จมูกแครอท", group: "หน้า", align: "out", r: 0.06 },
  { k: "smile", label: "ปากยิ้ม", group: "หน้า", align: "out", r: 0.1 },
  { k: "cheeks", label: "แก้มแดง", group: "หน้า", align: "out", r: 0.14 },
  { k: "scarf", label: "ผ้าพันคอ", group: "ตัว", align: "axis", r: 0.24, tint: true },
  { k: "buttons", label: "กระดุมปอมปอม", group: "ตัว", align: "out", r: 0.1 },
  { k: "arms", label: "แขนกิ่งไม้", group: "ตัว", align: "axis", r: 0.4 },
  { k: "wreath", label: "พวงหรีด", group: "ประดับ", align: "out", r: 0.14 },
  { k: "candycane", label: "ไม้เท้าลูกกวาด", group: "ประดับ", align: "upright", r: 0.12 },
  { k: "gingerbread", label: "คุกกี้ขนมปังขิง", group: "ประดับ", align: "upright", r: 0.12 },
  { k: "star", label: "ดาว", group: "ประดับ", align: "upright", r: 0.11 },
  { k: "bell", label: "กระดิ่ง", group: "ประดับ", align: "upright", r: 0.09 },
  { k: "gift", label: "กล่องของขวัญ", group: "ประดับ", align: "upright", r: 0.12, tint: true },
  { k: "mitten", label: "ถุงมือ", group: "ประดับ", align: "upright", r: 0.09, tint: true },
  { k: "snowflake", label: "เกล็ดหิมะ", group: "ประดับ", align: "out", r: 0.12 },
  // ชุดเพิ่ม
  { k: "crown", label: "มงกุฎ", group: "หัว", align: "upright", r: 0.2 },
  { k: "antlers", label: "เขากวางเรนเดียร์", group: "หัว", align: "upright", r: 0.24 },
  { k: "halo", label: "วงแหวนนางฟ้า", group: "หัว", align: "upright", r: 0.15 },
  { k: "bowHead", label: "ที่คาดผมโบว์", group: "หัว", align: "upright", r: 0.2, tint: true },
  { k: "elfHat", label: "หมวกเอลฟ์", group: "หัว", align: "upright", r: 0.22, tint: true },
  { k: "glasses", label: "แว่นตากลม", group: "หน้า", align: "out", r: 0.11 },
  { k: "shades", label: "แว่นกันแดด", group: "หน้า", align: "out", r: 0.11 },
  { k: "pipe", label: "ไปป์", group: "หน้า", align: "out", r: 0.08 },
  { k: "mustache", label: "หนวด", group: "หน้า", align: "out", r: 0.1 },
  { k: "bowtie", label: "หูกระต่าย", group: "ตัว", align: "out", r: 0.08, tint: true },
  { k: "heart", label: "หัวใจ", group: "ตัว", align: "out", r: 0.07, tint: true },
  { k: "wings", label: "ปีกนางฟ้า", group: "ตัว", align: "out", r: 0.45 },
  { k: "cape", label: "ผ้าคลุมไหล่", group: "ตัว", align: "axis", r: 0.3, tint: true },
  { k: "lights", label: "ไฟประดับพันตัว", group: "ตัว", align: "axis", r: 0.28 },
  { k: "ornament", label: "ลูกบอลคริสต์มาส", group: "ประดับ", align: "upright", r: 0.12 },
  { k: "miniTree", label: "ต้นคริสต์มาสจิ๋ว", group: "ประดับ", align: "upright", r: 0.13 },
  { k: "candle", label: "เทียน", group: "ประดับ", align: "upright", r: 0.06 },
  { k: "cocoa", label: "แก้วโกโก้", group: "ประดับ", align: "upright", r: 0.06 },
  { k: "teddy", label: "ตุ๊กตาหมี", group: "ประดับ", align: "upright", r: 0.1 },
  { k: "umbrella", label: "ร่ม", group: "ประดับ", align: "upright", r: 0.2, tint: true },
  { k: "signboard", label: "ป้าย Merry Christmas", group: "ประดับ", align: "upright", r: 0.14 },
  { k: "snowglobe", label: "ลูกแก้วหิมะ", group: "ประดับ", align: "upright", r: 0.07 },
  { k: "broom", label: "ไม้กวาด", group: "ประดับ", align: "upright", r: 0.08 },
  // โมเดลจริงจาก Poly Haven (CC0)
  { k: "knitHat", label: "หมวกบักเก็ตผ้า", group: "หัว", align: "upright", r: 0.24, tint: true },
  { k: "gloves", label: "ถุงมือผ้าคู่", group: "ประดับ", align: "upright", r: 0.16 },
  { k: "boots", label: "รองเท้าบูท", group: "ประดับ", align: "upright", r: 0.16 },
  { k: "duck", label: "เป็ดยาง", group: "ประดับ", align: "upright", r: 0.12 },
  { k: "apple", label: "แอปเปิลแดง", group: "ประดับ", align: "upright", r: 0.06 },
  { k: "basket", label: "ตะกร้าหวาย", group: "ประดับ", align: "upright", r: 0.2 },
  { k: "oilLamp", label: "ตะเกียงน้ำมัน", group: "ประดับ", align: "upright", r: 0.12 },
];
export const PROP_GROUPS = ["หัว", "หน้า", "ตัว", "ประดับ"] as const;
const BY_KIND = new Map(PROPS.map((p) => [p.k, p]));
export function propSpec(k: string): PropSpec | undefined {
  return BY_KIND.get(k);
}

// ---------- งานปั้น ----------
// ของตกแต่งหนึ่งชิ้น เก็บตำแหน่งสุดท้ายตรง ๆ ไม่คำนวณจากเนื้อหิมะใหม่ ปั้นแก้ทีหลังของจึงไม่กระโดด
// ช่องเสริม (ไม่มี = ค่าตั้งต้น ข้อมูลเก่าจึงอ่านได้เหมือนเดิม)
//   c   สีที่เลือก (0xRRGGBB) เฉพาะของที่เปลี่ยนสีได้
//   tl  เอียงหน้า/หลัง (เรเดียน)
//   lf  ยกห่างหรือกดจมจากผิว (เมตร)
export type Item = { k: string; x: number; y: number; z: number; nx: number; ny: number; nz: number; rot: number; sc: number; c?: number; tl?: number; lf?: number };
// สีที่ให้เลือกสำหรับของที่เปลี่ยนสีได้ (สีโทนคริสต์มาส ไม่ใช่วงล้อสีเต็มรูปแบบ)
export const PROP_COLORS: { hex: number; label: string }[] = [
  { hex: 0xb3162f, label: "แดง" },
  { hex: 0x1f6b3f, label: "เขียวสน" },
  { hex: 0x2b5fae, label: "น้ำเงิน" },
  { hex: 0xe0ad3c, label: "ทอง" },
  { hex: 0xf1ece2, label: "ขาวนวล" },
  { hex: 0xe58fb0, label: "ชมพู" },
  { hex: 0x6b4ba3, label: "ม่วง" },
  { hex: 0x2b2b30, label: "ดำ" },
];
export type Work = { strokes: Stroke[]; items: Item[] };
export type SavedWork = { strokes: Packed; items: Item[] };

export const ITEMS_MAX = 30;
export const NAME_MAX = 24;
// ตุ๊กตาต่อหนึ่งหมู่บ้าน (หนึ่งจังหวัด) หน้าหมู่บ้านดึงทีละช่วงจึงรับได้หลายพันตัว
// เพดานมีไว้กันฐานข้อมูลบวม (ตัวละราว 20-60 KB รวมรูปย่อ)
export const VILLAGE_MAX = 5000;
// รูปย่อเป็น JPEG ขนาดราว 200px ปกติไม่เกิน 15 KB เผื่อไว้สองเท่าครึ่ง
export const THUMB_MAX_CHARS = 40000;

// ขอบเขตของลานปั้น (ตรงกับตารางใน SculptStudio) เผื่อนิดหน่อย
const XZ = 1.3;
const Y_LO = -0.2;
const Y_HI = 2.5;

const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const within = (v: number, lo: number, hi: number) => v >= lo && v <= hi;

function strokeOk(st: Stroke): boolean {
  if (!within(st.x, -XZ, XZ) || !within(st.z, -XZ, XZ) || !within(st.y, Y_LO, Y_HI)) return false;
  if (!within(st.s, 0, 1)) return false;
  // รัศมีใหญ่สุดของแปรงจริงคือเติมบนพื้น (0.22 × 1.3) เผื่อไว้
  if (!within(st.r, 0, 0.7)) return false;
  const unit = (n: number | undefined) => n !== undefined && within(n, -1.001, 1.001);
  if (st.k === "drill" || st.k === "cut" || st.k === "stamp") {
    if (!unit(st.a) || !unit(st.b) || !unit(st.c)) return false;
  }
  if (st.k === "drill" && !within(st.l ?? -1, 0, 1.6)) return false;
  if (st.k === "stamp" && !(Number.isInteger(st.l) && within(st.l ?? -1, 0, 3))) return false;
  if (st.k === "paint" && !(Number.isInteger(st.l) && within(st.l ?? -1, 0, 0xffffff))) return false;
  return true;
}

function itemOk(it: unknown): it is Item {
  if (!it || typeof it !== "object") return false;
  const o = it as Record<string, unknown>;
  if (typeof o.k !== "string" || !BY_KIND.has(o.k)) return false;
  for (const key of ["x", "y", "z", "nx", "ny", "nz", "rot", "sc"]) if (!fin(o[key])) return false;
  const v = o as unknown as Item;
  if (!within(v.x, -XZ, XZ) || !within(v.z, -XZ, XZ) || !within(v.y, Y_LO, Y_HI)) return false;
  if (!within(v.nx, -1.001, 1.001) || !within(v.ny, -1.001, 1.001) || !within(v.nz, -1.001, 1.001)) return false;
  if (!within(v.sc, 0.2, 6) || !within(v.rot, -100, 100)) return false;
  if (o.c !== undefined && !(Number.isInteger(o.c) && within(o.c as number, 0, 0xffffff))) return false;
  if (o.tl !== undefined && !(fin(o.tl) && within(o.tl, -1.6, 1.6))) return false;
  if (o.lf !== undefined && !(fin(o.lf) && within(o.lf, -0.15, 0.3))) return false;
  return true;
}

// ตรวจงานที่ส่งมา คืนงานที่สะอาดแล้ว หรือข้อความบอกว่าผิดตรงไหน
export function parseWork(input: unknown): { ok: true; work: SavedWork; strokes: Stroke[] } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "ไม่มีข้อมูลงานปั้น" };
  const o = input as Record<string, unknown>;
  const strokes = unpackStrokes(o.strokes as Packed);
  if (!strokes) return { ok: false, error: "ข้อมูลการปั้นเสียหาย ลองบันทึกใหม่" };
  if (strokes.length === 0) return { ok: false, error: "ยังไม่ได้ปั้นอะไรเลย" };
  if (strokes.length > STROKES_MAX) return { ok: false, error: "งานละเอียดเกินที่เก็บได้" };
  if (!strokes.some((s) => s.k === "add" || s.k === "stamp")) return { ok: false, error: "ยังไม่มีหิมะให้ตั้งในหมู่บ้าน" };
  if (!strokes.every(strokeOk)) return { ok: false, error: "ข้อมูลการปั้นผิดรูปแบบ" };
  const rawItems = Array.isArray(o.items) ? o.items : [];
  if (rawItems.length > ITEMS_MAX) return { ok: false, error: `ของตกแต่งเกิน ${ITEMS_MAX} ชิ้น` };
  if (!rawItems.every(itemOk)) return { ok: false, error: "ข้อมูลของตกแต่งผิดรูปแบบ" };
  // เก็บเฉพาะช่องที่รู้จัก ทิ้งช่องแปลก ๆ ที่อาจแนบมา และปัดทศนิยมให้ข้อมูลเล็กลง
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const items: Item[] = (rawItems as Item[]).map((it) => {
    const out: Item = { k: it.k, x: r3(it.x), y: r3(it.y), z: r3(it.z), nx: r3(it.nx), ny: r3(it.ny), nz: r3(it.nz), rot: r3(it.rot), sc: r3(it.sc) };
    if (it.c !== undefined && BY_KIND.get(it.k)?.tint) out.c = it.c;
    if (it.tl) out.tl = r3(it.tl);
    if (it.lf) out.lf = r3(it.lf);
    return out;
  });
  return { ok: true, work: { strokes: packStrokes(strokes), items }, strokes };
}

// รูปย่อต้องเป็น JPEG ที่เบราว์เซอร์วาดเอง ไม่รับ SVG หรือชนิดอื่น (SVG ฝังสคริปต์ได้)
export function parseThumb(input: unknown): string | null {
  if (typeof input !== "string" || input.length > THUMB_MAX_CHARS) return null;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
  return m ? input : null;
}
