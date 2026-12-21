import { NextResponse } from "next/server";
import { alertsConfigured } from "@/lib/christmas/notify";
import { alertTest } from "@/lib/christmas/alerts";
import { adminDenied } from "@/lib/adminGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ส่งข้อความทดสอบไปยัง Webhook แจ้งเตือน เพื่อตรวจว่าตั้งค่าถูกต้อง
export async function POST() {
  const denied = await adminDenied();
  if (denied) return denied;
  if (!alertsConfigured()) return NextResponse.json({ ok: false, note: "ยังไม่ได้ตั้งค่า XMAS_ALERT_WEBHOOK_URL" });
  const ok = await alertTest();
  return NextResponse.json({ ok, note: ok ? "ส่งข้อความทดสอบแล้ว" : "ส่งไม่สำเร็จ ตรวจ URL ของ Webhook" });
}
