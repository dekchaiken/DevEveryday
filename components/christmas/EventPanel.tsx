"use client";

// แผงกิจกรรม (Event) บนหน้าต้นไม้หลัก: ชวนเข้าหมู่บ้านปั้นหิมะ ปั้นตุ๊กตา เดินชม นั่งรถไฟชมเมือง และดูอันดับประกวด
// ประกวดตัดสินจากยอดถูกใจ เงินรางวัล วันปิดโหวต และวันประกาศผลมาจากการตั้งค่าของแอดมิน
import { useEffect, useState } from "react";
import { ContestBox, useContest } from "./ContestBox";
import { Icon } from "./Icon";
import { markInternalNav } from "./skipIntro";
import "./event.css";

export function EventButton({ onOpen }: { onOpen: () => void }) {
  const c = useContest();
  const total = c ? c.prizes[0] + c.prizes[1] + c.prizes[2] : 0;
  const sub = !c || c.phase === "off" ? "ปั้นเอง แล้วนั่งรถไฟชม" : c.phase === "open" ? `เล่นฟรี · ชิงรางวัล ฿${total.toLocaleString("th-TH")}` : c.phase === "closed" ? "ปิดโหวตแล้ว รอประกาศผล" : "ประกาศผลแล้ว!";
  return (
    <button type="button" className="xev-btn" onClick={onOpen} aria-label="Event หมู่บ้านปั้นหิมะ เปิดแผงกิจกรรม">
      <span className="xev-tag">EVENT</span>
      <span className="xev-live" aria-hidden />
      <span className="xev-art" aria-hidden>
        <Icon name="snowman" size={30} />
      </span>
      <span className="xev-text">
        <b>หมู่บ้านปั้นหิมะ</b>
        <small>{sub}</small>
      </span>
      {c?.phase === "open" && (
        <span className="xev-prize" aria-hidden>
          <small>ฟรี! ชิง</small>฿{total.toLocaleString("th-TH")}
        </span>
      )}
      <span className="xev-go" aria-hidden>
        เข้าร่วม <span>›</span>
      </span>
    </button>
  );
}

export function EventPanel({ roomId, roomName, onClose }: { roomId: string; roomName: string; onClose: () => void }) {
  const [count, setCount] = useState<number | null>(null);
  const contest = useContest();

  useEffect(() => {
    let alive = true;
    fetch(`/api/christmas/village?room=${roomId}`)
      .then((r) => r.json())
      .then((j: { items?: unknown[] }) => alive && setCount(j.items?.length ?? 0))
      .catch(() => alive && setCount(null));
    return () => {
      alive = false;
    };
  }, [roomId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const village = `/Christmas/village?room=${roomId}`;
  const go = () => markInternalNav();

  return (
    <div className="xev-back" role="presentation" onClick={onClose}>
      <section className="xev-panel" role="dialog" aria-modal="true" aria-labelledby="xev-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xev-close" onClick={onClose} aria-label="ปิด">
          ×
        </button>
        <header className="xev-hero">
          <span className="xev-flakes" aria-hidden />
          <span className="xev-kicker">EVENT · ฤดูหนาวนี้ที่ DevEveryday</span>
          <h2 id="xev-title">หมู่บ้านปั้นหิมะ</h2>
          <p>
            ปั้นตุ๊กตาหิมะของคุณเองแบบอิสระ ตั้งไว้ในหมู่บ้าน{roomName} แล้วนั่งรถไฟชมผลงานของทุกคนรอบต้นคริสต์มาส
          </p>
          {contest && contest.phase === "open" && (
            <div className="xev-free">
              <span>
                <b>เล่นฟรี</b> ไม่มีค่าใช้จ่ายใด ๆ
              </span>
              <span>
                <b>แจกเงินรางวัลจริง</b> รวม ฿{(contest.prizes[0] + contest.prizes[1] + contest.prizes[2]).toLocaleString("th-TH")}
              </span>
            </div>
          )}
          <a className="xev-cta" href={`/Christmas/village/studio?room=${roomId}`} onClick={go}>
            เริ่มปั้นตุ๊กตาของฉัน <span aria-hidden>›</span>
          </a>
          <span className="xev-count" aria-live="polite">
            {count === null ? "กำลังนับตุ๊กตาในหมู่บ้าน…" : count === 0 ? "หมู่บ้านนี้ยังว่าง เป็นคนแรกเลย!" : `ตอนนี้มีตุ๊กตาในหมู่บ้าน ${count} ตัว`}
          </span>
        </header>

        {contest && <ContestBox c={contest} />}

        <div className="xev-steps">
          <a className="xev-card is-main" href={`/Christmas/village/studio?room=${roomId}`} onClick={go}>
            <span className="xev-num">1</span>
            <span className="xev-ico" aria-hidden>
              <Icon name="snowman" size={26} />
            </span>
            <span>
              <b>ปั้นตุ๊กตาของฉัน</b>
              <small>เติม ขุด เจาะ ตัด ทาสี แต่งตัว แล้วตั้งในหมู่บ้าน</small>
            </span>
          </a>
          <a className="xev-card" href={village} onClick={go}>
            <span className="xev-num">2</span>
            <span className="xev-ico" aria-hidden>
              <Icon name="tree" size={26} />
            </span>
            <span>
              <b>เดินชมหมู่บ้าน</b>
              <small>ดูตุ๊กตาของทุกคน กดถูกใจตัวที่ชอบ</small>
            </span>
          </a>
          <a className="xev-card" href={`${village}&ride=1`} onClick={go}>
            <span className="xev-num">3</span>
            <span className="xev-ico" aria-hidden>
              <Icon name="sleigh" size={26} />
            </span>
            <span>
              <b>นั่งรถไฟชมเมือง</b>
              <small>ขึ้นรถแล้วนั่งดูเพลิน ๆ รถจอดให้ดูทีละตัว</small>
            </span>
          </a>
        </div>

        <a className="xev-card xev-rank" href={`${village}&rank=1`} onClick={go}>
          <span className="xev-num">
            <Icon name="trophy" size={14} />
          </span>
          <span className="xev-ico" aria-hidden>
            <Icon name="star" size={26} />
          </span>
          <span>
            <b>ประกวดตุ๊กตาหิมะ · ดูอันดับ</b>
            <small>ตัดสินจากยอดถูกใจรวมทั้งประเทศ · ดูอันดับทั้งจังหวัดและทั้งประเทศ แล้วกดหมุนดูตุ๊กตาใกล้ ๆ</small>
          </span>
        </a>
      </section>
    </div>
  );
}
