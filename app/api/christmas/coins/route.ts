import { NextResponse } from "next/server";
import { clientIp } from "@/lib/clientIp";
import { COIN_RATE, awardCoins, coinBalance, type CoinSource } from "@/lib/christmas/coins";
import { rateOk } from "@/lib/christmas/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// ยอดเหรียญเทศกาลของเครื่องนี้
export async function GET(req: Request) {
  const clientId = new URL(req.url).searchParams.get("clientId") ?? "";
  return NextResponse.json({ coins: await coinBalance(clientId) }, { headers: { "Cache-Control": "no-store" } });
}

// เก็บผลจากเกมมาแปลงเป็นเหรียญ (เพดานต่อนาที/ต่อวันอยู่ใน lib/christmas/coins.ts)
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const clientId = typeof body.clientId === "string" ? body.clientId.slice(0, 64) : "";
  const source = String(body.source ?? "");
  const units = Number(body.units);
  if (!clientId) return NextResponse.json({ error: "ไม่พบรหัสเครื่อง" }, { status: 400 });
  if (!(source in COIN_RATE)) return NextResponse.json({ error: "ที่มาของแต้มไม่ถูกต้อง" }, { status: 400 });
  if (!Number.isFinite(units) || units <= 0) return NextResponse.json({ coins: await coinBalance(clientId), granted: 0 });
  // กันยิงถี่ซ้ำ ๆ อีกชั้นหนึ่งนอกเหนือจากเพดานเหรียญ
  if (!(await rateOk(clientIp(req), "coins", 40, Date.now()))) {
    return NextResponse.json({ error: "ส่งผลถี่เกินไป" }, { status: 429 });
  }
  const r = await awardCoins(clientId, source as CoinSource, units);
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}
