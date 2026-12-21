// แจ้งเตือนแอดมินเป็นการ์ด: คำสั่งใหม่ (สีทอง) · ได้รับเงิน (สีเขียว พร้อมยอดวันนี้ ยอดรวม และแยกตามที่มา) · คืนเงิน (สีแดง)
// ข้อความในการ์ดมาจากผู้ใช้บางส่วน (ชื่อ) จึงตัดความยาวและไม่เปิดการแท็กคนใน Discord (allowed_mentions ว่าง)
import { CHANNELS, channelLabel, channelOf } from "./channels";
import { listOrders, type Order } from "./orders";
import { notifyCard } from "./notify";
import { getRoom } from "./rooms";

const GOLD = 0xd9a93a;
const GREEN = 0x2fa865;
const RED = 0xc0354c;

const baht = (n: number) => `฿${n.toLocaleString("th-TH", { maximumFractionDigits: 2 })}`;
const thaiDay = (t: number) => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
const roomName = (id: string) => getRoom(id)?.name ?? id;
const via = (mode: Order["mode"]) => (mode === "paynoi" ? "paynoi (อัตโนมัติ)" : mode === "stripe" ? "Stripe" : mode === "gateway" ? "Omise" : "ยืนยันด้วยมือ");
const who = (name: string) => name.replace(/[`*_~|>]/g, "").slice(0, 40) || "-";
// ยอดที่ลูกค้าโอนจริง (paynoi มีเศษสตางค์) ถ้าไม่มีใช้ยอดเต็มบาท
const payText = (o: Order) => (o.payAmountSatang ? baht(Math.round(o.payAmountSatang) / 100) : baht(o.amount));

export async function alertNewOrder(o: Order, label: string, how: string): Promise<void> {
  await notifyCard(
    `คำสั่งใหม่ ${baht(o.amount)} · ${label} · รอชำระ`,
    {
      title: `คำสั่งใหม่ · ${label}`,
      description: `**${baht(o.amount)}** · รอลูกค้าชำระ`,
      color: GOLD,
      fields: [
        { name: "ผู้สั่ง", value: who(o.name), inline: true },
        { name: "ห้อง", value: roomName(o.room), inline: true },
        // paynoi บวกเศษสตางค์ให้แต่ละรายการ ยอดโอนจริงจึงไม่เท่ายอดเต็ม
        { name: o.payAmountSatang ? "ยอดโอนจริง" : "วิธีชำระ", value: o.payAmountSatang ? payText(o) : how, inline: true },
        ...(o.payAmountSatang ? [{ name: "วิธีชำระ", value: how, inline: false }] : []),
      ],
      footer: `รหัส ${o.id.slice(0, 8)} · จะแจ้งอีกครั้งเมื่อเงินเข้า`,
      timestamp: o.createdAt,
    },
    `มีคำสั่งใหม่ ${label} ${baht(o.amount)} · ${o.name} · ห้อง ${roomName(o.room)} · ${how}`,
  );
}

// สรุปยอดจากคำสั่งล่าสุด (สูงสุด 2,000 รายการ เกินกว่านี้ตัวเลขรวมจะนับแค่ 2,000 รายการล่าสุด)
async function totals(now: number) {
  const orders = await listOrders(2000);
  const today = thaiDay(now);
  const paid = orders.filter((o) => o.status === "paid");
  const todays = paid.filter((o) => thaiDay(o.paidAt ?? o.createdAt) === today);
  const sum = (xs: Order[]) => xs.reduce((a, o) => a + o.amount, 0);
  const byChannel = CHANNELS.map((c) => {
    const xs = paid.filter((o) => channelOf(o) === c.id);
    return { label: c.label, count: xs.length, amount: sum(xs) };
  }).filter((r) => r.count > 0);
  return {
    todayAmount: sum(todays),
    todayCount: todays.length,
    allAmount: sum(paid),
    allCount: paid.length,
    awaiting: orders.filter((o) => o.status === "awaiting_payment").length,
    byChannel,
  };
}

export async function alertPaid(o: Order): Promise<void> {
  const label = channelLabel(o);
  const t = await totals(Date.now()).catch(() => null);
  const fields = [
    { name: "ผู้จ่าย", value: who(o.name), inline: true },
    { name: "ห้อง", value: roomName(o.room), inline: true },
    { name: "ช่องทาง", value: via(o.mode), inline: true },
  ];
  if (t) {
    fields.push(
      { name: "ยอดวันนี้", value: `**${baht(t.todayAmount)}**\n${t.todayCount.toLocaleString("th-TH")} รายการ`, inline: true },
      { name: "ยอดรวมทั้งหมด", value: `**${baht(t.allAmount)}**\n${t.allCount.toLocaleString("th-TH")} รายการ`, inline: true },
      { name: "รอชำระอยู่", value: `${t.awaiting.toLocaleString("th-TH")} รายการ`, inline: true },
    );
    // แยกตามที่มาเป็นช่องย่อยเรียงเป็นตาราง (ตัวอักษรไทยมีสระบนล่าง จัดคอลัมน์ในบล็อกโค้ดไม่ตรง)
    if (t.byChannel.length) {
      fields.push({ name: "\u200b", value: "**แยกตามที่มา (ยอดรวมทั้งหมด)**", inline: false });
      for (const r of t.byChannel) fields.push({ name: r.label, value: `${baht(r.amount)} · ${r.count.toLocaleString("th-TH")} รายการ`, inline: true });
    }
  }
  await notifyCard(
    `ได้รับเงิน ${payText(o)} · ${label}${t ? ` · วันนี้รวม ${baht(t.todayAmount)}` : ""}`,
    {
      title: `ได้รับเงินแล้ว · ${label}`,
      description: `**${payText(o)}**`,
      color: GREEN,
      fields,
      footer: `รหัส ${o.id.slice(0, 8)}`,
      timestamp: o.paidAt ?? Date.now(),
    },
    `มีคนจ่ายเงินแล้ว ${payText(o)} ผ่าน ${via(o.mode)}\n· ${label} · โดย ${o.name}\n· ห้อง ${roomName(o.room)} · รหัส ${o.id.slice(0, 8)}${t ? `\n· วันนี้รวม ${baht(t.todayAmount)} (${t.todayCount}) · ทั้งหมด ${baht(t.allAmount)} (${t.allCount})` : ""}`,
  );
}

export async function alertRefund(o: { amount?: number; name?: string } | undefined | null): Promise<void> {
  const amount = o?.amount ?? 0;
  await notifyCard(
    `คืนเงินแล้ว ${baht(amount)}`,
    {
      title: "คืนเงินแล้ว",
      description: `**${baht(amount)}** · ${who(o?.name ?? "-")}\nสิทธิ์ที่ให้ไปถูกเก็บคืนแล้ว`,
      color: RED,
    },
    `คืนเงินแล้ว ${baht(amount)} · ${o?.name ?? "-"} · สิทธิ์ที่ให้ไปถูกเก็บคืนแล้ว`,
  );
}

// ปุ่ม "ทดสอบแจ้งเตือน" ในหน้าแอดมิน: ส่งการ์ดตัวอย่างพร้อมยอดจริงตอนนี้ ให้เห็นหน้าตาก่อนมีคนจ่ายจริง
export async function alertTest(): Promise<boolean> {
  const t = await totals(Date.now()).catch(() => null);
  return notifyCard(
    "ทดสอบการแจ้งเตือนจากหลังบ้านคริสต์มาส",
    {
      title: "ทดสอบการแจ้งเตือน",
      description: "ถ้าเห็นการ์ดนี้ แปลว่าเว็บฮุกใช้งานได้ คำสั่งใหม่จะเป็นการ์ดสีทอง เงินเข้าเป็นสีเขียว คืนเงินเป็นสีแดง",
      color: GOLD,
      fields: t
        ? [
            { name: "ยอดวันนี้", value: `**${baht(t.todayAmount)}**\n${t.todayCount} รายการ`, inline: true },
            { name: "ยอดรวมทั้งหมด", value: `**${baht(t.allAmount)}**\n${t.allCount} รายการ`, inline: true },
            { name: "รอชำระอยู่", value: `${t.awaiting} รายการ`, inline: true },
          ]
        : [],
    },
    "ทดสอบการแจ้งเตือนจากหลังบ้านคริสต์มาส",
  );
}
