import { test } from "node:test";
import assert from "node:assert/strict";
import { readJson } from "./apiJson.ts";

test("เซิร์ฟเวอร์ล้มแบบไม่มีเนื้อหา (500 ว่าง) ได้ข้อความไทย ไม่ใช่ Unexpected end of JSON input", async () => {
  await assert.rejects(readJson(new Response("", { status: 500 })), /ระบบขัดข้องชั่วคราว/);
  await assert.rejects(readJson(new Response("<html>timeout</html>", { status: 504 })), /หมดเวลา/);
  assert.deepEqual(await readJson(new Response('{"error":"x"}', { status: 400 })), { error: "x" });
});
