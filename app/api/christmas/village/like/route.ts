import { NextResponse } from "next/server";
import { getRoom } from "@/lib/christmas/rooms";
import { rateOk } from "@/lib/christmas/store";
import { clientIp } from "@/lib/clientIp";
import { likeSculpture } from "@/lib/christmas/villageStore";
import { getConfig } from "@/lib/christmas/config";
import { likesOpen, thaiDate } from "@/lib/christmas/contest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ถูกใจตุ๊กตาในหมู่บ้าน หนึ่งครั้งต่อเครื่องต่อตัว ถูกใจของตัวเองไม่ได้
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const room = getRoom(typeof body.room === "string" ? body.room : null);
  const id = typeof body.id === "string" ? body.id.slice(0, 64) : "";
  const clientId = typeof body.clientId === "string" ? body.clientId.slice(0, 80) : "";
  if (!room || !id || !clientId) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  if (!(await rateOk(clientIp(req), "vlike", 60, Date.now()))) return NextResponse.json({ error: "กดถูกใจบ่อยเกินไป" }, { status: 429 });
  // ปิดโหวตแล้ว (รอประกาศผลหรือประกาศแล้ว) อันดับต้องนิ่ง จึงไม่รับถูกใจเพิ่ม
  const { contest } = await getConfig();
  if (!likesOpen(contest)) return NextResponse.json({ error: `ปิดโหวตแล้ว ประกาศผล ${thaiDate(contest.announceAt)}`, closed: true }, { status: 403 });
  const r = await likeSculpture(room.id, id, clientId);
  if (r.reason === "missing") return NextResponse.json({ error: "ไม่พบตุ๊กตาตัวนี้" }, { status: 404 });
  if (r.reason === "own") return NextResponse.json({ error: "ถูกใจตุ๊กตาของตัวเองไม่ได้นะ", likes: r.likes }, { status: 409 });
  return NextResponse.json({ ok: true, likes: r.likes });
}
