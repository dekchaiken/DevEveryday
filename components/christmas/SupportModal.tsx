"use client";

import { readJson } from "@/lib/christmas/apiJson";
import { rememberPending } from "./pendingOrders";
import { useEffect, useState, type FormEvent } from "react";
import type { OrderPreview } from "@/lib/christmas/types";
import type { Social } from "@/lib/christmas/social";
import { Icon } from "./Icon";
import { PaymentPanel, useDonateConfig } from "./PaymentPanel";

// หน้าต่างสนับสนุนทีมงาน: ธีมคืนคริสต์มาสแบบเดียวกับหน้าเลือกจังหวัด
// ขั้นที่ 1 เลือกจำนวน ขั้นที่ 2 ฝากชื่อและข้อความ (บนมือถือแสดงทีละขั้น)
const NOTE_CHIPS = ["ขอบคุณทีมงานทุกคน", "สู้ ๆ นะ ทีม DevEveryday", "ขอให้ปีใหม่มีแต่รอยยิ้ม"];
const DEFAULT_NOTE = "ค่ากาแฟให้ทีมงานทุกคน";

// คำบรรยายใต้จำนวนเงิน ให้เห็นภาพว่ายอดนี้เท่ากับอะไร
function amountLabel(n: number) {
  if (n <= 39) return "ขนมหนึ่งชิ้น";
  if (n <= 69) return "กาแฟหนึ่งแก้ว";
  if (n <= 129) return "กาแฟทั้งทีม";
  if (n <= 299) return "ข้าวกลางวันทีมงาน";
  if (n <= 599) return "ค่าเซิร์ฟเวอร์หนึ่งสัปดาห์";
  return "ดูแลเว็บทั้งเดือน";
}

// โคมไฟทองในหัวหน้าต่าง วาดเป็น SVG ล้วน ไม่มีไฟล์ภาพภายนอก
function Lantern() {
  return (
    <svg viewBox="0 0 64 80" className="xsup-lantern" aria-hidden>
      <defs>
        <radialGradient id="xsup-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe9ae" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#f5c542" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#f5c542" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="xsup-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffe9ae" />
          <stop offset="50%" stopColor="#c9962f" />
          <stop offset="100%" stopColor="#8a5a12" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="42" r="30" fill="url(#xsup-glow)" />
      <path d="M32 4v7" stroke="url(#xsup-brass)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 11h20l-3 5H25z" fill="url(#xsup-brass)" />
      <rect x="20" y="16" width="24" height="38" rx="4" fill="rgba(255,233,174,0.2)" stroke="url(#xsup-brass)" strokeWidth="2.2" />
      <path d="M32 27c4 5 6 8 6 11a6 6 0 1 1-12 0c0-3 2-6 6-11z" fill="#ffe9ae" />
      <path d="M18 54h28l-3 6H21z" fill="url(#xsup-brass)" />
      <rect x="24" y="60" width="16" height="4" rx="2" fill="url(#xsup-brass)" />
    </svg>
  );
}

