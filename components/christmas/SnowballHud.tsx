"use client";

// หน้าจอเกมปาก้อนหิมะ: คะแนนวันนี้ สถิติสูงสุด คอมโบ ปุ่มวิธีเล่น/เลิกเล่น
// สอนวิธีเล่น 3 ขั้นพร้อมภาพเคลื่อนไหว (ข้อความต่างกันระหว่างมือถือกับคอม) และหิมะกระเด็นใส่จอตอนโดนปาคืน
import { useCallback, useEffect, useRef, useState } from "react";
import type { SnowHitKind } from "./snowballGame";
import "./snowball.css";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* โหมดส่วนตัว: จำได้เฉพาะรอบนี้ */
  }
};
export const SNOW_TUT_KEY = "xmas-snow-tut";

export function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const on = () => setCoarse(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return coarse;
}

// คะแนนรายวัน (รีเซ็ตทุกวันตามเวลาไทย) และสถิติวันที่ดีที่สุด เก็บในเครื่อง
export function useSnowScore() {
  const [s, setS] = useState({ score: 0, best: 0, hits: 0, throws: 0, streak: 0 });
  useEffect(() => {
    const day = JSON.parse(read(`xmas-snow:${today()}`) ?? "null") as { score?: number; hits?: number } | null;
    setS((p) => ({ ...p, score: day?.score ?? 0, hits: day?.hits ?? 0, best: Number(read("xmas-snow-best") ?? 0) || 0 }));
  }, []);
  const add = useCallback((kind: SnowHitKind, pts: number) => {
    setS((p) => {
      const hit = kind === "target" || kind === "person";
      const score = p.score + pts;
      const streak = hit ? p.streak + 1 : 0;
      const bonus = hit && streak > 0 && streak % 3 === 0 ? 2 : 0; // ติดกันทุก 3 ครั้ง +2
      const total = score + bonus;
      const best = Math.max(p.best, total);
      const next = { ...p, score: total, best, streak, hits: p.hits + (hit ? 1 : 0) };
      write(`xmas-snow:${today()}`, JSON.stringify({ score: next.score, hits: next.hits }));
      write("xmas-snow-best", String(best));
      return next;
    });
  }, []);
  const thrown = useCallback(() => setS((p) => ({ ...p, throws: p.throws + 1 })), []);
  return { ...s, add, thrown };
}

export function SnowballHud({
  score,
  best,
  streak,
  throws,
  coarse,
  fps = false,
  onHelp,
  onExit,
}: {
  score: number;
  best: number;
  streak: number;
  throws: number;
  coarse: boolean;
  fps?: boolean; // เล่นแบบจับเมาส์ (เลื่อนเมาส์หันมอง) อยู่หรือไม่
  onHelp: () => void;
  onExit: () => void;
}) {
  return (
    <>
      <div className="xsb-hud" role="group" aria-label="เกมปาก้อนหิมะ">
        <span className="xsb-hud-ball" aria-hidden />
        <div className="xsb-score">
          <span>คะแนนวันนี้</span>
          <b key={score} aria-live="polite">
            {score.toLocaleString("th-TH")}
          </b>
        </div>
        <div className="xsb-best">
          <span>สูงสุด</span>
          <b>{best.toLocaleString("th-TH")}</b>
        </div>
        {streak >= 2 && (
          <em className="xsb-streak" key={streak}>
            ติดกัน ×{streak}
          </em>
        )}
        <button type="button" className="xsb-help" aria-label="วิธีเล่นปาก้อนหิมะ" onClick={onHelp}>
          ?
        </button>
        <button type="button" className="xsb-exit" data-esc-home onClick={onExit}>
          เลิกปา
        </button>
      </div>
      {throws === 0 && (
        <p className="xsb-coach" aria-live="polite">
          <i aria-hidden />
          {coarse
            ? "แตะค้างที่เป้าแล้วปล่อยตอนวงเป็นสีทอง · ลากนิ้วเพื่อหันมอง"
            : fps
              ? "เลื่อนเมาส์เพื่อหันมอง · คลิกค้างแล้วปล่อยตอนวงเป็นสีทอง · WASD เดิน"
              : "คลิกค้างที่เป้าแล้วปล่อยตอนวงเป็นสีทอง · ลากเพื่อหันมอง · WASD เดิน"}
        </p>
      )}
    </>
  );
}

