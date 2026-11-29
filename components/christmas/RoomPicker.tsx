"use client";

import { useEffect, useState } from "react";
import { ROOM_CAPACITY, ROOM_REGIONS, ROOMS, type RoomTheme } from "@/lib/christmas/rooms";
import { RoomSkyline } from "./RoomSkyline";
import { consumeJourney, markInternalNav, markJourney, type Journey } from "./skipIntro";
import { JourneyVeil } from "./JourneyVeil";
import "./christmas.css";

type RoomInfo = RoomTheme & { online: number; capacity: number; hung: number };
type Champion = { room: string; at: number };
type SortKey = "name" | "near" | "online";

// หน้าเลือกห้อง: แต่ละห้องมีฉากและจำนวนคนออนไลน์ของตัวเอง
// ห้องที่เต็มจะกดเข้าไม่ได้ และระบบจะแนะนำห้องที่ว่างที่สุด
export default function RoomPicker({ fullRoom }: { fullRoom: string | null }) {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [hungMap, setHungMap] = useState<Record<string, number>>({});
  const [goal, setGoal] = useState(999);
  const [champs, setChamps] = useState<Champion[]>([]);
  const [sort, setSort] = useState<SortKey>("near");
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [region, setRegion] = useState<string>("all");
  // การเดินทาง: มาถึงหน้าแผนที่ (เมฆแหวก) และออกเดินทางไปห้องที่เลือก (เมฆปิด)
  const [arrived, setArrived] = useState<Journey | null>(null);
  const [going, setGoing] = useState<{ id: string; name: string } | null>(null);
  const [fromRoom, setFromRoom] = useState<string | undefined>(undefined);
  useEffect(() => {
    const j = consumeJourney();
    setArrived(j);
    setFromRoom(j?.from);
  }, []);
  const go = (e: React.MouseEvent, r: RoomTheme, full: boolean) => {
    e.preventDefault();
    if (full || going) return;
    markInternalNav();
    markJourney({ from: fromRoom, to: r.name });
    setGoing({ id: r.id, name: r.name });
  };

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const res = await fetch("/api/christmas/rooms", { cache: "no-store" });
        const data = (await res.json()) as { rooms: RoomInfo[]; goal?: number; champions?: Champion[] };
        if (!stopped) {
          setCounts(Object.fromEntries(data.rooms.map((r) => [r.id, r.online])));
          setHungMap(Object.fromEntries(data.rooms.map((r) => [r.id, r.hung ?? 0])));
          if (data.goal) setGoal(data.goal);
          setChamps(data.champions ?? []);
          setError(false);
        }
      } catch {
        if (!stopped) setError(true);
      } finally {
        if (!stopped) timer = setTimeout(load, 15000);
      }
    }
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const online = (id: string) => counts?.[id] ?? 0;
  const popular = ROOMS.filter((r) => r.popular).sort((a, b) => (a.popular ?? 0) - (b.popular ?? 0));
  const quietest = counts ? popular.filter((r) => online(r.id) < ROOM_CAPACITY).sort((a, b) => online(a.id) - online(b.id))[0]?.id : undefined;
  const hung = (id: string) => Math.min(goal, hungMap[id] ?? 0);
  // อันดับการแข่ง: แชมป์ (ครบก่อน) อยู่บนสุดตามเวลาที่ครบ ที่เหลือเรียงตามจำนวนลูกบอล
  const champAt = new Map(champs.map((c) => [c.room, c.at]));
  const ranked = [...ROOMS].sort((a, b) => {
    const ca = champAt.get(a.id);
    const cb = champAt.get(b.id);
    if (ca !== undefined || cb !== undefined) return (ca ?? Infinity) - (cb ?? Infinity);
    return hung(b.id) - hung(a.id) || online(b.id) - online(a.id) || a.name.localeCompare(b.name, "th");
  });
  const rankOf = new Map(ranked.map((r, i) => [r.id, i + 1]));
  const totalHung = ROOMS.reduce((n, r) => n + hung(r.id), 0);
  const totalOnline = ROOMS.reduce((n, r) => n + online(r.id), 0);
  const podium = champs.slice(0, 3).map((c) => ({ c, r: ROOMS.find((x) => x.id === c.room) })).filter((x) => x.r);
  const leaders = ranked.filter((r) => !champAt.has(r.id)).slice(0, 5);
  const days = daysToXmas();
  const query = q.trim();
  const all = ROOMS.filter((r) => (region === "all" || r.region === region) && (!query || r.name.includes(query) || r.id.includes(query.toLowerCase()))).sort((a, b) =>
    sort === "near" ? (rankOf.get(a.id) ?? 0) - (rankOf.get(b.id) ?? 0) : sort === "online" ? online(b.id) - online(a.id) || a.name.localeCompare(b.name, "th") : a.name.localeCompare(b.name, "th"),
  );

  return (
    <main className="xmas-picker">
      {arrived && !going && <JourneyVeil mode="arrive" to="แผนที่คริสต์มาส" onDone={() => setArrived(null)} />}
      {going && <JourneyVeil mode="leave" from={fromRoom ?? "แผนที่คริสต์มาส"} to={going.name} onDone={() => window.location.assign(`/Christmas?room=${going.id}`)} />}
      <div className="xmas-picker-inner">
        <p className="xmas-kicker">ต้นคริสต์มาสร่วมกัน{days !== null ? ` · ${days > 0 ? `อีก ${days} วันถึงคริสต์มาส` : "สุขสันต์วันคริสต์มาส"}` : ""}</p>
        <h1>เลือกจังหวัดที่อยากไปแขวนคำอวยพร</h1>
        <p className="xmas-picker-lead">ทุกจังหวัดมีต้นคริสต์มาสของตัวเอง เลือกบ้านเกิดหรือเมืองที่คุณรัก แขวนลูกบอล ส่งการ์ด แล้วชวนเพื่อนมาช่วยกันดันต้นให้ครบ {goal.toLocaleString("th-TH")} ลูกก่อนจังหวัดอื่น</p>

        {/* กระดานแข่ง: จังหวัดไหนแขวนครบ 999 ก่อน */}
        <section className="xpk-race" aria-label="การแข่งขันแขวนให้ครบทั่วประเทศ">
          <header className="xpk-race-head">
            <div>
              <span className="xpk-kicker">การแข่งขันทั่วประเทศ</span>
              <h2>จังหวัดไหนแขวนครบ {goal.toLocaleString("th-TH")} ก่อน</h2>
              <p>ทุกลูกที่คุณแขวน ช่วยดันจังหวัดของคุณขึ้นอันดับ จังหวัดที่ครบก่อนได้ขึ้นแท่นแชมป์</p>
            </div>
            <div className="xpk-stats">
              <span>
                <b>{counts ? totalHung.toLocaleString("th-TH") : "—"}</b>
                <small>ลูกบอลทั่วประเทศ</small>
              </span>
              <span>
                <b>{counts ? totalOnline.toLocaleString("th-TH") : "—"}</b>
                <small>คนออนไลน์ตอนนี้</small>
              </span>
            </div>
          </header>
          <div className="xpk-race-body">
            <div className="xpk-podium" aria-label="แชมป์ที่แขวนครบแล้ว">
              {podium.length ? (
                podium.map(({ c, r }, i) => (
                  <a key={c.room} href={`/Christmas?room=${r!.id}`} onClick={(e) => go(e, r!, online(r!.id) >= ROOM_CAPACITY)} className={`xpk-champ is-${i + 1}`}>
                    <span className="xpk-medal" aria-hidden>
                      {i + 1}
                    </span>
                    <b>{r!.name}</b>
                    <small>ครบ {goal} ลูกเมื่อ {new Date(c.at).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
                  </a>
                ))
              ) : (
                <div className="xpk-champ-empty">
                  <span className="xpk-trophy" aria-hidden>
                    <svg viewBox="0 0 64 64" width="56" height="56">
                      <path d="M20 8h24v14a12 12 0 0 1-24 0zM20 12H10a8 8 0 0 0 10 12M44 12h10a8 8 0 0 1-10 12M32 34v10M22 54h20l-3-10H25z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
                    </svg>
                  </span>
                  <b>ยังไม่มีแชมป์</b>
                  <small>จังหวัดแรกที่แขวนครบ {goal} ลูกจะขึ้นแท่นที่นี่ จังหวัดของคุณอาจเป็นที่หนึ่ง</small>
                </div>
              )}
            </div>
            <ol className="xpk-top" aria-label="5 อันดับที่ใกล้ครบที่สุด">
              {leaders.map((r) => {
                const h = hung(r.id);
                const pct = Math.min(100, (h / goal) * 100);
                return (
                  <li key={r.id}>
                    <a href={`/Christmas?room=${r.id}`} onClick={(e) => go(e, r, online(r.id) >= ROOM_CAPACITY)} style={{ "--room-accent": r.accent } as React.CSSProperties}>
                      <span className="xpk-rank">{rankOf.get(r.id)}</span>
                      <span className="xpk-top-main">
                        <span className="xpk-top-name">
                          <b>{r.name}</b>
                          <small>{counts ? (h > 0 ? `อีก ${(goal - h).toLocaleString("th-TH")} ลูก` : "ยังไม่มีใครแขวน") : "กำลังโหลด…"}</small>
                        </span>
                        <span className="xpk-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={h}>
                          <i style={{ width: `${Math.max(pct, h > 0 ? 1.5 : 0)}%` }} />
                        </span>
                      </span>
                      <span className="xpk-top-num">
                        <b>{h.toLocaleString("th-TH")}</b>
                        <small>/{goal}</small>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {fullRoom && <p className="xmas-picker-note">ห้องนั้นเต็มแล้ว ลองเลือกห้องอื่นได้เลย</p>}
        {error && <p className="xmas-picker-note">โหลดจำนวนคนออนไลน์ไม่สำเร็จ ยังเข้าห้องได้ตามปกติ</p>}

        <h2 className="xmas-picker-h">ยอดนิยม</h2>
        <div className="xmas-room-grid">
          {popular.map((r) => {
            const n = online(r.id);
            const full = n >= ROOM_CAPACITY;
            return (
              <a
                key={r.id}
                href={full ? undefined : `/Christmas?room=${r.id}`}
                onClick={(e) => go(e, r, full)}
                aria-disabled={full}
                className={`xmas-room-card ${full ? "is-full" : ""}`}
                style={{ "--sky-top": r.skyTop, "--sky-bottom": r.skyBottom, "--room-accent": r.accent } as React.CSSProperties}
              >
                <div className="xmas-room-art" aria-hidden>
                  <span className="xmas-room-glow" />
                  <span className="xmas-room-rank">#{r.popular}</span>
                  <RoomSkyline kind={r.skyline} />
                </div>
                <div className="xmas-room-body">
                  <div className="xmas-room-head">
                    <b>{r.name}</b>
                    <span>{r.region}</span>
                  </div>
                  <p>{r.blurb}</p>
                  <div className="xpk-card-tree">
                    <span>
                      ต้น <b>{hung(r.id).toLocaleString("th-TH")}</b>/{goal} · อันดับ {rankOf.get(r.id)}
                    </span>
                    <span className="xpk-bar is-thin" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={hung(r.id)}>
                      <i style={{ width: `${Math.min(100, (hung(r.id) / goal) * 100)}%` }} />
                    </span>
                  </div>
                  <div className="xmas-room-foot">
                    <small>
                      <span className={`xpk-dot ${n > 0 ? "is-live" : ""}`} aria-hidden />
                      {counts ? `${n}/${ROOM_CAPACITY} คนในห้อง` : "กำลังโหลด…"}
                    </small>
                    {full ? <em>เต็มแล้ว</em> : r.id === quietest ? <em className="is-hot">ว่างที่สุด</em> : <span className="xmas-enter">เข้าห้อง →</span>}
                  </div>
                </div>
              </a>
            );
          })}
        </div>

        <h2 className="xmas-picker-h">ทุกจังหวัด · {ROOMS.length} จังหวัด</h2>
        <div className="xmas-prov-tools">
          <input className="xmas-prov-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาจังหวัด เช่น น่าน" aria-label="ค้นหาจังหวัด" />
          <div className="xmas-prov-regions" role="radiogroup" aria-label="ภูมิภาค">
            {["all", ...ROOM_REGIONS].map((g) => (
              <button key={g} type="button" role="radio" aria-checked={region === g} className={region === g ? "is-on" : ""} onClick={() => setRegion(g)}>
                {g === "all" ? "ทั้งหมด" : g}
              </button>
            ))}
          </div>
          <div className="xpk-sort" role="radiogroup" aria-label="เรียงตาม">
            {(
              [
                ["near", "ใกล้ครบ"],
                ["online", "คนเยอะ"],
                ["name", "ก–ฮ"],
              ] as [SortKey, string][]
            ).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={sort === k} className={sort === k ? "is-on" : ""} onClick={() => setSort(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="xmas-prov-grid">
          {all.map((r) => {
            const n = online(r.id);
            const full = n >= ROOM_CAPACITY;
            return (
              <a
                key={r.id}
                href={full ? undefined : `/Christmas?room=${r.id}`}
                onClick={(e) => go(e, r, full)}
                aria-disabled={full}
                className={`xmas-prov ${full ? "is-full" : ""}`}
                style={{ "--sky-top": r.skyTop, "--sky-bottom": r.skyBottom, "--room-accent": r.accent } as React.CSSProperties}
              >
                <span className="xmas-prov-art" aria-hidden>
                  <RoomSkyline kind={r.skyline} />
                </span>
                <span className="xmas-prov-body">
                  <b>
                    <em className="xpk-prov-rank">#{rankOf.get(r.id)}</em>
                    {r.name}
                    {champAt.has(r.id) && <em className="xpk-prov-champ">ครบแล้ว</em>}
                  </b>
                  <small>
                    {r.region}
                    <span className="xmas-prov-scene"> · {SCENE_LABEL[r.skyline]}</span>
                  </small>
                  <span className="xpk-bar is-thin" aria-hidden>
                    <i style={{ width: `${Math.min(100, (hung(r.id) / goal) * 100)}%` }} />
                  </span>
                </span>
                <span className="xpk-prov-side">
                  <b>{hung(r.id).toLocaleString("th-TH")}</b>
                  <span className={`xmas-prov-online ${n > 0 ? "is-live" : ""}`}>{full ? "เต็ม" : `${n} คน`}</span>
                </span>
              </a>
            );
          })}
          {all.length === 0 && <p className="xmas-picker-note">ไม่พบจังหวัดที่ค้นหา</p>}
        </div>
      </div>
    </main>
  );
}

// วันที่เหลือถึงคริสต์มาส (เวลาไทย) หลังวันคริสต์มาสแล้วไม่แสดง
function daysToXmas(): number | null {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Bangkok" }));
  const xmas = new Date(now.getFullYear(), 11, 25);
  const d = Math.ceil((xmas.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
  return d >= 0 ? d : null;
}

const SCENE_LABEL: Record<string, string> = { city: "ไฟเมือง", hills: "ดอยในหมอก", rice: "ทุ่งนา", sea: "ทะเล", ancient: "เมืองเก่า" };
