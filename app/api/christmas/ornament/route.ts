import { NextResponse } from "next/server";
import { clientIp } from "@/lib/clientIp";
import { getRoom } from "@/lib/christmas/rooms";
import { addOrnament, dailyOk, rateOk } from "@/lib/christmas/store";
import { parseOrnament } from "@/lib/christmas/validate";
import { getConfig } from "@/lib/christmas/config";
import { maskIp, writeLog } from "@/lib/christmas/log";
import { ornamentsLeft, releaseOrnamentSlot, reserveOrnamentSlot } from "@/lib/christmas/ornamentQuota";
import { boughtSlots, ownsShape } from "@/lib/christmas/shop";
import { noteBlocked } from "@/lib/christmas/blockStats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// เขียนฐานข้อมูลหลายรอบต่อการแขวนหนึ่งครั้ง ค่าเริ่มต้นของ Vercel สั้นเกินไปตอนฐานข้อมูลตอบช้า
export const maxDuration = 60;

// สิทธิ์ที่เหลือของผู้ใช้ในห้องนี้ (หน้าเว็บใช้แสดง "แขวนได้อีก x ลูก")
export async function GET(req: Request) {
  const url = new URL(req.url);
  const room = getRoom(url.searchParams.get("room"));
  if (!room) return NextResponse.json({ error: "ไม่พบห้องนี้" }, { status: 400 });
  const clientId = (url.searchParams.get("clientId") ?? "").slice(0, 64);
  // โควตาจริง = โควตาฟรีที่แอดมินตั้ง + สิทธิ์ที่แลกมาจากตลาดด้วยเหรียญเทศกาล
  const base = (await getConfig()).activities.ornamentQuota;
  const bought = await boughtSlots(room.id, clientId);
  const limit = base + bought;
  const left = await ornamentsLeft(room.id, clientId, limit);
  return NextResponse.json({ left, limit, base, bought }, { headers: { "Cache-Control": "no-store" } });
}

// แขวนลูกบอลหนึ่งชิ้นในห้องที่เลือก: คนละไม่เกินโควตาที่แอดมินตั้งต่อห้อง และจำกัด 6 ชิ้นต่อนาทีต่อ IP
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
  if (!clientId) return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง ลองรีเฟรชหน้าแล้วแขวนใหม่" }, { status: 400 });
  const ip = clientIp(req);
  if (!(await rateOk(ip, "ornament", 6, Date.now()))) {
    return NextResponse.json({ error: "แขวนบ่อยเกินไป รอสักครู่แล้วลองใหม่" }, { status: 429 });
  }
  const cfg = await getConfig();
  const parsed = parseOrnament(body, cfg.blockedWords);
  if ("error" in parsed) {
    // บันทึกเฉพาะที่โดนคำต้องห้าม (เดิมบันทึกทุกข้อผิดพลาด รวมตำแหน่งบนต้นไม่ถูกต้องด้วย)
    if ("blocked" in parsed && parsed.blocked) {
      await noteBlocked({ word: parsed.blocked, where: "แขวนคำอวยพร", room: room.id, actor: maskIp(ip), text: `${String(body.name ?? "")} / ${String(body.wish ?? "")}` });
    }
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  // รูปทรงพิเศษต้องแลกจากตลาดก่อนถึงใช้ได้ (ห้ามเชื่อฝั่งหน้าเว็บ)
  if (!(await ownsShape(clientId, parsed.value.shape))) {
    return NextResponse.json({ error: "รูปทรงนี้ต้องแลกที่ตลาดคริสต์มาสก่อนถึงใช้ได้" }, { status: 403 });
  }
  const ornament = { ...parsed.value, id: crypto.randomUUID(), createdAt: Date.now() };
  // จองสิทธิ์ก่อนบันทึก ถ้าบันทึกไม่สำเร็จ (ต้นเต็ม) จะคืนสิทธิ์ให้
  const limit = cfg.activities.ornamentQuota + (await boughtSlots(room.id, clientId));
  if (!(await dailyOk(ip, `orn:${room.id}`, 60, Date.now()))) {
    return NextResponse.json({ error: "วันนี้มีการแขวนจากเครือข่ายนี้ในห้องนี้มากเกินไป ลองใหม่พรุ่งนี้นะ" }, { status: 429 });
  }
  if (!(await reserveOrnamentSlot(room.id, clientId, limit))) {
    return NextResponse.json({ error: `แขวนครบ ${limit} ลูกในห้องนี้แล้ว แลกสิทธิ์เพิ่มที่ตลาด หรือไปอวยพรจังหวัดอื่นก็ได้`, left: 0, limit }, { status: 409 });
  }
  if (!(await addOrnament(room.id, ornament))) {
    await releaseOrnamentSlot(room.id, clientId);
    return NextResponse.json({ error: "ห้องนี้แขวนครบทุกต้นแล้ว ขอบคุณทุกคนมาก ๆ" }, { status: 409 });
  }
  await writeLog({ type: "ornament", room: room.id, actor: maskIp(ip), text: `${ornament.name} · ${ornament.shape}/${ornament.color}: ${ornament.wish || "-"}` });
  return NextResponse.json({ ok: true, ornament, left: await ornamentsLeft(room.id, clientId, limit), limit });
}
