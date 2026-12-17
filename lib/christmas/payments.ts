import { parseSkyStyle, SKY_SHOW_MS } from "@/lib/christmas/skyStyle";
// ยืนยันการชำระเงินหนึ่งครั้ง: ทำเครื่องหมายว่าจ่ายแล้ว และส่งข้อความขึ้นท้องฟ้าของห้องนั้น
// เรียกได้หลายครั้งโดยไม่เกิดผลซ้ำ (จะส่งข้อความเฉพาะการยืนยันแรก)
import { enqueueEvent } from "@/lib/christmas/store";
import { getOrder, markPaid } from "@/lib/christmas/orders";
import type { OmiseCharge } from "@/lib/christmas/omise";
import { writeLog } from "@/lib/christmas/log";
import { placePaidDecor } from "@/lib/christmas/decor";
import { notifyAdmin } from "@/lib/christmas/notify";
import { cmd, storeConfigured } from "@/lib/redis";

// กันการยืนยันซ้อนกัน: webhook ของผู้ให้บริการกับหน้าเว็บที่ถามสถานะอาจมาถึงพร้อมกัน
// ใครได้ล็อกก่อนคนนั้นยืนยัน อีกฝ่ายแค่อ่านสถานะล่าสุด (ไม่วางตุ๊กตาซ้ำ ไม่ส่งข้อความขึ้นจอซ้ำ)
const memLocks = new Set<string>();
async function lockOrder(orderId: string): Promise<boolean> {
  if (!storeConfigured()) {
    if (memLocks.has(orderId)) return false;
    memLocks.add(orderId);
    return true;
  }
  return (await cmd<string | null>("SET", `xmas:order:${orderId}:confirm`, "1", "NX", "EX", 120)) === "OK";
}
async function unlockOrder(orderId: string) {
  if (!storeConfigured()) return void memLocks.delete(orderId);
  await cmd("DEL", `xmas:order:${orderId}:confirm`);
}

// จำกัดการถามสถานะจากผู้ให้บริการ: ต่อคำสั่งไม่เกินครั้งละ 4 วินาที (หน้าเว็บถามทุก 3 วินาที และอาจเปิดหลายแท็บ)
const memChecks = new Map<string, number>();
export async function mayCheckProvider(orderId: string): Promise<boolean> {
  if (!storeConfigured()) {
    const last = memChecks.get(orderId) ?? 0;
    if (Date.now() - last < 4000) return false;
    memChecks.set(orderId, Date.now());
    return true;
  }
  return (await cmd<string | null>("SET", `xmas:order:${orderId}:check`, "1", "NX", "PX", 4000)) === "OK";
}

// ตรวจว่าใบเรียกเก็บเงินจาก Omise ตรงกับคำสั่งซื้อจริง ทั้งสถานะ ยอด (สตางค์) และสกุลเงิน
export function chargeMatches(order: { amount: number }, charge: OmiseCharge): boolean {
  return charge.status === "successful" && charge.amount === Math.round(order.amount * 100) && (charge.currency ?? "").toLowerCase() === "thb";
}

export async function confirmPayment(orderId: string, providerRef: string) {
  const before = await getOrder(orderId);
  if (!before || before.status === "paid") return before;
  if (!(await lockOrder(orderId))) return getOrder(orderId);
  try {
    return await confirmLocked(orderId, providerRef);
  } catch (err) {
    // ยืนยันไม่สำเร็จ: ปลดล็อกให้ลองใหม่ได้ (webhook จะส่งซ้ำ หรือแอดมินกดยืนยันเอง)
    await unlockOrder(orderId);
    throw err;
  } finally {
    if (!storeConfigured()) memLocks.delete(orderId);
  }
}

async function confirmLocked(orderId: string, providerRef: string) {
  const now = Date.now();
  const paid = await markPaid(orderId, providerRef, now);
  if (paid) await writeLog({ type: "paid", room: paid.room, actor: paid.mode, text: `ชำระแล้ว ฿${paid.amount} · ${paid.name} (${paid.kind})` });
  // การชำระอัตโนมัติแจ้งเตือนเข้า Discord ทันที (การยืนยันด้วยมือแอดมินรู้อยู่แล้วจึงไม่แจ้ง)
  if (paid && paid.mode !== "manual") {
    const via = paid.mode === "stripe" ? "Stripe" : paid.mode === "paynoi" ? "paynoi" : "Omise";
    const what = paid.kind === "giant" ? "บ้านหิมะ Exclusive" : paid.kind === "decor" ? "ตุ๊กตา Exclusive" : paid.kind === "message" ? "ข้อความขึ้นจอ" : "สนับสนุนทีม";
    await notifyAdmin(`💰 มีคนจ่ายเงินแล้ว ฿${paid.amount} ผ่าน ${via}\n· ${what} · โดย ${paid.name}\n· ห้อง ${paid.room} · รหัส ${paid.id.slice(0, 8)}`);
  }
  if (paid && paid.kind === "decor" && paid.decor) {
    const placed = await placePaidDecor(paid.room, paid.id, paid.name, paid.social ?? {}, paid.decor);
    await writeLog({
      type: "decor",
      room: paid.room,
      actor: paid.mode,
      text: placed ? `ตุ๊กตา Exclusive ${paid.name} วางช่อง ${placed.decor.slot + 1}${placed.moved ? " (ช่องที่เลือกถูกแย่งไปก่อน ย้ายให้อัตโนมัติ)" : ""}` : `ตุ๊กตา Exclusive ${paid.name} วางไม่ได้ ไม่มีช่องว่าง`,
    });
  }
  // ข้อความขึ้นท้องฟ้าเฉพาะแบบข้อความอวยพรขึ้นจอ ข้อความของตุ๊กตายักษ์อยู่บนป้ายเท่านั้น
  if (paid && paid.kind === "message") {
    await enqueueEvent(
      paid.room,
      {
        kind: "message",
        text: paid.message.trim() || "ขอให้ทุกคนมีความสุขในวันคริสต์มาส",
        by: paid.name,
        color: "gold",
        theme: paid.style?.theme ?? paid.theme ?? "fireworks",
        style: parseSkyStyle(paid.style, paid.theme),
        duration: SKY_SHOW_MS,
      },
      now,
    );
  }
  return paid;
}
