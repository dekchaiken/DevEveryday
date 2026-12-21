"use client";

// หน้า "เรียลไทม์" ของหลังบ้าน: ดูรายรับ คนออนไลน์ ผู้เข้าชม และความเคลื่อนไหวล่าสุดแบบสด
// ดึงข้อมูลทุก 5 วินาทีขณะเปิดหน้านี้อยู่ หยุดเมื่อแท็บถูกซ่อน (เซิร์ฟเวอร์แคชส่วนที่หนักไว้ จึงไม่เปลืองฐานข้อมูล)
// กราฟวาดด้วย SVG เอง: แท่ง = วันนี้ เส้นประสีเทา = เมื่อวานเป็นเส้นอ้างอิง (แกนเดียว หน่วยเดียว)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./monitor.css";

type Ch = "giant" | "decor" | "message" | "support" | "tea";
type ChRow = { id: Ch; label: string; amount: number; count: number };
type Mon = {
  now: number;
  online: { total: number; activeRooms: number; rooms: { id: string; name: string; n: number }[] };
  visitors: {
    today: number;
    yesterday: number;
    days: { day: string; visitors: number }[];
    hoursToday: number[];
    hoursYesterday: number[];
    sessionsToday: number;
    topRooms: { id: string; name: string; n: number }[];
  };
  revenue: {
    today: { amount: number; count: number };
    yesterday: { amount: number; count: number };
    ydaySameTime: number;
    all: { amount: number; count: number };
    hoursToday: number[];
    hoursYesterday: number[];
    days: { day: string; amount: number; count: number }[];
    channelsToday: ChRow[];
    channelsAll: ChRow[];
  };
  orders: {
    awaiting: number;
    createdToday: number;
    paidOfCreatedToday: number;
    recent: { id: string; channel: Ch; amount: number; name: string; room: string; status: string; at: number }[];
  };
};

// สีประจำที่มาของเงิน (ผ่านการตรวจแยกสีสำหรับคนตาบอดสีบนพื้นหลังเข้มของหน้านี้แล้ว) สีติดตามที่มา ไม่เปลี่ยนตามอันดับ
const CH_COLOR: Record<Ch, string> = { giant: "#338ced", decor: "#e76624", message: "#00a888", support: "#d28e05", tea: "#e24d8b" };
const STATUS: Record<string, { label: string; tone: string }> = {
  paid: { label: "จ่ายแล้ว", tone: "ok" },
  awaiting_payment: { label: "รอชำระ", tone: "wait" },
  cancelled: { label: "ยกเลิก", tone: "off" },
  refunded: { label: "คืนเงิน", tone: "bad" },
};

const baht = (n: number) => `฿${Math.round(n).toLocaleString("th-TH")}`;
const num = (n: number) => n.toLocaleString("th-TH");
const thaiNow = (t: number) => new Date(t + 7 * 3600_000);
const hhmm = (t: number) => thaiNow(t).toISOString().slice(11, 16);
const shortDay = (d: string) => {
  const [, m, dd] = d.split("-");
  return `${Number(dd)}/${Number(m)}`;
};

function Delta({ now, before, unit }: { now: number; before: number; unit: "baht" | "count" }) {
  if (before === 0 && now === 0) return <span className="xmon-delta is-flat">เท่ากับเมื่อวาน</span>;
  if (before === 0) return <span className="xmon-delta is-up">▲ ใหม่ (เมื่อวานยังไม่มี)</span>;
  const diff = now - before;
  const pct = Math.round((diff / before) * 100);
  const tone = diff > 0 ? "is-up" : diff < 0 ? "is-down" : "is-flat";
  const sign = diff > 0 ? "▲" : diff < 0 ? "▼" : "•";
  const abs = unit === "baht" ? baht(Math.abs(diff)) : num(Math.abs(diff));
  return (
    <span className={`xmon-delta ${tone}`}>
      {sign} {abs} ({diff > 0 ? "+" : diff < 0 ? "−" : ""}
      {Math.abs(pct)}%)
    </span>
  );
}

// ---------- กราฟ ----------
type Tip = { x: number; y: number; title: string; rows: [string, string][] } | null;

function useTip() {
  const [tip, setTip] = useState<Tip>(null);
  return { tip, setTip };
}

