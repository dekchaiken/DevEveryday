"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Decor } from "@/lib/christmas/decor";

const POLL_MS = 15000;

// ตุ๊กตาหิมะทั้งหมดของห้อง โหลดเป็นระยะเฉพาะตอนแท็บเปิดอยู่ และโหลดใหม่ได้ทันทีหลังวางหรือถูกใจ
export function useDecor(roomId: string) {
  const [decor, setDecor] = useState<Decor[]>([]);
  const [loaded, setLoaded] = useState(false);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    // กัน request ซ้อนกันระหว่างรอบ poll หรือกดรีเฟรชถี่ๆ
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await fetch(`/api/christmas/decor?room=${roomId}`, { cache: "no-store" });
      const data = (await res.json()) as { decor?: Decor[] };
      if (!mountedRef.current) return;
      if (data.decor) setDecor(data.decor);
      setLoaded(true);
    } catch {
      /* ลองใหม่รอบถัดไป */
    } finally {
      inFlightRef.current = false;
    }
  }, [roomId]);

  useEffect(() => {
    mountedRef.current = true;
    refresh();

    // หยุด poll ชั่วคราวเมื่อแท็บถูกซ่อน แล้วรีเฟรชทันทีเมื่อกลับมาเปิดแท็บ
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      mountedRef.current = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  return { decor, refresh, loaded };
}
