"use client";

// ปุ่ม "เลือกพื้นที่เอง" ใช้ทั้งหน้าตกแต่งตุ๊กตาหิมะ (เลือกช่องวาง) และหน้าบ้านหิมะ Exclusive (เลือกจุดตั้งบ้าน)
// ยังไม่ได้เลือกจะเรืองแสงและมีประกายวิ่งผ่าน ให้คนเห็นว่าเลือกจุดเองบนลานได้ ไม่ใช่แค่พิมพ์เลข
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

// แผนที่พับเล็ก ๆ มีหมุดปัก วาดเองไม่ใช้ emoji
function MapPin() {
  return (
    <svg viewBox="0 0 40 40" className="xpa-map" aria-hidden>
      <path d="M5 11l9-4 12 4 9-4v22l-9 4-12-4-9 4z" fill="#fff8e6" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M14 7v22M26 11v22" stroke="currentColor" strokeWidth="1.6" opacity="0.45" />
      <g className="xpa-pin">
        <path d="M20 9.5c-4.2 0-7 3-7 6.6 0 4.6 7 11.4 7 11.4s7-6.8 7-11.4c0-3.6-2.8-6.6-7-6.6z" fill="#d23c4f" stroke="#8f1f30" strokeWidth="1.2" />
        <circle cx="20" cy="16.2" r="2.6" fill="#fff" />
      </g>
    </svg>
  );
}

export function PickAreaButton({
  onClick,
  need,
  title = "เลือกพื้นที่เอง",
  sub,
  chosen,
  memoKey,
  autoNote = "ระบบสุ่มให้",
}: {
  onClick: () => void;
  need: boolean; // ยังไม่ได้เลือก: เน้นให้เด่น
  title?: string;
  sub: string;
  chosen?: string | null; // ข้อความเมื่อเลือกแล้ว เช่น "ช่อง 12"
  memoKey: string; // จำว่าเคยกดเลือกพื้นที่เองแล้ว (ต่อแท็บ) แยกตุ๊กตากับบ้าน
  autoNote?: string; // ที่มาของช่องที่เลือกไว้แล้วแต่ยังไม่ได้เลือกบนลาน
}) {
  // ระบบสุ่มช่องไว้ให้ตั้งแต่เปิด ช่องจึงไม่เคยว่าง ใช้ "ยังไม่เคยกดเลือกเอง" เป็นตัวบอกว่าต้องเน้นปุ่มแทน
  const key = `xmas-pick-used:${memoKey}`;
  const [used, setUsed] = useState(false);
  useEffect(() => {
    try {
      setUsed(sessionStorage.getItem(key) === "1");
    } catch {
      /* เบราว์เซอร์บล็อก storage ก็แค่เน้นปุ่มต่อไป */
    }
  }, [key]);
  const hot = need || !used;
  const mine = Boolean(chosen) && used;
  return (
    <button
      type="button"
      className={`xpa ${hot ? "is-need" : ""} ${mine ? "is-set" : ""}`}
      onClick={() => {
        try {
          sessionStorage.setItem(key, "1");
        } catch {
          /* ไม่เป็นไร */
        }
        onClick();
      }}
    >
      <MapPin />
      <span className="xpa-text">
        <b>{mine ? `${title} · ${chosen}` : title}</b>
        <small>{mine ? "แตะเพื่อเปลี่ยนจุดบนลาน" : chosen ? `ตอนนี้${chosen} (${autoNote}) · ${sub}` : sub}</small>
      </span>
      <span className="xpa-go" aria-hidden>
        <Icon name="next" size={16} />
      </span>
    </button>
  );
}
