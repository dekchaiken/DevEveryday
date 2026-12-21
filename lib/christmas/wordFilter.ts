// ---------- ตัวกรองคำต้องห้าม ----------
// รายการพื้นฐาน + คำที่แอดมินเพิ่มในหน้า admin (เก็บในการตั้งค่า)
// ตรวจสองชั้น: (1) ข้อความตามที่พิมพ์ (2) ข้อความที่ "ทำความสะอาด" แล้ว เพื่อจับการเลี่ยงคำ เช่น
//   ค ว ย · ค.ว.ย · ค🎄วย · ควยยยย · f u c k · f.u.c.k · f*ck · sh1t · fuuuck · ตัวอักษรล่องหน (zero-width)
// และตัดคำปกติที่มีคำต้องห้ามซ่อนอยู่ข้างในออกก่อนตรวจ (หีบ เหี่ยว สัสดี แม่งาน ฯลฯ) จะได้ไม่บล็อกผิด
const BLOCKED = ["fuck", "shit", "bitch", "เย็ด", "หี", "ควย", "สัส", "เหี้ย", "อีดอก", "ระยำ"];
export const DEFAULT_BLOCKED = BLOCKED;

// คำปกติที่มีคำต้องห้ามซ่อนอยู่ (แอดมินเพิ่มเองได้ในหน้า "คำต้องห้าม")
const ALLOWED = [
  "หีบ", "เหี่ยว", "สัสดี", "แม่งาน", "สัดส่วน", "กะหรี่ปั๊บ", "แกงกะหรี่", "ผงกะหรี่", "ข้าวผัดกะหรี่", "ไก่กะหรี่",
  "ควายธนู", "กากบาท", "โป๊ะ", "ว่าวจุฬา", "ว่าวปักเป้า", "ลูกหมา", "แรดชวา", "ตีนกา", "เสียวฟัน",
  "scunthorpe", "cocktail", "peacock", "hello", "shell", "class", "glass", "grape", "document", "title", "assist", "passion", "quay",
];
export const DEFAULT_ALLOWED = ALLOWED;
// คำยกเว้นที่แอดมินตั้ง (อัปเดตทุกครั้งที่อ่านการตั้งค่า ดู config.ts)
let adminAllowed: readonly string[] = [];
export function setAllowedWords(words: readonly string[]) {
  adminAllowed = words;
}

const ZERO_WIDTH = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u206a-\u206f\ufeff]/g;
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "i" };
const THAI = "\u0e00-\u0e7f";

// ชั้นที่ 1: ตัวพิมพ์เล็ก รวมรูปอักษร (NFC) ตัดตัวอักษรล่องหน
function basic(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(ZERO_WIDTH, "");
}
// ชั้นที่ 2: เอาสิ่งที่แทรกระหว่างตัวอักษรออก แปลงตัวเลขแทนตัวอักษร และยุบตัวอักษรซ้ำ
function squeeze(s: string): string {
  let t = basic(s);
  // เลข/สัญลักษณ์ที่อยู่กลางคำภาษาอังกฤษ (sh1t, f@ck)
  t = t.replace(/(?<=[a-z])[0134578@$!|]+(?=[a-z])/g, (m) => [...m].map((c) => LEET[c] ?? c).join(""));
  // อักษรไทยที่ถูกคั่นด้วยช่องว่าง จุด ขีด อีโมจิ ฯลฯ (ภาษาไทยปกติไม่เว้นวรรคกลางคำ)
  t = t.replace(new RegExp(`(?<=[${THAI}])[^${THAI}a-z0-9]+(?=[${THAI}])`, "gu"), "");
  // ตัวอังกฤษเดี่ยว ๆ ที่เว้นวรรคหรือคั่นจุด (f u c k · f.u.c.k) รวมเป็นคำเดียว แต่ไม่รวมคำปกติที่มีหลายตัวอักษร
  t = t.replace(/(?<![a-z])[a-z](?:[\s._\-*~+/\\]+[a-z](?![a-z]))+/g, (m) => m.replace(/[^a-z]/g, ""));
  // สัญลักษณ์กลางคำอังกฤษ (f*ck, sh-it, f.ck)
  t = t.replace(/(?<=[a-z])[*._\-~+'"`^]+(?=[a-z])/g, "");
  // ตัวซ้ำติดกัน (ควยยยย, fuuuck)
  t = t.replace(/(.)\1+/gu, "$1");
  return t;
}

// ตัดคำยกเว้นออกจากข้อความก่อนตรวจ
function stripAllowed(text: string, norm: (s: string) => string): string {
  let out = text;
  for (const w of [...ALLOWED, ...adminAllowed]) {
    const n = norm(w);
    if (n) out = out.split(n).join(" ");
  }
  return out;
}

// คืนคำต้องห้ามที่เจอ (ตามที่อยู่ในรายการ) หรือ null ถ้าไม่เจอ
export function findBlocked(s: string, extra: readonly string[] = []): string | null {
  if (!s) return null;
  const words = [...BLOCKED, ...extra].map((w) => w.trim()).filter(Boolean);
  const a = stripAllowed(basic(s), basic);
  const b = stripAllowed(squeeze(s), squeeze);
  for (const w of words) {
    const wa = basic(w);
    if (wa && a.includes(wa)) return w;
  }
  for (const w of words) {
    const wb = squeeze(w);
    // คำที่ยุบแล้วสั้นกว่า 2 ตัวอักษรเสี่ยงบล็อกผิด ข้ามชั้นนี้
    if (wb.length >= 2 && b.includes(wb)) return w;
  }
  return null;
}

export function hasBlocked(s: string, extra: readonly string[] = []): boolean {
  return findBlocked(s, extra) !== null;
}

// ข้อความแจ้งผู้ใช้ว่าโดนคำไหน จะได้แก้ถูก
export function blockedMessage(word: string, prefix = "ข้อความมีคำที่ไม่เหมาะสม"): string {
  return `${prefix}: “${word}” ลองแก้แล้วส่งใหม่นะ`;
}
