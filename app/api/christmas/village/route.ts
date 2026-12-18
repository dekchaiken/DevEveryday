import { NextResponse } from "next/server";
import { clientIp } from "@/lib/clientIp";
import { getRoom } from "@/lib/christmas/rooms";
import { rateOk } from "@/lib/christmas/store";
import { clean, hasBlocked } from "@/lib/christmas/validate";
import { getConfig } from "@/lib/christmas/config";
import { maskIp, writeLog } from "@/lib/christmas/log";
import { NAME_MAX, parseThumb, parseWork } from "@/lib/christmas/villageWork";
import { listSculptures, mySculpture, saveSculpture } from "@/lib/christmas/villageStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// งานหนึ่งชิ้นปกติไม่กี่สิบ KB ที่ 4000 แปรงราว 200 KB บวกรูปย่อ ให้เผื่อไว้แต่ไม่ปล่อยไม่จำกัด
const BODY_MAX = 400_000;

// รายชื่อตุ๊กตาทั้งหมู่บ้าน (ไม่มีงานปั้นกับรูปย่อ ดึงแยกทีละตัว) และตัวของผู้ถาม
export async function GET(req: Request) {
  const url = new URL(req.url);
  const room = getRoom(url.searchParams.get("room"));
  if (!room) return NextResponse.json({ error: "ไม่พบหมู่บ้านนี้" }, { status: 400 });
  const clientId = (url.searchParams.get("clientId") ?? "").slice(0, 80);
  const [items, mine] = await Promise.all([listSculptures(room.id), mySculpture(room.id, clientId)]);
  return NextResponse.json({ items, mine }, { headers: { "Cache-Control": "no-store" } });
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
  if (hasBlocked(name, cfg.blockedWords)) {
    await writeLog({ type: "blocked", room: room.id, actor: maskIp(ip), text: `หมู่บ้านปั้นหิมะ: ${name}` });
    return NextResponse.json({ error: "ชื่อมีคำที่ไม่เหมาะสม" }, { status: 400 });
  }
  const parsed = parseWork(body.work);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const thumb = parseThumb(body.thumb);
  if (!thumb) return NextResponse.json({ error: "รูปตัวอย่างไม่ถูกต้อง ลองบันทึกใหม่" }, { status: 400 });

  const res = await saveSculpture(room.id, clientId, name, parsed.work, thumb);
  if (!res.ok) return NextResponse.json({ error: "หมู่บ้านนี้เต็มแล้ว ลองไปตั้งที่จังหวัดอื่นได้" }, { status: 409 });
  await writeLog({
    type: "decor",
    room: room.id,
    actor: maskIp(ip),
    text: `${name} ${res.created ? "ตั้ง" : "แก้"}ตุ๊กตาในหมู่บ้านปั้นหิมะ (${parsed.strokes.length} แปรง ${parsed.work.items.length} ของ)`,
  });
  return NextResponse.json({ ok: true, id: res.id, v: res.v, created: res.created });
}
