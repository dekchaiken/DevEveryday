import { test } from "node:test";
import assert from "node:assert/strict";
import { paynoiMatches } from "./paynoi.ts";

const base = { transId: "PPAY_x", ref1: "r", amountSatang: 1901, paymentStatus: "completed" };

test("ยืนยันเมื่อสถานะสำเร็จและยอดสตางค์ตรง", () => {
  for (const s of ["completed", "Completed", "success", "paid", "สำเร็จ", " completed "]) {
    assert.equal(paynoiMatches({ ...base, paymentStatus: s }, 1901), true, s);
  }
});

test("ไม่ยืนยันเมื่อยังรอ ยอดไม่ตรง หรือไม่รู้ยอดที่ต้องโอน", () => {
  assert.equal(paynoiMatches({ ...base, paymentStatus: "pending" }, 1901), false);
  assert.equal(paynoiMatches({ ...base, paymentStatus: "failed" }, 1901), false);
  assert.equal(paynoiMatches({ ...base, paymentStatus: "รอดำเนินการ" }, 1901), false);
  assert.equal(paynoiMatches(base, 1900), false);
  assert.equal(paynoiMatches(base, undefined), false);
});

test("ยอดสตางค์ที่เป็นทศนิยมลอยตัวยังจับคู่ได้ (คำสั่งเก่าที่เก็บ 1900.9999999999998 ไว้)", () => {
  assert.equal(paynoiMatches({ ...base, amountSatang: 1901 }, 1900.9999999999998), true);
  assert.equal(paynoiMatches({ ...base, amountSatang: 1900.9999999999998 }, 1901), true);
  assert.equal(paynoiMatches({ ...base, amountSatang: 1902 }, 1900.9999999999998), false);
});
