"use client";

// หน้าจอของสถานที่ในลาน: เมนูสถานที่ แผงบ้านซานต้า ลานสเก็ต หอดูดาว ป้ายของขวัญ และนับถอยหลังพลุพร้อมกันทุกจังหวัด
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GiftRecord } from "@/lib/christmas/giftSpec";
import { GIFT_PAPERS } from "@/lib/christmas/giftSpec";
import { FLIGHT_DURATION_MS, FLIGHT_PERIOD_MS } from "./sleighFlight";
import { paperCss } from "./giftPaper";
import type { ZoneKind } from "./zoneMarkers";
import "./places.css";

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
    /* ไม่เป็นไร */
  }
};

// ---------- เวลา ----------
export function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}
function split(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
const pad = (n: number) => String(n).padStart(2, "0");
const showLabel = (at: number) =>
  new Date(at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

// ---------- ไอคอนเส้นของแต่ละสถานที่ ----------
function PlaceIcon({ kind }: { kind: ZoneKind }) {
  if (kind === "santa")
    return (
      <svg viewBox="0 0 48 48" aria-hidden>
        <path d="M8 22 24 9l16 13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M12 20v19h24V20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M20 39v-9a4 4 0 0 1 8 0v9" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M31 13V7h4v9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    );
  if (kind === "rink")
    return (
      <svg viewBox="0 0 48 48" aria-hidden>
        <path d="M14 8v20h20a4 4 0 0 0 0-8l-10-3-2-9z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M8 36h30a4 4 0 0 0 4-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M18 28v8M30 28v8" stroke="currentColor" strokeWidth="3" />
      </svg>
    );
  if (kind === "carousel")
    return (
      <svg viewBox="0 0 48 48" aria-hidden>
        <path d="M24 7 41 20H7z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M24 4v36M14 24v12M34 24v12M13 40h22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <circle cx="24" cy="24" r="3" fill="currentColor" />
      </svg>
    );
  if (kind === "ferris")
    return (
      <svg viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="21" r="15" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M24 6v30M9 21h30M13.4 10.4l21.2 21.2M34.6 10.4 13.4 31.6" stroke="currentColor" strokeWidth="2" />
        <path d="M14 41 24 21l10 20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="24" cy="21" r="3.5" fill="currentColor" />
      </svg>
    );
  if (kind === "market")
    return (
      <svg viewBox="0 0 48 48" aria-hidden>
        <path d="M6 18 11 7h26l5 11z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M10 18v23h28V18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M10 27h28" stroke="currentColor" strokeWidth="3" />
        <path d="M18 18v-9M30 18v-9" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      <path d="M10 40c0-8 6-14 14-14s14 6 14 14z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <path d="m20 26 14-14M30 9l6 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <circle cx="38" cy="8" r="2" fill="currentColor" />
    </svg>
  );
}

// ---------- เมนูสถานที่ ----------
export function PlacesMenu({
  zones,
  giftTotal,
  skateBest,
  ridesTaken,
  ringsTaken,
  coins,
  showAt,
  now,
  onGo,
}: {
  zones: Record<ZoneKind, boolean>;
  giftTotal: number;
  skateBest: number;
  ridesTaken: number; // ขึ้นชิงช้าไปกี่รอบแล้ว (เก็บในเครื่อง)
  ringsTaken: number; // คว้าห่วงทองที่ม้าหมุนไปแล้วกี่ห่วง (เก็บในเครื่อง)
  coins: number; // เหรียญเทศกาลที่มีตอนนี้
  showAt: number;
  now: () => number;
  onGo: (k: ZoneKind) => void;
}) {
  const [open, setOpen] = useState(false);
  useTick(open ? 1000 : 60000);
  const list = (["santa", "rink", "ferris", "carousel", "market", "observatory"] as ZoneKind[]).filter((k) => zones[k]);
  if (!list.length) return null;
  const left = split(showAt - now());
  const meta: Record<ZoneKind, { title: string; sub: string; stat: string }> = {
    santa: { title: "บ้านซานต้า", sub: "ห่อของขวัญด้วยตัวเอง แล้ววางใต้ต้นให้ทุกคนเห็น", stat: giftTotal ? `ใต้ต้นมี ${giftTotal.toLocaleString("th-TH")} กล่อง` : "ยังไม่มีใครวาง เป็นคนแรกเลย" },
    rink: { title: "ลานสเก็ตน้ำแข็ง", sub: "ไถลบนน้ำแข็ง เก็บดาวทอง หมุนตัวโชว์", stat: skateBest ? `สถิติของคุณ ${skateBest} ดาว` : "ยังไม่เคยลอง" },
    market: { title: "ตลาดคริสต์มาส", sub: "เอาเหรียญจากเกมในลานมาแลกสิทธิ์แขวนลูกบอลเพิ่ม", stat: coins > 0 ? `มี ${coins.toLocaleString("th-TH")} เหรียญ` : "เล่นเกมในลานเพื่อเก็บเหรียญ" },
    ferris: { title: "ชิงช้าสวรรค์", sub: "นั่งกระเช้าขึ้นไปชมวิวลานทั้งลานจากที่สูง", stat: ridesTaken ? `ขึ้นไปแล้ว ${ridesTaken} รอบ` : "ยังไม่เคยขึ้น" },
    carousel: { title: "ม้าหมุน", sub: "นั่งกวางเรนเดียร์ คว้าห่วงทองตอนหมุนผ่าน", stat: ringsTaken ? `คว้าห่วงได้แล้ว ${ringsTaken.toLocaleString("th-TH")} ห่วง` : "ห่วงละ 3 เหรียญ ยังไม่เคยคว้า" },
    observatory: {
      title: "หอดูดาวบนเนิน",
      sub: "นับถอยหลังคืนคริสต์มาส พลุขึ้นพร้อมกันทุกจังหวัด",
      stat: showAt > now() ? `อีก ${left.d} วัน ${pad(left.h)}:${pad(left.m)}:${pad(left.s)}` : "พลุกำลังขึ้น!",
    },
  };
  return (
    <>
      <button type="button" className="xpl-chip" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
          <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="12" cy="9.5" r="2.5" fill="currentColor" />
        </svg>
        เที่ยวลาน
      </button>
      {open && (
        <div className="xpl-pop" role="dialog" aria-label="สถานที่ในลาน">
          <button type="button" className="xmas-mission-x" aria-label="ปิด" onClick={() => setOpen(false)}>
            ×
          </button>
          <span className="xmas-mission-kicker">สถานที่ในลาน</span>
          <b className="xmas-mission-title">อยากไปเที่ยวไหนดี</b>
          <small className="xpl-pop-sub">{list.length} จุดในลาน เลือกไปดูได้เลย</small>
          <div className="xpl-list">
            {list.map((k) => (
              <button
                key={k}
                type="button"
                className={`xpl-card is-${k}`}
                onClick={() => {
                  setOpen(false);
                  onGo(k);
                }}
              >
                <span className="xpl-ic">
                  <PlaceIcon kind={k} />
                </span>
                <span className="xpl-tx">
                  <b>{meta[k].title}</b>
                  <small>{meta[k].sub}</small>
                  <em>{meta[k].stat}</em>
                </span>
                <span className="xpl-go" aria-hidden>
                  ›
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

// ---------- แผงด้านล่างของสถานที่ ----------
function Sheet({ kind, kicker, title, children, onBack }: { kind: ZoneKind; kicker: string; title: string; children: ReactNode; onBack: () => void }) {
  return (
    <div className={`xpl-sheet is-${kind}`} role="dialog" aria-label={title}>
      <span className="xpl-sheet-stripe" aria-hidden />
      <svg className="xpl-sheet-flake" viewBox="0 0 40 40" aria-hidden>
        <path d="M20 2v36M4.4 11l31.2 18M4.4 29l31.2-18M20 8l-4-4M20 8l4-4M20 32l-4 4M20 32l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
      <div className="xpl-sheet-head">
        <span className="xpl-sheet-ic">
          <PlaceIcon kind={kind} />
        </span>
        <div className="xpl-sheet-titles">
          <span className="xpl-kicker">{kicker}</span>
          <h2>{title}</h2>
        </div>
        <button type="button" className="xpl-back" data-esc-home onClick={onBack} aria-label="กลับลาน">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          กลับลาน
        </button>
      </div>
      <div className="xpl-sheet-body">{children}</div>
    </div>
  );
}

export function SantaPanel({ left, limit, total, onWrap, onBack }: { left: number | null; limit: number; total: number; onWrap: () => void; onBack: () => void }) {
  const done = left === 0;
  return (
    <Sheet kind="santa" kicker="บ้านซานต้า · โรงงานห่อของขวัญ" title="ห่อของขวัญด้วยมือคุณเอง" onBack={onBack}>
      <p>เลือกกล่อง กระดาษห่อ ผูกริบบิ้น ติดโบว์ เขียนป้าย แล้ววางใต้ต้นคริสต์มาสให้ทุกคนในห้องเห็น</p>
      <div className="xpl-row">
        <span className="xpl-pips" aria-label={left === null ? "" : `เหลือ ${left} จาก ${limit} กล่อง`}>
          {Array.from({ length: limit }, (_, i) => (
            <i key={i} className={left !== null && i < limit - left ? "is-used" : ""} />
          ))}
        </span>
        <small>{left === null ? "กำลังโหลด…" : done ? `วางครบ ${limit} กล่องแล้ว` : `วางได้อีก ${left} กล่อง`}</small>
        <small className="xpl-dim">ใต้ต้นตอนนี้ {total.toLocaleString("th-TH")} กล่อง</small>
      </div>
      <button type="button" className="xpl-cta" disabled={done} onClick={onWrap}>
        {done ? "ครบสิทธิ์ในห้องนี้แล้ว" : "เข้าโรงงานห่อของขวัญ"}
      </button>
    </Sheet>
  );
}

export function RinkPanel({ best, onStart, onBack }: { best: number; onStart: () => void; onBack: () => void }) {
  return (
    <Sheet kind="rink" kicker="ลานสเก็ตน้ำแข็ง" title="ใส่รองเท้าสเก็ต แล้วออกไปไถลกัน" onBack={onBack}>
      <p>ไถลไปเก็บดาวทองที่ลอยอยู่บนน้ำแข็ง ยิ่งเก็บได้มากยิ่งดี ชนขอบลานจะเด้งกลับ และหมุนตัวโชว์ได้ด้วย</p>
      <div className="xpl-row">
        <small>{best ? `สถิติดีที่สุดของคุณ ${best} ดาว` : "ยังไม่เคยลอง ลองดูเลย"}</small>
      </div>
      <button type="button" className="xpl-cta" onClick={onStart}>
        เริ่มไถล
      </button>
    </Sheet>
  );
}

export function SkateHud({ stars, best, coarse, onSpin, onExit }: { stars: number; best: number; coarse: boolean; onSpin: () => void; onExit: () => void }) {
  return (
    <>
      <div className="xsb-hud xsk-hud" role="group" aria-label="ลานสเก็ต">
        <span className="xsk-star" aria-hidden />
        <div className="xsb-score">
          <span>ดาวรอบนี้</span>
          <b key={stars} aria-live="polite">
            {stars}
          </b>
        </div>
        <div className="xsb-best">
          <span>สูงสุด</span>
          <b>{best}</b>
        </div>
        <button type="button" className="xsb-exit" data-esc-home onClick={onExit}>
          ออกจากลาน
        </button>
      </div>
      <p className="xsb-coach xsk-coach">
        <i aria-hidden />
        {coarse ? "แตะแล้วลากนิ้วไปทางที่อยากไถล · แตะสองครั้งเร็ว ๆ เพื่อหมุนตัว" : "WASD หรือลูกศรเพื่อไถล · Space หมุนตัว · หรือคลิกแล้วลาก"}
      </p>
      {coarse && (
        <button type="button" className="xsk-spin" onClick={onSpin} aria-label="หมุนตัว">
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden>
            <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          หมุนตัว
        </button>
      )}
    </>
  );
}

export function ObservatoryPanel({
  showAt,
  minutes,
  now,
  scoping,
  locked,
  meteors,
  coarse,
  onScope,
  onLock,
  onBack,
}: {
  showAt: number;
  minutes: number;
  now: () => number;
  scoping: boolean;
  locked: boolean; // กล้องกำลังล็อกตามเป้าอยู่หรือไม่
  meteors: number; // จำนวนดาวตกที่เห็นในรอบนี้
  coarse: boolean;
  onScope: () => void;
  onLock: () => void;
  onBack: () => void;
}) {
  useTick(250);
  const t = now();
  const live = t >= showAt && t < showAt + minutes * 60000;
  const over = t >= showAt + minutes * 60000;
  const c = split(showAt - t);
  // ซานต้าบินผ่านทุก 2 นาที
  const phase = ((t % FLIGHT_PERIOD_MS) + FLIGHT_PERIOD_MS) % FLIGHT_PERIOD_MS;
  const flying = phase < FLIGHT_DURATION_MS;
  const nextFly = split(FLIGHT_PERIOD_MS - phase);
  if (scoping)
    return (
      <>
        <div className="xpl-scope" aria-hidden>
          <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
            <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(242,210,122,0.55)" strokeWidth="0.35" />
            <circle cx="50" cy="50" r="41.5" fill="none" stroke="rgba(242,210,122,0.25)" strokeWidth="0.25" strokeDasharray="0.6 1.4" />
            <path d="M50 14v10M50 76v10M14 50h10M76 50h10" stroke="rgba(242,210,122,0.7)" strokeWidth="0.35" />
            <circle cx="50" cy="50" r="1.2" fill="none" stroke="rgba(242,210,122,0.8)" strokeWidth="0.3" />
          </svg>
        </div>
        <div className="xpl-scope-chip" aria-live="polite">
          <i className={flying ? "is-live" : ""} />
          {locked
            ? flying
              ? "ล็อกกล้องตามซานต้าอยู่ รถเลื่อนบินผ่านลานตอนนี้!"
              : "ล็อกกล้องไว้ที่ดวงจันทร์"
            : flying
              ? `ซานต้ากำลังบินผ่าน! กด “ล็อกตามซานต้า” เพื่อให้กล้องตามเอง`
              : `ส่ายกล้องดูดาวได้ตามใจ · ซานต้าจะบินผ่านในอีก ${nextFly.m}:${pad(nextFly.s)} นาที`}
        </div>
        <p className="xpl-scope-tip">
          {coarse ? "ลากนิ้วบนจอเพื่อส่ายกล้อง" : "ลากเมาส์หรือกดลูกศรเพื่อส่ายกล้อง · หมุนล้อหรือกด + − เพื่อซูม"} · ส่ายเองเมื่อไรจะปลดล็อกให้อัตโนมัติ
        </p>
        {meteors > 0 && (
          <div className="xpl-scope-wish" aria-live="polite" key={meteors}>
            <b>เห็นดาวตกแล้ว {meteors.toLocaleString("th-TH")} ดวง</b>
            <span>อธิษฐานทันไหม</span>
          </div>
        )}
        <div className="xpl-scope-bar">
          <button type="button" className={`xpl-cta is-ghost ${locked ? "is-on" : ""}`} aria-pressed={locked} onClick={onLock}>
            {locked ? "เลิกล็อกเป้า" : flying ? "ล็อกตามซานต้า" : "ล็อกที่ดวงจันทร์"}
          </button>
          <button type="button" className="xpl-cta is-ghost" data-esc-home onClick={onScope}>
            เลิกส่องกล้อง
          </button>
        </div>
      </>
    );
  return (
    <Sheet kind="observatory" kicker="หอดูดาวบนเนิน" title={live ? "สุขสันต์วันคริสต์มาส!" : over ? "ขอบคุณที่มาฉลองด้วยกัน" : "นับถอยหลังสู่คืนคริสต์มาส"} onBack={onBack}>
      {!live && !over && (
        <div className="xpl-count" aria-live="off">
          {[
            [c.d, "วัน"],
            [c.h, "ชั่วโมง"],
            [c.m, "นาที"],
            [c.s, "วินาที"],
          ].map(([v, l]) => (
            <span key={l as string}>
              <b>{pad(v as number)}</b>
              <small>{l}</small>
            </span>
          ))}
        </div>
      )}
      <p>
        {live
          ? "พลุกำลังขึ้นพร้อมกันทุกจังหวัดทั่วประเทศ มองไปที่ท้องฟ้าเหนือต้นคริสต์มาส"
          : over
            ? "พลุรอบคริสต์มาสจบแล้ว แวะมาส่องดาวและรอซานต้าบินผ่านได้ทุกเมื่อ"
            : `${showLabel(showAt)} พลุจะขึ้นพร้อมกันทุกจังหวัด นับถอยหลัง 10 วินาทีสุดท้ายพร้อมกันทั้งประเทศ`}
      </p>
      <div className="xpl-row">
        <small className={flying ? "is-live" : ""}>{flying ? "ซานต้ากำลังบินผ่านลานอยู่ตอนนี้!" : `ซานต้าจะบินผ่านในอีก ${nextFly.m}:${pad(nextFly.s)} นาที`}</small>
      </div>
      <button type="button" className="xpl-cta is-ghost" aria-pressed={scoping} onClick={onScope}>
        ส่องกล้องดูดาว
      </button>
      <p className="xpl-hint">ส่ายกล้องดูเองได้ทั้งฟ้า มีกลุ่มดาวบอกชื่อ และมีดาวตกให้ลุ้นเป็นระยะ ถ้าอยากให้กล้องตามซานต้าเองก็กดล็อกเป้าได้</p>
    </Sheet>
  );
}

// ---------- ชิงช้าสวรรค์ ----------
// ก่อนขึ้น: การ์ดชวนขึ้นพร้อมบอกว่าจะได้เห็นอะไร · ระหว่างนั่ง: แถบความสูงกับปุ่มถ่ายรูป/ลง
// ---------- ม้าหมุน ----------
// เกมจับจังหวะ: วงแหวนบนปุ่มจะหดเข้าหาวงกลางเมื่อใกล้ถึงห่วง
// กดตอนวงซ้อนกันพอดี = เป๊ะ ได้คอมโบ · เฉียด = ได้ห่วงแต่คอมโบคงเดิม · นอกจังหวะ = คอมโบหลุด
export function CarouselPanel({
  spinning,
  boarding,
  rings,
  combo,
  best,
  laps,
  aim,
  ready,
  hit,
  total,
  coarse,
  onSpin,
  onGrab,
  onBack,
}: {
  spinning: boolean;
  boarding: boolean;
  rings: number;
  combo: number;
  best: number;
  laps: number;
  aim: number; // 0 = ยังไกล, 1 = ตรงจังหวะพอดี
  ready: boolean;
  hit: "perfect" | "good" | "miss" | null;
  total: number;
  coarse: boolean;
  onSpin: (on: boolean) => void;
  onGrab: () => void;
  onBack: () => void;
}) {
  // เดสก์ท็อป: เคาะเว้นวรรคคว้าได้ ไม่ต้องละมือจากการหันกล้อง
  useEffect(() => {
    if (!spinning) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      onGrab();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spinning, onGrab]);

  if (spinning || boarding) {
    // วงนำจะหดจาก 2.1 เท่าลงมาซ้อนวงกลางพอดีเมื่อถึงจังหวะ
    const guide = 1 + (1 - aim) * 1.1;
    return (
      <>
        <div className="xcr-hud" aria-live="off">
          <span className="xcr-ring" aria-hidden />
          <b>{rings}</b>
          <small>ห่วง</small>
          <i className={`xcr-combo ${combo > 1 ? "is-hot" : ""}`}>{combo > 1 ? `คอมโบ ×${combo}` : `รอบที่ ${laps + 1}`}</i>
        </div>
        {hit && (
          <div className={`xcr-pop is-${hit}`} key={`${rings}-${combo}-${hit}`} aria-live="polite">
            {hit === "perfect" ? `เป๊ะ! +${3 * Math.min(Math.max(combo, 1), 3)} เหรียญ` : hit === "good" ? "ได้! +3 เหรียญ" : "พลาด…"}
          </div>
        )}
        <button type="button" className={`xcr-grab ${ready ? "is-on" : ""}`} disabled={!spinning} onClick={onGrab} aria-label="คว้าห่วงทอง">
          <span className="xcr-guide" style={{ transform: `translate(-50%, -50%) scale(${guide.toFixed(3)})`, opacity: aim > 0.02 ? 1 : 0 }} aria-hidden />
          <span className="xcr-grab-ring" aria-hidden />
          <em>{boarding ? "กำลังขึ้น…" : ready ? "คว้า!" : "จับจังหวะ"}</em>
        </button>
        <div className="xpl-scope-bar">
          <button type="button" className="xpl-cta is-ghost" data-esc-home onClick={() => onSpin(false)}>
            ลงจากม้าหมุน{rings > 0 ? ` · ${rings} ห่วง` : ""}
          </button>
        </div>
      </>
    );
  }
  return (
    <Sheet kind="carousel" kicker="ม้าหมุน" title="คว้าห่วงทองให้ตรงจังหวะ" onBack={onBack}>
      <p>
        นั่งบนหลังกวางเรนเดียร์หรือในเลื่อนซานต้า รอบลานมีแขนจ่ายห่วงสี่ต้น พอหมุนเข้าใกล้ต้นไหนวงแหวนบนปุ่มจะหดเข้ามา
        กดตอนวงซ้อนกันพอดีได้ <b>เป๊ะ</b> คอมโบขึ้นและได้เหรียญมากขึ้นเรื่อย ๆ กดเฉียดก็ยังได้ห่วง แต่กดนอกจังหวะคอมโบหลุด
      </p>
      <div className="xpl-row">
        <small>{total > 0 ? `คว้าห่วงไปแล้วทั้งหมด ${total.toLocaleString("th-TH")} ห่วง${best > 0 ? ` · คอมโบดีสุด ×${best}` : ""}` : "ยังไม่เคยคว้าห่วง ลองสักรอบ"}</small>
      </div>
      <button type="button" className="xpl-cta" onClick={() => onSpin(true)}>
        ขึ้นม้าหมุน
      </button>
      <p className="xpl-hint">ยิ่งหมุนหลายรอบวงยิ่งเร็ว จังหวะยิ่งแคบ · {coarse ? "ลากนิ้วเพื่อหันมองรอบตัว" : "ลากเมาส์หรือกดลูกศรเพื่อหันมอง เคาะเว้นวรรคเพื่อคว้า"}</p>
    </Sheet>
  );
}

export function FerrisPanel({
  riding,
  boarding,
  height,
  atTop,
  turns,
  rides,
  coarse,
  busy,
  onRide,
  onPhoto,
  onBack,
}: {
  riding: boolean;
  boarding: boolean; // วงล้อกำลังชะลอเข้าจอดหรือกำลังออกตัว
  height: number; // ความสูงของกระเช้าตอนนี้ (เมตร)
  atTop: boolean;
  turns: number;
  rides: number;
  coarse: boolean;
  busy: boolean; // กำลังทำรูปอยู่
  onRide: (on: boolean) => void;
  onPhoto: () => void;
  onBack: () => void;
}) {
  const TOP = 15.3; // ความสูงสูงสุดของที่นั่ง (ดุม 9.9 + รัศมี 6.6 ลบระยะที่ตู้ห้อยลงมา)
  if (riding || boarding) {
    const pct = Math.max(0, Math.min(100, Math.round((height / TOP) * 100)));
    return (
      <>
        <div className={`xfr-gauge ${atTop ? "is-top" : ""}`} aria-live="off">
          <span className="xfr-gauge-fill" style={{ height: `${pct}%` }} aria-hidden />
          <b>{height.toFixed(1)}</b>
          <small>เมตร</small>
        </div>
        <div className="xfr-chip" aria-live="polite">
          {boarding && !riding
            ? "วงล้อกำลังชะลอเข้าจอด รอสักครู่…"
            : boarding
              ? "กำลังพากลับลงมาที่ชานชาลา…"
              : atTop
                ? "ถึงจุดสูงสุดแล้ว! เห็นลานทั้งลานเลย"
                : turns > 0
                  ? `รอบที่ ${turns + 1} · ${coarse ? "ลากนิ้ว" : "ลากเมาส์หรือกดลูกศร"}เพื่อหันมอง`
                  : `${coarse ? "ลากนิ้ว" : "ลากเมาส์หรือกดลูกศร"}เพื่อหันมองรอบตัว`}
        </div>
        <div className="xpl-scope-bar">
          <button type="button" className="xpl-cta is-ghost" disabled={busy || !riding} onClick={onPhoto}>
            {busy ? "กำลังทำรูป…" : "ถ่ายรูปวิวนี้"}
          </button>
          <button type="button" className="xpl-cta is-ghost" disabled={boarding} data-esc-home onClick={() => onRide(false)}>
            ลงจากกระเช้า
          </button>
        </div>
      </>
    );
  }
  return (
    <Sheet kind="ferris" kicker="ชิงช้าสวรรค์" title="ขึ้นไปชมวิวทั้งลาน" onBack={onBack}>
      <p>วงล้อจะชะลอลงมาจอดรับที่ชานชาลาก่อน แล้วพาขึ้นไปสูงราวสิบห้าเมตร เห็นต้นคริสต์มาสเต็มต้น ลานทั้งลาน ตลาด ม้าหมุน และหอดูดาวบนเนินไกล ๆ หันกล้องมองเองได้ตลอดทาง</p>
      <div className="xpl-row">
        <small>{rides > 0 ? `คุณขึ้นไปแล้ว ${rides.toLocaleString("th-TH")} รอบ` : "ยังไม่เคยขึ้น ลองดูสักรอบ"}</small>
      </div>
      <button type="button" className="xpl-cta" onClick={() => onRide(true)}>
        ขึ้นกระเช้า
      </button>
      <p className="xpl-hint">พอถึงจุดสูงสุดจะมีปุ่มให้ถ่ายรูปวิวเก็บไว้เป็นโปสการ์ด</p>
    </Sheet>
  );
}

// ---------- ตลาดคริสต์มาส ----------
export function MarketPanel({ coins, left, limit, onShop, onBack }: { coins: number; left: number | null; limit: number; onShop: () => void; onBack: () => void }) {
  return (
    <Sheet kind="market" kicker="ตลาดคริสต์มาส" title="ร้านแลกสิทธิ์แขวน" onBack={onBack}>
      <p>เล่นเกมในลานแล้วได้เหรียญเทศกาล เอามาแลกสิทธิ์แขวนลูกบอลเพิ่มจากโควตาฟรีได้ที่นี่ ยิ่งแลกทีละมากยิ่งลดราคา</p>
      <div className="xpl-row">
        <small>
          มี {coins.toLocaleString("th-TH")} เหรียญ{left !== null ? ` · แขวนได้อีก ${left} จาก ${limit} ลูก` : ""}
        </small>
      </div>
      <button type="button" className="xpl-cta" onClick={onShop}>
        เปิดร้านแลกของ
      </button>
      <p className="xpl-hint">จำกัดวันละ 5 สิทธิ์ต่อคนต่อห้อง เพื่อให้ต้นยังเป็นของทุกคน</p>
    </Sheet>
  );
}

// ---------- ป้ายของขวัญใต้ต้น ----------
export function GiftTag({ gift, onClose }: { gift: GiftRecord; onClose: () => void }) {
  const p = GIFT_PAPERS[gift.paper] ?? GIFT_PAPERS[0];
  return (
    <div className="xpl-tag" role="dialog" aria-label={`ของขวัญจาก ${gift.name}`}>
      <button type="button" className="xmas-mission-x" aria-label="ปิด" onClick={onClose}>
        ×
      </button>
      <span className="xpl-tag-swatch" style={{ background: paperCss(gift.paper) }} aria-hidden />
      <span className="xmas-mission-kicker">ของขวัญใต้ต้น · {p.name}</span>
      <b className="xpl-tag-from">จาก {gift.name}</b>
      {gift.to && <span className="xpl-tag-to">ถึง {gift.to}</span>}
      <p>{gift.msg ? `“${gift.msg}”` : "สุขสันต์วันคริสต์มาส"}</p>
      <small>{new Date(gift.createdAt).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
    </div>
  );
}

// ---------- พลุพร้อมกันทุกจังหวัด: นับถอยหลัง 10 วินาทีสุดท้ายบนจอทุกคน แล้วยิงพลุตลอดช่วงเวลา ----------
export function FireworksShow({ showAt, minutes, now, onBurst, onStart }: { showAt: number; minutes: number; now: () => number; onBurst: () => void; onStart: () => void }) {
  const [phase, setPhase] = useState<"idle" | "count" | "live">("idle");
  const [n, setN] = useState(10);
  const started = useRef(false);
  const burstRef = useRef(onBurst);
  burstRef.current = onBurst;
  const startRef = useRef(onStart);
  startRef.current = onStart;
  useEffect(() => {
    let nextBurst = 0;
    const id = window.setInterval(() => {
      const t = now();
      const left = showAt - t;
      if (left > 0 && left <= 10500) {
        setPhase("count");
        setN(Math.ceil(left / 1000));
      } else if (t >= showAt && t < showAt + minutes * 60000) {
        setPhase("live");
        if (!started.current) {
          started.current = true;
          startRef.current();
        }
        // ยิงเป็นจังหวะ ช่วงแรกถี่ ฉลองเต็มที่
        if (t >= nextBurst) {
          burstRef.current();
          nextBurst = t + (t - showAt < 20000 ? 260 : 700) + Math.random() * 500;
        }
      } else {
        setPhase("idle");
        started.current = false;
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [showAt, minutes, now]);
  if (phase === "idle") return null;
  if (phase === "count")
    return (
      <div className="xfw-count" aria-live="assertive">
        <small>นับถอยหลังพร้อมกันทุกจังหวัด</small>
        <b key={n}>{n}</b>
      </div>
    );
  return (
    <div className="xfw-live" aria-live="polite">
      <b>Merry Christmas!</b>
      <small>สุขสันต์วันคริสต์มาส พลุขึ้นพร้อมกันทั่วประเทศ</small>
    </div>
  );
}

// ---------- สอนวิธีเล่นสั้น ๆ ของสถานที่ (ใช้หน้าตาเดียวกับเกมปาหิมะ) ----------
export function PlaceTutorial({ id, steps, onClose }: { id: string; steps: { title: string; text: string; art: ReactNode }[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const s = steps[i];
  const done = () => {
    write(`xmas-tut-${id}`, "1");
    onClose();
  };
  return (
    <div className="xsbt" role="dialog" aria-modal="true" aria-labelledby={`xpt-${id}`} onClick={done}>
      <div className="xsbt-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xsbt-x" aria-label="ปิดวิธีเล่น" onClick={done}>
          ×
        </button>
        <div className="xsbt-stage" key={i}>
          {s.art}
        </div>
        <span className="xsbt-kicker">
          วิธีเล่น · ขั้นที่ {i + 1}
        </span>
        <h2 id={`xpt-${id}`}>{s.title}</h2>
        <p>{s.text}</p>
        <div className="xsbt-foot">
          <div className="xsbt-dots">
            {steps.map((_, k) => (
              <button key={k} type="button" className={k === i ? "is-on" : ""} aria-label={`ไปขั้นที่ ${k + 1}`} onClick={() => setI(k)} />
            ))}
          </div>
          {i > 0 && (
            <button type="button" className="xsbt-back" onClick={() => setI(i - 1)}>
              ย้อนกลับ
            </button>
          )}
          <button type="button" className="xsbt-next" onClick={() => (i === steps.length - 1 ? done() : setI(i + 1))}>
            {i === steps.length - 1 ? "เข้าใจแล้ว" : "ถัดไป"}
          </button>
        </div>
      </div>
    </div>
  );
}
export const tutorialSeen = (id: string) => read(`xmas-tut-${id}`) === "1";

// ภาพประกอบลานสเก็ต: นิ้ว/ปุ่มบังคับ นักสเก็ตไถลตาม และดาวที่เก็บ
export function SkateArt({ coarse, step }: { coarse: boolean; step: number }) {
  if (step === 0)
    return (
      <div className="xsbt-art xpt-skate">
        <span className="xpt-ice" />
        <span className="xpt-skater" />
        <span className={`xpt-ctrl ${coarse ? "is-finger" : "is-keys"}`}>{coarse ? <i /> : "W A S D"}</span>
      </div>
    );
  return (
    <div className="xsbt-art xpt-skate">
      <span className="xpt-ice" />
      <span className="xpt-skater is-spin" />
      <span className="xpt-star" />
      <span className="xsbt-plus" style={{ right: "22%", top: "18%" }}>
        +1
      </span>
    </div>
  );
}

// ---------- กำลังโหลดฉาก 0–100%: ใช้ความคืบหน้าจริงจากการสร้างฉาก ค่อย ๆ ไล่ตัวเลขให้ลื่น ----------
// ปิดเมื่อฉากวาดภาพแรกเสร็จจริง (สัญญาณ xmas-scene-ready หลังคอมไพล์ shader) และข้อมูลห้องโหลดแล้ว
// ไม่ใช้สถานะ "ฉากพร้อม" ของ React เพราะมาก่อนภาพแรกหลายวินาทีบนมือถือช้า (เห็นพื้นหลังเปล่า)
export function SceneLoader({ dataReady }: { dataReady: boolean }) {
  const [drawn, setDrawn] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.sceneReady === "1");
  useEffect(() => {
    if (drawn) return;
    const on = () => setDrawn(true);
    window.addEventListener("xmas-scene-ready", on);
    if (document.documentElement.dataset.sceneReady === "1") setDrawn(true);
    return () => window.removeEventListener("xmas-scene-ready", on);
  }, [drawn]);
  // ข้อมูลห้องช้าผิดปกติ: รอไม่เกิน 12 วินาทีหลังฉากพร้อม แล้วเปิดให้เล่นได้ (ข้อมูลจะตามมาเอง)
  const [dataTimeout, setDataTimeout] = useState(false);
  useEffect(() => {
    if (!drawn || dataReady) return;
    const t = window.setTimeout(() => setDataTimeout(true), 12000);
    return () => window.clearTimeout(t);
  }, [drawn, dataReady]);
  const show = !drawn || (!dataReady && !dataTimeout);
  const [target, setTarget] = useState(() => {
    if (typeof document === "undefined") return 0;
    return Number(document.documentElement.dataset.sceneProgress ?? 0) / 100;
  });
  const [shown, setShown] = useState(0);
  const [gone, setGone] = useState(!show);
  // มาจากแสงทองของลูกแก้ว: เริ่มเป็นสีทองแล้วค่อยเปลี่ยนเป็นหน้าโหลด
  const [fromGold] = useState(() => typeof document !== "undefined" && document.documentElement.dataset.loaderFromGold === "1");
  useEffect(() => {
    delete document.documentElement.dataset.loaderFromGold;
  }, []);
  useEffect(() => {
    const on = (e: Event) => setTarget((e as CustomEvent<number>).detail);
    window.addEventListener("xmas-scene-progress", on);
    return () => window.removeEventListener("xmas-scene-progress", on);
  }, []);
  useEffect(() => {
    if (show) {
      setGone(false);
      return;
    }
    // ครบแล้ว: ไล่ไป 100% แล้วจางหาย
    setTarget(1);
    const t = window.setTimeout(() => setGone(true), 700);
    return () => window.clearTimeout(t);
  }, [show]);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setShown((v) => {
        // ไล่เข้าหาค่าจริง และค่อย ๆ คืบเองเล็กน้อยระหว่างรอช่วงถัดไป (ไม่ค้างนิ่ง) แต่ไม่เกินค่าจริง + 6%
        // ยังไม่มีสัญญาณเลย (กำลังดาวน์โหลดโค้ดฉาก): คืบเองช้า ๆ ได้ถึง 15% จะได้ไม่ดูค้าง
        const cap = Math.min(0.99, target <= 0.04 ? 0.15 : target + (target < 1 ? 0.06 : 0));
        const nv = v < target ? v + (target - v) * 0.12 + 0.002 : v < cap ? v + 0.0009 : v;
        return Math.min(target >= 1 ? 1 : cap, nv);
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  if (gone) return null;
  const pct = Math.round((drawn && show ? Math.max(shown, 0.96) : shown) * 100);
  const tips = ["กำลังปลูกต้นคริสต์มาส…", "กำลังแขวนไฟประดับ…", "กำลังโรยหิมะทั่วลาน…", "กำลังเปิดไฟหมู่บ้านคำอวยพร…", "ซานต้ากำลังเตรียมรถเลื่อน…", "เกือบเสร็จแล้ว!"];
  return (
    <div className={`xld ${show ? "" : "is-done"} ${fromGold ? "from-gold" : ""}`} role="status" aria-live="polite" aria-label={`กำลังโหลดฉาก ${pct}%`}>
      <div className="xld-card">
        <svg className="xld-tree" viewBox="0 0 64 80" aria-hidden>
          <defs>
            <clipPath id="xld-clip">
              <rect x="0" y={80 - 80 * shown} width="64" height={80 * shown + 1} />
            </clipPath>
          </defs>
          <path d="M32 6 50 32H42L56 52H44L60 72H4L20 52H8L22 32H14z" fill="rgba(255,255,255,0.1)" />
          <path d="M32 6 50 32H42L56 52H44L60 72H4L20 52H8L22 32H14z" fill="#2f8a5a" clipPath="url(#xld-clip)" />
          <rect x="28" y="72" width="8" height="7" rx="1" fill="#8b5a2b" />
          <path d="M32 0l2 4.5 5 .5-3.7 3.3 1 4.9L32 10.8l-4.3 2.4 1-4.9L25 5l5-.5z" fill={pct >= 99 ? "#ffd76a" : "rgba(255,215,106,0.35)"} />
        </svg>
        <b>{pct}%</b>
        <span className="xld-bar">
          <i style={{ width: `${pct}%` }} />
        </span>
        <small>{tips[Math.min(tips.length - 1, Math.floor(shown * tips.length))]}</small>
      </div>
    </div>
  );
}
