// บันทึกว่าคำต้องห้ามคำไหนบล็อกข้อความไปบ้าง: นับจำนวนครั้งต่อคำ + เวลาล่าสุด + ลง log พร้อมข้อความที่ถูกบล็อก
// หน้าแอดมิน "คำต้องห้าม" ใช้ดูว่ารายการทำงานจริงไหม และคำไหนโดนบ่อย
import { cmd, pipeline, storeConfigured } from "@/lib/redis";
import { writeLog } from "@/lib/christmas/log";

const HITS = "xmas:blocked:hits"; // HASH คำ → จำนวนครั้ง
const LAST = "xmas:blocked:last"; // HASH คำ → เวลาล่าสุด (ms)
const mem = { hits: new Map<string, number>(), last: new Map<string, number>() };

export async function noteBlocked(e: { word: string; where: string; room: string; actor: string; text: string }) {
  const word = e.word.slice(0, 40);
  const now = Date.now();
  await writeLog({ type: "blocked", room: e.room, actor: e.actor, text: `[${word}] ${e.where}: ${e.text}` });
  try {
    if (!storeConfigured()) {
      mem.hits.set(word, (mem.hits.get(word) ?? 0) + 1);
      mem.last.set(word, now);
      return;
    }
    await pipeline([
      ["HINCRBY", HITS, word, 1],
      ["HSET", LAST, word, String(now)],
    ]);
  } catch {
    /* สถิติไม่ใช่งานหลัก */
  }
}

const hashOf = (raw: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (Array.isArray(raw)) for (let i = 0; i + 1 < raw.length; i += 2) out[String(raw[i])] = Number(raw[i + 1]) || 0;
  else if (raw && typeof raw === "object") for (const [k, v] of Object.entries(raw)) out[k] = Number(v) || 0;
  return out;
};

export async function blockedHits(): Promise<{ word: string; count: number; last: number }[]> {
  let hits: Record<string, number>;
  let last: Record<string, number>;
  if (!storeConfigured()) {
    hits = Object.fromEntries(mem.hits);
    last = Object.fromEntries(mem.last);
  } else {
    const [h, l] = await pipeline<unknown>([
      ["HGETALL", HITS],
      ["HGETALL", LAST],
    ]);
    hits = hashOf(h);
    last = hashOf(l);
  }
  return Object.entries(hits)
    .map(([word, count]) => ({ word, count, last: last[word] ?? 0 }))
    .sort((a, b) => b.last - a.last);
}

export async function clearBlockedHits() {
  if (!storeConfigured()) {
    mem.hits.clear();
    mem.last.clear();
    return;
  }
  await cmd("DEL", HITS, LAST);
}
