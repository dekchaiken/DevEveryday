"use client";

import { useEffect, useState } from "react";
import { PickAreaButton } from "./PickAreaButton";
import type { Decor } from "@/lib/christmas/decor";
import { SLOT_COUNT } from "@/lib/christmas/decor";
import { isReservedSlot, SLOT_POSITIONS } from "@/lib/christmas/slots";
import { DEFAULT_SNOW, labelOf, optionsOf, randomSnow, SNOW_GROUPS, SNOW_PARTS, withDefaults, type SnowPartKey, type SnowParts } from "@/lib/christmas/snowman";
import { Snowman3D, SnowmanImage } from "./Snowman3D";
import { prefetchSnowmanImages, type SnowView } from "./snowmanRender";
import type { DecorDraft } from "./ExclusiveModal";
import { getClientId } from "./clientId";
import type { Social } from "@/lib/christmas/social";
import { SocialLinks } from "./ProfileCard";
import { Icon } from "./Icon";
import "./christmas.css";
import { readJson } from "@/lib/christmas/apiJson";

// ----- ชวนเพื่อน: ลิงก์ห้อง คัดลอกหรือแชร์ -----
export function InviteModal({ roomId, roomName, online, capacity, onClose, hung, goal }: { roomId: string; roomName: string; online: number; capacity: number; onClose: () => void; hung?: number; goal?: number }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/Christmas?room=${roomId}` : `/Christmas?room=${roomId}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* เบราว์เซอร์ไม่อนุญาต ผู้ใช้คัดลอกเองได้จากช่องข้อความ */
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "ต้นคริสต์มาสร่วมกัน", text: `มาแขวนคำอวยพรบนต้นคริสต์มาส${roomName}ด้วยกัน`, url });
      } catch {
        /* ผู้ใช้ยกเลิก */
      }
    } else {
      copy();
    }
  }

  return (
    <div className="xmas-modal-back" role="presentation" onClick={onClose}>
      <div className="xmas-modal xmas-invite" role="dialog" aria-modal="true" aria-label="ชวนเพื่อน" onClick={(e) => e.stopPropagation()}>
        <button className="xmas-x" onClick={onClose} aria-label="ปิด">
          <Icon name="close" size={18} />
        </button>
        <p className="xmas-kicker">ชวนเพื่อนเข้าห้อง{roomName}</p>
        <h2>มาแขวนคำอวยพรด้วยกัน</h2>
        <p className="xmas-hint">ส่งลิงก์นี้ให้เพื่อน เมื่อเพื่อนเข้ามา คุณจะเห็นจำนวนคนในห้องเพิ่มขึ้นทันที</p>
        <p className="xmas-live-count">
          ตอนนี้มี <b>{online}</b> / {capacity} คนในห้อง
        </p>
        {hung !== undefined && goal !== undefined && (
          <div className="xmas-invite-goal">
            <span>
              ภารกิจห้อง: แขวนแล้ว <b>{hung.toLocaleString("th-TH")}</b> / {goal}
              {hung < goal ? ` · ขาดอีก ${(goal - hung).toLocaleString("th-TH")} ลูก` : " · ครบแล้ว!"}
            </span>
            <i aria-hidden>
              <em style={{ width: `${Math.min(100, (hung / goal) * 100)}%` }} />
            </i>
          </div>
        )}
        <div className="xmas-copy-row">
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="ลิงก์ชวนเพื่อน" />
          <button className="xmas-chip-btn" onClick={copy}>
            {copied ? <><Icon name="check" size={16} /> คัดลอกแล้ว</> : <><Icon name="copy" size={16} /> คัดลอก</>}
          </button>
        </div>
        <button className="xmas-submit" onClick={share}>
          แชร์ลิงก์ให้เพื่อน
        </button>
      </div>
    </div>
  );
}

