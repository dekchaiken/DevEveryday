import { NextResponse } from "next/server";
import { getConfig } from "@/lib/christmas/config";
import { paynoiConfigured } from "@/lib/christmas/paynoi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ตั้งค่าการสนับสนุนที่หน้าเว็บใช้ (ไม่มีข้อมูลลับ)
// ช่องทางชำระเงินของโหมดที่เลือกไว้ ตั้งค่าครบหรือยัง
// ถ้ายังไม่ครบ หน้าเว็บจะบอกตั้งแต่แรกว่ายังรับไม่ได้ ดีกว่าให้กรอกจนจบแล้วค่อยเด้ง error ตอนกดจ่าย
function payReady(mode: string): boolean {
  if (mode === "paynoi") return paynoiConfigured();
  if (mode === "gateway") return Boolean(process.env.OMISE_SECRET_KEY);
  return Boolean(process.env.XMAS_PROMPTPAY_ID); // manual = PromptPay QR
}

export async function GET() {
  const c = await getConfig();
  return NextResponse.json(
    { enabled: c.enabled, payReady: payReady(c.payMode), payMode: c.payMode, presetPrices: c.presetPrices, customMin: c.customMin, customMax: c.customMax, decorPrice: c.decorPrice, messagePrice: c.messagePrice, celebrateMessage: c.celebrateMessage, activities: c.activities },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" } },
  );
}
