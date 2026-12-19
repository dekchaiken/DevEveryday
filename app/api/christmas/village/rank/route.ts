import { NextResponse } from "next/server";
import { getRoom } from "@/lib/christmas/rooms";
import { topRank } from "@/lib/christmas/villageStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// อันดับยอดถูกใจของหมู่บ้านปั้นหิมะ ?room=<จังหวัด> หรือ ?room=all ทั้งประเทศ
export async function GET(req: Request) {
  const url = new URL(req.url);
  const scope = url.searchParams.get("room") ?? "all";
  if (scope !== "all" && !getRoom(scope)) return NextResponse.json({ error: "ไม่พบหมู่บ้านนี้" }, { status: 400 });
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 50));
  // ใส่ชื่อจังหวัดมาด้วย หน้าเว็บจะได้ไม่ต้องโหลดรายชื่อจังหวัดทั้งหมด
  const items = (await topRank(scope, limit)).map((x) => ({ ...x, roomName: getRoom(x.room)?.name ?? x.room }));
  // อันดับเปลี่ยนตามการกดถูกใจ เก็บแคชสั้น ๆ ให้เซิร์ฟเวอร์ไม่ต้องคำนวณทุกคำขอ
  return NextResponse.json({ items }, { headers: { "Cache-Control": "public, max-age=15" } });
}