// เป้าเล็งกลางจอและคำแนะนำสำหรับโหมดจับเมาส์แบบเกมยิง
//
// state: "off" = เครื่องนี้ใช้ไม่ได้ (จอสัมผัส/เบราว์เซอร์ไม่รองรับ) · "unlocked" = ยังไม่ได้เข้าเกม · "locked" = กำลังเล่น
// ทั้งชั้นนี้ pointer-events: none คลิกทุกครั้งจึงยังทะลุไปถึงฉากสามมิติ
export function SnowAim({ state }: { state: "off" | "locked" | "unlocked" }) {
  const [hint, setHint] = useState(true);
  useEffect(() => {
    if (state !== "locked") return;
    setHint(true);
    const t = window.setTimeout(() => setHint(false), 6500);
    return () => window.clearTimeout(t);
  }, [state]);
  if (state === "off") return null;
  if (state === "unlocked")
    return (
      <div className="xsb-lock" aria-live="polite">
        <span className="xsb-lock-card">
          <b>คลิกที่จอเพื่อเริ่มเล็ง</b>
          <i>เลื่อนเมาส์เพื่อหันมองเหมือนเกมยิง · กด Esc หรือ Alt เพื่อเอาเมาส์คืน</i>
        </span>
      </div>
    );
  return (
    <>
      <span className="xsb-cross" aria-hidden>
        <i />
        <i />
        <i />
        <i />
        <em />
      </span>
      {hint && (
        <p className="xsb-lock-tip" aria-live="polite">
          เลื่อนเมาส์ = หันมอง · คลิกค้างแล้วปล่อย = ปา · <kbd>Esc</kbd> หรือ <kbd>Alt</kbd> = เอาเมาส์คืน
        </p>
      )}
    </>
  );
}

// จอยสติ๊กเดิน (จอสัมผัส): ลากวงในไปทางไหนก็เดินไปทางนั้น ปล่อยแล้วหยุดและเด้งกลับกลาง
export function SnowJoystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, on: false });
  const pid = useRef<number | null>(null);
  const R = 44;
  const update = (cx: number, cy: number) => {
    const r = base.current!.getBoundingClientRect();
    let dx = cx - (r.left + r.width / 2);
    let dy = cy - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    setKnob({ x: dx, y: dy, on: true });
    // ขอบเล็ก ๆ ตรงกลางไม่นับ กันเดินเองตอนวางนิ้ว
    const nx = Math.abs(dx) < 6 ? 0 : dx / R;
    const ny = Math.abs(dy) < 6 ? 0 : -dy / R;
    onMove(nx, ny);
  };
  const end = () => {
    pid.current = null;
    setKnob({ x: 0, y: 0, on: false });
    onMove(0, 0);
  };
  useEffect(() => () => onMove(0, 0), [onMove]);
  return (
    <div
      ref={base}
      className={`xsb-stick ${knob.on ? "is-on" : ""}`}
      role="application"
      aria-label="จอยสติ๊กเดิน ลากเพื่อเดิน"
      onPointerDown={(e) => {
        pid.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* เบราว์เซอร์บางตัวไม่รองรับ ยังลากได้ตามปกติ */
        }
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => pid.current === e.pointerId && update(e.clientX, e.clientY)}
      onPointerUp={(e) => pid.current === e.pointerId && end()}
      onPointerCancel={end}
    >
      <span className="xsb-stick-ring" aria-hidden>
        <i className="is-up" />
        <i className="is-right" />
        <i className="is-down" />
        <i className="is-left" />
      </span>
      <span className="xsb-stick-knob" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} aria-hidden />
      <b>เดิน</b>
    </div>
  );
}

