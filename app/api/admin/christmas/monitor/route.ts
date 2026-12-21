import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/adminGuard";
import { listOrders, type Order } from "@/lib/christmas/orders";
import { roomCounts, statDay, visitStats } from "@/lib/christmas/store";
import { ROOMS } from "@/lib/christmas/rooms";
import { CHANNELS, channelOf } from "@/lib/christmas/channels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// หน้า monitor เรียลไทม์ของแอดมิน: รายรับ คนออนไลน์ ผู้เข้าชม และคำสั่งล่าสุด ในการเรียกเดียว
// ทั้งหมดใช้ราว 20 คำสั่งฐานข้อมูลต่อครั้ง (ออนไลน์ 2 · ผู้เข้าชม 17 · คำสั่งซื้อ 2 ซึ่งแคช 15 วินาที)
let orderCache: { at: number; p: Promise<Order[]> } | null = null;
function recentOrders(now: number): Promise<Order[]> {
  if (!orderCache || now - orderCache.at > 15000) {
    const p = listOrders(2000);
    orderCache = { at: now, p };
    p.catch(() => (orderCache = null));
  }
  return orderCache.p;
}

const thaiHour = (t: number) => new Date(t + 7 * 3600_000).getUTCHours();
const nameOf = (id: string) => ROOMS.find((r) => r.id === id)?.name ?? id;

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const now = Date.now();
  const [counts, visits, orders] = await Promise.all([roomCounts(now), visitStats(now), recentOrders(now)]);

  const today = statDay(now);
  const yday = statDay(now - 86400_000);
  const paid = orders.filter((o) => o.status === "paid" && o.paidAt);
  const on = (o: Order) => statDay(o.paidAt!);
  const sum = (xs: Order[]) => xs.reduce((a, o) => a + o.amount, 0);
  const paidToday = paid.filter((o) => on(o) === today);
  const paidYday = paid.filter((o) => on(o) === yday);
  // เมื่อวาน ณ เวลาเดียวกัน (ไว้เทียบว่าวันนี้มาเร็วกว่าหรือช้ากว่า)
  const sinceMidnight = (now + 7 * 3600_000) % 86400_000;
  const ydaySameTime = paidYday.filter((o) => (o.paidAt! + 7 * 3600_000) % 86400_000 <= sinceMidnight);
  const hours = (xs: Order[]) => {
    const h = Array.from({ length: 24 }, () => 0);
    for (const o of xs) h[thaiHour(o.paidAt!)] += o.amount;
    return h;
  };
  const days = Array.from({ length: 14 }, (_, i) => statDay(now - (13 - i) * 86400_000)).map((day) => {
    const xs = paid.filter((o) => on(o) === day);
    return { day, amount: sum(xs), count: xs.length };
  });
  const byChannel = (xs: Order[]) =>
    CHANNELS.map((c) => {
      const ys = xs.filter((o) => channelOf(o) === c.id);
      return { id: c.id, label: c.label, amount: sum(ys), count: ys.length };
    });
  const created = orders.filter((o) => statDay(o.createdAt) === today);
  const rank = (rec: Record<string, number>, n: number) =>
    Object.entries(rec)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([id, v]) => ({ id, name: nameOf(id), n: v }));

  return NextResponse.json(
    {
      now,
      online: { total: Object.values(counts).reduce((a, b) => a + b, 0), rooms: rank(counts, 10), activeRooms: Object.values(counts).filter((n) => n > 0).length },
      visitors: {
        today: visits.days[13].visitors,
        yesterday: visits.days[12].visitors,
        days: visits.days,
        hoursToday: visits.hoursToday,
        hoursYesterday: visits.hoursYesterday,
        sessionsToday: visits.sessionsToday,
        topRooms: rank(visits.roomsToday, 8),
      },
      revenue: {
        today: { amount: sum(paidToday), count: paidToday.length },
        yesterday: { amount: sum(paidYday), count: paidYday.length },
        ydaySameTime: sum(ydaySameTime),
        all: { amount: sum(paid), count: paid.length },
        hoursToday: hours(paidToday),
        hoursYesterday: hours(paidYday),
        days,
        channelsToday: byChannel(paidToday),
        channelsAll: byChannel(paid),
      },
      orders: {
        awaiting: orders.filter((o) => o.status === "awaiting_payment").length,
        createdToday: created.length,
        paidOfCreatedToday: created.filter((o) => o.status === "paid").length,
        recent: orders.slice(0, 14).map((o) => ({
          id: o.id.slice(0, 8),
          channel: channelOf(o),
          amount: o.amount,
          name: o.name,
          room: nameOf(o.room),
          status: o.status,
          at: o.paidAt ?? o.createdAt,
        })),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
