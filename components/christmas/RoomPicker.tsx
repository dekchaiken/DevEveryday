"use client";

import { useEffect, useState } from "react";
import { ROOM_CAPACITY, ROOM_REGIONS, ROOMS, type RoomTheme } from "@/lib/christmas/rooms";
import { treesOf } from "@/lib/christmas/types";
import { RoomSkyline } from "./RoomSkyline";
import { consumeJourney, markInternalNav, markJourney, type Journey } from "./skipIntro";
import { JourneyVeil } from "./JourneyVeil";
import "./christmas.css";
import "./picker.css";

type RoomInfo = RoomTheme & { online: number; capacity: number; hung: number };
type Champion = { room: string; at: number };
type SortKey = "name" | "near" | "online";

// หน้าเลือกห้อง: ท้องฟ้ากลางคืน หิมะตก และสายไฟประดับ
// แต่ละห้องมีฉากและจำนวนคนออนไลน์ของตัวเอง ห้องที่เต็มกดเข้าไม่ได้ และระบบแนะนำห้องที่ว่างที่สุด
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
  // ยอดรวมทุกต้นของจังหวัดนั้น แยกเป็น "เต็มไปกี่ต้น" กับ "ต้นที่กำลังแขวนมีกี่ลูก"
  const grandOf = (id: string) => hungMap[id] ?? 0;
  const hung = (id: string) => treesOf(grandOf(id)).hung;
  const treesDone = (id: string) => treesOf(grandOf(id)).rounds;
  // อันดับการแข่ง: แชมป์ (ครบก่อน) อยู่บนสุดตามเวลาที่ครบ ที่เหลือเรียงตามยอดรวม
  const champAt = new Map(champs.map((c) => [c.room, c.at]));
  const ranked = [...ROOMS].sort((a, b) => {
    const ca = champAt.get(a.id);
    const cb = champAt.get(b.id);
    if (ca !== undefined || cb !== undefined) return (ca ?? Infinity) - (cb ?? Infinity);
    return grandOf(b.id) - grandOf(a.id) || online(b.id) - online(a.id) || a.name.localeCompare(b.name, "th");
  });
  const rankOf = new Map(ranked.map((r, i) => [r.id, i + 1]));
  const totalHung = ROOMS.reduce((n, r) => n + grandOf(r.id), 0);
  const totalOnline = ROOMS.reduce((n, r) => n + online(r.id), 0);
  const podium = champs
    .slice(0, 3)
    .map((c) => ({ c, r: ROOMS.find((x) => x.id === c.room) }))
    .filter((x) => x.r);
  const leaders = ranked.filter((r) => !champAt.has(r.id)).slice(0, 5);
  const days = daysToXmas();
  const query = q.trim();
  const all = ROOMS.filter((r) => (region === "all" || r.region === region) && (!query || r.name.includes(query) || r.id.includes(query.toLowerCase()))).sort((a, b) =>
    sort === "near" ? (rankOf.get(a.id) ?? 0) - (rankOf.get(b.id) ?? 0) : sort === "online" ? online(b.id) - online(a.id) || a.name.localeCompare(b.name, "th") : a.name.localeCompare(b.name, "th"),
  );

  return (
    <main className="xpick">
      {arrived && !going && <JourneyVeil mode="arrive" to="แผนที่คริสต์มาส" onDone={() => setArrived(null)} />}
      {going && <JourneyVeil mode="leave" from={fromRoom ?? "แผนที่คริสต์มาส"} to={going.name} onDone={() => window.location.assign(`/Christmas?room=${going.id}`)} />}

      {/* ฉากหลัง: ดาว แสงเหนือ และหิมะตกสามชั้น */}
      <div className="xpick-bg" aria-hidden>
        <span className="xpick-aurora" />
        <span className="xpick-stars" />
        <span className="xpick-snow">
          <i />
          <i />
          <i />
        </span>
      </div>
      <Garland />

      <div className="xpick-inner">
        <header className="xp-hero">
          <span className="xp-chip">
            <SnowflakeIcon />
            ต้นคริสต์มาสร่วมกัน{days !== null ? ` · ${days > 0 ? `อีก ${days} วันถึงคริสต์มาส` : "สุขสันต์วันคริสต์มาส"}` : ""}
          </span>
          <h1>เลือกจังหวัดที่อยากไปแขวนคำอวยพร</h1>
          <p className="xp-lead">
            ทุกจังหวัดมีต้นคริสต์มาสของตัวเอง เลือกบ้านเกิดหรือเมืองที่คุณรัก แขวนลูกบอล ส่งการ์ด แล้วชวนเพื่อนมาช่วยกันดันต้นให้ครบ {goal.toLocaleString("th-TH")} ลูกก่อนจังหวัดอื่น
          </p>
          <div className="xp-baubles" aria-hidden>
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </header>

        {/* กระดานแข่ง: จังหวัดไหนแขวนครบก่อน */}
        <section className="xp-panel xp-race" aria-label="การแข่งขันแขวนให้ครบทั่วประเทศ">
          <div className="xp-race-head">
            <div>
              <span className="xp-kicker">การแข่งขันทั่วประเทศ</span>
              <h2>จังหวัดไหนแขวนครบ {goal.toLocaleString("th-TH")} ก่อน</h2>
              <p>ทุกลูกที่คุณแขวนช่วยดันจังหวัดของคุณขึ้นอันดับ จังหวัดที่ครบก่อนได้ขึ้นแท่นแชมป์</p>
            </div>
            <div className="xp-stats">
              <span>
                <b>{counts ? totalHung.toLocaleString("th-TH") : "—"}</b>
                <small>ลูกบอลทั่วประเทศ</small>
              </span>
              <span>
                <b>{counts ? totalOnline.toLocaleString("th-TH") : "—"}</b>
                <small>คนออนไลน์ตอนนี้</small>
              </span>
            </div>
          </div>

          <div className="xp-race-body">
            <div className="xp-podium" aria-label="แชมป์ที่แขวนครบแล้ว">
              {podium.length ? (
                podium.map(({ c, r }, i) => (
                  <a key={c.room} href={`/Christmas?room=${r!.id}`} onClick={(e) => go(e, r!, online(r!.id) >= ROOM_CAPACITY)} className={`xp-champ is-${i + 1}`}>
                    <span className="xp-medal" aria-hidden>
                      {i + 1}
                    </span>
                    <b>{r!.name}</b>
                    <small>
                      ครบ {goal} ลูกเมื่อ {new Date(c.at).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </small>
                  </a>
                ))
              ) : (
                <div className="xp-champ-empty">
                  <span className="xp-trophy" aria-hidden>
                    <TrophyIcon />
                  </span>
                  <b>ยังไม่มีแชมป์</b>
                  <small>จังหวัดแรกที่แขวนครบ {goal} ลูกจะขึ้นแท่นที่นี่ จังหวัดของคุณอาจเป็นที่หนึ่ง</small>
                </div>
              )}
            </div>

            <ol className="xp-top" aria-label="5 อันดับที่ใกล้ครบที่สุด">
              {leaders.map((r) => {
                const h = hung(r.id);
                const pct = Math.min(100, (h / goal) * 100);
                return (
                  <li key={r.id}>
                    <a href={`/Christmas?room=${r.id}`} onClick={(e) => go(e, r, online(r.id) >= ROOM_CAPACITY)} style={{ "--room-accent": r.accent } as React.CSSProperties}>
                      <span className="xp-rank">{rankOf.get(r.id)}</span>
                      <span className="xp-top-main">
                        <span className="xp-top-name">
                          <b>{r.name}</b>
                          <small>{counts ? (h > 0 ? `อีก ${(goal - h).toLocaleString("th-TH")} ลูก` : "ยังไม่มีใครแขวน") : "กำลังโหลด…"}</small>
                        </span>
                        <span className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={h}>
                          <i style={{ width: `${Math.max(pct, h > 0 ? 1.5 : 0)}%` }} />
                        </span>
                      </span>
                      <span className="xp-top-num">
                        <b>{h.toLocaleString("th-TH")}</b>
                  {treesDone(r.id) > 0 && <i className="xp-trees">{treesDone(r.id)} ต้น</i>}
                        {treesDone(r.id) > 0 && <i className="xp-trees">{treesDone(r.id)} ต้น</i>}
                        <small>/{goal}</small>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {fullRoom && <p className="xp-note">ห้องนั้นเต็มแล้ว ลองเลือกห้องอื่นได้เลย</p>}
        {error && <p className="xp-note">โหลดจำนวนคนออนไลน์ไม่สำเร็จ ยังเข้าห้องได้ตามปกติ</p>}

        <h2 className="xp-h">
          ยอดนิยม <em>จังหวัดที่คนไปกันเยอะ</em>
        </h2>
        <div className="xp-pop">
          {popular.map((r, i) => {
            const n = online(r.id);
            const full = n >= ROOM_CAPACITY;
            const h = hung(r.id);
            return (
              <a
                key={r.id}
                href={full ? undefined : `/Christmas?room=${r.id}`}
                onClick={(e) => go(e, r, full)}
                aria-disabled={full}
                className={`xp-card ${full ? "is-full" : ""}`}
                style={{ "--sky-top": r.skyTop, "--sky-bottom": r.skyBottom, "--room-accent": r.accent, animationDelay: `${i * 55}ms` } as React.CSSProperties}
              >
                <div className="xp-art" aria-hidden>
                  <span className="xp-moon" />
                  <RoomSkyline kind={r.skyline} />
                  <span className="xp-snowcap" />
                  <span className="xp-ribbon">#{r.popular}</span>
                </div>
                <div className="xp-body">
                  <div className="xp-name">
                    <b>{r.name}</b>
                    <span>{r.region}</span>
                  </div>
                  <p className="xp-blurb">{r.blurb}</p>
                  <div className="xp-meter">
                    <div className="xp-meter-top">
                      <span>
                        {treesDone(r.id) > 0 ? `ต้นที่ ${treesDone(r.id) + 1}` : "ต้นนี้"} <b>{h.toLocaleString("th-TH")}</b>/{goal}
                        {treesDone(r.id) > 0 && <i className="xp-trees">เต็มแล้ว {treesDone(r.id)} ต้น</i>}
                      </span>
                      <span>อันดับ {rankOf.get(r.id)}</span>
                    </div>
                    <span className="xp-bar is-thin" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={h}>
                      <i style={{ width: `${Math.min(100, (h / goal) * 100)}%` }} />
                    </span>
                  </div>
                  <div className="xp-foot">
                    <small>
                      <span className={`xp-dot ${n > 0 ? "is-live" : ""}`} aria-hidden />
                      {counts ? `${n}/${ROOM_CAPACITY} คนในห้อง` : "กำลังโหลด…"}
                    </small>
                    {full ? (
                      <em className="xp-tag is-full">เต็มแล้ว</em>
                    ) : r.id === quietest ? (
                      <em className="xp-tag is-hot">ว่างที่สุด</em>
                    ) : (
                      <span className="xp-enter">
                        เข้าห้อง <ArrowIcon />
                      </span>
                    )}
                  </div>
                </div>
              </a>
            );
          })}
        </div>

        <h2 className="xp-h">
          ทุกจังหวัด <em>{ROOMS.length} จังหวัด</em>
        </h2>
        <div className="xp-tools">
          <label className="xp-search">
            <SearchIcon />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาจังหวัด เช่น น่าน" aria-label="ค้นหาจังหวัด" />
          </label>
          <div className="xp-chips" role="radiogroup" aria-label="ภูมิภาค">
            {["all", ...ROOM_REGIONS].map((g) => (
              <button key={g} type="button" role="radio" aria-checked={region === g} className={region === g ? "is-on" : ""} onClick={() => setRegion(g)}>
                {g === "all" ? "ทั้งหมด" : g}
              </button>
            ))}
          </div>
          <div className="xp-tools-row">
            <span className="xp-sortlabel">เรียงตาม</span>
            <div className="xp-chips" role="radiogroup" aria-label="เรียงตาม">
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
        </div>

        <div className="xp-grid">
          {all.map((r) => {
            const n = online(r.id);
            const full = n >= ROOM_CAPACITY;
            const h = hung(r.id);
            return (
              <a
                key={r.id}
                href={full ? undefined : `/Christmas?room=${r.id}`}
                onClick={(e) => go(e, r, full)}
                aria-disabled={full}
                className={`xp-row ${full ? "is-full" : ""}`}
                style={{ "--sky-top": r.skyTop, "--sky-bottom": r.skyBottom, "--room-accent": r.accent } as React.CSSProperties}
              >
                <span className="xp-row-art" aria-hidden>
                  <RoomSkyline kind={r.skyline} />
                </span>
                <span className="xp-row-main">
                  <span className="xp-row-name">
                    <em className="xp-hash">#{rankOf.get(r.id)}</em>
                    <b>{r.name}</b>
                    {champAt.has(r.id) && <em className="xp-crown">ครบแล้ว</em>}
                  </span>
                  <span className="xp-row-sub">
                    {r.region} · {SCENE_LABEL[r.skyline]}
                  </span>
                  <span className="xp-bar is-thin" aria-hidden>
                    <i style={{ width: `${Math.min(100, (h / goal) * 100)}%` }} />
                  </span>
                </span>
                <span className="xp-row-side">
                  <b>{h.toLocaleString("th-TH")}</b>
                  {treesDone(r.id) > 0 && <i className="xp-trees">{treesDone(r.id)} ต้น</i>}
                  <span className={n > 0 ? "is-live" : ""}>{full ? "เต็ม" : `${n} คน`}</span>
                </span>
              </a>
            );
          })}
          {all.length === 0 && <p className="xp-empty">ไม่พบจังหวัดที่ค้นหา</p>}
        </div>
      </div>
    </main>
  );
}

// สายไฟประดับพาดด้านบนของหน้า หลอดไฟห้อยอยู่บนเส้นสายไฟจริงและกะพริบไล่กัน
const GARLAND_BULBS = 26;
const GARLAND_COLORS = ["#e2566c", "#e8d19a", "#6ec8a8", "#7fb3e8", "#f0a35e"];
// ความสูงของสายไฟที่ตำแหน่ง t (0–1) ปัดเศษให้เซิร์ฟเวอร์กับเบราว์เซอร์ได้ค่าตรงกันเป๊ะ (กัน hydration mismatch)
const wireY = (t: number) => Math.round((14 + Math.sin(t * Math.PI * 3.6) ** 2 * 20) * 100) / 100;

function Garland() {
  const path = Array.from({ length: 61 }, (_, i) => {
    const t = i / 60;
    return `${i === 0 ? "M" : "L"}${Math.round(t * 1000 * 100) / 100} ${wireY(t)}`;
  }).join(" ");
  return (
    <div className="xpick-garland" aria-hidden>
      {/* เส้นสายไฟยืดเต็มความกว้าง ส่วนหลอดไฟเป็นวงกลมจริงทุกขนาดจอ (ไม่ถูกยืดตาม SVG) */}
      <svg viewBox="0 0 1000 72" preserveAspectRatio="none">
        <path className="wire" d={path} />
      </svg>
      {Array.from({ length: GARLAND_BULBS }, (_, i) => {
        const t = i / (GARLAND_BULBS - 1);
        return (
          <b
            key={i}
            className="bulb"
            style={{ left: `${Math.round(t * 10000) / 100}%`, top: `calc(${wireY(t)} / 72 * 100%)`, color: GARLAND_COLORS[i % GARLAND_COLORS.length], animationDelay: `${(i % 7) * 0.28}s` }}
          />
        );
      })}
    </div>
  );
}

function SnowflakeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <path d="M12 2v20M4 6l16 12M20 6L4 18M12 6l-2.5-2.5M12 6l2.5-2.5M12 18l-2.5 2.5M12 18l2.5 2.5" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg viewBox="0 0 64 64" width="54" height="54" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M20 8h24v14a12 12 0 0 1-24 0zM20 12H10a8 8 0 0 0 10 12M44 12h10a8 8 0 0 1-10 12M32 34v10M22 54h20l-3-10H25z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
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