// หิมะกระเด็นใส่จอ: ก้อนใหญ่ตรงกลางกับเศษรอบ ๆ ไหลลงแล้วจางหาย
export function SnowSplat({ n }: { n: number }) {
  if (n <= 0) return null;
  const seed = n * 37;
  const side = seed % 2 ? 1 : -1;
  return (
    <div key={n} className="xsb-splat" aria-hidden style={{ ["--sx" as string]: `${side * (8 + (seed % 14))}vw`, ["--sy" as string]: `${-6 + (seed % 12)}vh` }}>
      <svg viewBox="0 0 200 200">
        <defs>
          <radialGradient id="xsbg" cx="45%" cy="40%" r="60%">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.7" stopColor="#f0f5ff" />
            <stop offset="1" stopColor="#d6e2f2" />
          </radialGradient>
        </defs>
        <path
          d="M100 38 C122 30 140 48 150 60 C170 62 178 84 168 100 C180 118 168 140 150 142 C146 162 122 170 106 160 C90 172 64 166 58 148 C38 146 26 124 38 108 C26 90 38 66 58 66 C62 46 82 34 100 38 Z"
          fill="url(#xsbg)"
        />
        <circle cx="36" cy="50" r="9" fill="#f4f8ff" />
        <circle cx="172" cy="44" r="7" fill="#f4f8ff" />
        <circle cx="182" cy="150" r="10" fill="#eef3fb" />
        <circle cx="24" cy="160" r="6" fill="#eef3fb" />
        <circle cx="120" cy="186" r="7" fill="#eef3fb" />
        <path d="M84 158 C84 176 90 188 96 190 C102 188 104 174 102 160 Z" fill="#eef3fb" className="xsb-drip" />
        <path d="M132 146 C134 160 138 168 142 168 C146 166 146 156 144 146 Z" fill="#eef3fb" className="xsb-drip is-2" />
      </svg>
      <b>โดนปาคืนซะแล้ว!</b>
    </div>
  );
}

const STEPS = (coarse: boolean, fps: boolean) => [
  {
    kicker: "ขั้นที่ 1",
    title: coarse ? "แตะค้างที่เป้าหมาย" : fps ? "เลื่อนเมาส์เล็ง แล้วคลิกค้าง" : "คลิกค้างที่เป้าหมาย",
    text: coarse
      ? "วางนิ้วค้างไว้นิ่ง ๆ ตรงเป้ากวางหรือคนในลาน แล้วค่อยขยับเพื่อปรับทิศ จะมีเส้นจุด ๆ บอกทางที่ก้อนหิมะจะลอยไป (ถ้าลากนิ้วทันทีจะเป็นการหันมองรอบตัว)"
      : fps
        ? "คลิกที่จอหนึ่งครั้งเพื่อเข้าเกม จากนั้นเลื่อนเมาส์เปล่า ๆ เพื่อหันมองเหมือนเกมยิง ไม่ต้องกดปุ่มใด ๆ เล็งให้กากบาทกลางจอทับเป้ากวางหรือคนในลาน แล้วกดเมาส์ค้างไว้ จะมีเส้นจุด ๆ บอกทางที่ก้อนหิมะจะลอยไป · กด Esc หรือ Alt เมื่ออยากได้ลูกศรเมาส์คืน"
        : "กดเมาส์ค้างไว้นิ่ง ๆ ตรงเป้ากวางหรือคนในลาน แล้วค่อยขยับเพื่อปรับทิศ จะมีเส้นจุด ๆ บอกทางที่ก้อนหิมะจะลอยไป (ถ้าลากทันทีจะเป็นการหันมองรอบตัว)",
    art: "aim",
  },
  {
    kicker: "ขั้นที่ 2",
    title: "ปล่อยตอนวงแหวนเป็นสีทอง",
    text: "ระหว่างกดค้าง วงแหวนพลังจะวิ่งขึ้นลง ปล่อยตอนเข็มอยู่ในช่องสีทอง ก้อนหิมะจะตกตรงจุดพอดี ถ้าปล่อยเร็วไปจะตกก่อนถึง ช้าไปจะเลยเป้า",
    art: "power",
  },
  {
    kicker: "ขั้นที่ 3",
    title: "เก็บคะแนนให้ได้มากที่สุด",
    text: coarse
      ? "เป้ากวาง +3 · คนในลาน +1 · ปล่อยในช่องทอง +1 · ติดกัน 3 ครั้ง +2 ใช้จอยซ้ายล่างเดินไปใกล้เป้า ลากนิ้วบนจอเพื่อหันมอง ระวัง! บางคนจะปาคืน"
      : fps
        ? "เป้ากวาง +3 · คนในลาน +1 · ปล่อยในช่องทอง +1 · ติดกัน 3 ครั้ง +2 เดินด้วย WASD หรือลูกศร เลื่อนเมาส์เพื่อหันมอง ระวัง! บางคนจะปาคืน"
        : "เป้ากวาง +3 · คนในลาน +1 · ปล่อยในช่องทอง +1 · ติดกัน 3 ครั้ง +2 เดินด้วย WASD หรือลูกศร ลากเมาส์เพื่อหันมอง ระวัง! บางคนจะปาคืน",
    art: "score",
  },
];

