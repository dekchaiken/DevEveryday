"use client";

// หน้าหมู่บ้านปั้นหิมะ: ถนนยาวเลื่อนข้างดูตุ๊กตาของทุกคน กดถูกใจ ดูใกล้ ๆ นั่งรถไฟ และดูอันดับยอดถูกใจ
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { TourState, TownApi, TownEntry } from "./VillageTown";
import type { ViewTarget } from "./SculptViewer";
import { getClientId } from "./clientId";
import { Icon } from "./Icon";
import { useJourneyArrive, useJourneyGo } from "./useJourney";
import { ContestBox, ContestStrip, useContest } from "./ContestBox";
import { Pager, swipeHandlers } from "./Pager";
import { usePaged } from "./usePaged";
import "./village.css";
import { Coach, VILLAGE_STEPS, useCoach } from "./Coach";

const VillageTown = dynamic(() => import("./VillageTown"), {
  ssr: false,
  loading: () => <div className="xs-stage xv-loading">กำลังเดินเข้าหมู่บ้าน…</div>,
});
const SculptViewer = dynamic(() => import("./SculptViewer"), { ssr: false });

type Page = { total: number; offset: number; items: TownEntry[]; mine: string | null; mineIndex: number; focusIndex: number };
type RankRow = TownEntry & { room: string; roomName: string; rank: number };

