"use client";

// กล่องประกวดตุ๊กตาหิมะ: เงินรางวัล วันปิดโหวต นับถอยหลัง และผู้ชนะพร้อมข้อความขอบคุณหลังประกาศผล
// ใช้ทั้งในแผง Event บนหน้าต้นไม้ และในแผงอันดับของหมู่บ้าน
import { useEffect, useState } from "react";
import { thaiDate } from "@/lib/christmas/contest";
import "./contest.css";
import { Icon } from "./Icon";

export type ContestInfo = {
  phase: "off" | "open" | "closed" | "announced";
  endsAt: number;
  announceAt: number;
  prizes: [number, number, number];
  thanks: string;
  winners: { room: string; roomName: string; id: string; v: number; name: string; likes: number; ig?: string; rank: number }[];
  now: number;
};

export function useContest(): ContestInfo | null {
  const [c, setC] = useState<ContestInfo | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/christmas/village/contest")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: ContestInfo | null) => alive && j && setC(j))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return c;
}

// วันที่ 1 มกราคม ตามเวลาไทย
const isNewYear = (ms: number) => {
  const d = new Date(ms + 7 * 3600e3);
  return d.getUTCMonth() === 0 && d.getUTCDate() === 1;
};
const baht = (n: number) => `฿${n.toLocaleString("th-TH")}`;

// นับถอยหลังทุกวินาทีจนถึงเวลาที่กำหนด
function useCountdown(to: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!to) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [to]);
  if (!to) return null;
  const left = Math.max(0, to - now);
  const d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24, m = Math.floor(left / 6e4) % 60, s = Math.floor(left / 1e3) % 60;
  return { d, h, m, s, done: left === 0 };
}

export function ContestBox({ c, compact = false, onWinner }: { c: ContestInfo; compact?: boolean; onWinner?: (w: ContestInfo["winners"][number]) => void }) {
  const cd = useCountdown(c.phase === "open" ? c.endsAt : c.phase === "closed" ? c.announceAt : null);
  if (c.phase === "off") return null;
  const total = c.prizes[0] + c.prizes[1] + c.prizes[2];
  const medals = ["ทอง", "เงิน", "ทองแดง"];

  if (c.phase === "announced") {
    return (
      <section className={`xc-box is-done${compact ? " is-compact" : ""}`} aria-label="ประกาศผลประกวดตุ๊กตาหิมะ">
        <span className="xc-snowcap" aria-hidden />
        <span className="xc-kicker">ประกาศผล · {thaiDate(c.announceAt, false)}</span>
        <h3>ขอบคุณที่มาร่วมสนุกกันนะ</h3>
        <p className="xc-thanks">{c.thanks}</p>
        {c.winners.length > 0 && (
          <ol className="xc-winners">
            {c.winners.map((w, i) => (
              <li key={`${w.room}|${w.id}`}>
                <button type="button" onClick={() => onWinner?.(w)} disabled={!onWinner}>
                  <span className={`xc-medal m${i + 1}`}>{i + 1}</span>
                  <img src={`/api/christmas/village/thumb?room=${w.room}&id=${w.id}&v=${w.v}`} alt="" width={44} height={44} loading="lazy" />
                  <span className="xc-wname">
                    <b>{w.name}</b>
                    <small>
                      {w.roomName} · <Icon name="heart" size={11} /> {w.likes.toLocaleString("th-TH")}
                    </small>
                  </span>
                  <span className="xc-wprize">{baht(c.prizes[i])}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        <p className="xc-fine">ทีมงานจะติดต่อผู้ชนะทาง Instagram ที่กรอกไว้ตอนตั้งตุ๊กตา</p>
      </section>
    );
  }

  return (
    <section className={`xc-box${compact ? " is-compact" : ""}`} aria-label="รางวัลประกวดตุ๊กตาหิมะ">
      <span className="xc-snowcap" aria-hidden />
      <div className="xc-top">
        <div>
          <span className="xc-kicker">{c.phase === "open" ? "ประกวดฟรี · เงินรางวัลรวมสำหรับผู้ชนะ" : "ปิดโหวตแล้ว · รอประกาศผล"}</span>
          <strong className="xc-total">{baht(total)}</strong>
          {c.phase === "open" && <span className="xc-free">ไม่ต้องจ่ายอะไรเลย · ทีมงานเป็นผู้มอบเงินรางวัลให้ 3 อันดับที่ได้หัวใจมากที่สุด</span>}
        </div>
        {cd && (
          <div className="xc-count" role="timer" aria-label={c.phase === "open" ? "เวลาที่เหลือก่อนปิดโหวต" : "เวลาที่เหลือก่อนประกาศผล"}>
            {(
              [
                [cd.d, "วัน"],
                [cd.h, "ชม."],
                [cd.m, "นาที"],
                [cd.s, "วิ"],
              ] as const
            ).map(([v, l]) => (
              <span key={l}>
                <b>{String(v).padStart(2, "0")}</b>
                <small>{l}</small>
              </span>
            ))}
          </div>
        )}
      </div>
      <ul className="xc-prizes">
        {c.prizes.map((p, i) => (
          <li key={i} className={`p${i + 1}`}>
            <span className={`xc-medal m${i + 1}`} aria-label={`เหรียญ${medals[i]}`}>
              {i + 1}
            </span>
            <span>อันดับ {i + 1} ได้รับ</span>
            <b>{baht(p)}</b>
          </li>
        ))}
      </ul>
      <dl className="xc-dates">
        <div>
          <dt>ปิดโหวต</dt>
          <dd>{thaiDate(c.endsAt)}</dd>
        </div>
        <div>
          <dt>ประกาศผล</dt>
          <dd>
            {thaiDate(c.announceAt)}
            {isNewYear(c.announceAt) ? " · วันปีใหม่" : ""}
          </dd>
        </div>
      </dl>
      {!compact && <p className="xc-fine">ตัดสินจากยอดถูกใจรวมทั้งประเทศ · หนึ่งเครื่องถูกใจได้ตัวละครั้ง · ติดต่อผู้ชนะทาง Instagram ที่กรอกไว้</p>}
    </section>
  );
}

// แถบสรุปการประกวดแบบบาง (ใช้บนแผงอันดับ ให้รายการอันดับมีที่พอโดยไม่ต้องเลื่อน)
export function ContestStrip({ c, showing, onToggle }: { c: ContestInfo; showing: boolean; onToggle: () => void }) {
  const total = c.prizes[0] + c.prizes[1] + c.prizes[2];
  if (c.phase === "off") return null;
  return (
    <div className={`xc-strip is-${c.phase}`}>
      <span className="xc-strip-snow" aria-hidden />
      {c.phase === "announced" ? (
        <>
          <b>ประกาศผลแล้ว · ขอบคุณที่มาร่วมสนุกกันนะ</b>
          <button type="button" onClick={onToggle}>
            {showing ? "ดูอันดับทั้งหมด" : "ดูผู้ชนะ"}
          </button>
        </>
      ) : (
        <>
          <b>
            {c.phase === "open" ? "ประกวดฟรี · รางวัลรวม " : "ปิดโหวตแล้ว · รางวัลรวม "}
            <em>{baht(total)}</em>
          </b>
          <small>{c.phase === "open" ? `ปิดโหวต ${thaiDate(c.endsAt)}` : `ประกาศผล ${thaiDate(c.announceAt)}`}</small>
        </>
      )}
    </div>
  );
}
