import { test } from "node:test";
import assert from "node:assert/strict";
import { channelOf, parseSource, summarizeChannels } from "./channels.ts";

test("แยกเลี้ยงชาไทยจากหน้าส่งประกวดออกจากสนับสนุนบนลาน", () => {
  assert.equal(channelOf({ kind: "support", source: "contest" }), "tea");
  assert.equal(channelOf({ kind: "support", source: "tree" }), "support");
  assert.equal(channelOf({ kind: "support" }), "support"); // คำสั่งเก่าไม่มี source
  assert.equal(channelOf({ kind: "giant", source: "contest" }), "giant");
  assert.equal(parseSource("contest"), "contest");
  assert.equal(parseSource("<script>"), "tree");
});

test("รวมยอดเฉพาะที่จ่ายแล้ว และนับรายการที่รอจ่ายแยก", () => {
  const s = summarizeChannels([
    { kind: "support", source: "contest", status: "paid", amount: 39 },
    { kind: "support", source: "contest", status: "awaiting_payment", amount: 59 },
    { kind: "support", status: "paid", amount: 100 },
    { kind: "giant", status: "cancelled", amount: 500 },
  ]);
  const tea = s.find((r) => r.id === "tea")!;
  assert.deepEqual([tea.paidCount, tea.paidAmount, tea.awaitingCount], [1, 39, 1]);
  assert.equal(s.find((r) => r.id === "support")!.paidAmount, 100);
  assert.equal(s.find((r) => r.id === "giant")!.paidAmount, 0);
});