export default function TownClient({
  roomId,
  roomName,
  focusId,
  ride = false,
  rank = false,
}: {
  roomId: string;
  roomName: string;
  focusId: string | null;
  ride?: boolean;
  rank?: boolean;
}) {
  const api = useRef<TownApi | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [cur, setCur] = useState<{ i: number; e: TownEntry | null }>({ i: 0, e: null });
  const [likes, setLikes] = useState<Record<string, number>>({});
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [tour, setTour] = useState<TourState>({ on: false, paused: false });
  const journey = useJourneyGo();
  const arriveVeil = useJourneyArrive(`หมู่บ้าน${roomName}`);
  const [view, setView] = useState<ViewTarget | null>(null);
  const coach = useCoach("xmas:coach:village");
  const [rankOpen, setRankOpen] = useState(rank);
  const contest = useContest();
  // ประกาศผลแล้ว: เปิดแผงอันดับมาเห็นผู้ชนะก่อน กดสลับไปดูรายการทั้งหมดได้
  const [winnersOpen, setWinnersOpen] = useState(true);
  const [rankScope, setRankScope] = useState<"room" | "all">("room");
  const [rankRows, setRankRows] = useState<RankRow[] | null>(null);
  // อันดับแบ่งหน้าให้พอดีกล่อง (ไม่ต้องเลื่อน) แถวละ 60px
  const rankPage = usePaged(rankRows ?? [], { minW: 200, rowH: 60, gap: 0, fixedCols: 1, resetKey: rankScope });

  // ช่วงแรกที่ดึงมา: รอบตัวที่ระบุ (มาจากอันดับ) หรือรอบตัวของเรา ไม่งั้นหัวถนน
  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams({ room: roomId, limit: "100", clientId: getClientId() });
    if (focusId) q.set("around", focusId);
    else q.set("start", "mine");
    fetch(`/api/christmas/village?${q}`)
      .then((r) => r.json())
      .then((j: Page & { error?: string }) => {
        if (!alive) return;
        if (!Array.isArray(j.items)) throw new Error(j.error ?? "");
        setPage(j);
      })
      .catch(() => alive && setErr("โหลดหมู่บ้านไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง"));
    return () => {
      alive = false;
    };
  }, [roomId, focusId]);

  const start = page ? (page.focusIndex >= 0 ? page.focusIndex : page.mineIndex >= 0 ? page.mineIndex : 0) : 0;
  const initial = useMemo(() => (page ? { offset: page.offset, items: page.items } : { offset: 0, items: [] }), [page]);
  const autoRide = useRef(ride);
  const onReady = useCallback((a: TownApi) => {
    api.current = a;
    if (autoRide.current) {
      autoRide.current = false;
      window.setTimeout(() => a.tour(true), 1500);
    }
  }, []);
  const onFocus = useCallback((i: number, e: TownEntry | null) => setCur({ i, e }), []);
  const onTour = useCallback((t: TourState) => setTour(t), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (view || rankOpen) return;
      if (e.key === "ArrowRight") api.current?.step(1);
      else if (e.key === "ArrowLeft") api.current?.step(-1);
      else if (e.key === " " && tour.on) {
        e.preventDefault();
        api.current?.tourPause();
      } else if (e.key === "Escape" && tour.on) api.current?.tour(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cur.i, tour.on, view, rankOpen]);

  const likeOf = (e: { id: string; likes: number }) => likes[e.id] ?? e.likes;
  const like = async (room: string, id: string) => {
    if (liked[id]) return;
    setLiked((m) => ({ ...m, [id]: true }));
    try {
      const r = await fetch("/api/christmas/village/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room, id, clientId: getClientId() }),
      });
      const j = (await r.json().catch(() => ({}))) as { likes?: number; error?: string };
      if (typeof j.likes === "number") {
        const n = j.likes;
        setLikes((m) => ({ ...m, [id]: n }));
        setView((v) => (v && v.id === id ? { ...v, likes: n } : v));
        setRankRows((rows) => rows?.map((x) => (x.id === id ? { ...x, likes: n } : x)) ?? rows);
      }
      if (!r.ok) {
        setMsg(j.error ?? "กดถูกใจไม่สำเร็จ");
        if (r.status !== 409) setLiked((m) => ({ ...m, [id]: false }));
      }
    } catch {
      setLiked((m) => ({ ...m, [id]: false }));
      setMsg("เชื่อมต่อไม่ได้ ลองใหม่อีกครั้ง");
    }
  };
  useEffect(() => {
    if (!msg) return;
    const id = window.setTimeout(() => setMsg(""), 2600);
    return () => window.clearTimeout(id);
  }, [msg]);

  // อันดับ: โหลดใหม่ทุกครั้งที่เปิดหรือสลับขอบเขต
  useEffect(() => {
    if (!rankOpen) return;
    let alive = true;
    setRankRows(null);
    fetch(`/api/christmas/village/rank?room=${rankScope === "all" ? "all" : roomId}&limit=50`)
      .then((r) => r.json())
      .then((j: { items?: RankRow[] }) => alive && setRankRows(j.items ?? []))
      .catch(() => alive && setRankRows([]));
    return () => {
      alive = false;
    };
  }, [rankOpen, rankScope, roomId]);

  const showInVillage = async (t: ViewTarget) => {
    setView(null);
    setRankOpen(false);
    if (t.room !== roomId) {
      window.location.href = `/Christmas/village?room=${t.room}&focus=${t.id}`;
      return;
    }
    try {
      const j = (await (await fetch(`/api/christmas/village?room=${roomId}&around=${t.id}&limit=1`)).json()) as Page;
      if (j.focusIndex >= 0) api.current?.go(j.focusIndex);
    } catch {
      setMsg("หาตุ๊กตาตัวนี้ไม่เจอ");
    }
  };

  const studio = `/Christmas/village/studio?room=${roomId}`;
  const n = page?.total ?? 0;
  const mine = page?.mine ?? null;
  const e = cur.e;

  return (
    <main className="xv">
      <header className="xv-top">
        <Link
          className="xv-btn"
          href={`/Christmas?room=${roomId}`}
          aria-label="กลับลานคริสต์มาส"
          onClick={(ev) => {
            ev.preventDefault();
            journey.go(`/Christmas?room=${roomId}`, `หมู่บ้าน${roomName}`, `ลานคริสต์มาส${roomName}`);
          }}
        >
          <Icon name="back" size={16} /> <span className="xv-back-label">ลานคริสต์มาส</span>
        </Link>
        <div className="xv-title">
          <b>หมู่บ้านปั้นหิมะ</b>
          <small>
            {roomName} · {n.toLocaleString("th-TH")} ตัว
          </small>
        </div>
        <div className="xv-actions">
          <button type="button" className="xv-btn xv-help" onClick={coach.show} aria-label="วิธีเล่น">
            <Icon name="help" size={17} />
            <span className="xv-lbl">วิธีเล่น</span>
          </button>
          <button type="button" className="xv-btn xt-rankbtn" onClick={() => setRankOpen(true)} aria-label="อันดับ">
            <Icon name="trophy" size={17} />
            <span className="xv-lbl">อันดับ</span>
          </button>
          {page && page.mineIndex >= 0 && (
            <button type="button" className="xv-btn" onClick={() => api.current?.go(page.mineIndex)}>
              ของฉัน
            </button>
          )}
          <Link
            className="xv-btn is-main"
            href={studio}
            onClick={(ev) => {
              ev.preventDefault();
              journey.go(studio, `หมู่บ้าน${roomName}`, "ลานปั้นหิมะ");
            }}
          >
            {mine ? "แก้ตุ๊กตา" : "ปั้นของฉัน"}
          </Link>
        </div>
      </header>

      <section className="xv-body">
        {page && <VillageTown room={roomId} total={page.total} initial={initial} mine={mine} start={start} onFocus={onFocus} onReady={onReady} onTour={onTour} />}
        {!page && !err && <div className="xs-stage xv-loading">กำลังเดินเข้าหมู่บ้าน…</div>}
        {err && <div className="xs-stage xv-loading">{err}</div>}

        {page && n === 0 && (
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
        {page && n > 0 && !tour.on && <p className="xt-swipe">ลากซ้ายขวาเพื่อเดินดู · แตะตัวที่อยากดู</p>}
        {page && tour.on && <p className="xt-swipe">ลากบนจอเพื่อหันมองรอบตัว ได้ทุกทิศ</p>}

        {page && n > 0 && (
          <div className="xt-dock">
            {tour.on ? (
              <div className="xt-tourbar" role="status">
                <span className="xt-tour-title">
                  <TrainIcon /> รถไฟชมเมือง · จุดแวะ {(cur.i + 1).toLocaleString("th-TH")}/{n.toLocaleString("th-TH")}
                </span>
                <button type="button" className="xv-btn" onClick={() => api.current?.tourPause()}>
                  {tour.paused ? "ไปต่อ" : "หยุด"}
                </button>
                <button type="button" className="xv-btn" onClick={() => api.current?.tour(false)}>
                  ลงจากรถ
                </button>
              </div>
            ) : (
              <button type="button" className="xt-ride" onClick={() => api.current?.tour(true)}>
                <TrainIcon /> นั่งรถไฟชมเมือง
                <small>จอดให้ดูทีละตัว เพลิน ๆ</small>
              </button>
            )}
            <div className="xt-card" aria-live="polite">
              <button type="button" className="xt-nav" onClick={() => api.current?.step(-1)} aria-label="ตัวก่อนหน้า" disabled={cur.i <= 0 && !tour.on}>
                ‹
              </button>
              {e ? (
                <button
                  type="button"
                  className="xt-thumbbtn"
                  onClick={() => setView({ room: roomId, id: e.id, v: e.v, name: e.name, likes: likeOf(e), ig: e.ig })}
                  aria-label={`ดู ${e.name} ใกล้ ๆ`}
                >
                  <img className="xt-thumb" src={`/api/christmas/village/thumb?room=${roomId}&id=${e.id}&v=${e.v}`} alt="" width={64} height={64} />
                  <span className="xt-zoom" aria-hidden>
                    ⤢
                  </span>
                </button>
              ) : (
                <span className="xt-thumb" aria-hidden />
              )}
              <div className="xt-info">
                <b>
                  {e?.name ?? "…"}
                  {e && e.id === mine && <span className="xt-mine">ของคุณ</span>}
                </b>
                <small>
                  ตัวที่ {(cur.i + 1).toLocaleString("th-TH")} จาก {n.toLocaleString("th-TH")}
                  {e?.ig && (
                    <>
                      {" · "}
                      <a href={`https://instagram.com/${e.ig}`} target="_blank" rel="noopener noreferrer">
                        @{e.ig}
                      </a>
                    </>
                  )}
                </small>
              </div>
              <button
                type="button"
                className={e && liked[e.id] ? "xt-like is-on" : "xt-like"}
                onClick={() => e && like(roomId, e.id)}
                disabled={!e || e.id === mine}
                aria-label={`ถูกใจ ตอนนี้ ${e ? likeOf(e) : 0}`}
                title={e && e.id === mine ? "ถูกใจตุ๊กตาของตัวเองไม่ได้" : "ถูกใจ"}
              >
                <Icon name="heart" size={15} /> {e ? likeOf(e) : 0}
              </button>
              <button type="button" className="xt-nav" onClick={() => api.current?.step(1)} aria-label="ตัวถัดไป" disabled={cur.i >= n - 1 && !tour.on}>
                ›
              </button>
            </div>
          </div>
        )}

        {rankOpen && (
          <div className="xr-back" role="presentation" onClick={() => setRankOpen(false)}>
            <section className="xr-panel" role="dialog" aria-modal="true" aria-label="อันดับตุ๊กตาหิมะ" onClick={(ev) => ev.stopPropagation()}>
              <header className="xr-head">
                <div>
                  <span className="xr-kicker">EVENT · ประกวดตุ๊กตาหิมะ</span>
                  <h2>อันดับยอดถูกใจ</h2>
                </div>
                <button type="button" className="xw-close is-dark" onClick={() => setRankOpen(false)} aria-label="ปิด">
                  ×
                </button>
              </header>
              <nav className="xr-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={rankScope === "room"} className={rankScope === "room" ? "is-on" : ""} onClick={() => setRankScope("room")}>
                  {roomName}
                </button>
                <button type="button" role="tab" aria-selected={rankScope === "all"} className={rankScope === "all" ? "is-on" : ""} onClick={() => setRankScope("all")}>
                  ทั้งประเทศ
                </button>
              </nav>
              {contest && contest.phase !== "off" && <ContestStrip c={contest} showing={winnersOpen} onToggle={() => setWinnersOpen((v) => !v)} />}
              {winnersOpen && contest?.phase === "announced" ? (
                <div className="xr-winners">
                  <ContestBox
                    c={contest}
                    compact
                    onWinner={(w) => setView({ room: w.room, roomName: w.roomName, id: w.id, v: w.v, name: w.name, likes: w.likes, ig: w.ig, rank: w.rank })}
                  />
                </div>
              ) : (
                <div className="xr-listwrap" ref={rankPage.ref} {...swipeHandlers(rankPage.prev, rankPage.next)}>
                  <ol className="xr-list">
                    {rankRows === null && <li className="xr-note">กำลังจัดอันดับ…</li>}
                    {rankRows?.length === 0 && <li className="xr-note">ยังไม่มีตุ๊กตาในอันดับ เป็นคนแรกเลย!</li>}
                    {rankPage.slice.map((x) => (
                      <li key={`${x.room}|${x.id}`}>
                        <button
                          type="button"
                          className="xr-row"
                          onClick={() => setView({ room: x.room, roomName: x.roomName, id: x.id, v: x.v, name: x.name, likes: likeOf(x), ig: x.ig, rank: x.rank })}
                        >
                          <span className={`xr-no r${Math.min(x.rank, 4)}`}>{x.rank}</span>
                          <img src={`/api/christmas/village/thumb?room=${x.room}&id=${x.id}&v=${x.v}`} alt="" width={48} height={48} loading="lazy" />
                          <span className="xr-name">
                            <b>{x.name}</b>
                            <small>
                              {x.roomName}
                              {x.ig ? ` · @${x.ig}` : ""}
                            </small>
                          </span>
                          <span className="xr-likes">
                            <Icon name="heart" size={14} /> {likeOf(x).toLocaleString("th-TH")}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <div className="xr-pagerow">
                <Pager page={rankPage.page} pages={rankPage.pages} prev={rankPage.prev} next={rankPage.next} label="หน้าอันดับ" />
              </div>
              <p className="xr-foot">
                {contest && contest.phase !== "open" && contest.phase !== "off" ? "ปิดโหวตแล้ว อันดับนี้คือผลสุดท้าย · " : "ตัดสินจากยอดถูกใจทั้งประเทศ · "}
                กดที่ตุ๊กตาเพื่อหมุนดูใกล้ ๆ · หนึ่งเครื่องถูกใจได้ตัวละครั้ง
              </p>
            </section>
          </div>
        )}

        {view && (
          <SculptViewer
            target={{ ...view, likes: likes[view.id] ?? view.likes }}
            liked={!!liked[view.id]}
            isMine={view.id === mine && view.room === roomId}
            onLike={() => like(view.room, view.id)}
            onClose={() => setView(null)}
            onShowInVillage={() => showInVillage(view)}
          />
        )}
      </section>
      {coach.open && <Coach title="วิธีเที่ยวหมู่บ้าน" steps={VILLAGE_STEPS} onClose={coach.close} />}
      {journey.veil}
      {arriveVeil}
    </main>
  );
}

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
