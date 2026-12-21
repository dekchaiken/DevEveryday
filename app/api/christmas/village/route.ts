import { NextResponse } from "next/server";
import { clientIp } from "@/lib/clientIp";
import { getRoom } from "@/lib/christmas/rooms";
import { rateOk } from "@/lib/christmas/store";
import { clean, hasBlocked } from "@/lib/christmas/validate";
import { getConfig } from "@/lib/christmas/config";
import { maskIp, writeLog } from "@/lib/christmas/log";
import { NAME_MAX, parseThumb, parseWork } from "@/lib/christmas/villageWork";
import { indexOf, listPage, mySculpture, saveSculpture } from "@/lib/christmas/villageStore";
import { sanitizeSocial } from "@/lib/christmas/social";
import { blockedMessage, findBlocked } from "@/lib/christmas/validate";
import { noteBlocked } from "@/lib/christmas/blockStats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// งานหนึ่งชิ้นปกติไม่กี่สิบ KB ที่ 4000 แปรงราว 200 KB บวกรูปย่อ ให้เผื่อไว้แต่ไม่ปล่อยไม่จำกัด
const BODY_MAX = 400_000;

// ตุ๊กตาช่วงหนึ่งของหมู่บ้าน (หน้าหมู่บ้านดึงทีละช่วงตามที่เลื่อนไป ไม่โหลดทั้งหมู่บ้านทีเดียว)
//   offset/limit  ช่วงตามลำดับที่ตั้ง (ตัวแรกอยู่หัวถนน)
//   around=<id>   เปิดช่วงรอบตัวนั้น (มาจากตารางอันดับหรือลิงก์ focus)
//   newest=1      ช่วงท้ายสุด ใหม่สุดก่อน (หน้าแอดมิน)
//   clientId      บอกด้วยว่าตัวของผู้ถามคือตัวไหน อยู่ตำแหน่งไหน
export async function GET(req: Request) {
  const url = new URL(req.url);
  const room = getRoom(url.searchParams.get("room"));
  if (!room) return NextResponse.json({ error: "ไม่พบหมู่บ้านนี้" }, { status: 400 });
  const clientId = (url.searchParams.get("clientId") ?? "").slice(0, 80);
  const limit = Math.max(1, Math.min(300, Number(url.searchParams.get("limit")) || 120));
  const mine = await mySculpture(room.id, clientId);
  const mineIndex = mine ? await indexOf(room.id, mine) : -1;
  let offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
  const around = (url.searchParams.get("around") ?? "").slice(0, 64);
  let focusIndex = -1;
  if (around) {
    focusIndex = await indexOf(room.id, around);
    if (focusIndex >= 0) offset = Math.max(0, focusIndex - Math.floor(limit / 2));
  } else if (url.searchParams.get("start") === "mine" && mineIndex >= 0) {
    focusIndex = mineIndex;
    offset = Math.max(0, mineIndex - Math.floor(limit / 2));
  }
  if (url.searchParams.get("newest") === "1") {
    const head = await listPage(room.id, 0, 1);
    offset = Math.max(0, head.total - limit);
    const page = await listPage(room.id, offset, limit);
    return NextResponse.json({ ...page, items: page.items.reverse(), mine, mineIndex }, { headers: { "Cache-Control": "no-store" } });
  }
  const page = await listPage(room.id, offset, limit);
  return NextResponse.json({ ...page, mine, mineIndex, focusIndex }, { headers: { "Cache-Control": "no-store" } });
}

// บันทึกตุ๊กตาลงหมู่บ้าน (คนละหนึ่งตัวต่อหมู่บ้าน บันทึกซ้ำ = แก้ตัวเดิม)
export async function POST(req: Request) {
  const text = await req.text().catch(() => "");
  if (!text || text.length > BODY_MAX) return NextResponse.json({ error: "งานใหญ่เกินที่รับได้" }, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const room = getRoom(typeof body.room === "string" ? body.room : null);
  if (!room) return NextResponse.json({ error: "ไม่พบหมู่บ้านนี้" }, { status: 400 });

  const ip = clientIp(req);
  if (!(await rateOk(ip, "village", 10, Date.now()))) {
    return NextResponse.json({ error: "บันทึกบ่อยเกินไป รอสักครู่แล้วลองใหม่" }, { status: 429 });
  }
  const clientId = typeof body.clientId === "string" ? body.clientId.slice(0, 80) : "";
  if (!clientId) return NextResponse.json({ error: "ไม่พบตัวตนของผู้เล่น ลองรีเฟรชหน้าแล้วลองใหม่" }, { status: 400 });

  const name = clean(body.name, NAME_MAX);
  if (!name) return NextResponse.json({ error: "ตั้งชื่อตุ๊กตาก่อนนะ" }, { status: 400 });
  const cfg = await getConfig();
  const bad = findBlocked(name, cfg.blockedWords);
  if (bad) {
    await noteBlocked({ word: bad, where: "หมู่บ้านปั้นหิมะ", room: room.id, actor: maskIp(ip), text: name });
    return NextResponse.json({ error: blockedMessage(bad, "ชื่อมีคำที่ไม่เหมาะสม") }, { status: 400 });
  }
  const parsed = parseWork(body.work);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const thumb = parseThumb(body.thumb);
  if (!thumb) return NextResponse.json({ error: "รูปตัวอย่างไม่ถูกต้อง ลองบันทึกใหม่" }, { status: 400 });

  // IG จากโปรไฟล์ (ไม่บังคับ) ผ่านตัวกรองเดียวกับลูกบอลในลานหลัก ใช้ติดต่อผู้ชนะประกวด
  const ig = sanitizeSocial(body.social, (s) => hasBlocked(s, cfg.blockedWords))?.ig;
  const res = await saveSculpture(room.id, clientId, name, parsed.work, thumb, ig);
  if (!res.ok) return NextResponse.json({ error: "หมู่บ้านนี้เต็มแล้ว ลองไปตั้งที่จังหวัดอื่นได้" }, { status: 409 });
  await writeLog({
    type: "decor",
    room: room.id,
    actor: maskIp(ip),
    text: `${name} ${res.created ? "ตั้ง" : "แก้"}ตุ๊กตาในหมู่บ้านปั้นหิมะ (${parsed.strokes.length} แปรง ${parsed.work.items.length} ของ)`,
  });
  return NextResponse.json({ ok: true, id: res.id, v: res.v, created: res.created });
}
