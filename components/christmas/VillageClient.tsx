"use client";

// หน้าหมู่บ้านปั้นหิมะ: แผงเลือกของอยู่ข้าง ฉากปั้นอยู่กลาง
// โซนนี้แยกจากลานหลัก มีตุ๊กตาเป็นคอลเลกชันของตัวเอง ไม่เกี่ยวกับช่องตุ๊กตาในลาน
import { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { BALLS_MAX, ITEMS_MAX, type Build } from "@/lib/christmas/village";
import { PROP_GROUPS, PROPS } from "./villageProps";
import type { StudioApi } from "./VillageStudio";
import "./village.css";

// ฉากสามมิติโหลดเฉพาะฝั่งเบราว์เซอร์ หน้าจึงขึ้นเร็วและไม่พังตอนเรนเดอร์ฝั่งเซิร์ฟเวอร์
const VillageStudio = dynamic(() => import("./VillageStudio"), {
  ssr: false,
  loading: () => <div className="xv-canvas xv-loading">กำลังเตรียมลานหิมะ…</div>,
});

export default function VillageClient({ roomId, roomName }: { roomId: string; roomName: string }) {
  const api = useRef<StudioApi | null>(null);
  const [build, setBuild] = useState<Build>({ balls: [], items: [] });
  const [hint, setHint] = useState("ลากนิ้วบนลานหิมะเพื่อกลิ้งก้อนให้โต");
  const [group, setGroup] = useState<(typeof PROP_GROUPS)[number]>("หัว");
  const [picked, setPicked] = useState<string | null>(null);

  const onReady = useCallback((a: StudioApi) => {
    api.current = a;
  }, []);
  const items = useMemo(() => PROPS.filter((p) => p.group === group), [group]);
  const started = build.balls.length > 0;
  const full = build.balls.length >= BALLS_MAX;

  return (
    <main className="xv">
      <header className="xv-top">
        <Link className="xv-back" href={`/Christmas?room=${roomId}`}>
          ← กลับลานคริสต์มาส
        </Link>
        <div className="xv-title">
          <b>หมู่บ้านปั้นหิมะ</b>
          <small>{roomName}</small>
        </div>
        <div className="xv-count">
          ก้อน {build.balls.length}/{BALLS_MAX} · ของ {build.items.length}/{ITEMS_MAX}
        </div>
      </header>

      <div className="xv-body">
        <section className="xv-stage">
          <VillageStudio onChange={setBuild} onHint={setHint} onReady={onReady} />
          <p className="xv-hint" aria-live="polite">
            {hint}
          </p>
          <div className="xv-tools">
            <button
              type="button"
              className="xv-tool"
              onClick={() => {
                api.current?.undo();
                setPicked(null);
              }}
              disabled={!started && build.items.length === 0}
            >
              ย้อนกลับ
            </button>
            <button
              type="button"
              className="xv-tool"
              onClick={() => {
                api.current?.reset();
                setPicked(null);
              }}
              disabled={!started}
            >
              เริ่มใหม่
            </button>
          </div>
        </section>

        <aside className="xv-side">
          <nav className="xv-tabs" aria-label="หมวดของตกแต่ง">
            {PROP_GROUPS.map((g) => (
              <button key={g} type="button" className={group === g ? "is-on" : ""} aria-pressed={group === g} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </nav>

          <div className="xv-grid" role="listbox" aria-label={`ของตกแต่งหมวด${group}`}>
            {items.map((p) => (
              <button
                key={p.k}
                type="button"
                role="option"
                aria-selected={picked === p.k}
                className={picked === p.k ? "xv-item is-on" : "xv-item"}
                disabled={!started}
                onClick={() => {
                  setPicked(p.k);
                  api.current?.addItem(p.k);
                }}
              >
                <span className="xv-item-dot" aria-hidden />
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          <div className="xv-steps">
            <p className={started ? "is-done" : "is-now"}>1 · กลิ้งก้อนหิมะให้โตแล้วปล่อย</p>
            <p className={build.balls.length >= 2 ? "is-done" : started ? "is-now" : ""}>2 · กลิ้งก้อนต่อไปซ้อนขึ้นเป็นตัว{full ? " (ครบแล้ว)" : ""}</p>
            <p className={build.items.length ? "is-done" : build.balls.length >= 2 ? "is-now" : ""}>3 · เลือกของจากแผงนี้แล้วแตะบนตัว</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
