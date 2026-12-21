"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type BoardWish = { id: string; name: string; wish: string; color: string; shape: string; createdAt: number; likes: number };
export type BoardSnow = { id: string; name: string; slot: number; createdAt: number; likes: number };
export type Board = { wishes: BoardWish[]; snowmen: BoardSnow[]; counts: Record<string, number> };

const POLL_MS = 30000;

// อันดับถูกใจของห้อง โหลดเป็นระยะเฉพาะตอนแท็บเปิดอยู่ และโหลดใหม่ได้ทันทีหลังกดถูกใจ
export function useBoard(roomId: string) {
  const [board, setBoard] = useState<Board>({ wishes: [], snowmen: [], counts: {} });
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    // กัน request ซ้อนกันระหว่างรอบ poll หรือกดรีเฟรชถี่ๆ
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await fetch(`/api/christmas/leaderboard?room=${roomId}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as Board;
        if (mountedRef.current) setBoard(data);
      }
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

  return { board, refresh };
}
