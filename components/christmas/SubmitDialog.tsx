"use client";

// หน้าต่างส่งตุ๊กตาเข้าประกวด (แทนกล่องบันทึกธรรมดา)
// ขั้นที่ 1: ภาพตุ๊กตาที่เพิ่งปั้น ตั้งชื่อ เห็นเงินรางวัลกับวันปิดรับ แล้วกดส่ง (ฟรี)
// ขั้นที่ 2: ส่งสำเร็จ ฉลองเบา ๆ แล้วชวนเลี้ยงชาไทยทีม Dev EveryDay (ไม่บังคับ ไม่เกี่ยวกับการตัดสิน)
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { useContest } from "./ContestBox";
import { thaiDate } from "@/lib/christmas/contest";
import { TeaPay, type TeaState } from "./TeaPay";
import "./submit.css";

const baht = (n: number) => `฿${n.toLocaleString("th-TH")}`;

// แก้วชาไทยหน้ายิ้มอ้อน ๆ (วาดเอง ไม่ใช้ emoji)
function TeaCup() {
  return (
    <svg className="xsd-tea" viewBox="0 0 120 120" aria-hidden>
      <path className="xsd-steam s1" d="M48 20c-6 8 6 12 0 20" />
      <path className="xsd-steam s2" d="M62 14c-6 8 6 12 0 20" />
      <path className="xsd-steam s3" d="M76 20c-6 8 6 12 0 20" />
      <path d="M30 46h60l-7 58a8 8 0 0 1-8 7H45a8 8 0 0 1-8-7Z" fill="#f2f2f0" opacity="0.9" />
      <path d="M33 56h54l-6 47a6 6 0 0 1-6 5H45a6 6 0 0 1-6-5Z" fill="#e8873a" />
      <path d="M33 56h54l-1.4 11H34.4Z" fill="#f6d3a6" />
      <rect x="27" y="42" width="66" height="8" rx="4" fill="#ffffff" />
      <path d="M70 30 63 108" stroke="#d94f4f" strokeWidth="5" strokeLinecap="round" />
      <circle cx="50" cy="82" r="3.4" fill="#4a2a18" />
      <circle cx="70" cy="82" r="3.4" fill="#4a2a18" />
      <circle cx="51.2" cy="80.8" r="1.1" fill="#fff" />
      <circle cx="71.2" cy="80.8" r="1.1" fill="#fff" />
      <path d="M55 90q5 5 10 0" fill="none" stroke="#4a2a18" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="43" cy="90" rx="5" ry="3" fill="#ff9a8a" opacity="0.7" />
      <ellipse cx="77" cy="90" rx="5" ry="3" fill="#ff9a8a" opacity="0.7" />
    </svg>
  );
}

