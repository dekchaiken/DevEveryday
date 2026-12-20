// ที่มาของเงินแต่ละก้อน ใช้แยกยอดในหน้าแอดมินว่ามาจากปุ่มไหน หน้าไหน
// ไฟล์นี้ไม่มีโค้ดฝั่งเซิร์ฟเวอร์ ใช้ได้ทั้งหน้าแอดมินและ API

// หน้าที่ลูกค้ากดจ่าย: tree = ลานต้นคริสต์มาส (ค่าเดิมของคำสั่งเก่าทั้งหมด) · contest = หน้าส่งประกวดตุ๊กตาหิมะ
export type OrderSource = "tree" | "contest";

export function parseSource(v: unknown): OrderSource {
  return v === "contest" ? "contest" : "tree";
}

export type Channel = "giant" | "decor" | "message" | "support" | "tea";

export const CHANNELS: { id: Channel; label: string; where: string }[] = [
  { id: "giant", label: "บ้านหิมะ Exclusive", where: "ปุ่ม Exclusive บนลานต้นคริสต์มาส" },
  { id: "decor", label: "ตุ๊กตา Exclusive", where: "ปั้นตุ๊กตาแล้ววางรอบต้นคริสต์มาส" },
  { id: "message", label: "ข้อความขึ้นจอ", where: "ข้อความบนท้องฟ้าของลาน" },
  { id: "support", label: "สนับสนุนทีม", where: "ปุ่มสนับสนุนบนลานต้นคริสต์มาส" },
  { id: "tea", label: "เลี้ยงชาไทย", where: "หลังส่งตุ๊กตาเข้าประกวด (หมู่บ้าน)" },
];

export function channelOf(o: { kind: string; source?: string }): Channel {
  if (o.kind === "support") return o.source === "contest" ? "tea" : "support";
  if (o.kind === "giant" || o.kind === "decor" || o.kind === "message") return o.kind;
  return "support";
}

export function channelLabel(o: { kind: string; source?: string }): string {
  const c = channelOf(o);
  return CHANNELS.find((x) => x.id === c)?.label ?? o.kind;
}

export type ChannelSum = { id: Channel; label: string; where: string; paidCount: number; paidAmount: number; awaitingCount: number };

// รวมยอดแยกตามที่มา นับเฉพาะเงินที่จ่ายแล้วเป็นรายได้ ส่วนที่รอจ่ายนับแค่จำนวนรายการ
export function summarizeChannels(orders: { kind: string; source?: string; status: string; amount: number }[]): ChannelSum[] {
  const out = CHANNELS.map((c) => ({ ...c, paidCount: 0, paidAmount: 0, awaitingCount: 0 }));
  for (const o of orders) {
    const row = out.find((r) => r.id === channelOf(o))!;
    if (o.status === "paid") {
      row.paidCount++;
      row.paidAmount += o.amount;
    } else if (o.status === "awaiting_payment") row.awaitingCount++;
  }
  return out;
}