export default function SupportModal({
  roomId,
  onClose,
  onPaid,
  defaultName = "",
  social,
}: {
  roomId: string;
  onClose: () => void;
  onPaid: (name: string) => void;
  defaultName?: string;
  social?: Social;
}) {
  const { cfg, error: cfgError } = useDonateConfig();
  const [amount, setAmount] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const [name, setName] = useState(defaultName);
  const [note, setNote] = useState(DEFAULT_NOTE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<OrderPreview | null>(null);
  // บนมือถือแสดงทีละขั้น: 0 เลือกจำนวน · 1 ชื่อและข้อความ
  const [step, setStep] = useState(0);

  const chosen = amount ?? (custom ? Number(custom) : null);
  const locked = order !== null && order.status !== "paid";
  // ปิดรับเมื่อแอดมินปิดเอง หรือเมื่อยังตั้งค่าช่องทางชำระเงินไม่ครบ
  // (ไม่งั้นคนจะกรอกจนจบแล้วเจอ error ตอนกดจ่าย ซึ่งไม่มีใครรู้ว่าต้องทำยังไงต่อ)
  const payOff = cfg !== null && cfg.payReady === false;
  const disabled = cfg !== null && (!cfg.enabled || payOff);
  const [nudge, setNudge] = useState(0); // นับครั้งที่กดถัดไปโดยยังไม่เลือก ใช้เล่นแอนิเมชันเตือน

  // ปิดด้วย Esc ได้เฉพาะตอนที่ไม่ได้รอชำระ
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!chosen) return setError("เลือกหรือกรอกจำนวนเงินก่อน");
    if (!name.trim()) return setError("กรุณาใส่ชื่อที่จะแสดง");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/christmas/donate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, kind: "support", amount: chosen, name: name.trim(), message: note.trim(), social: social ?? {} }),
      });
      const data = await readJson<{ order?: OrderPreview; error?: string }>(res);
      if (!res.ok || !data.order) throw new Error(data.error ?? "สร้างรายการไม่สำเร็จ");
      rememberPending({ id: data.order.id, room: roomId, kind: "support", amount: data.order.payAmount ? Number(data.order.payAmount) : data.order.amount, name: name.trim(), at: Date.now() });
      setOrder(data.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="xmas-modal-back xsup-back" role="presentation" onClick={locked ? undefined : onClose}>
      <div className={`xsup ${disabled ? "is-empty" : ""}`} role="dialog" aria-modal="true" aria-label="สนับสนุนทีมงาน" onClick={(e) => e.stopPropagation()}>
        <span className="xsup-sky" aria-hidden />
        {!locked && (
          <button className="xsup-x" onClick={onClose} aria-label="ปิด">
            <Icon name="close" size={18} />
          </button>
        )}

        <header className="xsup-head">
          <Lantern />
          <p className="xsup-kicker">สนับสนุนทีม DevEveryday</p>
          <h2>จุดโคมให้ทีมงาน</h2>
          <p className="xsup-lead">เว็บนี้ไม่มีโฆษณาและเปิดให้ทุกจังหวัดเล่นฟรี ยอดสนับสนุนของคุณคือค่าเซิร์ฟเวอร์และแรงใจให้เราทำต่อ</p>
        </header>

        <ul className="xsup-perks">
          <li>
            <Icon name="sparkle" size={15} />
            ชื่อคุณวิ่งบนแถบประกาศในห้อง
          </li>
          <li>
            <Icon name="heart" size={15} />
            ขึ้นรายการผู้สนับสนุนให้ทุกคนเห็น
          </li>
          <li>
            <Icon name="tree" size={15} />
            ช่วยให้กิจกรรมนี้เปิดต่อไปได้
          </li>
        </ul>

        {cfgError && <p className="xsup-msg is-err">{cfgError}</p>}
        {disabled && <p className="xsup-msg is-err">ตอนนี้ปิดรับการสนับสนุนชั่วคราว ขอบคุณที่อยากช่วยนะครับ</p>}

        {order && (
          <div className="xsup-pay">
            <PaymentPanel order={order} onUpdate={setOrder} onClose={() => onPaid(name.trim())} />
          </div>
        )}

        {!order && cfg && !disabled && (
          <form className="xsup-grid" onSubmit={submit}>
            <section key={`n${nudge}`} className={`xsup-card ${nudge ? "is-alert" : ""}`} data-step="0" data-on={step === 0}>
              <h3>
                <span className="xsup-num">1</span> เลือกจำนวน
              </h3>
              <div className="xsup-prices">
                {cfg.presetPrices.map((p) => (
                  <button
                    type="button"
                    key={p}
                    className={amount === p ? "is-on" : ""}
                    aria-pressed={amount === p}
                    onClick={() => {
                      setAmount(p);
                      setCustom("");
                      setError("");
                      setNudge(0);
                    }}
                  >
                    <b>฿{p}</b>
                    <small>{amountLabel(p)}</small>
                  </button>
                ))}
              </div>
              <label className="xsup-custom">
                <span>หรือกรอกจำนวนเอง</span>
                <div>
                  <b>฿</b>
                  <input
                    inputMode="numeric"
                    value={custom}
                    placeholder={`${cfg.customMin}–${cfg.customMax}`}
                    onChange={(e) => {
                      setCustom(e.target.value.replace(/\D/g, "").slice(0, 6));
                      setAmount(null);
                    }}
                  />
                </div>
              </label>
            </section>

            <section className="xsup-card" data-step="1" data-on={step === 1}>
              <h3>
                <span className="xsup-num">2</span> ฝากชื่อและข้อความ
              </h3>
              <label className="xsup-field">
                <span>ชื่อที่จะแสดง</span>
                <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="เช่น ฟ้า" />
              </label>
              <label className="xsup-field">
                <span>
                  ข้อความ <em>{note.length}/80</em>
                </span>
                <textarea value={note} maxLength={80} rows={3} onChange={(e) => setNote(e.target.value)} />
              </label>
              <div className="xsup-chips">
                {NOTE_CHIPS.map((t) => (
                  <button type="button" key={t} onClick={() => setNote(t)}>
                    {t}
                  </button>
                ))}
              </div>
              {/* ตัวอย่างป้ายที่จะวิ่งบนแถบประกาศ ให้เห็นก่อนจ่ายว่าจะได้อะไร */}
              <div className="xsup-preview">
                <span className="xsup-preview-cap">ป้ายของคุณจะขึ้นแบบนี้</span>
                <span className="xmas-tick-item is-paid is-support">
                  <span className="xmas-tick-badge">
                    <Icon name="gift" size={13} />
                    <span>ผู้สนับสนุน</span>
                  </span>
                  <b>{name.trim() || "ชื่อของคุณ"}</b>
                  <span className="xmas-tick-msg">{note.trim() || DEFAULT_NOTE}</span>
                </span>
              </div>
            </section>

            <div className="xsup-foot">
              {error && <p className="xsup-msg is-err">{error}</p>}
              <nav className="xsup-nav" aria-label="ขั้นตอน">
                <button type="button" className="xsup-back" onClick={() => setStep(0)} disabled={step === 0}>
                  ย้อนกลับ
                </button>
                <span className="xsup-count">ขั้นที่ {step + 1} จาก 2</span>
                {step === 0 ? (
                  <button
                    type="button"
                    className={`xsup-next ${chosen ? "" : "is-wait"}`}
                    onClick={() => {
                      // ยังไม่เลือกจำนวน: บอกให้รู้ว่าต้องทำอะไรก่อน (ไม่ใช่กดแล้วเงียบ)
                      if (!chosen) {
                        setError("เลือกจำนวนหรือกรอกยอดก่อน แล้วค่อยกดถัดไป");
                        setNudge((n) => n + 1);
                        return;
                      }
                      setError("");
                      setStep(1);
                    }}
                  >
                    ถัดไป
                  </button>
                ) : (
                  <span className="xsup-spacer" />
                )}
              </nav>
              <button className="xsup-submit" data-step="1" data-on={step === 1} disabled={busy || !chosen}>
                {busy ? "กำลังสร้างรายการ…" : chosen ? `ชำระ ฿${chosen}` : "เลือกจำนวนก่อน"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
