"use client";

import { useCallback, useState } from "react";
import { useVisiblePoll } from "./visiblePoll";
import type { Decor } from "@/lib/christmas/decor";

// ตุ๊กตาหิมะทั้งหมดของห้อง โหลดเป็นระยะ และโหลดใหม่ได้ทันทีหลังวางหรือถูกใจ
export function useDecor(roomId: string) {
  const [decor, setDecor] = useState<Decor[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async (): Promise<Decor[] | null> => {
    try {
      const res = await fetch(`/api/christmas/decor?room=${roomId}`, { cache: "no-store" });
      const data = (await res.json()) as { decor?: Decor[] };
      if (data.decor) setDecor(data.decor);
      setLoaded(true);
      return data.decor ?? null;
    } catch {
      /* ลองใหม่รอบถัดไป */
      return null;
    }
  }, [roomId]);

  // ทุก 6 วินาทีเหมือนเดิม แต่หยุดตอนแท็บถูกซ่อน กลับมาแล้วโหลดทันที
  useVisiblePoll(refresh, 6000);

  return { decor, refresh, loaded };
}
