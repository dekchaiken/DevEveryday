import { test } from "node:test";
import assert from "node:assert/strict";
import { findBlocked, setAllowedWords } from "./wordFilter.ts";

const EXTRA = ["ไอ้สัด", "เชี่ย", "บาคาร่า", "asshole", "eedok", "f*ck", "sh1t", "แม่ง", "กะหรี่", "kill yourself"];

test("จับคำที่เลี่ยงด้วยการเว้นวรรค จุด อีโมจิ ตัวซ้ำ และตัวเลข", () => {
  const cases: [string, string][] = [
    ["ค ว ย", "ควย"],
    ["ค.ว.ย", "ควย"],
    ["ค🎄วย", "ควย"],
    ["ควยยยยย", "ควย"],
    ["ค\u200bวย", "ควย"],
    ["เ ย็ ด", "เย็ด"],
    ["F U C K", "fuck"],
    ["f.u.c.k you", "fuck"],
    ["fuuuuck", "fuck"],
    ["f*ck", "fuck"],
    ["sh1t happens", "shit"],
    ["ไอ้ สัด", "ไอ้สัด"],
    ["เว็บ บา คา ร่า", "บาคาร่า"],
    ["a s s h o l e", "asshole"],
    ["Kill Yourself", "kill yourself"],
  ];
  for (const [text] of cases) assert.ok(findBlocked(text, EXTRA), `ควรบล็อก: ${text}`);
  assert.equal(findBlocked("ค ว ย"), "ควย");
});

test("ไม่บล็อกคำปกติที่มีคำต้องห้ามซ่อนอยู่", () => {
  const ok = [
    "หีบของขวัญใต้ต้นคริสต์มาส",
    "ดอกไม้เหี่ยวแล้ว",
    "เจ้าหน้าที่สัสดีอำเภอ",
    "ขอบคุณแม่งานทุกคน",
    "สัดส่วนสวยมาก",
    "แกงกะหรี่อร่อย",
    "ข้าวผัดกะหรี่",
    "สุขสันต์วันคริสต์มาส ขอให้ทุกคนมีความสุขมาก ๆ",
    "Merry Christmas and happy new year",
    "hello class, see the document title",
    "Ted okay",
    "I am a cat",
    "https://instagram.com/dev_everyday",
    "@dev.everyday",
    "ลูกหมาน่ารัก",
    "ขอให้สอบติด 100%",
  ];
  for (const t of ok) assert.equal(findBlocked(t, EXTRA), null, `ไม่ควรบล็อก: ${t}`);
});

test("คำยกเว้นที่แอดมินตั้ง", () => {
  assert.ok(findBlocked("ไก่ชนแม่งดี", ["แม่ง"]));
  setAllowedWords(["แม่งดี"]);
  assert.equal(findBlocked("ไก่ชนแม่งดี", ["แม่ง"]), null);
  setAllowedWords([]);
});
