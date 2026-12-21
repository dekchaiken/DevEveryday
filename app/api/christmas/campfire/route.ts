import { NextResponse } from "next/server";
import { getRoom } from "@/lib/christmas/rooms";
import { rateOk } from "@/lib/christmas/store";
import { clientIp } from "@/lib/clientIp";
import { getConfig } from "@/lib/christmas/config";
import { clean, hasBlocked } from "@/lib/christmas/validate";
import { addChat, CHAT_MAX_LEN, listChat, publicChat } from "@/lib/christmas/campfire";
import { maskIp } from "@/lib/christmas/log";
import { blockedMessage, findBlocked } from "@/lib/christmas/validate";
import { noteBlocked } from "@/lib/christmas/blockStats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ห้องแชทรอบกองไฟของจังหวัด: อ่านข้อความล่าสุด (หน้าเว็บโพลทุกไม่กี่วินาทีตอนเปิดหน้าต่างแชท)
export async function GET(req: Request) {
  const u = new URL(req.url);
  const room = getRoom(u.searchParams.get("room"));
  if (!room) return NextResponse.json({ error: "ไม่พบจังหวัด" }, { status: 400 });
  const cid = (u.searchParams.get("clientId") ?? "").slice(0, 80);
  const list = await listChat(room.id);
  return NextResponse.json({ messages: publicChat(list, cid) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const room = getRoom(typeof body.room === "string" ? body.room : null);
  const clientId = typeof body.clientId === "string" ? body.clientId.slice(0, 80) : "";
  const name = clean(body.name, 20) || "ผู้มาเยือน";
  const text = clean(body.text, CHAT_MAX_LEN);
  if (!room || !clientId || !text) return NextResponse.json({ error: "พิมพ์ข้อความก่อนส่งนะ" }, { status: 400 });
  // ส่งได้ไม่เกิน 10 ข้อความต่อนาทีต่อเครื่อง กันสแปม
  if (!(await rateOk(clientIp(req), "campfire", 10, Date.now()))) return NextResponse.json({ error: "ส่งเร็วเกินไป รอสักครู่นะ" }, { status: 429 });
  const { blockedWords } = await getConfig();
  const bad = findBlocked(text, blockedWords) ?? findBlocked(name, blockedWords);
  if (bad) {
    await noteBlocked({ word: bad, where: "แชทกองไฟ", room: room.id, actor: maskIp(clientIp(req)), text: `${name}: ${text}` });
    return NextResponse.json({ error: blockedMessage(bad) }, { status: 422 });
  }
  await addChat(room.id, { id: crypto.randomUUID(), name, text, at: Date.now(), cid: clientId });
  return NextResponse.json({ messages: publicChat(await listChat(room.id), clientId) });
}
