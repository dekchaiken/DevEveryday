"use client";

// หน้าหมู่บ้านปั้นหิมะ: เดินชมตุ๊กตาของทุกคน กดก่อนหน้า/ถัดไป หรือแตะตัวที่อยากดู กดถูกใจได้
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { VILLAGE_MAX } from "@/lib/christmas/villageWork";
import type { TourState, TownApi, TownEntry } from "./VillageTown";
import { getClientId } from "./clientId";
import "./village.css";

const VillageTown = dynamic(() => import("./VillageTown"), {
  ssr: false,
  loading: () => <div className="xs-stage xv-loading">กำลังเดินเข้าหมู่บ้าน…</div>,
});

export default function TownClient({ roomId, roomName, focusId, ride = false }: { roomId: string; roomName: string; focusId: string | null; ride?: boolean }) {
  const api = useRef<TownApi | null>(null);
  // รายชื่อชุดแรกส่งให้ฉากครั้งเดียว ถูกใจที่เปลี่ยนเก็บแยก ฉากจะได้ไม่สร้างใหม่ทุกครั้งที่กด
  const [entries, setEntries] = useState<TownEntry[] | null>(null);
  const [likes, setLikes] = useState<Record<string, number>>({});
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [mine, setMine] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [tour, setTour] = useState<TourState>({ on: false, paused: false });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`/api/christmas/village?room=${roomId}&clientId=${encodeURIComponent(getClientId())}`);
        const j = (await r.json()) as { items?: TownEntry[]; mine?: string | null; error?: string };
        if (!alive) return;
        if (!r.ok || !j.items) throw new Error(j.error ?? "");
        setEntries(j.items);
        setLikes(Object.fromEntries(j.items.map((e) => [e.id, e.likes])));
        setMine(j.mine ?? null);
      } catch {
        if (alive) setErr("โหลดหมู่บ้านไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง");
      }
    })();
    return () => {
      alive = false;
    };
  }, [roomId]);

  const start = entries ? Math.max(0, entries.findIndex((e) => e.id === (focusId ?? mine))) : 0;
  // มาจากปุ่ม "นั่งรถไฟชมเมือง" ในแผง Event: ขึ้นรถให้เองหลังกล้องบินลงจากมุมสูงเสร็จ
  const autoRide = useRef(ride);
  const onReady = useCallback((a: TownApi) => {
    api.current = a;
    if (autoRide.current) {
      autoRide.current = false;
      window.setTimeout(() => a.tour(true), 2900);
    }
  }, []);
  const onFocus = useCallback((i: number) => setFocus(i), []);
  const onTour = useCallback((t: TourState) => setTour(t), []);

  // ปุ่มลูกศรบนคีย์บอร์ดเดินไปตัวก่อนหน้า/ถัดไป
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!entries?.length) return;
      if (e.key === "ArrowRight") api.current?.go(focus + 1);
      else if (e.key === "ArrowLeft") api.current?.go(focus - 1);
      // ระหว่างนั่งรถ: เว้นวรรคหยุด/ไปต่อ Esc ลงจากรถ
      else if (e.key === " " && tour.on) {
        e.preventDefault();
        api.current?.tourPause();
      } else if (e.key === "Escape" && tour.on) api.current?.tour(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entries, focus, tour.on]);

  const cur = entries?.[focus];
  const like = async () => {
    if (!cur || liked[cur.id]) return;
    setLiked((m) => ({ ...m, [cur.id]: true }));
    try {
      const r = await fetch("/api/christmas/village/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, id: cur.id, clientId: getClientId() }),
      });
      const j = (await r.json().catch(() => ({}))) as { likes?: number; error?: string };
      if (typeof j.likes === "number") setLikes((m) => ({ ...m, [cur.id]: j.likes! }));
      if (!r.ok) {
        setMsg(j.error ?? "กดถูกใจไม่สำเร็จ");
        if (r.status !== 409) setLiked((m) => ({ ...m, [cur.id]: false }));
      }
    } catch {
      setLiked((m) => ({ ...m, [cur.id]: false }));
      setMsg("เชื่อมต่อไม่ได้ ลองใหม่อีกครั้ง");
    }
  };
  useEffect(() => {
    if (!msg) return;
    const id = window.setTimeout(() => setMsg(""), 2600);
    return () => window.clearTimeout(id);
  }, [msg]);

  const studio = `/Christmas/village/studio?room=${roomId}`;
  const n = entries?.length ?? 0;
  const mineIdx = entries && mine ? entries.findIndex((e) => e.id === mine) : -1;

  return (
    <main className="xv">
      <header className="xv-top">
        <Link className="xv-btn" href={`/Christmas?room=${roomId}`} aria-label="กลับลานคริสต์มาส">
          ← <span className="xv-back-label">ลานคริสต์มาส</span>
        </Link>
        <div className="xv-title">
          <b>หมู่บ้านปั้นหิมะ</b>
          <small>
            {roomName} · {n}/{VILLAGE_MAX} ตัว
          </small>
        </div>
        <div className="xv-actions">
          {mineIdx >= 0 && (
            <button type="button" className="xv-btn" onClick={() => api.current?.go(mineIdx)}>
              ของฉัน
            </button>
          )}
          <Link className="xv-btn is-main" href={studio}>
            {mine ? "แก้ตุ๊กตาของฉัน" : "ปั้นตุ๊กตาของฉัน"}
          </Link>
        </div>
      </header>

      <section className="xv-body">
        {entries && <VillageTown room={roomId} entries={entries} mine={mine} start={start} onFocus={onFocus} onReady={onReady} onTour={onTour} />}
        {!entries && !err && <div className="xs-stage xv-loading">กำลังเดินเข้าหมู่บ้าน…</div>}
        {err && <div className="xs-stage xv-loading">{err}</div>}

        {entries && n === 0 && (
          <div className="xt-empty">
            <b>หมู่บ้าน{roomName}ยังว่างอยู่</b>
            <p>ยังไม่มีใครตั้งตุ๊กตาหิมะเลย เป็นคนแรกของจังหวัดไหม</p>
            <Link className="xv-btn is-main" href={studio}>
              ปั้นตัวแรกของหมู่บ้าน
            </Link>
          </div>
        )}

        {msg && (
          <p className="xv-hint" role="status">
            {msg}
          </p>
        )}

        {cur && (
          <div className="xt-dock">
            {tour.on ? (
              <div className="xt-tourbar" role="status">
                <span className="xt-tour-title">
                  <TrainIcon /> รถไฟชมเมือง · จุดแวะ {focus + 1}/{n}
                </span>
                <button type="button" className="xv-btn" onClick={() => api.current?.tourPause()}>
                  {tour.paused ? "ไปต่อ" : "หยุดชั่วคราว"}
                </button>
                <button type="button" className="xv-btn" onClick={() => api.current?.tour(false)}>
                  ลงจากรถ
                </button>
              </div>
            ) : (
              <button type="button" className="xt-ride" onClick={() => api.current?.tour(true)}>
                <TrainIcon /> นั่งรถไฟชมเมือง
                <small>จอดให้ดูทีละตัว วนรอบหมู่บ้าน</small>
              </button>
            )}
          <div className="xt-card" aria-live="polite">
            <button type="button" className="xt-nav" onClick={() => api.current?.go(focus - 1)} aria-label="ตัวก่อนหน้า" disabled={n < 2}>
              ‹
            </button>
            <img className="xt-thumb" src={`/api/christmas/village/thumb?room=${roomId}&id=${cur.id}&v=${cur.v}`} alt="" width={64} height={64} />
            <div className="xt-info">
              <b>
                {cur.name}
                {cur.id === mine && <span className="xt-mine">ของคุณ</span>}
              </b>
              <small>
                ตัวที่ {focus + 1} จาก {n}
              </small>
            </div>
            <button
              type="button"
              className={liked[cur.id] ? "xt-like is-on" : "xt-like"}
              onClick={like}
              disabled={cur.id === mine}
              aria-label={`ถูกใจ ตอนนี้ ${likes[cur.id] ?? 0}`}
              title={cur.id === mine ? "ถูกใจตุ๊กตาของตัวเองไม่ได้" : "ถูกใจ"}
            >
              ♥ {likes[cur.id] ?? 0}
            </button>
            <button type="button" className="xt-nav" onClick={() => api.current?.go(focus + 1)} aria-label="ตัวถัดไป" disabled={n < 2}>
              ›
            </button>
          </div>
          </div>
        )}
      </section>
    </main>
  );
}

// รูปรถไฟไอน้ำเล็ก ๆ ใช้ในปุ่มและแถบรถไฟ
function TrainIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className="xt-ico">
      <path
        fill="currentColor"
        d="M4 6h7v5h2V8h3v3h2.5a1.5 1.5 0 0 1 1.5 1.5V16h-1.1a2.5 2.5 0 0 1-4.8 0h-3.2a2.5 2.5 0 0 1-4.8 0H4V6Zm2 2v3h3V8H6Zm1.5 7.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm8 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM15 4h2v3h-2V4Z"
      />
    </svg>
  );
}
