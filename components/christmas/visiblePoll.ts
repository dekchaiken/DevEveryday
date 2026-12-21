"use client";

// ดึงข้อมูลเป็นระยะ: หยุดตอนแท็บถูกซ่อน (ไม่มีใครดูอยู่ ไม่ต้องเปลืองฐานข้อมูล) กลับมาที่แท็บแล้วโหลดทันที
import { useEffect, useRef } from "react";

export function useVisiblePoll(fn: () => void, ms: number, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    let last = 0;
    const run = () => {
      last = Date.now();
      ref.current();
    };
    run();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, ms);
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 1500) run();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ms, enabled]);
}
