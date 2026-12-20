"use client";

// แบ่งรายการเป็นหน้าให้พอดีกล่อง (ไม่ต้องเลื่อนจอ): วัดขนาดกล่องจริงแล้วคิดว่าใส่ได้กี่แถวกี่คอลัมน์
// minW = ความกว้างต่ำสุดของหนึ่งช่อง, rowH = ความสูงหนึ่งแถว (รวมระยะห่าง)
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function usePaged<T>(items: T[], opts: { minW: number; rowH: number; gap?: number; fixedCols?: number; resetKey?: unknown }) {
  // ใช้ callback ref: กล่องอาจโผล่ทีหลัง (เช่นถาดที่เปิดเมื่อเลือกเครื่องมือ) ต้องวัดใหม่ตอนกล่องปรากฏ
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => setEl(node), []);
  const [per, setPer] = useState({ cols: 1, rows: 4 });
  const [page, setPage] = useState(0);
  const gap = opts.gap ?? 8;
  useIso(() => {
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      const cols = opts.fixedCols ?? Math.max(1, Math.floor((w + gap) / (opts.minW + gap)));
      const rows = Math.max(1, Math.floor((h + gap) / opts.rowH));
      setPer((p) => (p.cols === cols && p.rows === rows ? p : { cols, rows }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, opts.minW, opts.rowH, gap, opts.fixedCols]);
  const size = per.cols * per.rows;
  const pages = Math.max(1, Math.ceil(items.length / size));
  // ตัวกรองเปลี่ยน = กลับหน้าแรก, ขนาดจอเปลี่ยนจนหน้าเกิน = ไปหน้าสุดท้าย
  useEffect(() => setPage(0), [opts.resetKey]);
  useEffect(() => setPage((p) => Math.min(p, pages - 1)), [pages]);
  const slice = items.slice(page * size, page * size + size);
  return {
    ref,
    slice,
    page,
    pages,
    cols: per.cols,
    rows: per.rows,
    prev: () => setPage((p) => Math.max(0, p - 1)),
    next: () => setPage((p) => Math.min(pages - 1, p + 1)),
    goTo: (p: number) => setPage(Math.max(0, Math.min(pages - 1, p))),
    // หาหน้าที่มีรายการลำดับ i
    pageOf: (i: number) => Math.floor(i / size),
  };
}
