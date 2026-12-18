import { NextResponse } from "next/server";
import { getRoom } from "@/lib/christmas/rooms";
import { getWork } from "@/lib/christmas/villageStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// งานปั้นหนึ่งตัว (ลำดับแปรงกับของตกแต่ง) ให้หมู่บ้านเล่นแปรงซ้ำเป็นโมเดล
// ลิงก์มีเลขรุ่นต่อท้าย (&v=) ตัวเดียวกันรุ่นเดียวกันได้ผลเดิมเสมอ เบราว์เซอร์จึงเก็บแคชได้
export async function GET(req: Request) {
  const url = new URL(req.url);
  const room = getRoom(url.searchParams.get("room"));
  const id = (url.searchParams.get("id") ?? "").slice(0, 64);
  if (!room || !id) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  const work = await getWork(room.id, id);
  if (!work) return NextResponse.json({ error: "ไม่พบตุ๊กตาตัวนี้" }, { status: 404 });
  const versioned = url.searchParams.has("v");
  return NextResponse.json(work, {
    headers: { "Cache-Control": versioned ? "public, max-age=86400" : "no-store" },
  });
}
