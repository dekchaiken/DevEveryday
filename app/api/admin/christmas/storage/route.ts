import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/adminGuard";
import { pingStore, storeInfo } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ข้อมูลของเว็บเก็บอยู่ที่ไหนตอนนี้ และติดต่อได้ไหม (เมนูข้างของหลังบ้านเรียกทุก 30 วินาที = 1 คำสั่งต่อครั้ง)
export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const info = storeInfo();
  const ping = await pingStore();
  return NextResponse.json(
    { ...info, ...ping, region: process.env.VERCEL_REGION ?? null, checkedAt: Date.now() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
