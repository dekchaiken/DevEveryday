import { NextResponse } from "next/server";
import { getOrder } from "@/lib/christmas/orders";
import { confirmPayment } from "@/lib/christmas/payments";
import { refundOrder } from "@/lib/christmas/refund";
import { retrieveCheckoutSession, sessionMatches, verifyStripeSignature, type StripeSession } from "@/lib/christmas/stripe";
import { writeLog } from "@/lib/christmas/log";
import { notifyAdmin } from "@/lib/christmas/notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// ยืนยันการชำระและบันทึกผลหลายรอบ ค่าเริ่มต้นของ Vercel สั้นเกินไปตอนฐานข้อมูลตอบช้า
export const maxDuration = 60;

// รับแจ้งเตือนจาก Stripe
//
// กฎสำคัญสามข้อ
// 1. เช็กลายเซ็นจาก body ดิบก่อนเสมอ ไม่ผ่านตอบ 400 แล้วจบ ไม่งั้นใครก็ยิงข้อความปลอมมาปลดล็อกได้
// 2. ไม่เชื่อยอดเงินที่มาในเนื้อความ ดึง Checkout Session จาก Stripe อีกรอบแล้วเทียบกับคำสั่งซื้อจริง
// 3. ปลดล็อกได้ครั้งเดียวต่อคำสั่ง ต่อให้ Stripe ส่งเหตุการณ์เดิมซ้ำ (confirmPayment กันซ้ำให้อยู่แล้ว)
type StripeEvent = {
  id?: string;
  type?: string;
  data?: { object?: Record<string, unknown> };
};

export async function POST(req: Request) {
  // ต้องอ่านเป็นข้อความดิบก่อน parse ไม่งั้นลายเซ็นจะไม่ตรง
  const raw = await req.text();
  const sig = req.headers.get("stripe-signature");
  const check = await verifyStripeSignature(raw, sig, process.env.STRIPE_WEBHOOK_SECRET);
  if (!check.ok) {
    return NextResponse.json({ error: "ลายเซ็นไม่ถูกต้อง", reason: check.reason }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(raw) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "อ่านข้อมูลไม่ได้" }, { status: 400 });
  }

  try {
    switch (event.type) {
      // จ่ายด้วยบัตรเสร็จทันที ส่วนพร้อมเพย์บางครั้งมาทีหลังเป็น async_payment_succeeded
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await fulfill(event.data?.object as StripeSession | undefined);
        break;
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed":
        await markNotPaid(event.data?.object as StripeSession | undefined, event.type);
        break;
      case "charge.refunded":
        await handleRefund(event.data?.object as Record<string, unknown> | undefined);
        break;
      default:
        break; // เหตุการณ์อื่นไม่ต้องทำอะไร แต่ตอบ 200 เพื่อไม่ให้ Stripe ส่งซ้ำ
    }
  } catch {
    // ตอบ 500 เพื่อให้ Stripe ลองส่งใหม่ (การปลดล็อกกันซ้ำอยู่แล้วจึงส่งซ้ำได้ปลอดภัย)
    return NextResponse.json({ error: "ทำรายการไม่สำเร็จ" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

async function fulfill(obj: StripeSession | undefined) {
  const orderId = obj?.metadata?.orderId ?? obj?.client_reference_id ?? "";
  if (!orderId || !obj?.id) return;
  const order = await getOrder(orderId);
  if (!order) return;
  if (order.status === "paid") return; // ปลดล็อกไปแล้ว ไม่ทำซ้ำ

  // ไม่เชื่อยอดในเนื้อความเว็บฮุก ถามจาก Stripe อีกรอบด้วยคีย์ลับ
  const s = await retrieveCheckoutSession(obj.id);
  if (!sessionMatches(order, s)) {
    await writeLog({
      type: "paid",
      room: order.room,
      actor: "stripe",
      text: `ไม่ปลดล็อก: ข้อมูลจาก Stripe ไม่ตรงกับคำสั่ง ${order.id} (สถานะ ${s.payment_status ?? "-"} ยอด ${s.amount_total ?? "-"} ${s.currency ?? "-"} ควรเป็น ${Math.round(order.amount * 100)} thb)`,
    });
    return;
  }
  await confirmPayment(order.id, s.payment_intent || s.id);
}

async function markNotPaid(obj: StripeSession | undefined, type: string) {
  const orderId = obj?.metadata?.orderId ?? obj?.client_reference_id ?? "";
  if (!orderId) return;
  const order = await getOrder(orderId);
  if (!order || order.status === "paid") return;
  await writeLog({
    type: "order",
    room: order.room,
    actor: "stripe",
    text: `${type === "checkout.session.expired" ? "หน้าจ่ายเงินหมดอายุ" : "ชำระไม่สำเร็จ"} · ${order.name} ฿${order.amount}`,
  });
}

// คืนเงินจากหน้า Dashboard ของ Stripe: ยกเลิกคำสั่งและเก็บของที่ให้ไปแล้วคืน
async function handleRefund(charge: Record<string, unknown> | undefined) {
  const meta = (charge?.metadata ?? {}) as Record<string, string>;
  const orderId = meta.orderId ?? "";
  if (!orderId) return;
  const result = await refundOrder(orderId, "stripe");
  if (result.changed) {
    await notifyAdmin(`↩️ คืนเงินแล้ว ฿${result.order?.amount ?? "-"} · ${result.order?.name ?? "-"} · สิทธิ์ที่ให้ไปถูกเก็บคืนแล้ว`);
  }
}
