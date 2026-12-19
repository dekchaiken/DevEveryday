import { NextResponse } from "next/server";
import { getConfig } from "@/lib/christmas/config";
import { contestPhase } from "@/lib/christmas/contest";
import { getRoom } from "@/lib/christmas/rooms";
import { topRank } from "@/lib/christmas/villageStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// สถานะการประกวด: ช่วงเวลา เงินรางวัล วันปิด วันประกาศ และผู้ชนะ (เฉพาะหลังประกาศผล)
export async function GET() {
  const { contest } = await getConfig();
  const phase = contestPhase(contest);
  const winners =
    phase === "announced" ? (await topRank("all", 3)).map((x) => ({ ...x, roomName: getRoom(x.room)?.name ?? x.room })) : [];
  return NextResponse.json(
    { phase, endsAt: contest.endsAt, announceAt: contest.announceAt, prizes: contest.prizes, thanks: contest.thanks, winners, now: Date.now() },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } },
  );
}
