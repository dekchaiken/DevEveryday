"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

// ฉากฉลองตอนต้นครบ 999 คำอวยพร
//
// ของเดิมเป็นกล่องกระดาษทึบกลางจอ ซึ่งบังพลุกับออร่าที่กำลังยิงอยู่พอดี
// รอบนี้แบ่งเป็นสองจังหวะ: จังหวะแรกเปิดจอให้เห็นต้นกับพลุเต็ม ๆ
// มีแค่แถบดำบนล่างกับตัวเลขทองที่นับขึ้น จังหวะที่สองแผงรายละเอียดค่อยเลื่อนขึ้นมาจากด้านล่าง

const TOTAL_MS = 1700; // เวลานับเลขขึ้นจนครบ

export function Celebrate({
  roomName,
  total,
  message,
  onClose,
  onInvite,
}: {
  roomName: string;
  total: number;
  message: string;
  onClose: () => void;
  onInvite: () => void;
}) {
  // 0 = ยังไม่ขึ้นอะไร · 1 = ตัวเลขกับหัวข้อ · 2 = แผงรายละเอียดขึ้นมาแล้ว
  const [phase, setPhase] = useState(0);
  const [count, setCount] = useState(0);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setPhase(1), reduced.current ? 0 : 700);
    const t2 = setTimeout(() => setPhase(2), reduced.current ? 300 : 3400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // นับเลขขึ้นจาก 0 ถึงจำนวนเต็มต้น ชะลอตอนใกล้ถึงให้รู้สึกว่า "เกือบแล้ว"
  useEffect(() => {
    if (phase < 1) return;
    if (reduced.current) {
      setCount(total);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / TOTAL_MS);
      const eased = 1 - Math.pow(1 - k, 3);
      setCount(Math.round(total * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, total]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className={`xcel is-p${phase}`} role="dialog" aria-modal="true" aria-labelledby="xcel-title">
      {/* แถบดำบนล่างแบบจอภาพยนตร์ ตรงกลางปล่อยโล่งให้เห็นพลุ */}
      <span className="xcel-bar is-top" aria-hidden />
      <span className="xcel-bar is-bottom" aria-hidden />

      {/* ริ้วฟอยล์ทองร่วงลงมา หมุนไปด้วยระหว่างตก */}
      <div className="xcel-foil" aria-hidden>
        {Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 53) % 100}%`,
              animationDelay: `${(i % 7) * 0.45 + 0.2}s`,
              animationDuration: `${3.4 + (i % 5) * 0.6}s`,
              background: ["linear-gradient(180deg,#fff3c4,#c9962f)", "linear-gradient(180deg,#ffe9ae,#8a5a12)", "linear-gradient(180deg,#ffffff,#d9b45a)"][i % 3],
            }}
          />
        ))}
      </div>

      <div className="xcel-stage">
        <p className="xcel-kicker">ต้นคริสต์มาส{roomName}</p>
        <div className="xcel-numwrap">
          <span className="xcel-ray" aria-hidden />
          <b className="xcel-num">{count.toLocaleString("th-TH")}</b>
        </div>
        <h2 id="xcel-title" className="xcel-title">
          คำอวยพรเต็มต้นแล้ว
        </h2>
        <p className="xcel-sub">ทุกคนช่วยกันจนครบ 100% · จังหวัดนี้ทำได้แล้ว</p>
      </div>

      <div className="xcel-panel">
        <blockquote className="xcel-msg">
          <p>{message || "ขอบคุณทุกคำอวยพร ขอให้ทุกคนมีความสุขมาก ๆ ในเทศกาลนี้"}</p>
          <cite>— ทีมงาน DevEveryday</cite>
        </blockquote>
        <div className="xcel-acts">
          <button
            type="button"
            className="xcel-btn is-gold"
            onClick={() => {
              onClose();
              onInvite();
            }}
          >
            <Icon name="users" size={17} />
            ชวนเพื่อนมาดู
          </button>
          <button type="button" className="xcel-btn" onClick={onClose} autoFocus>
            ดูต้นต่อ
          </button>
        </div>
      </div>
    </div>
  );
}