function TipBox({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return (
    <div className="xmon-tip" style={{ left: tip.x, top: tip.y }} role="tooltip">
      <b>{tip.title}</b>
      {tip.rows.map(([k, v]) => (
        <span key={k}>
          <i>{k}</i>
          {v}
        </span>
      ))}
    </div>
  );
}

// ค่าสูงสุดของแกนปัดเป็นเลขกลม ๆ
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function HourChart({
  today,
  yesterday,
  hourNow,
  fmt,
  label,
}: {
  today: number[];
  yesterday: number[];
  hourNow: number;
  fmt: (n: number) => string;
  label: string;
}) {
  const { tip, setTip } = useTip();
  const W = 560;
  const H = 180;
  const L = 44;
  const B = 22;
  const T = 8;
  const max = niceMax(Math.max(...today, ...yesterday, 1));
  const cw = (W - L - 4) / 24;
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, max / 2, max];
  const line = yesterday.map((v, i) => `${i === 0 ? "M" : "L"}${L + i * cw + cw / 2},${y(v)}`).join(" ");
  return (
    <div className="xmon-chart" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} className="xmon-grid" />
            <text x={L - 8} y={y(t) + 4} className="xmon-axis" textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        {/* ชั่วโมงปัจจุบัน */}
        <rect x={L + hourNow * cw} y={T} width={cw} height={H - T - B} className="xmon-now" />
        {today.map((v, i) => {
          const h = Math.max(v > 0 ? 2 : 0, H - B - y(v));
          return (
            <g key={i}>
              {v > 0 && <rect x={L + i * cw + 2} y={H - B - h} width={cw - 4} height={h} rx={Math.min(3, (cw - 4) / 2)} className="xmon-bar" />}
              <rect
                x={L + i * cw}
                y={T}
                width={cw}
                height={H - T - B}
                fill="transparent"
                onMouseMove={(e) => {
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setTip({
                    x: e.clientX - box.left,
                    y: e.clientY - box.top,
                    title: `${String(i).padStart(2, "0")}:00–${String(i).padStart(2, "0")}:59`,
                    rows: [
                      ["วันนี้", fmt(v)],
                      ["เมื่อวาน", fmt(yesterday[i])],
                    ],
                  });
                }}
              />
            </g>
          );
        })}
        <path d={line} className="xmon-ref" />
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={L + h * cw + cw / 2} y={H - 6} className="xmon-axis" textAnchor="middle">
            {String(h).padStart(2, "0")}
          </text>
        ))}
      </svg>
      <TipBox tip={tip} />
    </div>
  );
}

