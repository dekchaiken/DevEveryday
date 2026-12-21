import { test } from "node:test";
import assert from "node:assert/strict";
import { sculptCenter, type Stroke } from "./sculpt.ts";

const ball = (x: number, z: number, r: number, y = r * 0.8): Stroke => ({ k: "add", x, y, z, r, s: 1 });

test("ตุ๊กตาที่ปั้นเยื้องกลางลาน: หาจุดกึ่งกลางเพื่อเลื่อนกลับมากลางฐาน", () => {
  const c = sculptCenter([ball(0.6, -0.34, 0.39), ball(0.6, -0.34, 0.26, 0.85), ball(0.62, -0.33, 0.16, 1.3)]);
  assert.ok(Math.abs(c.x - 0.6) < 0.02 && Math.abs(c.z + 0.34) < 0.02, JSON.stringify(c));
});

test("ตุ๊กตากลางลานอยู่แล้ว ไม่เลื่อน และก้อนเล็ก ๆ ที่เติมไม่ดึงจุดกลางมากนัก", () => {
  const c = sculptCenter([ball(0, 0, 0.4), ball(0, 0, 0.28, 0.9), { k: "add", x: 0.5, y: 0.5, z: 0, r: 0.04, s: 0.6 }, { k: "paint", x: 1, y: 1, z: 1, r: 0.2, s: 1 }]);
  assert.ok(Math.abs(c.x) < 0.01 && Math.abs(c.z) < 0.01, JSON.stringify(c));
  assert.deepEqual(sculptCenter([]), { x: 0, z: 0 });
});
