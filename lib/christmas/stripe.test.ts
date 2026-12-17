// เทสส่วนที่ตัดสินใจเรื่องเงิน: ลายเซ็นเว็บฮุก และการเทียบรายการกับคำสั่งซื้อ
// รันด้วย: npm run test   (ใช้ตัวรันเทสที่มากับ Node ไม่ต้องลงไลบรารีเพิ่ม)
import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionMatches, signForTest, verifyStripeSignature, type StripeSession } from "./stripe.ts";

const SECRET = "whsec_ทดสอบ_1234567890";
const BODY = JSON.stringify({ id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_test_1" } } });

test("ลายเซ็นถูกต้องต้องผ่าน", async () => {
  const header = await signForTest(BODY, SECRET);
  assert.deepEqual(await verifyStripeSignature(BODY, header, SECRET), { ok: true });
});

test("ไม่มี header ลายเซ็นต้องไม่ผ่าน", async () => {
  const r = await verifyStripeSignature(BODY, null, SECRET);
  assert.equal(r.ok, false);
});

test("ลายเซ็นผิด (คนละ secret) ต้องไม่ผ่าน", async () => {
  const header = await signForTest(BODY, "whsec_ของปลอม");
  const r = await verifyStripeSignature(BODY, header, SECRET);
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.reason, "bad-signature");
});

test("แก้เนื้อความหลังเซ็นแล้วต้องไม่ผ่าน", async () => {
  const header = await signForTest(BODY, SECRET);
  const tampered = BODY.replace("cs_test_1", "cs_test_ปลอม");
  const r = await verifyStripeSignature(tampered, header, SECRET);
  assert.equal(r.ok, false);
});

test("ลายเซ็นเก่าเกินเวลาที่ยอมรับต้องไม่ผ่าน (กันส่งซ้ำย้อนหลัง)", async () => {
  const old = Date.now() - 10 * 60 * 1000;
  const header = await signForTest(BODY, SECRET, old);
  const r = await verifyStripeSignature(BODY, header, SECRET);
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.reason, "stale");
});

test("ยังไม่ได้ตั้ง STRIPE_WEBHOOK_SECRET ต้องไม่ผ่าน", async () => {
  const header = await signForTest(BODY, SECRET);
  const r = await verifyStripeSignature(BODY, header, undefined);
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.reason, "no-secret");
});

// ---------- การเทียบรายการกับคำสั่งซื้อ ----------
const order = { id: "ord_1", amount: 99 }; // 99 บาท = 9900 สตางค์
const ok: StripeSession = { id: "cs_1", payment_status: "paid", amount_total: 9900, currency: "thb", metadata: { orderId: "ord_1" } };

test("จ่ายครบและตรงรายการต้องผ่าน", () => {
  assert.equal(sessionMatches(order, ok), true);
});

test("ยังไม่จ่ายต้องไม่ผ่าน", () => {
  assert.equal(sessionMatches(order, { ...ok, payment_status: "unpaid" }), false);
});

test("จ่ายน้อยกว่าที่สั่งต้องไม่ผ่าน (กันแก้ราคาที่หน้าเว็บ)", () => {
  assert.equal(sessionMatches(order, { ...ok, amount_total: 100 }), false);
});

test("สกุลเงินไม่ตรงต้องไม่ผ่าน", () => {
  assert.equal(sessionMatches(order, { ...ok, currency: "usd" }), false);
});

test("เป็นของคำสั่งซื้ออื่นต้องไม่ผ่าน", () => {
  assert.equal(sessionMatches(order, { ...ok, metadata: { orderId: "ord_ของคนอื่น" } }), false);
});

test("ไม่มี metadata แต่มี client_reference_id ตรง ต้องผ่าน", () => {
  assert.equal(sessionMatches(order, { ...ok, metadata: null, client_reference_id: "ord_1" }), true);
});

test("ไม่มีทั้ง metadata และ client_reference_id ต้องไม่ผ่าน", () => {
  assert.equal(sessionMatches(order, { ...ok, metadata: null, client_reference_id: null }), false);
});