function DayChart({ data, fmt, label }: { data: { day: string; v: number }[]; fmt: (n: number) => string; label: string }) {
  const { tip, setTip } = useTip();
  const W = 560;
  const H = 120;
  const L = 44;
  const B = 20;
  const T = 6;
  const max = niceMax(Math.max(...data.map((d) => d.v), 1));
  const cw = (W - L - 4) / data.length;
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  return (
    <div className="xmon-chart" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[0, max].map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} className="xmon-grid" />
            <text x={L - 8} y={y(t) + 4} className="xmon-axis" textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const h = Math.max(d.v > 0 ? 2 : 0, H - B - y(d.v));
          const last = i === data.length - 1;
          return (
            <g key={d.day}>
              {d.v > 0 && <rect x={L + i * cw + 3} y={H - B - h} width={cw - 6} height={h} rx={3} className={`xmon-bar ${last ? "" : "is-past"}`} />}
              <rect
                x={L + i * cw}
                y={T}
                width={cw}
                height={H - T - B}
                fill="transparent"
                onMouseMove={(e) => {
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setTip({ x: e.clientX - box.left, y: e.clientY - box.top, title: last ? `${shortDay(d.day)} (วันนี้)` : shortDay(d.day), rows: [[label, fmt(d.v)]] });
                }}
              />
              {(i % 2 === 1 || last) && (
                <text x={L + i * cw + cw / 2} y={H - 5} className={`xmon-axis ${last ? "is-strong" : ""}`} textAnchor="middle">
                  {last ? "วันนี้" : shortDay(d.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <TipBox tip={tip} />
    </div>
  );
}

// แถบเดียวแบ่งช่วงตามที่มาของเงิน มีช่องว่าง 2px ระหว่างช่วง และตารางตัวเลขข้างล่างเป็นป้ายกำกับ
function ChannelSplit({ rows }: { rows: ChRow[] }) {
  const total = rows.reduce((a, r) => a + r.amount, 0);
  return (
    <div className="xmon-split">
      <div className="xmon-split-bar" role="img" aria-label="สัดส่วนรายรับตามที่มา">
        {total === 0 ? <span className="xmon-split-empty" /> : rows.filter((r) => r.amount > 0).map((r) => <span key={r.id} style={{ flexGrow: r.amount, background: CH_COLOR[r.id] }} title={`${r.label} ${baht(r.amount)}`} />)}
      </div>
      <table className="xmon-split-table">
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.amount === 0 ? "is-zero" : ""}>
              <td>
                <i style={{ background: CH_COLOR[r.id] }} aria-hidden />
                {r.label}
              </td>
              <td className="xmon-n">{num(r.count)} รายการ</td>
              <td className="xmon-n">{baht(r.amount)}</td>
              <td className="xmon-n xmon-pct">{total ? `${Math.round((r.amount / total) * 100)}%` : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoomBars({ rows, unit, empty }: { rows: { id: string; name: string; n: number }[]; unit: string; empty: string }) {
  const max = Math.max(...rows.map((r) => r.n), 1);
  if (rows.length === 0) return <p className="xmon-empty">{empty}</p>;
  return (
    <ol className="xmon-rooms">
      {rows.map((r, i) => (
        <li key={r.id}>
          <span className="xmon-rank">{i + 1}</span>
          <span className="xmon-room">{r.name}</span>
          <span className="xmon-track" aria-hidden>
            <i style={{ width: `${(r.n / max) * 100}%` }} />
          </span>
          <span className="xmon-n">
            {num(r.n)} <small>{unit}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Monitor() {
  const [d, setD] = useState<Mon | null>(null);
  const [err, setErr] = useState(false);
  const [at, setAt] = useState(0);
  const [, tick] = useState(0);
  const [scope, setScope] = useState<"today" | "all">("today");
  const prevPaid = useRef<number | null>(null);
  const [flash, setFlash] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/christmas/monitor", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as Mon;
      // มีเงินเข้าใหม่ระหว่างเปิดดู: ไฮไลต์ตัวเลขรายรับสั้น ๆ
      if (prevPaid.current !== null && next.revenue.all.count > prevPaid.current) {
        setFlash(true);
        window.setTimeout(() => setFlash(false), 2400);
      }
      prevPaid.current = next.revenue.all.count;
      setD(next);
      setAt(Date.now());
      setErr(false);
    } catch {
      setErr(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), 5000);
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  const hourNow = d ? thaiNow(d.now).getUTCHours() : 0;
  const dateLine = useMemo(() => {
    if (!d) return "";
    return new Date(d.now).toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
  }, [d]);

  if (!d) {
    return <div className="xmon xmon-loading">{err ? "โหลดข้อมูลไม่สำเร็จ กำลังลองใหม่…" : "กำลังโหลดข้อมูลสด…"}</div>;
  }
  const ago = Math.max(0, Math.round((Date.now() - at) / 1000));
  const r = d.revenue;
  const v = d.visitors;
  const conv = d.orders.createdToday ? Math.round((d.orders.paidOfCreatedToday / d.orders.createdToday) * 100) : null;

  return (
    <div className="xmon">
      <header className="xmon-head">
        <div>
          <span className={`xmon-live ${err ? "is-off" : ""}`}>
            <i aria-hidden />
            {err ? "การเชื่อมต่อสะดุด กำลังลองใหม่" : `สด · อัปเดต ${ago <= 1 ? "เมื่อครู่" : `${ago} วิที่แล้ว`}`}
          </span>
          <h2>{dateLine}</h2>
        </div>
        <p className="xmon-clock" aria-label="เวลาไทยตอนนี้">
          {hhmm(Date.now())}
          <small>น. เวลาไทย</small>
        </p>
      </header>

      {/* ตัวเลขหลัก: ไม่ใช่การ์ดแยกกล่อง แต่เป็นแถวเดียวคั่นด้วยเส้น อ่านจากซ้ายไปขวา */}
      <section className="xmon-ledger" aria-label="ตัวเลขหลัก">
        <div className={`xmon-fig is-money ${flash ? "is-flash" : ""}`}>
          <span className="xmon-k">รายรับวันนี้</span>
          <b>{baht(r.today.amount)}</b>
          <span className="xmon-sub">
            {num(r.today.count)} รายการ · เทียบเมื่อวานเวลาเดียวกัน <Delta now={r.today.amount} before={r.ydaySameTime} unit="baht" />
          </span>
        </div>
        <div className="xmon-fig">
          <span className="xmon-k">ออนไลน์ตอนนี้</span>
          <b>
            {num(d.online.total)}
            <small> คน</small>
          </b>
          <span className="xmon-sub">กระจายอยู่ {num(d.online.activeRooms)} จังหวัด</span>
        </div>
        <div className="xmon-fig">
          <span className="xmon-k">ผู้เข้าชมวันนี้</span>
          <b>
            {num(v.today)}
            <small> คน</small>
          </b>
          <span className="xmon-sub">
            เข้าห้อง {num(v.sessionsToday)} ครั้ง · <Delta now={v.today} before={v.yesterday} unit="count" />
          </span>
        </div>
        <div className="xmon-fig">
          <span className="xmon-k">รอชำระ</span>
          <b>
            {num(d.orders.awaiting)}
            <small> รายการ</small>
          </b>
          <span className="xmon-sub">
            วันนี้สั่ง {num(d.orders.createdToday)} · จ่ายแล้ว {num(d.orders.paidOfCreatedToday)}
            {conv !== null && ` (${conv}%)`}
          </span>
        </div>
      </section>

      <section className="xmon-grid2">
        <article className="xmon-panel">
          <header>
            <h3>รายรับรายชั่วโมง</h3>
            <p className="xmon-legend">
              <span className="is-bar">วันนี้</span>
              <span className="is-ref">เมื่อวาน</span>
            </p>
          </header>
          <HourChart today={r.hoursToday} yesterday={r.hoursYesterday} hourNow={hourNow} fmt={baht} label="รายรับรายชั่วโมงของวันนี้เทียบเมื่อวาน" />
        </article>
        <article className="xmon-panel">
          <header>
            <h3>คนเข้าห้องรายชั่วโมง</h3>
            <p className="xmon-legend">
              <span className="is-bar">วันนี้</span>
              <span className="is-ref">เมื่อวาน</span>
            </p>
          </header>
          <HourChart today={v.hoursToday} yesterday={v.hoursYesterday} hourNow={hourNow} fmt={num} label="จำนวนครั้งที่คนเข้าห้องรายชั่วโมง" />
        </article>
      </section>

      <section className="xmon-grid3">
        <article className="xmon-panel">
          <header>
            <h3>ที่มาของเงิน</h3>
            <div className="xmon-seg" role="tablist" aria-label="ช่วงเวลา">
              <button type="button" role="tab" aria-selected={scope === "today"} className={scope === "today" ? "is-on" : ""} onClick={() => setScope("today")}>
                วันนี้
              </button>
              <button type="button" role="tab" aria-selected={scope === "all"} className={scope === "all" ? "is-on" : ""} onClick={() => setScope("all")}>
                ทั้งหมด
              </button>
            </div>
          </header>
          <p className="xmon-total">
            {baht(scope === "today" ? r.today.amount : r.all.amount)}
            <small>{num(scope === "today" ? r.today.count : r.all.count)} รายการ</small>
          </p>
          <ChannelSplit rows={scope === "today" ? r.channelsToday : r.channelsAll} />
        </article>
        <article className="xmon-panel">
          <header>
            <h3>จังหวัดที่มีคนอยู่ตอนนี้</h3>
          </header>
          <RoomBars rows={d.online.rooms} unit="คน" empty="ตอนนี้ยังไม่มีใครออนไลน์" />
        </article>
        <article className="xmon-panel">
          <header>
            <h3>จังหวัดยอดนิยมวันนี้</h3>
          </header>
          <RoomBars rows={v.topRooms} unit="ครั้ง" empty="วันนี้ยังไม่มีคนเข้าห้อง" />
        </article>
      </section>

      <section className="xmon-grid2">
        <article className="xmon-panel">
          <header>
            <h3>รายรับ 14 วัน</h3>
            <p className="xmon-hint">รวม {baht(r.days.reduce((a, x) => a + x.amount, 0))}</p>
          </header>
          <DayChart data={r.days.map((x) => ({ day: x.day, v: x.amount }))} fmt={baht} label="รายรับ" />
        </article>
        <article className="xmon-panel">
          <header>
            <h3>ผู้เข้าชม 14 วัน</h3>
            <p className="xmon-hint">คนไม่ซ้ำต่อวัน</p>
          </header>
          <DayChart data={v.days.map((x) => ({ day: x.day, v: x.visitors }))} fmt={num} label="ผู้เข้าชม" />
        </article>
      </section>

      <section className="xmon-panel xmon-feed-panel">
        <header>
          <h3>ความเคลื่อนไหวล่าสุด</h3>
          <p className="xmon-hint">รวมทั้งหมด {baht(r.all.amount)} · {num(r.all.count)} รายการ</p>
        </header>
        {d.orders.recent.length === 0 ? (
          <p className="xmon-empty">ยังไม่มีคำสั่งซื้อ</p>
        ) : (
          <ul className="xmon-feed">
            {d.orders.recent.map((o) => {
              const s = STATUS[o.status] ?? { label: o.status, tone: "off" };
              const ch = r.channelsAll.find((c) => c.id === o.channel);
              return (
                <li key={o.id}>
                  <time>{hhmm(o.at)}</time>
                  <span className={`xmon-chip is-${s.tone}`}>{s.label}</span>
                  <span className="xmon-feed-ch">
                    <i style={{ background: CH_COLOR[o.channel] }} aria-hidden />
                    {ch?.label ?? o.channel}
                  </span>
                  <span className="xmon-feed-who">
                    {o.name} <small>· {o.room}</small>
                  </span>
                  <b className="xmon-n">{baht(o.amount)}</b>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
