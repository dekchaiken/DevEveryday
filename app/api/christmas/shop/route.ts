import { NextResponse } from "next/server";
import { clientIp } from "@/lib/clientIp";
import { getConfig } from "@/lib/christmas/config";
import { getRoom } from "@/lib/christmas/rooms";
import { coinBalance, spendCoins } from "@/lib/christmas/coins";
import { DAILY_SLOT_CAP, PACKS, SPECIAL_PRICE, SPECIAL_SHAPES, addSlots, boughtSlots, boughtToday, isSpecialShape, ownedShapes, ownsShape, unlockShape } from "@/lib/christmas/shop";
import { ornamentsLeft } from "@/lib/christmas/ornamentQuota";

// ใช้เมื่ออ่านค่าตั้งค่าระบบไม่ได้ ร้านจะได้ยังเปิดดูได้
const DEFAULT_QUOTA = 3;
import { rateOk } from "@/lib/christmas/store";
import { maskIp, writeLog } from "@/lib/christmas/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SHAPE_LIST = SPECIAL_SHAPES.map((id) => ({ id, price: SPECIAL_PRICE[id] }));

// ตัวเลขในหน้าร้านเป็นแค่ข้อมูลแสดงผล ถ้าอ่านจากฐานข้อมูลไม่ได้สักตัว
// ไม่ควรทำให้ทั้งร้านเปิดไม่ขึ้น (ของเดิมพังทั้งร้านเพราะอ่านรูปทรงที่ปลดล็อกไม่ได้)
// จึงคืนค่าเท่าที่อ่านได้ แล้วบันทึกตัวที่อ่านไม่ได้ไว้ดูทีหลัง
async function safe<T>(p: Promise<T>, fallback: T, what: string): Promise<T> {
  try {
    return await p;
  } catch (e) {
    console.error(`[shop] อ่าน ${what} ไม่ได้`, e);
    return fallback;
  }
}

async function state(room: string, clientId: string, base: number) {
  const [coins, bought, today, shapes] = await Promise.all([
    safe(coinBalance(clientId), 0, "ยอดเหรียญ"),
    safe(boughtSlots(room, clientId), 0, "สิทธิ์ที่ซื้อไว้"),
    safe(boughtToday(room, clientId), 0, "สิทธิ์ที่ซื้อวันนี้"),
    safe(ownedShapes(clientId), [] as string[], "รูปทรงที่ปลดล็อก"),
  ]);
  return {
    coins,
    bought,
    todayLeft: Math.max(0, DAILY_SLOT_CAP - today),
    left: await safe(ornamentsLeft(room, clientId, base + bought), base + bought, "สิทธิ์แขวนที่เหลือ"),
    limit: base + bought,
    packs: PACKS,
    shapes: SHAPE_LIST,
    owned: shapes,
  };
}

// สถานะร้าน: เหรียญที่มี สิทธิ์ที่ซื้อไว้ และวันนี้ซื้อได้อีกกี่สิทธิ์
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const room = getRoom(q.get("room"));
  if (!room) return NextResponse.json({ error: "ไม่พบห้องนี้" }, { status: 400 });
  const clientId = q.get("clientId") ?? "";
  const cfg = await safe(getConfig(), null, "ตั้งค่าระบบ");
  const base = cfg?.activities.ornamentQuota ?? DEFAULT_QUOTA;
  return NextResponse.json(await state(room.id, clientId, base), { headers: { "Cache-Control": "no-store" } });
}

// แลกสิทธิ์แขวนเพิ่ม: หักเหรียญก่อน แล้วค่อยเพิ่มสิทธิ์ ถ้าเพิ่มไม่สำเร็จจะคืนเหรียญให้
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
  if (!clientId) return NextResponse.json({ error: "ไม่พบรหัสเครื่อง" }, { status: 400 });
  if (!(await rateOk(clientIp(req), "shop", 12, Date.now()))) {
    return NextResponse.json({ error: "ทำรายการบ่อยเกินไป ลองใหม่อีกสักครู่" }, { status: 429 });
  }
  const base = (await getConfig()).activities.ornamentQuota;

  // ซื้อรูปทรงพิเศษ: ปลดล็อกครั้งเดียว ซื้อซ้ำไม่ได้
  const shape = typeof body.shape === "string" ? body.shape : "";
  if (shape) {
    if (!isSpecialShape(shape)) return NextResponse.json({ error: "ไม่มีรูปทรงนี้ในร้าน" }, { status: 400 });
    if (await ownsShape(clientId, shape)) {
      return NextResponse.json({ error: "มีรูปทรงนี้อยู่แล้ว", ...(await state(room.id, clientId, base)) }, { status: 409 });
    }
    const price = SPECIAL_PRICE[shape];
    const paidShape = await spendCoins(clientId, price);
    if (!paidShape.ok) {
      return NextResponse.json({ error: `เหรียญไม่พอ ต้องใช้ ${price} เหรียญ`, ...(await state(room.id, clientId, base)) }, { status: 409 });
    }
    await unlockShape(clientId, shape);
    await writeLog({ type: "order", room: room.id, actor: maskIp(clientIp(req)), text: `ปลดล็อกรูปทรง ${shape} · ${price} เหรียญ` });
    return NextResponse.json({ ok: true, shape, ...(await state(room.id, clientId, base)) });
  }

  const pack = PACKS.find((p) => p.slots === Number(body.slots));
  if (!pack) return NextResponse.json({ error: "ไม่มีแพ็คนี้" }, { status: 400 });

  const today = await boughtToday(room.id, clientId);
  if (today + pack.slots > DAILY_SLOT_CAP) {
    const leftToday = Math.max(0, DAILY_SLOT_CAP - today);
    return NextResponse.json(
      { error: leftToday ? `วันนี้แลกได้อีก ${leftToday} สิทธิ์ เลือกแพ็คเล็กลงนะ` : "วันนี้แลกครบ 5 สิทธิ์แล้ว พรุ่งนี้มาใหม่ได้", ...(await state(room.id, clientId, base)) },
      { status: 409 },
    );
  }
  const paid = await spendCoins(clientId, pack.price);
  if (!paid.ok) {
    return NextResponse.json({ error: `เหรียญไม่พอ ต้องใช้ ${pack.price} เหรียญ`, ...(await state(room.id, clientId, base)) }, { status: 409 });
  }
  await addSlots(room.id, clientId, pack.slots);
  await writeLog({ type: "order", room: room.id, actor: maskIp(clientIp(req)), text: `แลกสิทธิ์แขวน ${pack.slots} สิทธิ์ · ${pack.price} เหรียญ` });
  return NextResponse.json({ ok: true, got: pack.slots, ...(await state(room.id, clientId, base)) });
}