// ----- ตกแต่งตุ๊กตาหิมะ: เลือกชิ้นส่วน เลือกช่อง แล้ววาง -----
// หมวดการตกแต่ง 3 หมวด: ชิ้นส่วนแต่ละชิ้นอยู่หมวดตาม SNOW_PARTS[*].group
// มุมกล้องของรูปตัวอย่างบนปุ่ม และจุดที่ตัวอย่าง 3 มิติซูมไปตอนแต่งหมวดนั้น
const PART_VIEW: Partial<Record<SnowPartKey, SnowView>> = {
  hat: "head",
  eyes: "face",
  mouth: "face",
  nose: "face",
  scarfStyle: "body",
  buttons: "body",
  acc: "body",
  shape: "full",
  arms: "full",
  hold: "full",
  legs: "feet",
};
const GROUP_FOCUS = ["head", "body", "full"] as const;
const GROUP_ICON = ["hat", "scarf", "gift"] as const;
// สีบนปุ่มตัวเลือกแบบสี (ลายผ้าใช้สีหลักของลาย)
const SWATCH: Record<string, string> = {
  auto: "conic-gradient(#c81e3a 0 25%, #24242c 0 50%, #1f7a4d 0 75%, #e0b44c 0)",
  red: "#c81e3a",
  green: "#1f7a4d",
  navy: "#1e3a6e",
  gold: "#e0b44c",
  white: "#f6f3ee",
  pink: "#f178a8",
  purple: "#7c4ddb",
  black: "#24242c",
  blue: "#2f6fd6",
  plaid: "repeating-linear-gradient(0deg, #b3172f 0 6px, #234a36 6px 10px), #b3172f",
  candy: "repeating-linear-gradient(45deg, #fff 0 5px, #d21f3c 5px 10px)",
  fairisle: "radial-gradient(circle, #f6f1e7 2px, transparent 2.5px) 0 0/8px 8px, #b3172f",
  pearl: "#fff6e6",
  ice: "#e2f6ff",
  mint: "#dcf7ea",
  sky: "#dcecff",
  blush: "#ffe6f0",
  peach: "#ffa079",
  none: "repeating-linear-gradient(45deg, #fff 0 4px, #e5e7eb 4px 8px)",
};

// ตัวสร้างตุ๊กตาหิมะ: ตัวอย่างอยู่ด้านบนแบบเรียลไทม์ ส่วนด้านล่างเลือกทีละหมวด
// จำไว้ในเบราว์เซอร์ว่าวางตุ๊กตาฟรีของห้องนี้แล้ว (เซิร์ฟเวอร์เป็นตัวตัดสินจริง)
const FREE_KEY = (room: string) => `xmas-free-decor:${room}`;
function markFreePlaced(room: string) {
  try {
    window.localStorage.setItem(FREE_KEY(room), "1");
  } catch {
    /* ไม่เป็นไร */
  }
}
function hasFreePlaced(room: string): boolean {
  try {
    return window.localStorage.getItem(FREE_KEY(room)) === "1";
  } catch {
    return false;
  }
}

// ช่องว่างที่ไม่สงวน แบบสุ่ม (ใช้ตอนเปิดฟอร์มโดยยังไม่ได้เลือกช่อง)
function randomFreeSlot(decor: Decor[]): number | null {
  const taken = new Set(decor.map((d) => d.slot));
  for (let t = 0; t < 5000; t++) {
    const i = Math.floor(Math.random() * SLOT_COUNT);
    if (!taken.has(i) && !isReservedSlot(i)) return i;
  }
  return null;
}

