// การประกวดตุ๊กตาหิมะในหมู่บ้านปั้นหิมะ: ตัดสินจากยอดถูกใจ อันดับ 1-3 ทั้งประเทศได้รางวัล
// แอดมินแก้ได้ในหน้าตั้งค่า (เก็บรวมกับการตั้งค่าคริสต์มาส)
//
// สามช่วงเวลา
//   open       ก่อนปิดโหวต: กดถูกใจได้ อันดับเปลี่ยนได้
//   closed     ปิดโหวตแล้ว รอประกาศ: กดถูกใจไม่ได้ อันดับนิ่ง
//   announced  ถึงวันประกาศ: แสดงผู้ชนะกับข้อความขอบคุณ

export type ContestConfig = {
  on: boolean;
  endsAt: number; // ปิดโหวต (ms)
  announceAt: number; // ประกาศผล (ms)
  prizes: [number, number, number]; // บาท อันดับ 1 2 3
  thanks: string;
};

// ปิดโหวต 31 ธ.ค. 2026 เวลา 23:59:59 และประกาศผล 1 ม.ค. 2027 เวลา 10:00 (เวลาไทย = UTC+7)
export const DEFAULT_CONTEST: ContestConfig = {
  on: true,
  endsAt: Date.UTC(2026, 11, 31, 16, 59, 59),
  announceAt: Date.UTC(2027, 0, 1, 3, 0, 0),
  prizes: [800, 450, 250],
  thanks:
    "ขอบคุณทุกคนที่มาร่วมปั้นตุ๊กตาหิมะ แต่งตัวให้น่ารัก และส่งหัวใจให้กันในหมู่บ้านปั้นหิมะ ทุกตัวสวยในแบบของตัวเอง สวัสดีปีใหม่ ขอให้ปีนี้อบอุ่นเหมือนหมู่บ้านของเรานะ",
};

export type ContestPhase = "off" | "open" | "closed" | "announced";
export function contestPhase(c: ContestConfig, now = Date.now()): ContestPhase {
  if (!c.on) return "off";
  if (now < c.endsAt) return "open";
  if (now < c.announceAt) return "closed";
  return "announced";
}

// โหวตได้ไหม: ปิดประกวดไปแล้ว (off) ก็ยังกดถูกใจเล่นได้ตามปกติ ล็อกเฉพาะช่วงรอประกาศและหลังประกาศ
export function likesOpen(c: ContestConfig, now = Date.now()): boolean {
  const p = contestPhase(c, now);
  return p === "off" || p === "open";
}

export function validateContest(input: unknown): { value: ContestConfig } | { error: string } {
  if (input === undefined) return { value: DEFAULT_CONTEST };
  if (!input || typeof input !== "object") return { error: "การตั้งค่าประกวดไม่ถูกต้อง" };
  const o = input as Record<string, unknown>;
  const endsAt = Number(o.endsAt ?? DEFAULT_CONTEST.endsAt);
  const announceAt = Number(o.announceAt ?? DEFAULT_CONTEST.announceAt);
  const ok = (t: number) => Number.isFinite(t) && t > Date.UTC(2025, 0, 1) && t < Date.UTC(2031, 0, 1);
  if (!ok(endsAt) || !ok(announceAt)) return { error: "วันปิดโหวตหรือวันประกาศผลไม่ถูกต้อง" };
  if (announceAt < endsAt) return { error: "วันประกาศผลต้องไม่ก่อนวันปิดโหวต" };
  const raw = Array.isArray(o.prizes) ? o.prizes.map(Number) : DEFAULT_CONTEST.prizes;
  if (raw.length !== 3 || raw.some((n) => !Number.isInteger(n) || n < 0 || n > 1_000_000)) return { error: "เงินรางวัลต้องเป็นจำนวนเต็มสามค่า (บาท)" };
  const thanks = typeof o.thanks === "string" && o.thanks.trim() ? o.thanks.trim().slice(0, 500) : DEFAULT_CONTEST.thanks;
  return { value: { on: o.on !== false, endsAt: Math.round(endsAt), announceAt: Math.round(announceAt), prizes: [raw[0], raw[1], raw[2]], thanks } };
}

// วันที่แบบไทย เช่น "31 ธ.ค. 2569 23:59 น."
export function thaiDate(ms: number, withTime = true): string {
  return new Date(ms).toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }) + (withTime ? " น." : "");
}
