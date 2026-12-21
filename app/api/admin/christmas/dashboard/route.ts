import { NextResponse } from "next/server";
import { getConfig } from "@/lib/christmas/config";
import { ROOMS, ROOM_CAPACITY } from "@/lib/christmas/rooms";
import { listOrders } from "@/lib/christmas/orders";
import { persistent, roomCounts, roomTotals } from "@/lib/christmas/store";
import { GIANT_CAPACITY } from "@/lib/christmas/slots";
import { alertsConfigured } from "@/lib/christmas/notify";
import { stripeConfigured, stripeTestMode, stripeWebhookConfigured } from "@/lib/christmas/stripe";
import { paynoiConfigured } from "@/lib/christmas/paynoi";
import { summarizeChannels } from "@/lib/christmas/channels";
import { adminDenied } from "@/lib/adminGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ข้อมูลภาพรวมระบบคริสต์มาสสำหรับหน้า admin
export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const now = Date.now();
  const [config, counts, orders, totals] = await Promise.all([getConfig(), roomCounts(now), listOrders(1000), roomTotals()]);
  const rooms = ROOMS.map((r) => ({
    id: r.id,
    name: r.name,
    online: counts[r.id] ?? 0,
    capacity: ROOM_CAPACITY,
    ornaments: totals[r.id]?.ornaments ?? 0,
    giants: totals[r.id]?.giants ?? 0,
  }));
  const paid = orders.filter((o) => o.status === "paid");
  const awaiting = orders.filter((o) => o.status === "awaiting_payment");
  const env = {
    storage: persistent(),
    omise: Boolean(process.env.OMISE_SECRET_KEY),
    promptpay: Boolean(process.env.XMAS_PROMPTPAY_ID),
    alerts: alertsConfigured(),
    stripe: stripeConfigured(),
    stripeHook: stripeWebhookConfigured(),
    stripeTest: stripeTestMode(),
    paynoi: paynoiConfigured(),
  };
  return NextResponse.json({
    config,
    env,
    totals: {
      online: rooms.reduce((s, r) => s + r.online, 0),
      ornaments: rooms.reduce((s, r) => s + r.ornaments, 0),
      revenue: paid.reduce((s, o) => s + o.amount, 0),
      giantTaken: rooms.reduce((s, r) => s + r.giants, 0),
      giantCapacity: GIANT_CAPACITY * rooms.length,
      paidCount: paid.length,
      awaitingCount: awaiting.length,
    },
    rooms,
    // ยอดแยกตามที่มา คิดจากคำสั่งล่าสุด 1,000 รายการ
    channels: summarizeChannels(orders),
    orders: orders.slice(0, 300).map((o) => ({
      id: o.id,
      room: o.room,
      kind: o.kind,
      source: o.source,
      amount: o.amount,
      name: o.name,
      message: o.message,
      mode: o.mode,
      status: o.status,
      createdAt: o.createdAt,
      paidAt: o.paidAt,
      providerRef: o.providerRef,
    })),
  });
}
