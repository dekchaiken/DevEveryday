// การตั้งค่าระบบคริสต์มาส (โหมดชำระเงิน ราคา ฯลฯ) เก็บใน Redis และแก้ได้จากหน้า admin
import { cmd, storeConfigured } from "@/lib/redis";

export type PayMode = "manual" | "gateway" | "paynoi" | "stripe";

import { DEFAULT_ACTIVITIES, type ActivityConfig } from "./activities";
import { DEFAULT_CONTEST, validateContest, type ContestConfig } from "./contest";
import { setAllowedWords } from "./wordFilter";
export { DEFAULT_ACTIVITIES, type ActivityConfig };

export type ChristmasConfig = {
  enabled: boolean; // เปิดรับการสนับสนุนหรือไม่
  payMode: PayMode; // manual = PromptPay QR แอดมินยืนยันเอง, gateway = Omise, paynoi = โอนเข้าบัญชี, stripe = Stripe Checkout (พร้อมเพย์และบัตร)
  presetPrices: number[]; // ราคาปุ่มเลือกเร็ว (บาท)
  customMin: number; // ยอดขั้นต่ำที่กรอกเอง (บาท)
  customMax: number; // ยอดสูงสุดที่กรอกเอง (บาท)
  decorPrice: number; // ราคาตุ๊กตาหิมะ Exclusive ต่อตัว (บาท) จ่ายทุกครั้งที่วาง 1 ตัว
  messagePrice: number; // ราคาข้อความอวยพรขึ้นจอ (บาท)
  stripeMethods: "both" | "card" | "promptpay"; // วิธีจ่ายที่เปิดให้เลือกบนหน้า Checkout ของ Stripe
  stripeExpireMin: number; // หน้าจ่ายเงินหมดอายุในกี่นาที (Stripe รับ 30 ถึง 1440)
  stripeDescriptor: string; // ข้อความที่จะขึ้นในรายการเดินบัญชีของผู้จ่าย (ภาษาอังกฤษ ไม่เกิน 22 ตัว)
  blockedWords: string[]; // คำต้องห้ามเพิ่มเติมที่แอดมินกำหนด
  allowedWords: string[]; // คำปกติที่มีคำต้องห้ามซ่อนอยู่ ไม่ต้องบล็อก (เช่น ตั้ง "แม่ง" แล้วยกเว้น "แม่งาน")
  celebrateMessage: string; // ข้อความจากแอดมินที่ขึ้นตอนต้นคริสต์มาสแขวนครบ 999 คำอวยพร
  activities: ActivityConfig;
  contest: ContestConfig; // ประกวดตุ๊กตาหิมะในหมู่บ้านปั้นหิมะ
};

export const DEFAULT_CONFIG: ChristmasConfig = {
  enabled: false, // ปิดไว้จนกว่าแอดมินจะตั้งค่าบัญชีรับเงินและเปิดเอง
  payMode: "manual",
  presetPrices: [19, 29, 99],
  customMin: 19,
  customMax: 5000,
  decorPrice: 29,
  messagePrice: 19,
  stripeMethods: "both",
  stripeExpireMin: 60,
  stripeDescriptor: "",
  blockedWords: [],
  allowedWords: [],
  celebrateMessage: "ขอบคุณทุกคำอวยพรที่ช่วยกันแขวนจนต้นคริสต์มาสของเราเต็มต้น ขอให้ทุกคนมีความสุข สุขภาพแข็งแรง และสมหวังในทุกสิ่งตลอดปีใหม่นี้",
  activities: DEFAULT_ACTIVITIES,
  contest: DEFAULT_CONTEST,
};

let memConfig: ChristmasConfig | null = null;

