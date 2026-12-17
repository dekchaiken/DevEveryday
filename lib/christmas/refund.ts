// คืนเงินหนึ่งรายการ: เปลี่ยนสถานะเป็น refunded แล้วเก็บของที่ให้ไปแล้วคืน
// เรียกซ้ำได้โดยไม่เกิดผลซ้ำ (รายการที่คืนไปแล้วจะไม่ทำอะไรอีก)
import { getOrder, removeGiant, saveOrder, type Order } from "@/lib/christmas/orders";
import { listDecor, removeDecor } from "@/lib/christmas/decor";
import { writeLog } from "@/lib/christmas/log";

export type RefundResult = { changed: boolean; order: Order | null; revoked: string[] };

export async function refundOrder(orderId: string, actor: string): Promise<RefundResult> {
  const order = await getOrder(orderId);
  if (!order) return { changed: false, order: null, revoked: [] };
  // คืนได้เฉพาะรายการที่เคยจ่ายแล้วเท่านั้น รายการที่คืนไปแล้วไม่ทำซ้ำ
  if (order.status !== "paid") return { changed: false, order, revoked: [] };

  const revoked: string[] = [];
  // บ้านหิมะ Exclusive: เอาป้ายออกจากจุดที่จองไว้
  if (order.kind === "giant" && order.spot >= 0) {
    if (await removeGiant(order.room, order.spot)) revoked.push(`บ้านหิมะจุด ${order.spot + 1}`);
  }
  // ตุ๊กตา Exclusive: เอาออกเฉพาะตัวที่มาจากคำสั่งนี้ (เทียบด้วยรหัสคำสั่ง ไม่ใช่ช่องที่เลือกตอนสั่ง
  // เพราะตอนวางจริงระบบอาจย้ายช่องให้เมื่อช่องที่เลือกถูกแย่งไปก่อน)
  if (order.kind === "decor") {
    // ตุ๊กตาที่วางจากการจ่ายเงินใช้รหัสคำสั่งซื้อเป็น id ของตัวเอง
    const mine = (await listDecor(order.room)).find((d) => d.id === order.id);
    if (mine && (await removeDecor(order.room, mine.slot))) revoked.push(`ตุ๊กตาช่อง ${mine.slot + 1}`);
  }
  // ข้อความขึ้นจอแสดงไปแล้วและหมดเวลาไปเอง ไม่มีอะไรให้เก็บคืน

  const next: Order = { ...order, status: "refunded" };
  await saveOrder(next);
  await writeLog({
    type: "paid",
    room: order.room,
    actor,
    text: `คืนเงิน ฿${order.amount} · ${order.name} (${order.kind})${revoked.length ? ` · เก็บคืน: ${revoked.join(", ")}` : ""}`,
  });
  return { changed: true, order: next, revoked };
}
