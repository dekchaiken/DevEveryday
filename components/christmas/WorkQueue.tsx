"use client";

// การ์ด "กำลังทำรายการ" มุมบนกลางจอ: บอกผู้ใช้ว่าระบบรับเรื่องแล้วและกำลังนำของขึ้นลาน
// ใช้กับแขวนคำอวยพร วางตุ๊กตาหิมะ และของที่จ่ายเงิน (บ้านหิมะ ตุ๊กตา Exclusive ข้อความขึ้นจอ)
// แต่ละงานมีขั้นตอนให้เห็น แถบความคืบหน้าวิ่ง และถ้ามีคิวเวลาจะนับถอยหลังให้
import { useEffect, useState } from "react";

export type WorkWait = { kind: "decor" | "giant" | "message"; name: string; at: number };
export type Work = {
  id: string;
  title: string;
  steps: string[];
  step: number; // ขั้นที่กำลังทำ (เท่ากับจำนวนขั้น = เสร็จ)
  done?: boolean;
  slow?: boolean;
  note?: string;
  until?: number; // เวลาเครื่องผู้ใช้ (ms) ที่จะถึงคิว ใช้นับถอยหลัง
  wait?: WorkWait; // รอให้ของชิ้นนี้ขึ้นลานก่อนจึงถือว่าเสร็จ
  startedAt: number;
};

function Ring({ done }: { done?: boolean }) {
  if (done) {
    return (
      <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden className="xwq-check">
        <circle cx="18" cy="18" r="16" fill="currentColor" opacity="0.18" />
        <circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M11 18.5l4.6 4.6L25.5 13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden className="xwq-ring">
      <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray="30 70" pathLength="100" />
    </svg>
  );
}

export function WorkQueue({ works, onDismiss }: { works: Work[]; onDismiss: (id: string) => void }) {
  const [, tick] = useState(0);
  const counting = works.some((w) => !w.done && w.until);
  useEffect(() => {
    if (!counting) return;
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [counting]);
  if (works.length === 0) return null;
  return (
    <div className="xwq" aria-live="polite">
      {works.map((w) => {
        const left = w.until ? Math.max(0, Math.ceil((w.until - Date.now()) / 1000)) : null;
        const sub =
          w.note ??
          (w.done
            ? ""
            : left !== null && left > 0
              ? `ถึงคิวในอีก ${left} วินาที`
              : w.slow
                ? "ใช้เวลานานกว่าปกตินิดหน่อย ระบบบันทึกไว้แล้ว เดี๋ยวขึ้นเอง"
                : "รอสักครู่ ไม่ต้องปิดหน้านี้นะ");
        return (
          <div key={w.id} className={`xwq-card ${w.done ? "is-done" : "is-run"} ${w.slow ? "is-slow" : ""}`} role="status">
            <span className="xwq-ic">
              <Ring done={w.done} />
            </span>
            <span className="xwq-tx">
              <b>{w.title}</b>
              {sub && <small>{sub}</small>}
              <ol className="xwq-steps">
                {w.steps.map((s, i) => (
                  <li key={s} className={i < w.step || w.done ? "is-ok" : i === w.step ? "is-now" : ""}>
                    {s}
                  </li>
                ))}
              </ol>
              {!w.done && (
                <span className="xwq-bar" aria-hidden>
                  <i />
                </span>
              )}
            </span>
            {(w.done || w.slow) && (
              <button type="button" className="xwq-x" aria-label="ปิด" onClick={() => onDismiss(w.id)}>
                ×
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
