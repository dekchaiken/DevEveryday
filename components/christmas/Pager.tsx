"use client";

// ปุ่มเปลี่ยนหน้า ‹ 2/5 › ใช้คู่กับ usePaged (ปัดซ้ายขวาบนกล่องก็เปลี่ยนหน้าได้ ดู swipeHandlers)
import "./pager.css";

export function Pager({ page, pages, prev, next, label = "หน้า" }: { page: number; pages: number; prev: () => void; next: () => void; label?: string }) {
  if (pages <= 1) return null;
  return (
    <div className="xpg" role="group" aria-label={label}>
      <button type="button" onClick={prev} disabled={page === 0} aria-label="หน้าก่อน">
        ‹
      </button>
      <span aria-live="polite">
        {page + 1}/{pages}
      </span>
      <button type="button" onClick={next} disabled={page >= pages - 1} aria-label="หน้าถัดไป">
        ›
      </button>
    </div>
  );
}

// ปัดนิ้วซ้าย/ขวาบนรายการเพื่อเปลี่ยนหน้า
export function swipeHandlers(prev: () => void, next: () => void) {
  let x0 = 0, y0 = 0, on = false;
  return {
    onPointerDown: (e: React.PointerEvent) => {
      x0 = e.clientX;
      y0 = e.clientY;
      on = true;
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!on) return;
      on = false;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) (dx < 0 ? next : prev)();
    },
    onPointerCancel: () => (on = false),
  };
}