export function SubmitDialog({
  roomId,
  roomName,
  editing,
  name,
  setName,
  nameMax,
  saving,
  error,
  savedId,
  thumb,
  ig,
  setIg,
  onSubmit,
  onClose,
  onView,
}: {
  roomId: string;
  roomName: string;
  editing: boolean;
  name: string;
  setName: (s: string) => void;
  nameMax: number;
  saving: boolean;
  error: string;
  savedId: string | null;
  thumb: string | null;
  ig: string;
  setIg: (s: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  onView: () => void;
}) {
  const contest = useContest();
  const open = contest?.phase === "open";
  const total = contest ? contest.prizes.reduce((a, b) => a + b, 0) : 1500;
  const [tea, setTea] = useState<TeaState>("pick");
  const paying = tea === "paying";

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, saving]);

  return (
    <div className="xsd-back" onClick={() => !saving && onClose()}>
      <section className={`xsd ${savedId ? "is-done" : ""}`} role="dialog" aria-modal="true" aria-label={savedId ? "ส่งเข้าประกวดแล้ว" : "ส่งตุ๊กตาเข้าประกวด"} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xsd-x" onClick={onClose} aria-label="ปิด" disabled={saving}>
          <Icon name="close" size={16} />
        </button>

        {!savedId ? (
          <form
            className="xsd-step"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit();
            }}
          >
            <div className="xsd-hero">
              <div className="xsd-frame">
                {thumb ? <img src={thumb} alt="ตุ๊กตาหิมะของคุณ" /> : <Icon name="snowman" size={64} />}
                <span className="xsd-sparkle a" />
                <span className="xsd-sparkle b" />
                <span className="xsd-sparkle c" />
              </div>
              <div className="xsd-badge">
                <Icon name="trophy" size={18} />
                <span>
                  <b>ชิงรางวัลรวม {baht(total)}</b>
                  <small>{open && contest ? `ส่งฟรี · ปิดรับ ${thaiDate(contest.endsAt, false)}` : "ส่งฟรี ไม่มีค่าใช้จ่าย"}</small>
                </span>
              </div>
            </div>
            <h2>{editing ? "อัปเดตตุ๊กตาที่ส่งประกวด" : "ส่งตุ๊กตาเข้าประกวด"}</h2>
            <p className="xsd-sub">{editing ? "ตุ๊กตาในหมู่บ้านจะเปลี่ยนเป็นแบบนี้ ยอดถูกใจเดิมยังอยู่ครบ" : `ตั้งในหมู่บ้าน${roomName} ทุกคนเห็นและกดถูกใจได้ ยอดถูกใจสูงสุดได้รางวัล`}</p>
            <label className="xsd-field">
              <span>ชื่อตุ๊กตา (หรือชื่อคุณ)</span>
              <input value={name} maxLength={nameMax} onChange={(e) => setName(e.target.value)} placeholder="เช่น เจ้าหิมะของฟ้า" autoFocus />
            </label>
            <label className="xsd-field">
              <span>Instagram สำหรับติดต่อตอนได้รางวัล (ไม่บังคับ)</span>
              <span className="xsd-ig">
                <b aria-hidden>@</b>
                <input value={ig} maxLength={30} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setIg(e.target.value.replace(/^@+/, "").replace(/[^A-Za-z0-9._]/g, ""))} placeholder="ชื่อผู้ใช้ IG" />
              </span>
            </label>
            {error && (
              <p className="xsd-err" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="xsd-go" disabled={saving || !name.trim()}>
              {saving ? (
                <>
                  <span className="xsd-spin" aria-hidden /> กำลังส่ง…
                </>
              ) : (
                <>
                  <Icon name="send" size={18} /> {editing ? "บันทึกการแก้ไข" : "ส่งเข้าประกวด"}
                </>
              )}
            </button>
          </form>
        ) : (
          <div className={`xsd-step xsd-done ${paying ? "is-paying" : ""}`}>
            <div className="xsd-confetti" aria-hidden>
              {Array.from({ length: 14 }, (_, i) => (
                <i key={i} style={{ "--i": i } as React.CSSProperties} />
              ))}
            </div>
            <div className="xsd-ok">
              <span className="xsd-check">
                <Icon name="check" size={22} />
              </span>
              <div>
                <h2>{editing ? "อัปเดตแล้ว" : "ส่งเข้าประกวดแล้ว"}</h2>
                <p className="xsd-sub">ตั้งอยู่ในหมู่บ้าน{roomName} ชวนเพื่อนมากดถูกใจกันเยอะ ๆ นะ</p>
              </div>
            </div>

            <div className={`xsd-tip ${paying ? "is-paying" : ""}`}>
              <TeaCup />
              <div className="xsd-tip-text">
                <b>{tea === "paid" ? "ขอบคุณสำหรับชาไทย" : "เลี้ยงชาไทยทีม Dev EveryDay สักแก้วได้ไหม"}</b>
                <p>ทีมเล็ก ๆ ทำเว็บนี้ให้เล่นกันฟรีทุกจังหวัด ชาเย็นหนึ่งแก้วช่วยให้มีแรงทำต่อทั้งคืนเลย</p>
                <small>ไม่บังคับ และไม่มีผลกับการตัดสินประกวด</small>
              </div>
              <div className="xsd-qr">
                <TeaPay
                  roomId={roomId}
                  name={name}
                  ig={ig}
                  onState={setTea}
                  fallback={
                    <figure className="xsd-qr-fixed">
                      <img src="/support/promptpay-qr-card.webp" alt="QR พร้อมเพย์สำหรับเลี้ยงชาไทยทีม Dev EveryDay" />
                      <figcaption>สแกนด้วยแอปธนาคารไหนก็ได้</figcaption>
                    </figure>
                  }
                />
              </div>
            </div>

            <div className="xsd-row">
              <button type="button" className="xsd-go" onClick={onView}>
                <Icon name="village" size={18} /> ไปดูในหมู่บ้าน
              </button>
              <button type="button" className="xsd-ghost" onClick={onClose}>
                ปั้นต่อ
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
