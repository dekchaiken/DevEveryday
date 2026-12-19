import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONTEST, contestPhase, likesOpen, thaiDate, validateContest } from "./contest.ts";

test("ค่าตั้งต้น: ปิดโหวตสิ้นปี 23:59 เวลาไทย ประกาศผลวันปีใหม่ รางวัลรวม 1,500 บาท", () => {
  assert.equal(new Date(DEFAULT_CONTEST.endsAt).toISOString(), "2026-12-31T16:59:59.000Z");
  assert.ok(DEFAULT_CONTEST.announceAt > DEFAULT_CONTEST.endsAt);
  assert.equal(new Date(DEFAULT_CONTEST.announceAt + 7 * 3600e3).toISOString().slice(0, 10), "2027-01-01");
  assert.equal(DEFAULT_CONTEST.prizes.reduce((a, b) => a + b, 0), 1500);
});

test("สามช่วงเวลา และกดถูกใจได้เฉพาะก่อนปิดโหวต (หรือเมื่อปิดการประกวด)", () => {
  const c = DEFAULT_CONTEST;
  assert.equal(contestPhase(c, c.endsAt - 1), "open");
  assert.equal(contestPhase(c, c.endsAt + 1), "closed");
  assert.equal(contestPhase(c, c.announceAt), "announced");
  assert.equal(likesOpen(c, c.endsAt - 1), true);
  assert.equal(likesOpen(c, c.endsAt + 1), false);
  assert.equal(likesOpen(c, c.announceAt + 1), false);
  assert.equal(likesOpen({ ...c, on: false }, c.announceAt + 1), true);
});

test("ตรวจค่าที่แอดมินส่งมา", () => {
  assert.deepEqual(validateContest(undefined), { value: DEFAULT_CONTEST });
  assert.ok("error" in validateContest({ endsAt: 5, announceAt: 6 }));
  assert.ok("error" in validateContest({ ...DEFAULT_CONTEST, announceAt: DEFAULT_CONTEST.endsAt - 1 }));
  assert.ok("error" in validateContest({ ...DEFAULT_CONTEST, prizes: [1, 2] }));
  assert.ok("error" in validateContest({ ...DEFAULT_CONTEST, prizes: [1, -2, 3] }));
  const ok = validateContest({ ...DEFAULT_CONTEST, prizes: [1500, 0, 0], thanks: "  ขอบคุณ  " });
  assert.ok("value" in ok && ok.value.prizes[0] === 1500 && ok.value.thanks === "ขอบคุณ");
});

test("วันที่ไทย", () => {
  assert.match(thaiDate(DEFAULT_CONTEST.endsAt), /31 ธ\.ค\. 2569 23:59/);
});
