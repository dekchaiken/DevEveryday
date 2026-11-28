"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import type { TreeSceneHandle } from "./TreeScene";

// ป้าย "ของคุณ" ลอยเหนือลูกบอลที่เครื่องนี้แขวน ตามกล้องทุกเฟรม
// อัปเดตตำแหน่งตรงที่ DOM (ไม่ผ่าน state ของ React) จึงไม่ทำให้ทั้งหน้าวาดใหม่ระหว่างหมุนกล้อง
// ลูกที่อยู่ด้านหลังต้นหรือนอกจอจะจางหายไปเอง แตะป้ายเพื่อเปิดดูลูกบอลนั้น
const MAX_PINS = 12;

export function MyOrnamentPins({
  treeRef,
  ids,
  hidden,
  onOpen,
}: {
  treeRef: MutableRefObject<TreeSceneHandle | null>;
  ids: string[];
  hidden: boolean;
  onOpen: (id: string) => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const shown = ids.slice(0, MAX_PINS);
  const key = shown.join(",");

  useEffect(() => {
    if (hidden || shown.length === 0) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    let raf = 0;
    const els = new Map<string, HTMLElement>();
    wrap.querySelectorAll<HTMLElement>("[data-pin]").forEach((el) => els.set(el.dataset.pin ?? "", el));
    const tick = () => {
      const pins = treeRef.current?.ornamentPins(shown) ?? [];
      const seen = new Set<string>();
      for (const p of pins) {
        const el = els.get(p.id);
        if (!el) continue;
        seen.add(p.id);
        const on = p.onScreen && p.front;
        el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
        if (el.dataset.on !== (on ? "1" : "0")) el.dataset.on = on ? "1" : "0";
      }
      els.forEach((el, id) => {
        if (!seen.has(id) && el.dataset.on !== "0") el.dataset.on = "0";
      });
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden, key, treeRef]);

  if (hidden || shown.length === 0) return null;
  return (
    <div ref={wrapRef} className="xmo-pins" aria-hidden={false}>
      {shown.map((id) => (
        <button key={id} type="button" className="xmo-pin" data-pin={id} data-on="0" onClick={() => onOpen(id)} aria-label="ลูกบอลของคุณ แตะเพื่อเปิดดู">
          <span className="xmo-pin-tag">ของคุณ</span>
          <span className="xmo-pin-stem" aria-hidden />
        </button>
      ))}
    </div>
  );
}