function TutArt({ kind, coarse }: { kind: string; coarse: boolean }) {
  if (kind === "aim")
    return (
      <div className="xsbt-art is-aim">
        <span className="xsbt-deer" />
        <svg className="xsbt-arc" viewBox="0 0 220 120" aria-hidden>
          <path d="M30 110 Q 110 -10 176 46" />
        </svg>
        <span className={`xsbt-hand ${coarse ? "is-finger" : "is-mouse"}`} />
        <span className="xsbt-press" />
      </div>
    );
  if (kind === "power")
    return (
      <div className="xsbt-art is-power">
        <svg viewBox="0 0 80 80" className="xsbt-ring" aria-hidden>
          <circle className="xsb-trk" cx="40" cy="40" r="32" />
          <circle className="xsb-zone" cx="40" cy="40" r="32" strokeDasharray="52.3 201" strokeDashoffset="-118.6" />
          <circle className="xsbt-fill" cx="40" cy="40" r="32" />
        </svg>
        <b className="xsbt-go">ปล่อย!</b>
        <span className="xsbt-tag is-short">เร็วไป · ตกก่อน</span>
        <span className="xsbt-tag is-gold">ช่องทอง · ตรงเป้า</span>
        <span className="xsbt-tag is-long">ช้าไป · เลยเป้า</span>
      </div>
    );
  return (
    <div className="xsbt-art is-score">
      <span className="xsbt-deer is-hit" />
      <span className="xsbt-ball" />
      <span className="xsbt-plus">+3</span>
      <span className="xsbt-person" />
      <span className="xsbt-plus is-p">+1</span>
    </div>
  );
}

export function SnowballTutorial({ coarse, fps = false, onClose }: { coarse: boolean; fps?: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const steps = STEPS(coarse, fps);
  const s = steps[i];
  const last = i === steps.length - 1;
  const done = () => {
    write(SNOW_TUT_KEY, "1");
    onClose();
  };
  return (
    <div className="xsbt" role="dialog" aria-modal="true" aria-labelledby="xsbt-title" onClick={done}>
      <div className="xsbt-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xsbt-x" aria-label="ปิดวิธีเล่น" onClick={done}>
          ×
        </button>
        <div className="xsbt-stage" key={i}>
          <TutArt kind={s.art} coarse={coarse} />
        </div>
        <span className="xsbt-kicker">
          ปาก้อนหิมะ · {s.kicker}
        </span>
        <h2 id="xsbt-title">{s.title}</h2>
        <p>{s.text}</p>
        <div className="xsbt-foot">
          <div className="xsbt-dots" aria-label={`ขั้นที่ ${i + 1} จาก ${steps.length}`}>
            {steps.map((_, k) => (
              <button key={k} type="button" className={k === i ? "is-on" : ""} aria-label={`ไปขั้นที่ ${k + 1}`} onClick={() => setI(k)} />
            ))}
          </div>
          {i > 0 && (
            <button type="button" className="xsbt-back" onClick={() => setI(i - 1)}>
              ย้อนกลับ
            </button>
          )}
          <button type="button" className="xsbt-next" onClick={() => (last ? done() : setI(i + 1))}>
            {last ? "เริ่มปาเลย" : "ถัดไป"}
          </button>
        </div>
      </div>
    </div>
  );
}

export const snowTutorialSeen = () => read(SNOW_TUT_KEY) === "1";
