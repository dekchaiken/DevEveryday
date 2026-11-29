import { NextResponse } from "next/server";
import { ROOM_CAPACITY, ROOMS } from "@/lib/christmas/rooms";
import { champions, roomCounts, roomTotals } from "@/lib/christmas/store";
import { TREE_CAPACITY } from "@/lib/christmas/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// รายชื่อห้องพร้อมคนออนไลน์ จำนวนลูกบอลบนต้น (ใช้แข่งกันแขวนให้ครบ 999) และรายชื่อแชมป์ ใช้แคชสั้น ๆ ที่ CDN
export async function GET() {
  const [counts, totals, champs] = await Promise.all([roomCounts(Date.now()), roomTotals(), champions()]);
  const rooms = ROOMS.map((r) => ({ ...r, online: counts[r.id] ?? 0, capacity: ROOM_CAPACITY, hung: totals[r.id]?.ornaments ?? 0 }));
  return NextResponse.json(
    { rooms, goal: TREE_CAPACITY, champions: champs },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=5, stale-while-revalidate=10" } },
  );
}
