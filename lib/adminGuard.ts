// ด่านที่สองของ API แอดมิน: ตรวจคุกกี้เซสชันซ้ำในตัว route เอง
// ด่านแรกคือ middleware.ts แต่ถ้าวันหนึ่ง middleware ถูกข้ามได้ (เช่นช่องโหว่ของเฟรมเวิร์ก หรือแก้ matcher พลาด)
// API ทุกตัวยังปฏิเสธคนที่ไม่ได้ล็อกอิน
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

export async function adminDenied(): Promise<NextResponse | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (await isValidSession(token)) return null;
  return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
}

// หน้าแอดมิน (server component): ไม่ได้ล็อกอินให้กลับไปหน้า login เสมอ แม้ middleware ถูกข้าม
export async function requireAdminPage(): Promise<void> {
  const { redirect } = await import("next/navigation");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await isValidSession(token))) redirect("/admin/login");
}
