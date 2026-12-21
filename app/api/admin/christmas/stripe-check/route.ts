import { NextResponse } from "next/server";
import { stripeTestMode } from "@/lib/christmas/stripe";
import { adminDenied } from "@/lib/adminGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ทดสอบว่าคีย์ Stripe ใช้งานได้จริงและเปิดวิธีจ่ายอะไรไว้บ้าง
// ไม่ส่งค่าคีย์กลับไปยังเบราว์เซอร์เด็ดขาด ส่งแค่ผลว่าใช้ได้หรือไม่
export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const key = process.env.STRIPE_SECRET_KEY;
  const hook = Boolean(process.env.STRIPE_WEBHOOK_SECRET);
  if (!key) {
    return NextResponse.json({ configured: false, ok: false, hook, note: "ยังไม่ได้ตั้งค่า STRIPE_SECRET_KEY" });
  }
  // คีย์ของคนละโหมดใช้ข้ามกันไม่ได้ เตือนไว้ก่อนเลยถ้าดูไม่เหมือนคีย์ Stripe
  if (!key.startsWith("sk_test_") && !key.startsWith("sk_live_") && !key.startsWith("rk_")) {
    return NextResponse.json({ configured: true, ok: false, hook, note: "ค่า STRIPE_SECRET_KEY ดูไม่เหมือนคีย์ของ Stripe (ต้องขึ้นต้นด้วย sk_test_ หรือ sk_live_)" });
  }
  try {
    const res = await fetch("https://api.stripe.com/v1/payment_method_configurations", {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      data?: { promptpay?: { available?: boolean }; card?: { available?: boolean } }[];
      error?: { message?: string };
    };
    if (!res.ok) {
      return NextResponse.json({
        configured: true,
        ok: false,
        hook,
        note: res.status === 401 ? "คีย์ไม่ถูกต้อง หรือเป็นคีย์คนละโหมด (ทดสอบ/จริง)" : (data.error?.message ?? `เชื่อมต่อไม่สำเร็จ (HTTP ${res.status})`),
      });
    }
    const first = data.data?.[0];
    const promptpay = Boolean(first?.promptpay?.available);
    const card = Boolean(first?.card?.available);
    const test = stripeTestMode();
    const missing = [!card ? "บัตร" : "", !promptpay ? "พร้อมเพย์" : ""].filter(Boolean);
    return NextResponse.json({
      configured: true,
      ok: true,
      hook,
      test,
      promptpay,
      card,
      note:
        `เชื่อมต่อ Stripe สำเร็จ · ${test ? "โหมดทดสอบ (เงินไม่ออกจริง)" : "โหมดรับเงินจริง"}` +
        (missing.length ? ` · ยังไม่ได้เปิด${missing.join("และ")}ที่ Stripe → Settings → Payment methods` : " · เปิดบัตรและพร้อมเพย์แล้ว") +
        (hook ? "" : " · ยังไม่ได้ตั้ง STRIPE_WEBHOOK_SECRET"),
    });
  } catch {
    return NextResponse.json({ configured: true, ok: false, hook, note: "เชื่อมต่อ Stripe ไม่ได้ ลองใหม่ภายหลัง" });
  }
}
