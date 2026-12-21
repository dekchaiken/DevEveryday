import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/adminGuard";
import { blockedHits, clearBlockedHits } from "@/lib/christmas/blockStats";
import { listLogs } from "@/lib/christmas/log";
import { getConfig } from "@/lib/christmas/config";
import { DEFAULT_ALLOWED, DEFAULT_BLOCKED, findBlocked } from "@/lib/christmas/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// คำต้องห้ามที่บล็อกข้อความไปแล้ว (นับครั้ง + เวลาล่าสุด) และข้อความล่าสุดที่ถูกบล็อก
export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const [hits, recent] = await Promise.all([blockedHits(), listLogs(40, { type: "blocked" })]);
  return NextResponse.json({ hits, recent, builtin: DEFAULT_BLOCKED, builtinAllowed: DEFAULT_ALLOWED }, { headers: { "Cache-Control": "no-store" } });
}

// ทดสอบข้อความกับตัวกรองจริง (ใช้คำต้องห้ามและคำยกเว้นที่บันทึกไว้แล้ว)
export async function POST(req: Request) {
  const denied = await adminDenied();
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { text?: unknown; blockedWords?: unknown };
  const text = typeof body.text === "string" ? body.text.slice(0, 500) : "";
  const cfg = await getConfig();
  // ทดสอบกับรายการที่ยังไม่ได้กดบันทึกได้ด้วย (ส่งมาจากหน้าแอดมิน)
  const extra = Array.isArray(body.blockedWords) ? body.blockedWords.map(String).slice(0, 200) : cfg.blockedWords;
  return NextResponse.json({ word: findBlocked(text, extra) });
}

// ล้างสถิติการบล็อก (log ยังอยู่)
export async function DELETE() {
  const denied = await adminDenied();
  if (denied) return denied;
  await clearBlockedHits();
  return NextResponse.json({ ok: true });
}
