import { NextResponse } from "next/server";
import { getOrder, toPreview } from "@/lib/christmas/orders";
import { retrieveCharge } from "@/lib/christmas/omise";
import { checkPaynoiTransaction, paynoiMatches } from "@/lib/christmas/paynoi";
import { chargeMatches, confirmPayment, mayCheckProvider } from "@/lib/christmas/payments";
import { retrieveCheckoutSession, sessionMatches } from "@/lib/christmas/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// ตรวจสถานะกับผู้ให้บริการรับเงินอีกหนึ่งรอบ ค่าเริ่มต้นของ Vercel สั้นเกินไปตอนฐานข้อมูลตอบช้า
export const maxDuration = 60;

// ตรวจสถานะคำสั่งสนับสนุน ถ้าเป็นโหมด gateway จะถาม Omise โดยตรงด้วย (ไม่เชื่อข้อมูลจากฝั่งลูกค้า)
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let order = await getOrder(id);
  if (!order) return NextResponse.json({ error: "ไม่พบคำสั่งนี้" }, { status: 404 });

  const check = order.status === "awaiting_payment" && order.providerRef && (await mayCheckProvider(order.id));
  if (check && order.mode === "gateway") {
    try {
      const charge = await retrieveCharge(order.providerRef);
      if (charge.metadata?.orderId === order.id && chargeMatches(order, charge)) {
        order = (await confirmPayment(order.id, charge.id)) ?? order;
      }
    } catch {
      /* ยังตรวจไม่ได้ ลองใหม่รอบถัดไป */
    }
  }
  if (check && order.status === "awaiting_payment" && order.mode === "paynoi") {
    try {
      const check = await checkPaynoiTransaction(order.providerRef);
      if (paynoiMatches(check, order.payAmountSatang)) order = (await confirmPayment(order.id, order.providerRef)) ?? order;
    } catch {
      /* ยังตรวจไม่ได้ ลองใหม่รอบถัดไป */
    }
  }
  if (check && order.status === "awaiting_payment" && order.mode === "stripe") {
    // หน้าจ่ายสำเร็จไม่ได้ปลดล็อกเอง: ฝั่งเซิร์ฟเวอร์ไปถาม Stripe ด้วยรหัส Session ที่เราเก็บไว้ตอนสร้างคำสั่ง
    // ไม่เชื่อค่าใด ๆ ที่มากับ URL และต้องตรงทั้งรหัสคำสั่ง ยอด และสกุลเงินจึงจะปลดล็อก
    try {
      const s = await retrieveCheckoutSession(order.providerRef);
      if (sessionMatches(order, s)) order = (await confirmPayment(order.id, s.payment_intent || s.id)) ?? order;
    } catch {
      /* ยังตรวจไม่ได้ ลองใหม่รอบถัดไป */
    }
  }
  return NextResponse.json({ order: toPreview(order) }, { headers: { "Cache-Control": "no-store" } });
}
