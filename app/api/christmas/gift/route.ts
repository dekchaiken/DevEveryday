import { NextResponse } from "next/server";
import { clientIp } from "@/lib/clientIp";
import { getRoom } from "@/lib/christmas/rooms";
import { getConfig } from "@/lib/christmas/config";
import { dailyOk, rateOk } from "@/lib/christmas/store";
import { maskIp, writeLog } from "@/lib/christmas/log";
import { addGift, giftsLeft, listGifts, parseGift, reserveGiftSlot } from "@/lib/christmas/gifts";
import { GIFT_SHOWN } from "@/lib/christmas/giftSpec";
import { noteBlocked } from "@/lib/christmas/blockStats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ของขวัญใต้ต้นของห้อง (ใหม่สุด) และสิทธิ์ที่เหลือของผู้ใช้ (ถ้าส่ง clientId มา)
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const room = getRoom(q.get("room"));
  if (!room) return NextResponse.json({ error: "ไม่พบห้องนี้" }, { status: 400 });
  const clientId = (q.get("clientId") ?? "").slice(0, 64);
  if (clientId) {
    const limit = (await getConfig()).activities.giftQuota;
    return NextResponse.json({ left: await giftsLeft(room.id, clientId, limit), limit }, { headers: { "Cache-Control": "no-store" } });
  }
  const { gifts, total } = await listGifts(room.id, GIFT_SHOWN);
  return NextResponse.json({ gifts, total }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=5, stale-while-revalidate=10" } });
}

// วางของขวัญที่ห่อแล้วใต้ต้น: ต่อคนต่อห้องตามโควตา จำกัด 4 ครั้งต่อนาที และ 30 กล่องต่อวันต่อเครือข่าย
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const room = getRoom(typeof body.room === "string" ? body.room : null);
  if (!room) return NextResponse.json({ error: "ไม่พบห้องนี้" }, { status: 400 });
  const clientId = typeof body.clientId === "string" ? body.clientId.slice(0, 64) : "";
  if (!clientId) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง ลองรีเฟรชหน้า" }, { status: 400 });
  const cfg = await getConfig();
  if (!cfg.activities.santa) return NextResponse.json({ error: "โรงงานของขวัญปิดอยู่ชั่วคราว" }, { status: 403 });
  const ip = clientIp(req);
  if (!(await rateOk(ip, "gift", 4, Date.now()))) return NextResponse.json({ error: "วางบ่อยเกินไป รอสักครู่นะ" }, { status: 429 });
  const parsed = parseGift(body, cfg.blockedWords);
  if ("error" in parsed) {
    if ("blocked" in parsed && parsed.blocked) await noteBlocked({ word: parsed.blocked, where: "ของขวัญ", room: room.id, actor: maskIp(ip), text: `${String(body.name ?? "")} / ${String(body.msg ?? "")}` });
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const limit = cfg.activities.giftQuota;
  if (!(await dailyOk(ip, `gift:${room.id}`, 30, Date.now()))) return NextResponse.json({ error: "วันนี้มีการวางของขวัญจากเครือข่ายนี้มากเกินไป ลองใหม่พรุ่งนี้นะ" }, { status: 429 });
  if (!(await reserveGiftSlot(room.id, clientId, limit))) return NextResponse.json({ error: `วางของขวัญครบ ${limit} กล่องในห้องนี้แล้ว`, left: 0, limit }, { status: 409 });
  const gift = { ...parsed.value, id: crypto.randomUUID(), room: room.id, createdAt: Date.now() };
  await addGift(gift);
  await writeLog({ type: "ornament", room: room.id, actor: maskIp(ip), text: `ของขวัญ ${gift.name}${gift.to ? ` ถึง ${gift.to}` : ""}: ${gift.msg || "-"}` });
  return NextResponse.json({ ok: true, gift, left: await giftsLeft(room.id, clientId, limit), limit });
}
