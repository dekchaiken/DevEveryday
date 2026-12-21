"use client";

// ดึงข้อมูลเป็นระยะแบบประหยัด: หยุดตอนแท็บถูกซ่อน กลับมาที่แท็บแล้วโหลดทันที
// และถ้าไม่มีใครแตะจอเกิน 2 นาที ดึงห่างขึ้น 4 เท่า (หน้าจอเปิดทิ้งไว้ไม่ต้องสดมาก)
import { useEffect, useRef } from "react";

let lastInput = Date.now();
let tracking = false;
function track() {
  if (tracking || typeof window === "undefined") return;
  tracking = true;
  const mark = () => {
    lastInput = Date.now();
  };
  for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(ev, mark, { passive: true });
}
export function idleFor(): number {
  return Date.now() - lastInput;
}

export function useVisiblePoll(fn: () => void, ms: number, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    track();
    let last = 0;
    const run = () => {
      last = Date.now();
      ref.current();
    };
    run();
    // เช็กทุก 1/4 ของรอบ แล้วตัดสินว่าถึงเวลาหรือยัง (ช่วงว่างนาน ๆ รอนานขึ้น 4 เท่า)
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const gap = idleFor() > 120000 ? ms * 4 : ms;
      if (Date.now() - last >= gap) run();
    }, Math.max(1000, Math.floor(ms / 4)));
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 3000) run();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ms, enabled]);
}
