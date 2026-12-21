import { NextResponse } from "next/server";
import { getRoom } from "@/lib/christmas/rooms";
import { readState } from "@/lib/christmas/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// สถานะกลางของต้นคริสต์มาสในห้องที่เลือก ผู้ใช้ทุกคนในห้องได้ข้อมูลชุดเดียวกัน
// s-maxage=2 ให้ CDN เก็บคำตอบต่อห้องไว้ 2 วินาที ทำให้คนจำนวนมากไม่ยิงฐานข้อมูลพร้อมกัน
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const room = getRoom(q.get("room"));
  if (!room) return NextResponse.json({ error: "ไม่พบห้องนี้" }, { status: 400 });
  // have/cut: ขอเฉพาะลูกที่เพิ่มใหม่ (ทุกคนที่ข้อมูลตรงกันใช้ URL เดียวกัน จึงยังแคชที่ CDN ได้)
  const num = (k: string) => {
    const v = q.get(k);
    const n = v === null ? NaN : Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : undefined;
  };
  const have = num("have");
  const cut = num("cut");
  const fresh = q.has("f");
  const state = await readState(room.id, Date.now(), have, cut === undefined ? undefined : cut, fresh);
  return NextResponse.json(state, {
    headers: { "Cache-Control": fresh ? "no-store" : "public, max-age=0, s-maxage=2, stale-while-revalidate=4" },
  });
}