export async function getConfig(): Promise<ChristmasConfig> {
  const cfg = await readConfig();
  // ทุก API ที่ตรวจคำต้องห้ามอ่านการตั้งค่าก่อนเสมอ จึงอัปเดตคำยกเว้นของตัวกรองไว้ตรงนี้
  setAllowedWords(cfg.allowedWords ?? []);
  return cfg;
}
async function readConfig(): Promise<ChristmasConfig> {
  if (!storeConfigured()) return memConfig ?? DEFAULT_CONFIG;
  const raw = await cmd<string | null>("GET", "xmas:config");
  if (!raw) return DEFAULT_CONFIG;
  try {
    const saved = JSON.parse(raw) as Partial<ChristmasConfig>;
    return { ...DEFAULT_CONFIG, ...saved, activities: { ...DEFAULT_ACTIVITIES, ...(saved.activities ?? {}) }, contest: { ...DEFAULT_CONTEST, ...(saved.contest ?? {}) } };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function setConfig(next: ChristmasConfig) {
  if (!storeConfigured()) {
    memConfig = next;
    return;
  }
  await cmd("SET", "xmas:config", JSON.stringify(next));
}

// ตรวจค่าที่ส่งมาจากหน้า admin ให้อยู่ในช่วงที่ยอมรับได้
export function validateConfig(input: Record<string, unknown>): { value: ChristmasConfig } | { error: string } {
  const MODES: PayMode[] = ["manual", "gateway", "paynoi", "stripe"];
  const payMode = MODES.includes(input.payMode as PayMode) ? (input.payMode as PayMode) : null;
  if (!payMode) return { error: "โหมดชำระเงินไม่ถูกต้อง" };
  const presets = Array.isArray(input.presetPrices) ? input.presetPrices.map(Number) : [];
  if (presets.length < 1 || presets.length > 6 || presets.some((p) => !Number.isInteger(p) || p < 1 || p > 100000)) {
    return { error: "ราคาปุ่มเลือกเร็วต้องเป็นจำนวนเต็ม 1–6 ค่า" };
  }
  const customMin = Number(input.customMin);
  const customMax = Number(input.customMax);
  if (!Number.isInteger(customMin) || customMin < 1) return { error: "ยอดขั้นต่ำไม่ถูกต้อง" };
  if (!Number.isInteger(customMax) || customMax < customMin || customMax > 100000) return { error: "ยอดสูงสุดไม่ถูกต้อง" };
  const decorPrice = input.decorPrice === undefined ? DEFAULT_CONFIG.decorPrice : Number(input.decorPrice);
  if (!Number.isInteger(decorPrice) || decorPrice < 1 || decorPrice > 10000) return { error: "ราคาตุ๊กตา Exclusive ต้องเป็นจำนวนเต็ม 1–10,000 บาท" };
  const messagePrice = input.messagePrice === undefined ? DEFAULT_CONFIG.messagePrice : Number(input.messagePrice);
  if (!Number.isInteger(messagePrice) || messagePrice < 1 || messagePrice > 10000) return { error: "ราคาข้อความขึ้นจอต้องเป็นจำนวนเต็ม 1–10,000 บาท" };
  const blockedWords = Array.isArray(input.blockedWords)
    ? [...new Set(input.blockedWords.map((w) => String(w).trim().slice(0, 30)).filter(Boolean))].slice(0, 200)
    : [];
  const allowedWords = Array.isArray(input.allowedWords)
    ? [...new Set(input.allowedWords.map((w) => String(w).trim().slice(0, 30)).filter(Boolean))].slice(0, 200)
    : [];
  const celebrateMessage =
    typeof input.celebrateMessage === "string" && input.celebrateMessage.trim() ? input.celebrateMessage.trim().slice(0, 400) : DEFAULT_CONFIG.celebrateMessage;
  const activities = validateActivities(input.activities);
  if ("error" in activities) return activities;
  const contest = validateContest(input.contest);
  if ("error" in contest) return contest;
  // ตัวเลือกของ Stripe: ไม่ได้ส่งมาก็ใช้ค่าเดิม
  const sm = input.stripeMethods;
  const stripeMethods = sm === "card" || sm === "promptpay" || sm === "both" ? sm : DEFAULT_CONFIG.stripeMethods;
  const expMin = input.stripeExpireMin === undefined ? DEFAULT_CONFIG.stripeExpireMin : Number(input.stripeExpireMin);
  // Stripe รับอายุหน้าจ่ายเงินระหว่าง 30 นาที ถึง 24 ชั่วโมงเท่านั้น
  if (!Number.isInteger(expMin) || expMin < 30 || expMin > 1440) return { error: "อายุหน้าจ่ายเงินต้องอยู่ระหว่าง 30–1440 นาที" };
  const descRaw = typeof input.stripeDescriptor === "string" ? input.stripeDescriptor.trim() : DEFAULT_CONFIG.stripeDescriptor;
  // ข้อความในรายการเดินบัญชีรับได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และสัญลักษณ์บางตัว ไม่เกิน 22 ตัว
  if (descRaw && !/^[A-Za-z0-9 .\-]{1,22}$/.test(descRaw)) {
    return { error: "ข้อความในรายการเดินบัญชีใช้ได้เฉพาะ A–Z a–z 0–9 เว้นวรรค จุด และขีด ไม่เกิน 22 ตัว" };
  }

  return {
    value: {
      activities: activities.value,
      contest: contest.value,
      enabled: input.enabled !== false,
      payMode,
      presetPrices: presets,
      customMin,
      customMax,
      decorPrice,
      messagePrice,
      stripeMethods,
      stripeExpireMin: expMin,
      stripeDescriptor: descRaw,
      blockedWords,
      allowedWords,
      celebrateMessage,
    },
  };
}

// กิจกรรม: ค่าที่ไม่ได้ส่งมาใช้ค่าเริ่มต้น ตัวเลขต้องอยู่ในช่วง
export function validateActivities(input: unknown): { value: ActivityConfig } | { error: string } {
  const a = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const bool = (k: keyof ActivityConfig) => (typeof a[k] === "boolean" ? (a[k] as boolean) : (DEFAULT_ACTIVITIES[k] as boolean));
  const num = (k: keyof ActivityConfig, min: number, max: number, label: string): number | string => {
    const v = a[k] === undefined ? (DEFAULT_ACTIVITIES[k] as number) : Number(a[k]);
    return Number.isInteger(v) && v >= min && v <= max ? v : `${label}ต้องเป็นจำนวนเต็ม ${min}–${max}`;
  };
  const crowdMax = num("crowdMax", 4, 60, "จำนวนคนในลาน");
  const huntCount = num("huntCount", 1, 10, "จำนวนกล่องของขวัญ");
  const ornamentQuota = num("ornamentQuota", 1, 20, "โควตาลูกบอล");
  const cardQuota = num("cardQuota", 1, 20, "โควตาการ์ด");
  const giftQuota = num("giftQuota", 1, 10, "โควตาของขวัญ");
  const fireworksMinutes = num("fireworksMinutes", 1, 30, "ระยะเวลาพลุ");
  for (const v of [crowdMax, huntCount, ornamentQuota, cardQuota, giftQuota, fireworksMinutes]) if (typeof v === "string") return { error: v };
  const fwRaw = a.fireworksAt === undefined ? DEFAULT_ACTIVITIES.fireworksAt : Number(a.fireworksAt);
  // ยอมรับช่วงปี 2025–2030 กันพิมพ์ผิดจนพลุไม่ขึ้นเลย
  if (!Number.isFinite(fwRaw) || fwRaw < Date.UTC(2025, 0, 1) || fwRaw > Date.UTC(2030, 11, 31)) return { error: "เวลาพลุไม่ถูกต้อง" };
  return {
    value: {
      crowd: bool("crowd"),
      crowdMax: crowdMax as number,
      greet: bool("greet"),
      giftHunt: bool("giftHunt"),
      huntCount: huntCount as number,
      snowball: bool("snowball"),
      snowTargets: bool("snowTargets"),
      snowThrowBack: bool("snowThrowBack"),
      tutorial: bool("tutorial"),
      ornamentQuota: ornamentQuota as number,
      cardQuota: cardQuota as number,
      santa: bool("santa"),
      giftQuota: giftQuota as number,
      rink: bool("rink"),
      observatory: bool("observatory"),
      ferris: bool("ferris"),
      carousel: bool("carousel"),
      market: bool("market"),
      fireworksAt: Math.round(fwRaw),
      fireworksMinutes: fireworksMinutes as number,
    },
  };
}