export function DecorModal({
  roomId,
  roomName,
  decor,
  initialSlot,
  onClose,
  onPlaced,
  onPickOnMap,
  defaultName = "",
  social,
  onExclusive,
}: {
  roomId: string;
  roomName: string;
  decor: Decor[];
  initialSlot: number | null;
  onClose: () => void;
  onPlaced: (d: Decor) => void;
  onPickOnMap?: () => void;
  defaultName?: string;
  social?: Social;
  onExclusive?: (d: DecorDraft) => void; // วางแบบ Exclusive (จ่าย 1 ครั้งต่อตุ๊กตา 1 ตัว วางช่องสงวนได้)
}) {
  // ราคาตุ๊กตา Exclusive จากการตั้งค่า แสดงปุ่มเฉพาะเมื่อเปิดรับการสนับสนุนอยู่
  const [exclusivePrice, setExclusivePrice] = useState<number | null>(null);
  const hasExclusive = Boolean(onExclusive);
  useEffect(() => {
    if (!hasExclusive) return;
    fetch("/api/christmas/config")
      .then((r) => r.json())
      .then((d: { enabled?: boolean; decorPrice?: number }) => {
        if (d.enabled && typeof d.decorPrice === "number") setExclusivePrice(d.decorPrice);
      })
      .catch(() => {
        /* ไม่แสดงปุ่ม Exclusive ถ้าโหลดค่าไม่ได้ */
      });
  }, [hasExclusive]);
  const [parts, setParts] = useState<SnowParts>(DEFAULT_SNOW);
  const [section, setSection] = useState(0);
  // เตรียมรูปตัวอย่างของทุกหมวดไว้ตั้งแต่เปิดหน้า สลับหมวดแล้วเห็นทันที ไม่ต้องรอวาดใหม่
  useEffect(() => {
    const jobs: { parts: Record<string, string>; view: SnowView; size: number }[] = [];
    for (const k of Object.keys(SNOW_PARTS) as SnowPartKey[]) {
      const def = SNOW_PARTS[k];
      if ("swatch" in def && def.swatch) continue;
      const view = PART_VIEW[k] ?? "full";
      for (const [v] of optionsOf(k)) {
        jobs.push({ parts: { ...DEFAULT_SNOW, ...(view === "face" ? { hat: "none" } : {}), [k]: v }, view, size: 160 });
      }
    }
    prefetchSnowmanImages(jobs);
  }, []);
  // บนมือถือแสดงทีละขั้น: 0 ช่องวางและชื่อ · 1 ตกแต่งและยืนยัน (บนคอมแสดงทุกขั้นพร้อมกัน)
  const [step, setStep] = useState(0);
  const LAST = 1;
  const [name, setName] = useState(defaultName);
  const [alreadyFree] = useState(() => hasFreePlaced(roomId));
  const [slot, setSlot] = useState<number | null>(() => initialSlot ?? randomFreeSlot(decor));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const taken = new Map(decor.map((d) => [d.slot, d]));
  const slotTaken = slot !== null && taken.has(slot);
  const slotReserved = slot !== null && isReservedSlot(slot);
  const slotBlocked = slotTaken || slotReserved;

  function nearestFree(from: number): number | null {
    const p = SLOT_POSITIONS[from];
    let best: number | null = null;
    let bestD = Infinity;
    for (let i = 0; i < SLOT_POSITIONS.length; i++) {
      if (taken.has(i) || isReservedSlot(i)) continue;
      const q = SLOT_POSITIONS[i];
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  // สุ่มจากทุกช่องที่ว่าง รวมช่องสงวน (ใช้กับการวางแบบ Exclusive)
  function randomAny() {
    for (let tries = 0; tries < 5000; tries++) {
      const i = Math.floor(Math.random() * SLOT_COUNT);
      if (!taken.has(i)) return setSlot(i);
    }
  }

  function buyExclusive() {
    if (!onExclusive || slot === null || slotTaken) return;
    if (!name.trim()) return setError("กรุณาใส่ชื่อ");
    setError("");
    onExclusive({ slot, parts, name: name.trim(), social });
  }

  function randomFree() {
    for (let tries = 0; tries < 5000; tries++) {
      const i = Math.floor(Math.random() * SLOT_COUNT);
      if (!taken.has(i) && !isReservedSlot(i)) return setSlot(i);
    }
    const free = nearestFree(0);
    if (free !== null) setSlot(free);
  }

  async function place() {
    if (alreadyFree) return setError("คุณวางตุ๊กตาฟรีของห้องนี้ไปแล้ว 1 ตัว ให้โอกาสคนอื่นได้วางบ้าง");
    if (slot === null) return setError("เลือกช่องที่จะวางก่อน");
    if (slotReserved) return setError("ช่องนี้สงวนไว้สำหรับป้ายประจำห้อง เลือกช่องอื่น");
    if (slotTaken) return setError("ช่องนี้มีคนวางแล้ว เลือกช่องว่างอื่น");
    if (!name.trim()) return setError("กรุณาใส่ชื่อ");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/christmas/deco", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, slot, name, ...parts, social: social ?? {}, clientId: getClientId() }),
      });
      const data = await readJson<{ decor?: Decor; error?: string }>(res);
      if (!res.ok || !data.decor) {
        if (res.status === 409 && data.error?.includes("ตุ๊กตาฟรี")) markFreePlaced(roomId);
        throw new Error(data.error ?? "วางไม่สำเร็จ");
      }
      markFreePlaced(roomId);
      onPlaced(data.decor);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  const slotLine = slot === null ? "ยังไม่ได้เลือกช่อง" : slotReserved ? `ช่อง ${slot + 1} · สงวนไว้` : slotTaken ? `ช่อง ${slot + 1} · มี ${taken.get(slot)?.name} วางแล้ว` : `ช่อง ${slot + 1} · ว่าง`;
  const statusTone = slot === null ? "idle" : slotBlocked ? "warn" : "ok";
  const setPart = (k: SnowPartKey, v: string) => setParts((p) => ({ ...p, [k]: v }));
  const groupKeys = (g: number) => (Object.keys(SNOW_PARTS) as SnowPartKey[]).filter((k) => SNOW_PARTS[k].group === g);
  return (
    <div className="xmas-modal-back" role="presentation" onClick={onClose}>
      <div className="xmas-modal xmas-mk xmas-mk2" role="dialog" aria-modal="true" aria-label="ตกแต่งตุ๊กตาหิมะ" onClick={(e) => e.stopPropagation()}>
        <header className="xmas-mk-head">
          <div>
            <p className="xmas-kicker">ตกแต่งตุ๊กตาหิมะ · {roomName}</p>
            <h2>สร้างตุ๊กตาของคุณ</h2>
          </div>
          <button className="xmas-x" onClick={onClose} aria-label="ปิด">
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="xmas-mk-body">
          <aside className="xmas-mk-side">
            {/* ตัวอย่าง 3 มิติ: ลากหมุนได้ ซูมไปส่วนที่กำลังแต่ง */}
            <div className="xmas-mk2-stage">
              <Snowman3D parts={parts} focus={step === 1 ? GROUP_FOCUS[section] : "full"} className="xmas-mk2-canvas" />
              <span className="xmas-mk-name">{name.trim() || "ตุ๊กตาของคุณ"}</span>
              <div className="xmas-mk2-stage-tools">
                <button type="button" onClick={() => setParts(randomSnow())} title="สุ่มชุดแต่งใหม่">
                  <Icon name="dice" size={15} /> สุ่มชุดแต่ง
                </button>
                <button type="button" onClick={() => setParts(DEFAULT_SNOW)} title="กลับเป็นแบบเริ่มต้น">
                  <Icon name="reset" size={15} /> เริ่มใหม่
                </button>
              </div>
              <span className="xmas-mk2-hint">ลากเพื่อหมุนดู</span>
            </div>

            <div className={`xmas-mk-card ${slot === null ? "is-need" : ""}`} data-step="0" data-on={step === 0}>
              <span className="xmas-mk-label">ช่องวาง (1–{SLOT_COUNT})</span>
              {onPickOnMap && (
                <PickAreaButton
                  onClick={() => onPickOnMap()}
                  memoKey="doll"
                  need={slot === null}
                  sub="แตะช่องว่างบนลานจริง เห็นเลยว่าอยู่ตรงไหนของต้น"
                  chosen={slot === null ? null : `ช่อง ${slot + 1}`}
                />
              )}
              {onPickOnMap && <span className="xmas-mk-or">หรือใส่เลขช่อง / สุ่ม</span>}
              <div className="xmas-mk-slot-row is-two">
                <input
                  inputMode="numeric"
                  value={slot === null ? "" : String(slot + 1)}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, ""));
                    setSlot(n >= 1 && n <= SLOT_COUNT ? n - 1 : null);
                  }}
                  placeholder="เลขช่อง"
                  aria-label="เลขช่องวาง"
                />
                <button type="button" className="xmas-mk-chip" onClick={randomFree}>
                  สุ่ม
                </button>
              </div>
              <div className={`xmas-mk-status is-${statusTone}`}>
                <i aria-hidden />
                <span>{slotLine}</span>
                {slotBlocked && slot !== null && (
                  <button type="button" className="xmas-mk-link" onClick={() => setSlot(nearestFree(slot))}>
                    ช่องว่างใกล้ที่สุด
                  </button>
                )}
              </div>
              {onExclusive && exclusivePrice !== null && (
                <button type="button" className="xmas-mk-chip is-wide" onClick={randomAny}>
                  สุ่มทุกช่อง รวมช่องสงวน
                </button>
              )}
            </div>

            <label className="xmas-mk-field" data-step="0" data-on={step === 0}>
              <span>ชื่อที่จะแสดงบนตุ๊กตา</span>
              <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="เช่น ฟ้า" />
            </label>
            <p className="xmas-mk-note" data-step="0" data-on={step === 0}>{alreadyFree ? "คุณวางตุ๊กตาฟรีของห้องนี้ไปแล้ว 1 ตัว" : "ตุ๊กตาฟรีวางได้คนละ 1 ตัวต่อห้อง"}</p>
          </aside>

          <section className="xmas-mk-main" data-step="1" data-on={step === 1}>
            <nav className="xmas-mk-tabs" role="tablist" aria-label="หมวดการตกแต่ง">
              {SNOW_GROUPS.map((title, i) => (
                <button key={title} type="button" role="tab" aria-selected={section === i} className={section === i ? "is-on" : ""} onClick={() => setSection(i)}>
                  <span className="xmas-mk-tab-num" aria-hidden>
                    <Icon name={GROUP_ICON[i]} size={16} />
                  </span>
                  <span className="xmas-mk-tab-long">{title}</span>
                  <span className="xmas-mk-tab-short">{title.split(" ")[0]}</span>
                </button>
              ))}
            </nav>
            <div className="xmas-mk-options" role="tabpanel">
              {groupKeys(section).map((k) => {
                const def = SNOW_PARTS[k];
                const view = PART_VIEW[k];
                const swatch = "swatch" in def && def.swatch;
                return (
                  <div className="xmas-mk2-group" key={k}>
                    <h3>
                      {def.label}
                      <small>{labelOf(k, parts[k])}</small>
                    </h3>
                    {swatch ? (
                      <div className="xmas-mk2-swatches" role="radiogroup" aria-label={def.label}>
                        {optionsOf(k).map(([v, label]) => (
                          <button key={v} type="button" role="radio" aria-checked={parts[k] === v} aria-label={label} title={label} className={parts[k] === v ? "is-on" : ""} onClick={() => setPart(k, v)}>
                            <i style={{ background: SWATCH[v] ?? "#ccc" }} />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="xmas-mk2-tiles" role="radiogroup" aria-label={def.label}>
                        {optionsOf(k).map(([v, label]) => (
                          <button key={v} type="button" role="radio" aria-checked={parts[k] === v} className={parts[k] === v ? "is-on" : ""} onClick={() => setPart(k, v)}>
                            {/* รูปตัวอย่างใช้ตุ๊กตาแบบเริ่มต้นที่เปลี่ยนแค่ชิ้นนี้ จึงวาดครั้งเดียวแล้วจำไว้ */}
                            <SnowmanImage parts={{ ...DEFAULT_SNOW, ...(view === "face" ? { hat: "none" } : {}), [k]: v }} view={view ?? "full"} size={160} className="xmas-mk2-thumb" alt="" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <footer className="xmas-mk-foot">
          {error && <p className="xmas-msg err">{error}</p>}
          <nav className="xmas-wiz-nav" aria-label="ขั้นตอน">
            <button type="button" className="xmas-wiz-back" onClick={() => setStep((n) => Math.max(0, n - 1))} disabled={step === 0}>
              ย้อนกลับ
            </button>
            <span className="xmas-wiz-count">ขั้นที่ {step + 1} จาก {LAST + 1}</span>
            {step < LAST ? (
              <button type="button" className="xmas-wiz-next" onClick={() => setStep((n) => Math.min(LAST, n + 1))}>
                ถัดไป
              </button>
            ) : (
              <span className="xmas-wiz-spacer" />
            )}
          </nav>
          <div className="xmas-mk-actions" data-step="1" data-on={step === 1}>
            {onExclusive && exclusivePrice !== null && (
              <button type="button" className="xmas-mk-exclusive" onClick={buyExclusive} disabled={slot === null || slotTaken}>
                <span>วางแบบ Exclusive ฿{exclusivePrice}</span>
                <small>วางได้ไม่จำกัด จ่าย 1 ตัวต่อการวาง วางช่องสงวนได้</small>
              </button>
            )}
            <button type="button" className="xmas-mk-primary" onClick={place} disabled={busy || slotBlocked || slot === null || alreadyFree}>
              {busy ? "กำลังวาง…" : alreadyFree ? "วางตุ๊กตาฟรีไปแล้ว" : slot === null ? "เลือกช่องก่อนวาง" : slotReserved ? "ช่องนี้สงวนไว้" : slotTaken ? "ช่องนี้มีคนวางแล้ว" : "วางตุ๊กตาฟรีรอบต้น"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

// ----- การ์ดข้อมูลของตุ๊กตาหิมะที่คลิก: ของใคร ใครวาง และกดถูกใจ -----
export function DecorInfoCard({ d, onClose, onLiked, onShareImage }: { d: Decor; onClose: () => void; onLiked: (id: string, likes: number) => void; onShareImage?: () => void }) {
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function like() {
    if (liked || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/christmas/deco/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: d.room, id: d.id, clientId: getClientId() }),
      });
      const data = (await res.json()) as { likes?: number };
      if (res.ok && typeof data.likes === "number") {
        setLiked(true);
        onLiked(d.id, data.likes);
      }
    } finally {
      setBusy(false);
    }
  }

  const when = new Date(d.createdAt).toLocaleString("th-TH", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
  return (
    <div className="xmas-focus glass xmas-decor-card" role="dialog" aria-label="ตุ๊กตาหิมะ">
      <button className="xmas-x" onClick={onClose} aria-label="ปิด">
        <Icon name="close" size={18} />
      </button>
      <div className="xmas-decor-card-art">
        <span className="xmas-decor-card-glow" aria-hidden />
        <SnowmanImage parts={withDefaults(d)} view="full" size={320} className="xmas-decor-card-snow" alt={`ตุ๊กตาหิมะของ ${d.name}`} />
      </div>
      <span className="xmas-decor-card-tag">ช่อง {d.slot + 1} · วางเมื่อ {when}</span>
      <b className="xmas-decor-card-name">{d.name}</b>
      <SocialLinks social={d.social} />
      <div className="xmas-decor-card-parts">
        {(() => {
          const p = withDefaults(d);
          return (["hat", "scarfStyle", "hold", "legs"] as SnowPartKey[]).filter((k) => p[k] !== "none").map((k) => <span key={k}>{labelOf(k, p[k])}</span>);
        })()}
      </div>
      <button className={`xmas-decor-card-like ${liked ? "is-liked" : ""}`} onClick={like} disabled={busy || liked}>
        <Icon name="heart" size={18} />
        <span>{liked ? "ถูกใจแล้ว" : "ถูกใจตุ๊กตาตัวนี้"}</span>
        <b>{d.likes}</b>
      </button>
      {onShareImage && (
        <button className="xmas-decor-card-share" onClick={onShareImage}>
          <Icon name="share" size={17} />
          <span>แชร์เป็นรูป</span>
        </button>
      )}
    </div>
  );
}
