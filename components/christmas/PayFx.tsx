"use client";

// แอนิเมชันของหน้าจ่ายเงิน ใช้ร่วมกันทั้งหน้าลาน (สนับสนุน · Exclusive) และหน้าส่งประกวด (เลี้ยงชาไทย)
// 1) PayQrFrame: กรอบ QR มีมุมเรืองแสงและเส้นสแกนวิ่ง ให้รู้ว่าระบบกำลังรอเงินเข้าอยู่จริง
// 2) usePaidPhase: พอจ่ายสำเร็จ QR จะยุบลงเป็นเครื่องหมายถูกก่อน แล้วค่อยเปลี่ยนเป็นหน้าสำเร็จ
// 3) PaySuccess: วงแหวนกระจาย ประกายรอบ ๆ ติ๊กถูกวาดเอง ยอดนับขึ้น และใบเสร็จเลื่อนขึ้นมา
// ทุกอย่างวาดด้วย SVG และ CSS ไม่มี emoji และปิดการเคลื่อนไหวเองเมื่อเครื่องตั้งให้ลดการเคลื่อนไหว
import { useEffect, useRef, useState } from "react";
import "./payfx.css";

export type PaidPhase = "wait" | "flip" | "done";

// ช่วงสั้น ๆ ระหว่างรอกับสำเร็จ: QR ยุบเป็นติ๊กถูก 0.75 วินาที แล้วจึงแสดงหน้าสำเร็จ
// ถ้าเปิดหน้ามาตอนจ่ายแล้ว (เช่นกลับมาดูภายหลัง) ข้ามไปหน้าสำเร็จเลย
export function usePaidPhase(paid: boolean): PaidPhase {
  const wasWaiting = useRef(!paid);
  const [phase, setPhase] = useState<PaidPhase>(paid ? "done" : "wait");
  useEffect(() => {
    if (!paid) {
      wasWaiting.current = true;
      setPhase("wait");
      return;
    }
    if (!wasWaiting.current) return setPhase("done");
    setPhase("flip");
    const t = setTimeout(() => setPhase("done"), 750);
    return () => clearTimeout(t);
  }, [paid]);
  return phase;
}

export function PayQrFrame({ src, alt, flipping = false, size = 220 }: { src: string; alt: string; flipping?: boolean; size?: number }) {
  return (
    <div className={`pfx-qr ${flipping ? "is-flip" : ""}`} style={{ "--pfx-size": `${size}px` } as React.CSSProperties}>
      <span className="pfx-corner tl" aria-hidden />
      <span className="pfx-corner tr" aria-hidden />
      <span className="pfx-corner bl" aria-hidden />
      <span className="pfx-corner br" aria-hidden />
      <img src={src} alt={alt} />
      <span className="pfx-scan" aria-hidden />
      <span className="pfx-flipcheck" aria-hidden>
        <svg viewBox="0 0 52 52">
          <circle cx="26" cy="26" r="24" />
          <path d="M15 27.5l7.5 7.5L38 19" />
        </svg>
      </span>
    </div>
  );
}

// จุดสามจุดกระพริบต่อท้ายข้อความ "กำลังรอเงินเข้า"
export function WaitDots() {
  return (
    <span className="pfx-dots" aria-hidden>
      <i />
      <i />
      <i />
    </span>
  );
}

function useCountUp(target: number, ms = 800) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return setV(target);
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

const SPARKS = Array.from({ length: 12 }, (_, i) => i);

export type ReceiptRow = { label: string; value: string };

export function PaySuccess({
  title = "ชำระเงินสำเร็จ",
  amount,
  rows,
  message,
  tone = "green",
  compact = false,
  children,
}: {
  title?: string;
  amount: number;
  rows: ReceiptRow[];
  message?: string;
  tone?: "green" | "tea";
  compact?: boolean;
  children?: React.ReactNode; // ปุ่มด้านล่าง
}) {
  const shown = useCountUp(amount);
  return (
    <div className={`pfx-ok is-${tone} ${compact ? "is-compact" : ""}`} role="status">
      <div className="pfx-badge">
        <span className="pfx-ring r1" aria-hidden />
        <span className="pfx-ring r2" aria-hidden />
        {SPARKS.map((i) => (
          <span key={i} className="pfx-spark" style={{ "--i": i } as React.CSSProperties} aria-hidden />
        ))}
        <svg className="pfx-check" viewBox="0 0 52 52" aria-hidden>
          <circle cx="26" cy="26" r="24" />
          <path d="M15 27.5l7.5 7.5L38 19" />
        </svg>
      </div>
      <p className="pfx-title">{title}</p>
      <p className="pfx-amount">
        ฿{shown.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </p>
      {message && <p className="pfx-msg">{message}</p>}
      {rows.length > 0 && (
        <dl className="pfx-receipt">
          {rows.map((r) => (
            <div key={r.label}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children && <div className="pfx-actions">{children}</div>}
    </div>
  );
}

// แถวใบเสร็จมาตรฐานจากคำสั่งซื้อ
export function receiptRows(o: { id: string; mode: string; payAmount?: string; amount: number }, paidAt: number): ReceiptRow[] {
  const when = new Date(paidAt).toLocaleString("th-TH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return [
    { label: "คำสั่งซื้อ", value: `#${o.id.slice(0, 8).toUpperCase()}` },
    { label: "เวลาชำระ", value: when },
    { label: "ช่องทาง", value: o.mode === "stripe" ? "Stripe" : "พร้อมเพย์" },
  ];
}
