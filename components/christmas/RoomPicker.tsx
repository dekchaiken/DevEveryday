"use client";

import { useEffect, useState } from "react";
import { ROOM_CAPACITY, ROOM_REGIONS, ROOMS, type RoomTheme } from "@/lib/christmas/rooms";
import { treesOf } from "@/lib/christmas/types";
import { RoomSkyline } from "./RoomSkyline";
import { consumeJourney, markInternalNav, markJourney, type Journey } from "./skipIntro";
import { JourneyVeil } from "./JourneyVeil";
import { useContest } from "./ContestBox";
import { Pager, swipeHandlers } from "./Pager";
import { usePaged } from "./usePaged";
import { thaiDate } from "@/lib/christmas/contest";
import "./christmas.css";
import "./picker.css";
import { Icon } from "./Icon";

type RoomInfo = RoomTheme & { online: number; capacity: number; hung: number };
type Champion = { room: string; at: number };
type SortKey = "name" | "near" | "online";
type Dest = "tree" | "village" | "studio";
type MobileTab = "rooms" | "event" | "race";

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
  // จะเข้าไปที่ไหนเมื่อกดจังหวัด: ต้นคริสต์มาส หมู่บ้านปั้นหิมะ หรือลานปั้นตุ๊กตา
  const [dest, setDest] = useState<Dest>("tree");
  const [tab, setTab] = useState<MobileTab>("rooms");
  const contest = useContest();
  // มือถือใช้การ์ดจังหวัดเตี้ยลง จอเตี้ยแสดงอันดับแข่งน้อยลง (ให้อยู่ในจอเดียวพอดี)
  const [narrow, setNarrow] = useState(false);
  const [short, setShort] = useState(false);
  useEffect(() => {
    const a = window.matchMedia("(max-width: 860px)"), b = window.matchMedia("(max-height: 780px)");
    const on = () => {
      setNarrow(a.matches);
      setShort(b.matches);
    };
    on();
    a.addEventListener("change", on);
    b.addEventListener("change", on);
    return () => {
      a.removeEventListener("change", on);
      b.removeEventListener("change", on);
    };
  }, []);
  // การเดินทาง: มาถึงหน้าแผนที่ (เมฆแหวก) และออกเดินทางไปห้องที่เลือก (เมฆปิด)
  const [arrived, setArrived] = useState<Journey | null>(null);
  const [going, setGoing] = useState<{ id: string; name: string; href: string } | null>(null);
  const [fromRoom, setFromRoom] = useState<string | undefined>(undefined);

  useEffect(() => {
    const j = consumeJourney();
    setArrived(j);
    setFromRoom(j?.from);
  }, []);

  const destHref = (id: string) => (dest === "tree" ? `/Christmas?room=${id}` : dest === "village" ? `/Christmas/village?room=${id}` : `/Christmas/village/studio?room=${id}`);
  const go = (e: React.MouseEvent, r: RoomTheme, full: boolean) => {
    e.preventDefault();
    if (full || going) return;
    markInternalNav();
    markJourney({ from: fromRoom, to: r.name });
    setGoing({ id: r.id, name: r.name, href: destHref(r.id) });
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
  const all = ROOMS.filter(
    (r) => (query ? true : region === "all" || (region === "popular" ? !!r.popular : r.region === region)) && (!query || r.name.includes(query) || r.id.includes(query.toLowerCase())),
  ).sort((a, b) =>
    sort === "near" ? (rankOf.get(a.id) ?? 0) - (rankOf.get(b.id) ?? 0) : sort === "online" ? online(b.id) - online(a.id) || a.name.localeCompare(b.name, "th") : a.name.localeCompare(b.name, "th"),
  );
  // ตารางจังหวัดแบ่งหน้าให้พอดีจอ (ไม่ต้องเลื่อน) ปัดซ้ายขวาหรือกดลูกศรเปลี่ยนหน้า
  const roomPage = usePaged(all, { minW: narrow ? 140 : 150, rowH: narrow ? 104 : 122, gap: narrow ? 8 : 10, resetKey: `${region}|${query}|${sort}` });

  const tile = (r: RoomTheme) => {
    const n = online(r.id);
    const full = dest === "tree" && n >= ROOM_CAPACITY;
    const h = hung(r.id);
    return (
      <a
        key={r.id}
        href={full ? undefined : destHref(r.id)}
        onClick={(e) => go(e, r, full)}
        aria-disabled={full}
        className={`xpk-tile ${full ? "is-full" : ""}`}
        style={{ "--sky-top": r.skyTop, "--sky-bottom": r.skyBottom, "--room-accent": r.accent } as React.CSSProperties}
      >
        <span className="xpk-tile-art" aria-hidden>
          <RoomSkyline kind={r.skyline} />
          {r.popular ? <em className="xpk-hot">ยอดนิยม</em> : null}
          {champAt.has(r.id) && <em className="xpk-crown">ครบแล้ว</em>}
        </span>
        <span className="xpk-tile-body">
          <b>{r.name}</b>
          <small>
            <span className={`xp-dot ${n > 0 ? "is-live" : ""}`} aria-hidden />
            {full ? "เต็มแล้ว" : counts ? `${n} คน` : "…"} · #{rankOf.get(r.id)}
          </small>
          <span className="xp-bar is-thin" aria-hidden>
            <i style={{ width: `${Math.min(100, (h / goal) * 100)}%` }} />
          </span>
        </span>
      </a>
    );
  };

  return (
    <main className="xpick xpk">
      {arrived && !going && <JourneyVeil mode="arrive" to="แผนที่คริสต์มาส" onDone={() => setArrived(null)} />}
      {going && <JourneyVeil mode="leave" from={fromRoom ?? "แผนที่คริสต์มาส"} to={going.name} onDone={() => window.location.assign(going.href)} />}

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

      <div className="xpk-shell">
        <header className="xpk-head">
          <span className="xp-chip">
            <SnowflakeIcon />
            ต้นคริสต์มาสร่วมกัน{days !== null ? ` · ${days > 0 ? `อีก ${days} วันถึงคริสต์มาส` : "สุขสันต์วันคริสต์มาส"}` : ""}
          </span>
          <h1>เลือกจังหวัดที่อยากไปเที่ยวคริสต์มาส</h1>
          <p className="xpk-lead">แขวนคำอวยพรบนต้นคริสต์มาสของจังหวัด หรือปั้นตุ๊กตาหิมะประกวดในหมู่บ้าน เล่นฟรีทั้งหมด</p>
        </header>

        {/* มือถือ: สลับเนื้อหาด้วยแท็บ (คอมเห็นพร้อมกันสองคอลัมน์) */}
        <nav className="xpk-tabs" role="tablist" aria-label="เนื้อหา">
          {(
            [
              ["rooms", "เลือกจังหวัด"],
              ["event", "กิจกรรม"],
              ["race", "แข่งแขวน"],
            ] as [MobileTab, string][]
          ).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "is-on" : ""} onClick={() => setTab(k)}>
              <Icon name={k === "rooms" ? "home" : k === "event" ? "snowman" : "trophy"} size={16} />
              {label}
            </button>
          ))}
        </nav>

        <div className="xpk-body" data-tab={tab}>
          <aside className="xpk-side">
            {/* กิจกรรม: หมู่บ้านปั้นหิมะ */}
            <section className="xpk-event" aria-label="กิจกรรมหมู่บ้านปั้นหิมะ">
              <span className="xpk-event-snow" aria-hidden />
              <span className="xpk-event-tag">EVENT · ใหม่</span>
              <div className="xpk-event-top">
                <span className="xpk-event-art" aria-hidden>
                  <Icon name="snowman" size={40} />
                </span>
                <div>
                  <h2>หมู่บ้านปั้นหิมะ</h2>
                  <p>ปั้นตุ๊กตาหิมะของคุณเอง แต่งตัวให้น่ารัก ตั้งในหมู่บ้านจังหวัดที่ชอบ แล้วนั่งรถไฟชมผลงานทุกคน</p>
                </div>
              </div>
              <div className="xpk-event-badges">
                <span>
                  <b>เล่นฟรี</b> ไม่มีค่าใช้จ่าย
                </span>
                {contest && contest.phase === "open" && (
                  <span>
                    <b>แจกเงินรางวัลจริง</b> ฿{(contest.prizes[0] + contest.prizes[1] + contest.prizes[2]).toLocaleString("th-TH")}
                  </span>
                )}
              </div>
              {contest && contest.phase !== "off" && (
                <p className="xpk-event-when">
                  {contest.phase === "open"
                    ? `3 ตัวที่ได้หัวใจมากสุดทั้งประเทศรับ ฿${contest.prizes[0]} / ฿${contest.prizes[1]} / ฿${contest.prizes[2]} · ปิดโหวต ${thaiDate(contest.endsAt)}`
                    : contest.phase === "closed"
                      ? `ปิดโหวตแล้ว · ประกาศผล ${thaiDate(contest.announceAt)}`
                      : "ประกาศผลแล้ว! ขอบคุณทุกคนที่มาร่วมสนุก"}
                </p>
              )}
              <button
                type="button"
                className="xpk-event-cta"
                onClick={() => {
                  setDest("studio");
                  setTab("rooms");
                }}
              >
                เลือกจังหวัดแล้วไปปั้นเลย <span aria-hidden>›</span>
              </button>
            </section>

            {/* แข่งแขวนคำอวยพรทั่วประเทศ แบบย่อ */}
            <section className="xpk-race" aria-label="การแข่งขันแขวนให้ครบทั่วประเทศ">
              <div className="xpk-race-head">
                <div>
                  <span className="xp-kicker">การแข่งขันทั่วประเทศ</span>
                  <h2>จังหวัดไหนแขวนครบ {goal.toLocaleString("th-TH")} ก่อน</h2>
                </div>
                <div className="xpk-stats">
                  <span>
                    <b>{counts ? totalHung.toLocaleString("th-TH") : "—"}</b>
                    <small>ลูกบอล</small>
                  </span>
                  <span>
                    <b>{counts ? totalOnline.toLocaleString("th-TH") : "—"}</b>
                    <small>ออนไลน์</small>
                  </span>
                </div>
              </div>
              <ol className="xpk-top">
                {[...podium.map(({ r }) => r!), ...leaders].slice(0, short && !narrow ? 2 : 5).map((r) => {
                  const h = hung(r.id);
                  return (
                    <li key={r.id}>
                      <a href={destHref(r.id)} onClick={(e) => go(e, r, dest === "tree" && online(r.id) >= ROOM_CAPACITY)}>
                        <span className="xp-rank">{rankOf.get(r.id)}</span>
                        <b>{r.name}</b>
                        <span className="xp-bar is-thin" aria-hidden>
                          <i style={{ width: `${Math.max(Math.min(100, (h / goal) * 100), h > 0 ? 1.5 : 0)}%` }} />
                        </span>
                        <small>
                          {champAt.has(r.id) ? "ครบแล้ว" : `${h.toLocaleString("th-TH")}/${goal}`}
                        </small>
                      </a>
                    </li>
                  );
                })}
              </ol>
            </section>
          </aside>

          <section className="xpk-main" aria-label="เลือกจังหวัด">
            <div className="xpk-dest" role="radiogroup" aria-label="จะไปที่ไหน">
              {(
                [
                  ["tree", "ต้นคริสต์มาส", "ต้นไม้", "แขวนคำอวยพร ส่งการ์ด"],
                  ["village", "หมู่บ้านปั้นหิมะ", "หมู่บ้าน", "เดินชม กดหัวใจ นั่งรถไฟ"],
                  ["studio", "ปั้นตุ๊กตาของฉัน", "ปั้นตุ๊กตา", "ร่วมประกวด เล่นฟรี"],
                ] as [Dest, string, string, string][]
              ).map(([k, label, short, sub]) => (
                <button key={k} type="button" role="radio" aria-checked={dest === k} className={dest === k ? "is-on" : ""} onClick={() => setDest(k)} aria-label={label}>
                  <b>
                    <Icon name={k === "tree" ? "tree" : k === "village" ? "village" : "hand"} size={17} />
                    <span className="xpk-long">{label}</span>
                    <span className="xpk-short">{short}</span>
                  </b>
                  <small>{sub}</small>
                </button>
              ))}
            </div>
            <div className="xpk-tools">
              <label className="xp-search">
                <SearchIcon />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาจังหวัด เช่น น่าน" aria-label="ค้นหาจังหวัด" />
              </label>
              <div className="xp-chips xpk-regions" role="radiogroup" aria-label="ภูมิภาค">
                {["popular", "all", ...ROOM_REGIONS].map((g) => (
                  <button key={g} type="button" role="radio" aria-checked={region === g} className={region === g ? "is-on" : ""} onClick={() => setRegion(g)}>
                    {g === "all" ? "ทั้งหมด" : g === "popular" ? "ยอดนิยม" : g}
                  </button>
                ))}
              </div>
              <select className="xpk-region-select" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="ภูมิภาค">
                <option value="popular">ยอดนิยม</option>
                <option value="all">ทุกภาค</option>
                {ROOM_REGIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select className="xpk-sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="เรียงตาม">
                <option value="near">ใกล้ครบ</option>
                <option value="online">คนเยอะ</option>
                <option value="name">ก–ฮ</option>
              </select>
            </div>
            {fullRoom && <p className="xp-note">ห้องนั้นเต็มแล้ว ลองเลือกห้องอื่นได้เลย</p>}
            {error && <p className="xp-note">โหลดจำนวนคนออนไลน์ไม่สำเร็จ ยังเข้าห้องได้ตามปกติ</p>}
            <div className="xpk-grid" ref={roomPage.ref} {...swipeHandlers(roomPage.prev, roomPage.next)}>
              <div className="xpk-grid-in" style={{ gridTemplateColumns: `repeat(${roomPage.cols}, minmax(0, 1fr))` }}>
                {roomPage.slice.map(tile)}
              </div>
              {all.length === 0 && <p className="xp-empty">ไม่พบจังหวัดที่ค้นหา</p>}
            </div>
            <div className="xpk-pager">
              <Pager page={roomPage.page} pages={roomPage.pages} prev={roomPage.prev} next={roomPage.next} label="หน้าจังหวัด" />
            </div>
          </section>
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
