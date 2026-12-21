"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { ChristmasState, Ornament, OrnamentColor, OrnamentShape, ShowEvent } from "@/lib/christmas/types";
import { MAX_TREES, ORNAMENT_COLORS, ORNAMENT_FINISHES, ORNAMENT_SHAPES, SPECIAL_PRICE, TREE_CAPACITY, isSpecialShape, treesOf, type OrnamentFinish } from "@/lib/christmas/types";
import { COLOR_INFO, colorLabel, FINISH_LABEL, isHex, ornamentHex, SHAPE_LABEL } from "@/lib/christmas/ornamentStyle";
import type { HuntHint, Preview, ScenePlay, TreeSceneHandle } from "./TreeScene";
import { DEFAULT_ACTIVITIES, type ActivityConfig } from "@/lib/christmas/activities";
import type { GiftRecord } from "@/lib/christmas/giftSpec";
import type { ZoneKind } from "./zoneMarkers";
import { CoinChip, MarketShop } from "./MarketShop";
import { earnCoins, flushCoins, onCoins, refreshCoins } from "./coins";
import { CarouselPanel, MarketPanel, FerrisPanel, FireworksShow, GiftTag, SceneLoader, ObservatoryPanel, PlacesMenu, PlaceTutorial, RinkPanel, SantaPanel, SkateArt, SkateHud, tutorialSeen } from "./PlaceUI";
import { GiftWrap } from "./GiftWrap";
import { SnowAim, SnowballHud, SnowballTutorial, SnowJoystick, SnowSplat, snowTutorialSeen, useCoarsePointer, useSnowScore } from "./SnowballHud";
import { getRoom, type RoomTheme } from "@/lib/christmas/rooms";
import { provinceScene } from "@/lib/christmas/provinceLandmarks";

// ฉากหลังของห้อง: ชนิดฉาก แลนด์มาร์กทั่วไป และธีมจังหวัด (แลนด์มาร์กรอบลาน + ของประกอบฉาก)
function sceneryOf(room: RoomTheme) {
  const p = provinceScene(room.id, room.region, room.skyline);
  let seed = 7;
  for (const ch of room.id) seed = (seed * 31 + ch.charCodeAt(0)) % 100000;
  return { kind: room.skyline, landmarks: room.landmarks, province: { landmarks: p.landmarks, props: p.props, seed: seed + 1 } };
}
import { useRouter } from "next/navigation";
import { RoomSkyline } from "./RoomSkyline";
import { Backdrop } from "./Crowd";
import ExclusiveModal, { type DecorDraft } from "./ExclusiveModal";
import SupportModal from "./SupportModal";
import { DecorInfoCard, DecorModal, InviteModal } from "./SocialModals";
import { getClientId } from "./clientId";
import { useBoard } from "./useBoard";
import { RankPanel } from "./RankPanel";
import { Icon } from "./Icon";
import { isMusicPlaying, startMusic, stopMusic } from "./music";
import { loadSfxSetting, setSfxMuted, sfx } from "./sfx";
import { useDecor } from "./useDecor";
import { consumeJourney, markInternalNav, markJourney } from "./skipIntro";
import { EventButton, EventPanel } from "./EventPanel";
import { JourneyVeil } from "./JourneyVeil";
import { useJourneyGo } from "./useJourney";
import { FeedPanel, Ticker, useFeed, weaveTicker } from "./FeedPanel";
import { ShareCardModal, type ShareSubject } from "./ShareCard";
import { Celebrate } from "./Celebrate";
import { SkyOverlay, type SkyShow } from "./SkyOverlay";
import { parseSkyStyle } from "@/lib/christmas/skyStyle";
import { ProfileCard, SocialLinks } from "./ProfileCard";
import { loadProfile, saveProfile, type Profile } from "./profile";
import type { Decor } from "@/lib/christmas/decor";
import type { CardListItem, CardRecord, CardSpec, PropKind } from "@/lib/christmas/cardSpec";
import { CardStudio } from "./CardStudio";
import { CardReveal, WishZone } from "./WishZone";
import { GuideSpotlight } from "./GuideSpotlight";
import { myCardIds, rememberMyCard } from "./myCards";
import { myOrnamentIds, rememberMyOrnament } from "./myOrnaments";
import { MyOrnamentPins } from "./MyOrnamentPins";
import { OrnamentPreview } from "./OrnamentPreview";
// ตำแหน่งบนฉาก (ตุ๊กตาในช่องที่ถูกปิดหลังเปลี่ยนผังจะแสดงที่ช่องใกล้สุด) ใช้วางป้ายคำอธิบายให้ตรงตัว
import { GIANT_DISPLAY as GIANT_POSITIONS, SLOT_DISPLAY_POSITIONS as SLOT_POSITIONS, ZONE_CAPACITY } from "@/lib/christmas/slots";
import "./wishcards.css";
import "./christmas.css";
import "./hud.css";
import { PendingOrdersWatch } from "./PendingOrdersWatch";
import { WorkQueue, type Work, type WorkWait } from "./WorkQueue";
import { CampfireChat } from "./CampfireChat";
import { GiantBanner, type GiantInfo } from "./GiantCard";
import { readJson } from "@/lib/christmas/apiJson";

// คำอธิบายที่ลอยข้างโมเดลเมื่อแตะบ้านหรือตุ๊กตา (กดปุ่มในนั้นจึงจะเปิดป้ายหรือรายละเอียด)
type TipState = { kicker: string; title: string; cta: string; x: number; y: number; z: number; open: () => void; close: () => void };

// Three.js โหลดเฉพาะฝั่งเบราว์เซอร์ ไม่ให้กระทบเวลาเปิดหน้าแรก
const TreeScene = dynamic(() => import("./TreeScene").then((m) => m.default), {
  ssr: false,
  loading: () => null, // ระหว่างโหลดโค้ดฉาก SceneLoader เป็นคนแสดงความคืบหน้า
});

// ประตูเปลี่ยนห้อง: โหลดเฉพาะตอนกด ไม่กระทบเวลาเปิดหน้า


const POLL_MS = 4000;

// ประหยัดฐานข้อมูล: หยุดดึงข้อมูลเมื่อแท็บ/แอปถูกซ่อน (เช่น ล็อกจอมือถือ) ดึงช้าลงเมื่อไม่ได้แตะจอนาน
// และเว้นระยะยาวขึ้นเมื่อเซิร์ฟเวอร์ตอบผิดพลาดติดกัน (ไม่ยิงซ้ำถี่ ๆ ตอนระบบมีปัญหา)
let lastInputAt = Date.now();
if (typeof window !== "undefined")
  for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(ev, () => (lastInputAt = Date.now()), { passive: true, capture: true });
function nextDelay(base: number, fails: number): number | null {
  if (typeof document !== "undefined" && document.hidden) return null;
  const idle = Date.now() - lastInputAt > 120000;
  return Math.min(60000, (idle ? base * 4 : base) * Math.pow(2, Math.min(fails, 4)));
}
// ตัวเลขบนกระดาน: เต็มไปกี่ต้นแล้วและต้นที่กำลังแขวนมีกี่ลูก
function rowLabel(grandTotal: number): string {
  const { rounds, hung } = treesOf(grandTotal);
  return rounds > 0 ? `${rounds} ต้น + ${hung.toLocaleString("th-TH")}` : hung.toLocaleString("th-TH");
}

// ข้อความบอกว่าห่างคู่แข่งเท่าไร เลือกประโยคที่กระตุ้นที่สุดในสถานการณ์นั้น
function raceLine(r: Race): string {
  if (r.champion) {
    const t = treesOf(r.hung).rounds;
    return t > 1 ? `แชมป์ของประเทศ · เต็มแล้ว ${t} ต้น` : "เข้าเส้นชัยแล้ว เป็นแชมป์ของประเทศ";
  }
  if (r.ahead) {
    const gap = Math.max(1, r.ahead.hung - r.hung);
    return `อีก ${gap.toLocaleString("th-TH")} ลูกแซง${r.ahead.name}`;
  }
  if (r.behind) {
    const gap = Math.max(0, r.hung - r.behind.hung);
    return gap === 0 ? `${r.behind.name} ตามมาติด ๆ แล้ว` : `นำ${r.behind.name}อยู่ ${gap.toLocaleString("th-TH")} ลูก`;
  }
  return "กำลังนำเป็นอันดับหนึ่ง";
}

const RACE_POLL_MS = 60000; // อันดับจังหวัดเปลี่ยนช้ากว่าสถานะห้อง ดึงนาทีละครั้งพอ
type RaceRow = { id: string; name: string; hung: number }; // hung = ยอดรวมทุกต้นของจังหวัดนั้น
type Race = {
  rank: number;
  total: number;
  champion: boolean;
  hung: number;
  ahead: RaceRow | null; // จังหวัดที่อยู่เหนือเราหนึ่งอันดับ
  behind: RaceRow | null; // จังหวัดที่ไล่เราอยู่
  leader: RaceRow | null;
};

// คำอวยพรนำโชคในกล่องของขวัญ (เปิดกล่องละหนึ่งข้อ)
const HUNT_FORTUNES = [
  "ปีหน้าจะมีเรื่องดี ๆ เข้ามาไม่ขาดสาย",
  "เงินทองไหลมาเทมา กระเป๋าตุงทั้งปี",
  "ได้เจอคนที่ใช่ในจังหวะที่ใช่",
  "สุขภาพแข็งแรง ยิ้มได้ทุกวัน",
  "งานที่ตั้งใจจะสำเร็จเกินคาด",
  "จะได้ไปเที่ยวที่ที่อยากไปมานาน",
  "คนรอบตัวจะรักและคิดถึงคุณมากขึ้น",
  "ความฝันเล็ก ๆ จะเป็นจริงเร็ว ๆ นี้",
];

// ---------- นาฬิกากลาง: แปลงเวลาเครื่องให้ตรงกับเวลาเซิร์ฟเวอร์ ----------
function useServerClock() {
  const offset = useRef(0);
  useEffect(() => {
    let cancelled = false;
    async function sync() {
      let best: { rtt: number; off: number } | null = null;
      for (let i = 0; i < 3; i++) {
        const t0 = Date.now();
        try {
          const res = await fetch("/api/christmas/time", { cache: "no-store" });
          const { now } = (await res.json()) as { now: number };
          const t1 = Date.now();
          const rtt = t1 - t0;
          if (!best || rtt < best.rtt) best = { rtt, off: now - (t0 + t1) / 2 };
        } catch {
          /* ลองใหม่รอบถัดไป */
        }
      }
      if (best && !cancelled) offset.current = best.off;
    }
    sync();
    const id = setInterval(sync, 300000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);
  return useCallback(() => Date.now() + offset.current, []);
}

export default function ChristmasExperience({ roomId }: { roomId: string }) {
  const [giantCard, setGiantCard] = useState<GiantInfo | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  // วางคำอธิบายให้ตามตำแหน่งโมเดลบนจอทุกเฟรม (กล้องบินหรือหมุนก็ยังอยู่ข้างโมเดล)
  useEffect(() => {
    if (!tip) return;
    let raf = 0;
    const loop = () => {
      const el = tipRef.current;
      const h = treeRef.current;
      if (el && h) {
        const p = h.project(tip.x, tip.y, tip.z);
        el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, calc(-100% - 14px))`;
        el.style.opacity = p.visible ? "1" : "0";
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [tip]);
  const room = getRoom(roomId) as RoomTheme;
  const router = useRouter();
  const [online, setOnline] = useState<{ count: number; capacity: number } | null>(null);
  const serverNow = useServerClock();

  // จำห้องที่เข้าไว้ เพื่อพากลับมาห้องเดิมเมื่อเปิดหน้าใหม่
  useEffect(() => {
    document.cookie = `xmas_room=${roomId}; path=/; max-age=31536000; SameSite=Lax`;
  }, [roomId]);
  const [state, setState] = useState<ChristmasState | null>(null);
  const stateRef = useRef<ChristmasState | null>(null); // ใช้ต่อรายการลูกบอลแบบเฉพาะส่วนที่เพิ่ม
  const [loadError, setLoadError] = useState(false);
  const [webglOk, setWebglOk] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [focus, setFocus] = useState<Ornament | null>(null);
  // เมื่อเลือกคำอวยพร กล้องจะเคลื่อนไปที่ลูกบอลนั้นแบบมุมมองบุคคลที่หนึ่ง
  useEffect(() => {
    treeRef.current?.focusOrnament(focus?.id ?? null);
  }, [focus]);
  const [feedOpen, setFeedOpen] = useState(false); // แผงประวัติล่าสุด (เปิดจากปุ่มมุมขวาหรือแถบเมนู)
  const [rankOpen, setRankOpen] = useState(false); // แผงอันดับถูกใจ
  const [studioOpen, setStudioOpen] = useState(false); // โต๊ะออกแบบการ์ดอวยพร
    const [pick, setPick] = useState<{ height: number; angle: number } | null>(null);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [panelPulse, setPanelPulse] = useState(0);
  const [chooseOpen, setChooseOpen] = useState(false);
  const [sharedCard, setSharedCard] = useState<CardRecord | null>(null); // การ์ดจากลิงก์แชร์ของเพื่อน
 // เลือกระหว่างการ์ดกับการแขวนลูกบอล
  const [zoneOpen, setZoneOpen] = useState(false); // โซนคำอวยพร
  const [away, setAway] = useState(false); // กล้องอยู่นอกมุมเดิม (ไปดูตุ๊กตาหรือโซน)
  const [zoneReveal, setZoneReveal] = useState<CardRecord | null>(null); // การ์ดที่แตะบนรั้วในฉาก (ขอตัวเต็มตอนกดเปิด)
  const [cardOpening, setCardOpening] = useState(false);
  const [zoneList, setZoneList] = useState(false); // รายการการ์ดทั้งหมดในโซน
  const [tipX, setTipX] = useState<number | null>(null); // ตำแหน่งแนวนอนของป้ายให้ตรงปุ่มโซนคำอวยพร
  const [cards, setCards] = useState<CardListItem[]>([]); // กำแพงโซน: ข้อมูลซองเท่านั้น
  const [cardsLoading, setCardsLoading] = useState(false);
  // รายการในโซนแบบแบ่งหน้า (รองรับการ์ดจำนวนมาก) และจำนวนการ์ดทั้งหมดของห้อง
  const [zoneAll, setZoneAll] = useState<CardListItem[]>([]); // หน้ารายการ: ข้อมูลซองเท่านั้น
  const [zonePage, setZonePage] = useState(0);
  const [zoneTotal, setZoneTotal] = useState(0);
  const villageTrip = useJourneyGo(); // ไปหมู่บ้านปั้นหิมะแบบมีม่านเมฆ
  const [doorGo, setDoorGo] = useState(false); // กำลังออกเดินทางไปเลือกห้องใหม่
  const [missionOpen, setMissionOpen] = useState(false); // ป๊อปอัปภารกิจแขวนให้ครบ 999
  const [arrive, setArrive] = useState<string | null>(null); // เพิ่งเดินทางมาถึงห้องนี้: เมฆแหวกออก
  useEffect(() => {
    if (consumeJourney()) setArrive(room.name);
    // อ่านครั้งเดียวตอนเข้าห้อง
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [mineIds, setMineIds] = useState<Set<string>>(() => new Set()); // การ์ดที่เครื่องนี้ส่ง
  const [zoneStop, setZoneStop] = useState<{ index: number; total: number } | null>(null); // กำแพงที่กำลังชมในหมู่บ้าน
  const [zonePins, setZonePins] = useState<{ id: string; x: number; y: number; visible: boolean; angle: number }[]>([]);
  const [myOrns, setMyOrns] = useState<Set<string>>(() => new Set()); // ลูกบอลที่เครื่องนี้แขวน
  const [myOrnIdx, setMyOrnIdx] = useState(0); // กด "ลูกบอลของฉัน" ซ้ำ = ไปลูกถัดไป
  // ---------- ล่าของขวัญประจำวัน: 5 กล่องซ่อนในลาน เปลี่ยนทุกวัน (เวลาไทย) แยกตามห้อง ----------
  const huntSeed = useMemo(() => `${roomId}:${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" })}`, [roomId]);
  const [huntFound, setHuntFound] = useState<number[]>([]);
  const [huntOpen, setHuntOpen] = useState(false);
  // ---------- กิจกรรมที่แอดมินเปิดไว้ (โหลดใหม่ทุก 30 วินาทีตอนเปิดหน้าอยู่ ปิดจากหลังบ้านแล้วหายเองไม่ต้องรีเฟรช) ----------
  const [acts, setActs] = useState<ActivityConfig>(DEFAULT_ACTIVITIES);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/christmas/config", { cache: "no-store" })
        .then((r) => r.json())
        .then((c: { activities?: Partial<ActivityConfig> }) => {
          if (!alive || !c.activities) return;
          const next = { ...DEFAULT_ACTIVITIES, ...c.activities };
          setActs((a) => (JSON.stringify(a) === JSON.stringify(next) ? a : next));
        })
        .catch(() => {});
    load();
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), 30000);
    // กลับมาที่แท็บ: โหลดการตั้งค่าใหม่ทันที (ตอนแท็บซ่อนอยู่ไม่โหลด ประหยัดแบตมือถือ)
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  const huntTotal = acts.giftHunt ? acts.huntCount : 0;
  // ---------- ของขวัญใต้ต้น (ห่อจากบ้านซานต้า) ----------
  const [gifts, setGifts] = useState<GiftRecord[]>([]);
  const [giftTotal, setGiftTotal] = useState(0);
  const loadGifts = useCallback(() => {
    fetch(`/api/christmas/gift?room=${roomId}`)
      .then((r) => r.json())
      .then((d: { gifts?: GiftRecord[]; total?: number }) => {
        if (!d.gifts) return;
        setGifts((prev) => (prev.length === d.gifts!.length && prev.every((g, i) => g.id === d.gifts![i].id) ? prev : d.gifts!));
        setGiftTotal(d.total ?? d.gifts.length);
      })
      .catch(() => {});
  }, [roomId]);
  useEffect(() => {
    if (!acts.santa) return;
    loadGifts();
    const id = window.setInterval(() => document.visibilityState === "visible" && loadGifts(), 20000);
    return () => window.clearInterval(id);
  }, [loadGifts, acts.santa]);
  // ---------- สถานที่ในลาน: บ้านซานต้า ลานสเก็ต หอดูดาว ----------
  const [place, setPlace] = useState<ZoneKind | null>(null);
  const [wrapOpen, setWrapOpen] = useState(false);
  const [giftLeft, setGiftLeft] = useState<number | null>(null);
  const [giftLimit, setGiftLimit] = useState(2);
  const [pileGift, setPileGift] = useState<GiftRecord | null>(null);
  const [skating, setSkating] = useState(false);
  const [skateStars, setSkateStars] = useState(0);
  const [skateBest, setSkateBest] = useState(0);
  const [skateTut, setSkateTut] = useState(false);
  const [scoping, setScoping] = useState(false);
  useEffect(() => {
    try {
      setSkateBest(Number(localStorage.getItem("xmas-skate-best") ?? 0) || 0);
      setRidesTaken(Number(localStorage.getItem("xmas-ferris-rides") ?? 0) || 0);
      setRingsTaken(Number(localStorage.getItem("xmas-carousel-rings") ?? 0) || 0);
    } catch {
      /* ไม่เป็นไร */
    }
  }, []);
  const refreshGiftQuota = useCallback(() => {
    fetch(`/api/christmas/gift?room=${roomId}&clientId=${encodeURIComponent(getClientId())}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { left?: number; limit?: number }) => {
        if (typeof d.left === "number") setGiftLeft(d.left);
        if (typeof d.limit === "number") setGiftLimit(d.limit);
      })
      .catch(() => {});
  }, [roomId]);
  const goPlace = useCallback(
    (k: ZoneKind) => {
      setSnowPlay(false);
      setHuntOpen(false);
      setPileGift(null);
      setScoping(false);
      setPlace(k);
      treeRef.current?.visitZone(k);
      if (k === "santa") refreshGiftQuota();
    },
    [refreshGiftQuota],
  );
  const leavePlace = useCallback(() => {
    setSkating(false);
    setScoping(false);
    setPlace(null);
    treeRef.current?.visitZone(null);
  }, []);
  const startSkating = useCallback(() => {
    setSkateStars(0);
    setSkating(true);
    treeRef.current?.startSkate();
    if (acts.tutorial && !tutorialSeen("skate")) setSkateTut(true);
  }, [acts.tutorial]);
  const stopSkating = useCallback(() => {
    setSkating(false);
    treeRef.current?.stopSkate();
  }, []);
  // แอดมินปิดสถานที่ระหว่างที่อยู่ข้างใน: พากลับลาน
  useEffect(() => {
    if (place && !{ santa: acts.santa, rink: acts.rink, observatory: acts.observatory, ferris: acts.ferris, carousel: acts.carousel, market: acts.market }[place]) leavePlace();
  }, [acts.santa, acts.rink, acts.observatory, place, leavePlace]);
  // ---------- เกมปาก้อนหิมะ ----------
  const [snowPlay, setSnowPlay] = useState(false);
  const [snowTut, setSnowTut] = useState(false);
  // โหมดเล็งแบบเกมยิง: off = เครื่องนี้ใช้ไม่ได้ · unlocked = ยังไม่ได้คลิกเข้าเกม · locked = เมาส์ถูกจับไว้แล้ว
  const [snowLock, setSnowLock] = useState<"off" | "locked" | "unlocked">("off");
  const [scopeLocked, setScopeLocked] = useState(false); // กล้องโทรทรรศน์ล็อกตามเป้าอยู่หรือไม่
  // ชิงช้าสวรรค์
  const [ride, setRide] = useState({ riding: false, height: 0, atTop: false, turns: 0, boarding: false });
  const [ridesTaken, setRidesTaken] = useState(0);
  const [spin, setSpin] = useState<{ spinning: boolean; rings: number; combo: number; best: number; laps: number; aim: number; ready: boolean; hit: "perfect" | "good" | "miss" | null; boarding: boolean }>({ spinning: false, rings: 0, combo: 0, best: 0, laps: 0, aim: 0, ready: false, hit: null, boarding: false });
  const [ringsTaken, setRingsTaken] = useState(0);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [plazaShot, setPlazaShot] = useState(false); // รูปที่เปิดอยู่มาจากปุ่มถ่ายลาน (ไม่ใช่จากชิงช้าสวรรค์)
  // เหรียญเทศกาลและร้านแลกสิทธิ์แขวนที่ตลาด
  const [coins, setCoins] = useState(0);
  const [shopOpen, setShopOpen] = useState(false);
  const [ownedShapes, setOwnedShapes] = useState<string[]>([]);
  const [meteorSeen, setMeteorSeen] = useState(0); // ดาวตกที่เห็นในรอบส่องกล้องนี้
  const [splatN, setSplatN] = useState(0);
  const coarse = useCoarsePointer();
  const snowScore = useSnowScore();
  // แถบปุ่มกิจกรรมมุมซ้ายบน (อันดับ ล่าของขวัญ ปาหิมะ ฯลฯ) ซ่อนหรือแสดงได้ จำค่าไว้ในเครื่อง
  // ค่าเริ่มต้น: คอมแสดง มือถือซ่อน (จอเล็ก ปุ่มเยอะบังต้นไม้)
  const [actsOpen, setActsOpen] = useState(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("xmas-acts-open");
      setActsOpen(saved === null ? !window.matchMedia("(max-width: 759px)").matches : saved === "1");
    } catch {
      /* ใช้ค่าเริ่มต้น */
    }
  }, []);
  const toggleActs = () =>
    setActsOpen((v) => {
      try {
        localStorage.setItem("xmas-acts-open", v ? "0" : "1");
      } catch {
        /* ไม่จำก็ได้ */
      }
      return !v;
    });
  const goSwitchRoom = (e: React.MouseEvent) => {
    e.preventDefault();
    if (doorGo) return;
    markInternalNav();
    markJourney({ from: room.name });
    treeRef.current?.depart();
    setDoorGo(true);
  };
  const snowMove = useCallback((x: number, y: number) => treeRef.current?.snowMove(x, y), []);
  // ---------- โหมดเดินสำรวจ ----------
  // ใช้ระบบเดินชุดเดียวกับโหมดปาหิมะ (กล้องระดับสายตา จอยสติ๊ก/WASD ลากจอหันมอง) แต่ไม่มีการปา
  // ฉากเป็นคนบอกว่าเข้าโหมดได้จริงไหม เพราะอาจกำลังนั่งชิงช้าหรืออยู่ในโซนอยู่
  const [exploring, setExploring] = useState(false);
  const startExplore = useCallback(() => {
    setHuntOpen(false);
    setSnowPlay(false);
    if (place) {
      setSkating(false);
      setPlace(null);
      treeRef.current?.visitZone(null);
    }
    window.setTimeout(() => treeRef.current?.explore(true), place ? 420 : 0);
  }, [place]);
  const stopExplore = useCallback(() => treeRef.current?.explore(false), []);
  const startSnow = useCallback(() => {
    setHuntOpen(false);
    if (place) {
      setSkating(false);
      setPlace(null);
      treeRef.current?.visitZone(null);
    }
    setSnowPlay(true);
    if (acts.tutorial && !snowTutorialSeen()) setSnowTut(true);
  }, [acts.tutorial, place]);
  useEffect(() => {
    if (!acts.snowball) setSnowPlay(false);
  }, [acts.snowball]);
  const play: ScenePlay = useMemo(
    () => ({
      crowdMax: acts.crowd ? acts.crowdMax : 0,
      greet: acts.crowd && acts.greet,
      huntCount: huntTotal,
      snow: acts.snowball && snowPlay ? { targets: acts.snowTargets, throwBack: acts.snowThrowBack && acts.crowd } : false,
      zones: { santa: acts.santa, rink: acts.rink, observatory: acts.observatory, ferris: acts.ferris, carousel: acts.carousel, market: acts.market },
    }),
    [acts, snowPlay, huntTotal],
  );
  const [race, setRace] = useState<Race | null>(null);
  // อันดับของจังหวัดนี้ในการแข่งแขวนครบ 999 พร้อมคู่แข่งที่อยู่ติดกัน
  // ดึงตลอดเวลา (ไม่ใช่เฉพาะตอนเปิดป๊อปอัป) เพื่อให้เห็นการแข่งขณะอยู่ในห้อง
  useEffect(() => {
    let stopped = false;
    let paused = false;
    let fails = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const res = await fetch("/api/christmas/rooms");
        const d = (await res.json()) as {
          rooms: { id: string; hung?: number; online?: number; name: string }[];
          champions?: { room: string; at: number }[];
        };
        if (stopped) return;
        const champAt = new Map((d.champions ?? []).map((c) => [c.room, c.at]));
        const sorted = [...d.rooms].sort((a, b) => {
          const ca = champAt.get(a.id);
          const cb = champAt.get(b.id);
          if (ca !== undefined || cb !== undefined) return (ca ?? Infinity) - (cb ?? Infinity);
          return (b.hung ?? 0) - (a.hung ?? 0) || (b.online ?? 0) - (a.online ?? 0) || a.name.localeCompare(b.name, "th");
        });
        const i = sorted.findIndex((r) => r.id === roomId);
        if (i >= 0) {
          const row = (r?: { id: string; name: string; hung?: number }): RaceRow | null =>
            r ? { id: r.id, name: r.name, hung: r.hung ?? 0 } : null;
          setRace({
            rank: i + 1,
            total: sorted.length,
            champion: champAt.has(roomId),
            hung: sorted[i].hung ?? 0,
            ahead: row(sorted[i - 1]),
            behind: row(sorted[i + 1]),
            leader: row(sorted[0]),
          });
        }
        fails = res.ok ? 0 : fails + 1;
      } catch {
        fails++; // ลองใหม่รอบถัดไป
      } finally {
        const d = nextDelay(RACE_POLL_MS, fails);
        if (!stopped) {
          if (d === null) paused = true;
          else timer = setTimeout(load, d);
        }
      }
    }
    const onVis = () => {
      if (!document.hidden && paused && !stopped) {
        paused = false;
        load();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [roomId]);
  const [huntHint, setHuntHint] = useState<HuntHint | null>(null);
  const [huntDone, setHuntDone] = useState(false);
  // เปิดเบาะแสค้างไว้: อัปเดตตามมุมกล้องและกล่องที่เพิ่งเก็บทุกครึ่งวินาที (ไม่ต้องปิดเปิดใหม่)
  useEffect(() => {
    if (!huntOpen) return;
    const tick = () => {
      const h = treeRef.current?.huntHint() ?? null;
      setHuntHint((p) => (p?.area === h?.area && p?.dist === h?.dist && p?.side === h?.side ? p : h));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [huntOpen, huntFound]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`xmas-hunt:${huntSeed}`);
      const v: unknown = raw ? JSON.parse(raw) : [];
      setHuntFound(Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : []);
    } catch {
      setHuntFound([]);
    }
  }, [huntSeed]);
  // ---------- ของขวัญที่ซานตาโปรยระหว่างบิน ----------
  // ตำแหน่งและเวลาคำนวณจากเวลาเซิร์ฟเวอร์ ทุกคนในห้องเห็นตรงกัน ส่วนการเก็บเป็นของแต่ละเครื่อง
  const santaKeysRef = useRef<string[]>([]);
  const santaToldRef = useRef<number>(-1);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("xmas-santa-gifts");
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      // เก็บไว้เฉพาะรอบบินล่าสุด ๆ ไม่ให้บวมไปเรื่อย
      santaKeysRef.current = Array.isArray(list) ? list.slice(-60) : [];
    } catch {
      santaKeysRef.current = [];
    }
    treeRef.current?.setSantaFound(santaKeysRef.current);
  }, []);
  const onSantaGift = useCallback((key: string, left: number) => {
    if (santaKeysRef.current.includes(key)) return;
    santaKeysRef.current = [...santaKeysRef.current, key].slice(-60);
    try {
      localStorage.setItem("xmas-santa-gifts", JSON.stringify(santaKeysRef.current));
    } catch {
      /* โหมดส่วนตัว: นับได้เฉพาะรอบนี้ */
    }
    earnCoins("santa", 1);
    sfx("gift");
    notifyRef.current("ok", left > 0 ? `เก็บของขวัญจากซานตาได้ · ยังเหลืออีก ${left} กล่องในลาน` : "เก็บของขวัญจากซานตาได้ครบทุกกล่องแล้ว");
  }, []);

  const onGiftFound = useCallback(
    (i: number, total: number) => {
      setHuntFound((prev) => {
        if (prev.includes(i)) return prev;
        const next = [...prev, i];
        try {
          localStorage.setItem(`xmas-hunt:${huntSeed}`, JSON.stringify(next));
        } catch {
          /* โหมดส่วนตัว: นับได้เฉพาะรอบนี้ */
        }
        earnCoins("gift", 1);
        sfx("gift");
        const fortune = HUNT_FORTUNES[(i + huntSeed.length) % HUNT_FORTUNES.length];
        notifyRef.current("ok", `เจอของขวัญ ${next.length}/${total} · ${fortune}`);
        if (next.length >= total) {
          window.setTimeout(() => setHuntDone(true), 900);
          [0, 350, 700].forEach((ms, k) => window.setTimeout(() => treeRef.current?.launchFirework(["gold", "red", "green"][k]), ms));
        }
        return next;
      });
    },
    [huntSeed],
  );
  useEffect(() => {
    setMineIds(myCardIds());
    setMyOrns(myOrnamentIds());
  }, []);
  const [zoneBusy, setZoneBusy] = useState(false);
  const [studioEnter, setStudioEnter] = useState(false); // เล่นแอนิเมชันเข้าโต๊ะ
  const [studioMandatory, setStudioMandatory] = useState(false); // ครั้งแรก: ต้องออกแบบการ์ดก่อน
  const [leavingOnboard, setLeavingOnboard] = useState(false); // หน้าโปรไฟล์กำลังจางออกไปโต๊ะ
  const [local, setLocal] = useState<Ornament[]>([]);
  const [supportOpen, setSupportOpen] = useState(false); // หน้าต่างสนับสนุนทีมงานอย่างเดียว
  const [exclusiveOpen, setExclusiveOpen] = useState(false); // หน้าต่าง Exclusive (ป้ายยักษ์ / ข้อความขึ้นจอ)
  const [skyShow, setSkyShow] = useState<SkyShow | null>(null); // ข้อความขึ้นจอที่กำลังแสดงเหนือต้น
  // นับถอยหลังถึงวันคริสต์มาส (เวลาท้องถิ่นของผู้ใช้) คำนวณหลังโหลดเพื่อไม่ให้ต่างกันตอน SSR
  const [xmasDays, setXmasDays] = useState<number | null>(null);
  useEffect(() => {
    const now = new Date();
    const y = now.getMonth() === 11 && now.getDate() > 26 ? now.getFullYear() + 1 : now.getFullYear();
    const target = new Date(y, 11, 25).getTime();
    setXmasDays(Math.ceil((target - now.getTime()) / 86400000));
  }, []);
  // เปิด/ปิดหิมะตก จำค่าไว้ในเบราว์เซอร์ของผู้ใช้ (ถ้าเข้าไม่ได้ก็ใช้ค่าเริ่มต้น)
  const [snowOn, setSnowOn] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem("xmas-snow") === "off") setSnowOn(false);
    } catch {
      /* ไม่มีที่เก็บค่า ใช้ค่าเริ่มต้น */
    }
  }, []);
  // เพลงคลอ: เปิดไว้เป็นค่าเริ่มต้น แต่เบราว์เซอร์จะเล่นเสียงได้เมื่อผู้ใช้แตะหน้าจอครั้งแรก
  const [musicOn, setMusicOn] = useState(false);
  useEffect(() => {
    let wantMusic = true;
    try {
      wantMusic = localStorage.getItem("xmas-music") !== "off";
    } catch {
      /* ไม่มีที่เก็บค่า ใช้ค่าเริ่มต้น */
    }
    // ปุ่มเสียงอันเดียวคุมทั้งเพลงคลอและเสียงประกอบ
    setSfxMuted(!wantMusic);
    loadSfxSetting();
    if (!wantMusic) return;
    const start = () => {
      if (isMusicPlaying()) return;
      startMusic();
      setMusicOn(true);
    };
    window.addEventListener("pointerdown", start, { once: true });
    window.addEventListener("keydown", start, { once: true });
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
    };
  }, []);
  function toggleMusic() {
    const next = !isMusicPlaying();
    if (next) startMusic();
    else stopMusic();
    setMusicOn(next);
    setSfxMuted(!next);
    try {
      localStorage.setItem("xmas-music", next ? "on" : "off");
    } catch {
      /* ไม่มีที่เก็บค่า */
    }
  }
  function toggleSnow() {
    setSnowOn((v) => {
      const next = !v;
      try {
        localStorage.setItem("xmas-snow", next ? "on" : "off");
      } catch {
        /* ไม่มีที่เก็บค่า */
      }
      return next;
    });
  }
  const [inviteOpen, setInviteOpen] = useState(false);
  const [decorOpen, setDecorOpen] = useState(false);
  // แผงกิจกรรม (Event) หมู่บ้านปั้นหิมะ
  const [eventOpen, setEventOpen] = useState(false);
  const [decorFocus, setDecorFocus] = useState<Decor | null>(null);
  const prevOnline = useRef<number | null>(null);
  // โปรไฟล์ผู้เยี่ยมชม: undefined = ยังอ่านจากเครื่องไม่เสร็จ, null = ยังไม่เคยกรอก
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [profileEdit, setProfileEdit] = useState(false);
  useEffect(() => {
    setProfile(loadProfile());
  }, []);
  const [toast, setToast] = useState<{ id: number; kind: "ok" | "err"; text: string } | null>(null); // ลูกบอลที่เพิ่งแขวนจากเครื่องนี้ แสดงทันทีก่อนเซิร์ฟเวอร์ตอบ

  const treeRef = useRef<TreeSceneHandle | null>(null);
  // ห้องแชทกองไฟของจังหวัด (แตะกองไฟในลาน)
  const [campfireOpen, setCampfireOpen] = useState(false);
  const feed = useFeed(roomId);
  const { decor, refresh: refreshDecor, loaded: decorLoaded } = useDecor(roomId);
  // อันดับถูกใจของห้อง และการกดถูกใจคำอวยพร (กดได้ครั้งเดียวต่อคนต่อชิ้น)
  const { board, refresh: refreshBoard } = useBoard(roomId);
  const [likedWishes, setLikedWishes] = useState<Set<string>>(new Set());
  async function likeWish(id: string) {
    setLikedWishes((s) => new Set(s).add(id));
    try {
      await fetch("/api/christmas/ornament/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, id, clientId: getClientId() }),
      });
    } catch {
      /* ลองใหม่ภายหลัง */
    }
    refreshBoard();
  }
  // ตุ๊กตาหิมะที่เพิ่งมาถึงห้อง (ของคนอื่นหรือของเราเอง) จะมีแสงและแจ้งเตือนให้ทุกคนเห็น
  const seenDecor = useRef<Set<string> | null>(null);
  // ตุ๊กตาที่ผู้ใช้เพิ่งชำระเงิน: เมื่อขึ้นบนฉากจะพากล้องไปหาและชี้ให้เห็น
  const pendingLocate = useRef<{ kind: "decor" | "giant"; name: string; at: number } | null>(null);
  const seenGiants = useRef<Set<string> | null>(null);
  // ---------- การ์ด "กำลังทำรายการ" ----------
  const [works, setWorks] = useState<Work[]>([]);
  const worksRef = useRef(works);
  const giftWork = useRef<string | null>(null);
  worksRef.current = works;
  const dropWork = useCallback((id: string) => setWorks((ws) => ws.filter((w) => w.id !== id)), []);
  const startWork = useCallback((w: { title: string; steps: string[]; step?: number; wait?: WorkWait }) => {
    const id = `w${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    setWorks((ws) => [...ws.filter((x) => !x.done), { ...w, id, step: w.step ?? 0, startedAt: Date.now() }].slice(-3));
    // ช้ากว่าปกติ: บอกให้สบายใจว่าระบบบันทึกไว้แล้ว (ไม่ปล่อยให้หมุนเงียบ ๆ)
    window.setTimeout(() => setWorks((ws) => ws.map((x) => (x.id === id && !x.done ? { ...x, slow: true } : x))), 45000);
    return id;
  }, []);
  const finishWork = useCallback(
    (id: string, title: string, note?: string) => {
      setWorks((ws) => ws.map((x) => (x.id === id ? { ...x, done: true, slow: false, until: undefined, step: x.steps.length, title, note } : x)));
      window.setTimeout(() => dropWork(id), 3200);
    },
    [dropWork],
  );
  // ของที่จ่ายแล้วขึ้นลานหรือยัง: เช็กจากข้อมูลล่าสุดทุกครั้งที่ตุ๊กตาหรือสถานะห้องเปลี่ยน
  useEffect(() => {
    for (const w of works) {
      if (w.done || !w.wait) continue;
      const { kind, name, at } = w.wait;
      if (kind === "decor" && decor.some((d) => d.name === name && d.createdAt >= at - 120000)) {
        finishWork(w.id, "ตุ๊กตาหิมะ Exclusive ขึ้นลานแล้ว", "กล้องกำลังพาไปดูตุ๊กตาของคุณ");
      } else if (kind === "giant" && state?.giants.some((g) => g.name === name && g.paidAt >= at - 120000)) {
        finishWork(w.id, "บ้านหิมะ Exclusive ขึ้นป้ายแล้ว", "กล้องกำลังพาไปดูบ้านของคุณ");
      } else if (kind === "message" && state) {
        const ev = state.events.filter((e) => e.by === name && e.startAt >= at - 60000).sort((a, b) => b.startAt - a.startAt)[0];
        if (!ev) continue;
        const wait = ev.startAt - serverNow();
        if (wait > 1000) {
          const until = Date.now() + wait;
          if (!w.until || Math.abs(w.until - until) > 1500) {
            setWorks((ws) => ws.map((x) => (x.id === w.id ? { ...x, until, step: 2, title: "ข้อความของคุณเข้าคิวขึ้นจอแล้ว" } : x)));
          }
        } else {
          finishWork(w.id, "ข้อความของคุณกำลังขึ้นบนท้องฟ้า", "มองขึ้นไปเหนือต้นคริสต์มาสได้เลย");
        }
      }
    }
  }, [works, decor, state, serverNow, finishWork]);
  // ระหว่างรอของที่จ่ายแล้วขึ้นลาน: ดึงข้อมูลใหม่ทุก 4 วินาที (เฉพาะช่วงนี้) และนับถอยหลังคิวจนถึงเวลา
  const waiting = works.some((w) => !w.done && w.wait);
  useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => {
      const ws = worksRef.current.filter((w) => !w.done && w.wait);
      if (ws.some((w) => w.wait!.kind === "decor")) void refreshDecor();
      if (ws.some((w) => w.wait!.kind !== "decor" && !(w.until && w.until > Date.now() + 2000))) pollNowRef.current();
      // คิวข้อความ: ถึงเวลาแล้วปิดการ์ดได้เลย ไม่ต้องรอรอบดึงข้อมูล
      for (const w of ws) if (w.until && w.until <= Date.now()) finishWork(w.id, "ข้อความของคุณกำลังขึ้นบนท้องฟ้า", "มองขึ้นไปเหนือต้นคริสต์มาสได้เลย");
    }, 4000);
    return () => window.clearInterval(id);
  }, [waiting, refreshDecor, finishWork]);
  useEffect(() => {
    if (!decorLoaded) return;
    if (seenDecor.current === null) {
      seenDecor.current = new Set(decor.map((d) => d.id));
      return;
    }
    const fresh = decor.filter((d) => !seenDecor.current!.has(d.id));
    fresh.forEach((d) => seenDecor.current!.add(d.id));
    const want = pendingLocate.current;
    if (want?.kind === "decor") {
      const mine = decor
        .filter((d) => d.name === want.name && d.createdAt >= want.at - 120000)
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (mine) {
        treeRef.current?.locate({ kind: "decor", slot: mine.slot });
        pendingLocate.current = null;
      }
    }
    if (fresh.length === 0) return;
    fresh.slice(0, 3).forEach((d) => treeRef.current?.highlightDecor(d.slot));
    notifyRef.current(
      "ok",
      fresh.length === 1 ? `${fresh[0].name} วางตุ๊กตาหิมะที่ช่อง ${fresh[0].slot + 1} แล้ว` : `มีตุ๊กตาหิมะใหม่ ${fresh.length} ตัวในห้องนี้`,
    );
  }, [decor, decorLoaded]);
  // ตุ๊กตายักษ์ที่เพิ่งขึ้นป้ายในห้อง: ถ้าเป็นของผู้ใช้ที่เพิ่งชำระ พากล้องไปหา
  useEffect(() => {
    if (!state) return;
    const keyOf = (g: { spot: number; paidAt: number }) => `${g.spot}:${g.paidAt}`;
    if (seenGiants.current === null) {
      seenGiants.current = new Set(state.giants.map(keyOf));
      return;
    }
    const fresh = state.giants.filter((g) => !seenGiants.current!.has(keyOf(g)));
    fresh.forEach((g) => seenGiants.current!.add(keyOf(g)));
    const want = pendingLocate.current;
    if (want?.kind === "giant") {
      const mine = state.giants
        .filter((g) => g.name === want.name && g.paidAt >= want.at - 120000)
        .sort((a, b) => b.paidAt - a.paidAt)[0];
      if (mine) {
        treeRef.current?.locate({ kind: "giant", spot: mine.spot });
        pendingLocate.current = null;
      }
    }
  }, [state]);
  const [decorSlot, setDecorSlot] = useState<number | null>(null);
  const [markerSlot, setMarkerSlot] = useState<number | null>(null);
  // โหมดเลือกช่องวางตุ๊กตาบนฉาก (เปิดจากปุ่ม "บนฉาก" ในหน้าตกแต่ง) และข้อความสถานะของช่องที่แตะ
  const [pickMode, setPickMode] = useState(false);
  // เลือกจุดตั้งบ้าน Exclusive บนฉาก: ช่องที่ถูกซื้อ/จองไว้ ช่องที่แตะ และช่องที่ยืนยันแล้ว (ส่งกลับให้หน้าต่าง Exclusive)
  const [giantPick, setGiantPick] = useState<{ taken: number[]; held: number[]; spot: number | null } | null>(null);
  // ไปทำอย่างอื่นที่ต้องแตะฉาก (โซน เลือกช่อง แต่งการ์ด/ตุ๊กตา ดูลูกบอล) = ออกจากโหมดปาหิมะ
  useEffect(() => {
    if (zoneOpen || pickMode || giantPick !== null || studioOpen || decorOpen || focus) setSnowPlay(false);
  }, [zoneOpen, pickMode, giantPick, studioOpen, decorOpen, focus]);
  // เช่นเดียวกับโหมดเดินสำรวจ: ไปทำอย่างอื่นที่ต้องใช้กล้องหรือแตะฉาก = ออกจากโหมดเดิน
  useEffect(() => {
    if (zoneOpen || pickMode || giantPick !== null || studioOpen || decorOpen || focus || snowPlay) treeRef.current?.explore(false);
  }, [zoneOpen, pickMode, giantPick, studioOpen, decorOpen, focus, snowPlay]);
  const [giantPicked, setGiantPicked] = useState<{ spot: number; at: number } | null>(null);
  const [pickNote, setPickNote] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  // แผงแขวนลูกบอลเปิดได้เฉพาะตอนเลือกแขวน ปิดเองเมื่อเข้าโซนหรือโต๊ะการ์ด
  useEffect(() => {
    if (zoneOpen || studioOpen) setSheetOpen(false);
  }, [zoneOpen, studioOpen]);
  // ลูกศรซ้าย/ขวาบนคีย์บอร์ดเลื่อนชมกำแพงในหมู่บ้าน
  useEffect(() => {
    if (!zoneOpen) {
      setZoneStop(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "ArrowRight") treeRef.current?.zoneStep(1);
      if (e.key === "ArrowLeft") treeRef.current?.zoneStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoneOpen]);
  // ป้ายชี้การ์ดในโซนตามตำแหน่งบนจอ อัปเดตระหว่างกล้องบินไปที่โซน
  useEffect(() => {
    if (!zoneOpen) {
      setZonePins([]);
      return;
    }
    let raf = 0;
    let lastKey = "";
    const tick = () => {
      // การ์ดในหมู่บ้านแตะเปิดได้โดยตรง ป้ายบนจอจึงมีเฉพาะการ์ดของเรา (ชี้ทางเมื่ออยู่นอกจอ)
      const list = treeRef.current?.zoneSlots(mineIds) ?? [];
      const key = list.map((p) => `${Math.round(p.x)},${Math.round(p.y)},${p.visible ? 1 : 0}`).join("|");
      if (key !== lastKey) {
        lastKey = key;
        setZonePins(list);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [zoneOpen, cards, mineIds]);
  const [exclusiveDraft, setExclusiveDraft] = useState<DecorDraft | null>(null); // ตุ๊กตา Exclusive ที่รอชำระเงิน
  const [shareOf, setShareOf] = useState<ShareSubject | null>(null); // สิ่งที่กำลังแชร์ (ลูกบอล การ์ด หรือตุ๊กตาหิมะ)
  // ของที่เพิ่งทำเสร็จ: ชวนแชร์ทันทีตอนที่ยังภูมิใจอยู่ ไม่ต้องให้ไปหาปุ่มแชร์เอง
  const [justMade, setJustMade] = useState<ShareSubject | null>(null);
  // กล้องพาทัวร์ลาน: เล่นให้ผู้ใช้ใหม่ดูครั้งเดียวหลังทำการ์ดใบแรกเสร็จ
  const [tour, setTour] = useState({ on: false, step: 0, total: 0, caption: "" });
  // สิ่งที่รอขึ้นหลังทัวร์จบ (ผู้ใช้ใหม่ทำการ์ดใบแรกเสร็จแล้วพาทัวร์ก่อน)
  const afterTourRef = useRef<ShareSubject | null>(null);
  const tourOnRef = useRef(false);

  // ความเคลื่อนไหวสด ๆ ในห้อง: บอกเบา ๆ ว่ามีคนมาแขวนเพิ่ม
  // รวมหลายคนในช่วงสั้น ๆ ให้เป็นบรรทัดเดียว ไม่ให้เด้งรัว ๆ จนรำคาญ
  const [activity, setActivity] = useState<{ id: number; n: number; who: string; at: number }[]>([]);
  const mineJustHung = useRef(new Set<string>()); // ลูกที่เราเพิ่งแขวนเอง ไม่ต้องบอกตัวเอง
  const pushActivity = useCallback((n: number, who: string) => {
    const now = Date.now();
    setActivity((list) => {
      const last = list[list.length - 1];
      // ภายใน 7 วินาที รวมกับบรรทัดเดิมแทนที่จะขึ้นใหม่
      if (last && now - last.at < 7000) {
        const merged = { ...last, n: last.n + n, who: last.n + n > 1 ? "" : who, at: now };
        return [...list.slice(0, -1), merged];
      }
      return [...list, { id: now, n, who, at: now }].slice(-2);
    });
  }, []);
  // บรรทัดที่เก่ากว่า 6 วินาทีหายไปเอง
  useEffect(() => {
    if (!activity.length) return;
    const t = setTimeout(() => setActivity((l) => l.filter((a) => Date.now() - a.at < 6000)), 1200);
    return () => clearTimeout(t);
  }, [activity]);

  // ป้ายชวนแชร์หายเองใน 14 วินาที ถ้ายังไม่กด
  useEffect(() => {
    if (!justMade) return;
    const t = setTimeout(() => setJustMade(null), 14000);
    return () => clearTimeout(t);
  }, [justMade]);

  // คู่มือการใช้งาน: เปิดอัตโนมัติครั้งแรกหลังของขวัญเปิดและตั้งชื่อแล้ว เปิดซ้ำได้จากปุ่ม "?"
  const [guideOn, setGuideOn] = useState(false);
  const [giftDone, setGiftDone] = useState(false);
  const [sceneReady, setSceneReady] = useState(false); // ฉาก 3 มิติพร้อมรับคำสั่ง (เช่น ฉลอง)
  // ความสูงของแถบเมนูล่างจริง (บนมือถือชื่อปุ่มอาจขึ้นสองบรรทัด) ใช้วางแถบควบคุมอื่นให้อยู่เหนือเมนูพอดีไม่ทับกัน
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".xmas-actions");
    if (!nav) return;
    const apply = () => {
      const top = nav.getBoundingClientRect().top;
      const gap = Math.max(60, Math.round(window.innerHeight - top + 10));
      document.documentElement.style.setProperty("--xmas-dock", `${gap}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(nav);
    window.addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, []);
  // กด Esc ปิดหน้าต่างบนสุดเสมอ โดยกดปุ่มปิดของหน้าต่างนั้นเอง (หรือฉากหลัง) จึงใช้ขั้นตอนปิดเดิมของแต่ละหน้าต่าง
  // หน้าต่างที่ดัก Esc เองอยู่แล้ว (Exclusive สนับสนุน โซนคำอวยพร) ปล่อยให้จัดการเอง
  const escSkipRef = useRef(false);
  escSkipRef.current = !!zoneReveal || zoneList || supportOpen || exclusiveOpen;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || escSkipRef.current) return;
      // กำลังพิมพ์อยู่: Esc แค่ออกจากช่องพิมพ์ ไม่ปิดหน้าต่างจนงานที่ทำหาย
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable)) {
        a.blur();
        return;
      }
      const shown = [...document.querySelectorAll<HTMLElement>('[role="dialog"], .xmas-feed.is-open, .xmas-rank-panel.is-open')].filter((d) => d.getClientRects().length > 0);
      // หน้าต่างแบบ modal (บังทั้งจอ) อยู่บนสุดเสมอ ไม่ว่าจะอยู่ตรงไหนในหน้า จึงปิดก่อนแผงทั่วไป
      const modals = shown.filter((d) => d.getAttribute("aria-modal") === "true");
      const top = modals.length ? modals[modals.length - 1] : shown[shown.length - 1];
      if (!top) {
        // ไม่มีหน้าต่างเปิดอยู่ แต่กล้องไปดูโซน บ้าน หรือลูกบอลอยู่: Esc = กลับมุมเดิม
        const home = [...document.querySelectorAll<HTMLElement>("[data-esc-home]")].find((b) => b.getClientRects().length > 0);
        if (home) {
          e.preventDefault();
          home.click();
        }
        return;
      }
      const close = top.querySelector<HTMLElement>(
        'button[aria-label^="ปิด"], .xmas-form-close, .xmas-giant-close, .xmas-rank-close, .xz-close, .xg-link, [data-esc-home]',
      );
      const back = top.parentElement?.getAttribute("role") === "presentation" ? top.parentElement : null;
      const target = close ?? back;
      if (!target) return;
      e.preventDefault();
      target.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [celebrateOpen, setCelebrateOpen] = useState(false); // หน้าต่างฉลองต้นครบ 999 คำอวยพร
  const [celebrateMsg, setCelebrateMsg] = useState("");
  useEffect(() => {
    if (document.documentElement.dataset.giftDone === "1") setGiftDone(true);
    const on = () => setGiftDone(true);
    window.addEventListener("xmas-gift-done", on);
    return () => window.removeEventListener("xmas-gift-done", on);
  }, []);
  useEffect(() => {
    if (!giftDone || !profile) return;
    try {
      if (localStorage.getItem("xmas-guide-v1") !== "1") setGuideOn(true);
    } catch {
      /* ไม่เป็นไร */
    }
  }, [giftDone, profile]);
  const finishGuide = useCallback(() => {
    setGuideOn(false);
    try {
      localStorage.setItem("xmas-guide-v1", "1");
    } catch {
      /* ไม่เป็นไร */
    }
  }, []);
  const played = useRef(new Set<string>());
  const pollNowRef = useRef<() => void>(() => {});
  const pushActivityRef = useRef<(n: number, who: string) => void>(() => {});

  // ---------- โหลดสถานะกลางเป็นระยะ ----------
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let fails = 0;
    let paused = false;
    stateRef.current = null; // เปลี่ยนห้อง: เริ่มโหลดรายการใหม่ทั้งหมด
    let freshNext = false;
    // หลังผู้ใช้ชำระเงิน: ดึงสถานะทันทีแบบไม่ใช้แคช ไม่ต้องรอรอบถัดไป
    pollNowRef.current = () => {
      if (stopped) return;
      freshNext = true;
      clearTimeout(timer);
      paused = false;
      void poll();
    };
    async function poll() {
      try {
        // มีรายการอยู่แล้ว: ขอเฉพาะลูกใหม่ (ถ้ามีการลบ เซิร์ฟเวอร์จะส่งทั้งหมดกลับมาเอง)
        const prev = stateRef.current;
        const q = prev && prev.cut !== undefined ? `&have=${prev.ornaments.length}&cut=${prev.cut}` : "";
        const f = freshNext ? `&f=${Date.now()}` : "";
        freshNext = false;
        const res = await fetch(`/api/christmas/state?room=${roomId}${q}${f}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as ChristmasState;
        if (next.added && prev) {
          const seen = new Set(prev.ornaments.map((o) => o.id));
          const fresh = next.added.filter((o) => !seen.has(o.id));
          next.ornaments = fresh.length ? [...fresh, ...prev.ornaments] : prev.ornaments;
          // ลูกของคนอื่นเท่านั้น (ของเราเองมีป้ายชวนแชร์ขึ้นให้อยู่แล้ว)
          const others = fresh.filter((o) => !mineJustHung.current.has(o.id));
          if (others.length) pushActivityRef.current(others.length, others[0].name);
        }
        delete next.added;
        stateRef.current = next;
        setState(next);
        setLoadError(false);
        fails = 0;
      } catch {
        setLoadError(true);
        fails++;
      } finally {
        const d = nextDelay(POLL_MS, fails);
        if (stopped) return;
        clearTimeout(timer); // กันรอบซ้อนตอนมีการดึงทันที (pollNow) ระหว่างรอบปกติ
        if (d === null) paused = true;
        else timer = setTimeout(poll, d);
      }
    }
    // กลับมาที่แท็บ: ดึงข้อมูลทันที
    const onVis = () => {
      if (!document.hidden && paused && !stopped) {
        paused = false;
        poll();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // ---------- แจ้งว่ายังอยู่ในห้อง และรับจำนวนคนออนไลน์ ----------
  useEffect(() => {
    let clientId = "";
    try {
      clientId = localStorage.getItem("xmas-client") ?? "";
      if (!clientId) {
        clientId = crypto.randomUUID();
        localStorage.setItem("xmas-client", clientId);
      }
    } catch {
      clientId = crypto.randomUUID();
    }
    let stopped = false;
    let paused = false;
    let fails = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function beat() {
      try {
        const res = await fetch("/api/christmas/presence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room: roomId, clientId }),
        });
        const data = (await res.json()) as { full?: boolean; count?: number; capacity?: number };
        if (data.full) {
          // ห้องเต็ม ส่งไปเลือกห้องอื่น
          markInternalNav();
          router.replace(`/Christmas?full=${roomId}`);
          return;
        }
        if (typeof data.count === "number") {
          // เพื่อนเข้าห้องเพิ่ม: แจ้งเตือนเมื่อจำนวนคนเพิ่มขึ้น (ไม่แจ้งตอนโหลดครั้งแรก)
          if (prevOnline.current !== null && data.count > prevOnline.current) {
            const diff = data.count - prevOnline.current;
            notifyRef.current("ok", diff === 1 ? "มีเพื่อนเข้าห้องเพิ่ม 1 คน" : `มีเพื่อนเข้าห้องเพิ่ม ${diff} คน`);
          }
          prevOnline.current = data.count;
          setOnline({ count: data.count, capacity: data.capacity ?? 150 });
        }
        fails = res.ok ? 0 : fails + 1;
      } catch {
        fails++; // ลองใหม่รอบถัดไป
      } finally {
        // จอถูกซ่อน: หยุดแจ้งว่าอยู่ในห้อง (คนที่ปิดจอทิ้งไว้จะหลุดจากจำนวนคนออนไลน์เอง)
        const d = nextDelay(30000, fails);
        if (!stopped) {
          if (d === null) paused = true;
          else timer = setTimeout(beat, Math.min(d, 60000));
        }
      }
    }
    const onVis = () => {
      if (!document.hidden && paused && !stopped) {
        paused = false;
        beat();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    beat();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [roomId, router]);

  // ---------- เล่นคิวพลุและข้อความให้ทุกคนพร้อมกัน ----------
  useEffect(() => {
    const id = setInterval(() => {
      if (!state) return;
      const now = serverNow();
      for (const ev of state.events) {
        if (played.current.has(ev.id)) continue;
        const end = ev.startAt + ev.duration;
        if (now >= end) {
          played.current.add(ev.id); // พลาดคิวไปแล้ว ข้ามไป
          continue;
        }
        if (now < ev.startAt) continue;
        played.current.add(ev.id);
        playEvent(ev);
      }
    }, 200);
    return () => clearInterval(id);
    // playEvent ใช้ ref เท่านั้น
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, serverNow]);

  const playEvent = useCallback((ev: ShowEvent) => {
    if (ev.kind === "firework") {
      treeRef.current?.launchFirework(ev.color);
      return;
    }
    // ข้อความขึ้นจอแสดงเพียงที่เดียวเหนือต้นไม้ (ไม่ซ้ำกับแถบข้อความ)
    setSkyShow({ id: ev.id, text: ev.text, by: ev.by, style: parseSkyStyle(ev.style, ev.theme), duration: Math.max(ev.duration, 6000) });
  }, []);

  // ตอนพัฒนา: สั่งแสดงข้อความขึ้นจอจากคอนโซล เพื่อตรวจทุกธีมโดยไม่ต้องชำระเงิน
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __skyShow?: unknown }).__skyShow = (style: Record<string, string> = {}, text = "ขอให้ทุกคนมีความสุขมาก ๆ ในวันคริสต์มาสปีนี้", by = "ทดสอบ") =>
      setSkyShow({ id: String(Date.now()), text, by, style: parseSkyStyle(style), duration: 10000 });
  }, []);

  // ภารกิจ 999: เด้งบอกเองครั้งเดียวต่อการเข้าห้อง (หลังเข้ามาสักพัก ไม่มีหน้าต่างอื่นเปิด และไม่อยู่ระหว่างแนะนำการใช้งาน)
  const missionBusy = useRef(true);
  useEffect(() => {
    if (!sceneReady) return;
    let key = "";
    try {
      key = `xmas-mission-${room.id}`;
      if (sessionStorage.getItem(key)) return;
    } catch {
      /* ไม่มี sessionStorage ก็แสดงตามปกติ */
    }
    let closeT = 0;
    const openT = window.setTimeout(() => {
      if (missionBusy.current) return;
      try {
        sessionStorage.setItem(key, "1");
      } catch {
        /* ไม่เป็นไร */
      }
      setMissionOpen(true);
      closeT = window.setTimeout(() => setMissionOpen(false), 10000);
    }, 15000);
    return () => {
      window.clearTimeout(openT);
      window.clearTimeout(closeT);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneReady]);

  // ---------- รวมลูกบอลจากเซิร์ฟเวอร์กับที่เพิ่งแขวนเอง ----------
  const ornaments = useMemo(() => {
    const map = new Map<string, Ornament>();
    for (const o of state?.ornaments ?? []) map.set(o.id, o);
    for (const o of local) map.set(o.id, o);
    return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [state, local]);

  // ---------- จำนวนคำอวยพรบนต้น (0–999) ออร่าบนต้นไต่ขึ้นตามเปอร์เซ็นต์นี้ ----------
  const hung = Math.min(ornaments.length, TREE_CAPACITY); // ลูกบนต้นที่กำลังแขวน
  const hungPct = Math.floor((hung / TREE_CAPACITY) * 100);
  const rounds = state?.rounds ?? 0; // ต้นที่แขวนเต็มไปแล้วในห้องนี้
  const grand = state?.grand ?? hung; // ยอดรวมทุกต้น
  // ลูกบอลของเราในห้องนี้ (ใหม่สุดก่อน) และลำดับที่ของแต่ละลูกบนต้น (ลูกแรกที่แขวน = 1)
  const myInRoom = useMemo(() => ornaments.filter((o) => myOrns.has(o.id)), [ornaments, myOrns]);
  const orderOf = useMemo(() => {
    const m = new Map<string, number>();
    [...ornaments].sort((a, b) => a.createdAt - b.createdAt).forEach((o, i) => m.set(o.id, i + 1));
    return m;
  }, [ornaments]);
  const focusMine = !!focus && myOrns.has(focus.id);
  function openMyOrnament(id?: string) {
    const list = myInRoom;
    if (list.length === 0) return;
    const target = id ? list.find((o) => o.id === id) : list[myOrnIdx % list.length];
    if (!target) return;
    if (!id) setMyOrnIdx((i) => i + 1);
    setMissionOpen(false);
    setFocus(target);
  }
  // ต้นเต็มก็ปลูกต้นใหม่แล้วแขวนต่อ จะตันก็ต่อเมื่อครบเพดานทั้งห้องจริง ๆ
  const treeFull = rounds >= MAX_TREES;
  missionBusy.current = guideOn || !giftDone || !profile || studioOpen || chooseOpen || sheetOpen || zoneOpen || inviteOpen || decorOpen || exclusiveOpen || supportOpen || profileEdit || feedOpen || rankOpen || !!focus || !!shareOf || !!sharedCard || pickMode || giantPick !== null || doorGo || celebrateOpen;
  // ต้นครบ 999 คำอวยพร: ฉลองทั้งห้อง (แต่ละเครื่องเห็นครั้งเดียว) พร้อมข้อความจากแอดมิน
  useEffect(() => {
    // ฉลองทุกครั้งที่มีต้นเต็มเพิ่มหนึ่งต้น (เครื่องเดียวเห็นครั้งเดียวต่อหนึ่งต้น)
    if (rounds < 1 || !giftDone || !sceneReady) return;
    const key = `xmas-celebrated-${roomId}-r${rounds}`;
    try {
      if (localStorage.getItem(key) === "1") return;
      localStorage.setItem(key, "1");
    } catch {
      /* ไม่เป็นไร */
    }
    // เห็นพลุและออร่าพุ่งรอบต้นก่อน แล้วข้อความจากแอดมินค่อยขึ้นตามมา
    treeRef.current?.celebrate();
    sfx("cheer");
    // เปิดฉากฉลองเกือบทันที ตัวคอมโพเนนต์จัดจังหวะเอง (แถบดำ เลขนับขึ้น แล้วค่อยมีแผง)
    window.setTimeout(() => setCelebrateOpen(true), 500);
    fetch("/api/christmas/config")
      .then((r) => r.json())
      .then((c: { celebrateMessage?: string }) => setCelebrateMsg(c.celebrateMessage ?? ""))
      .catch(() => {});
  }, [rounds, giftDone, sceneReady, roomId]);


  // ---------- ฟอร์มแขวนลูกบอล ----------
  const [form, setForm] = useState<{ name: string; wish: string; color: OrnamentColor; hex?: string; finish: OrnamentFinish; shape: OrnamentShape }>({
    name: "",
    wish: "",
    color: "gold",
    finish: "gloss",
    shape: "ball",
  });
  const [submitting, setSubmitting] = useState(false);
  const [wishTab, setWishTab] = useState<"color" | "shape" | "text">("color");
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  // สิทธิ์ที่เหลือในห้องนี้ (นับที่เซิร์ฟเวอร์ รีเฟรชก็ไม่ได้สิทธิ์ใหม่): ลูกบอลคนละ 3 ลูก การ์ดคนละ 3 ใบ
  const [ornLeft, setOrnLeft] = useState<number | null>(null);
  const [cardLeft, setCardLeft] = useState<number | null>(null);
  const [ornLimit, setOrnLimit] = useState(3);
  const [cardLimit, setCardLimit] = useState(3);
  const refreshQuota = useCallback(() => {
    const cid = getClientId();
    // รูปทรงพิเศษที่เครื่องนี้แลกไว้แล้ว (เซิร์ฟเวอร์เป็นคนบอก ไม่เชื่อค่าในเครื่อง)
    fetch(`/api/christmas/shop?room=${roomId}&clientId=${encodeURIComponent(cid)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { owned?: string[] }) => Array.isArray(d.owned) && setOwnedShapes(d.owned))
      .catch(() => {});
    fetch(`/api/christmas/ornament?room=${roomId}&clientId=${encodeURIComponent(cid)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { left?: number; limit?: number }) => {
        if (typeof d.left === "number") setOrnLeft(d.left);
        if (typeof d.limit === "number") setOrnLimit(d.limit);
      })
      .catch(() => {});
    fetch(`/api/christmas/card?room=${roomId}&clientId=${encodeURIComponent(cid)}&size=1`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { left?: number; limit?: number }) => {
        if (typeof d.left === "number") setCardLeft(d.left);
        if (typeof d.limit === "number") setCardLimit(d.limit);
      })
      .catch(() => {});
  }, [roomId]);
  useEffect(() => {
    refreshQuota();
  }, [refreshQuota, acts.ornamentQuota, acts.cardQuota]);
  useEffect(() => {
    const off = onCoins(setCoins);
    void refreshCoins();
    const bye = () => flushCoins();
    window.addEventListener("pagehide", bye);
    return () => {
      off();
      flushCoins();
      window.removeEventListener("pagehide", bye);
    };
  }, []);
  const ornDone = ornLeft === 0;

  // ชื่อในฟอร์มเริ่มจากโปรไฟล์ ถ้ายังไม่ได้พิมพ์เอง
  useEffect(() => {
    if (profile?.name) setForm((f) => (f.name ? f : { ...f, name: profile.name }));
  }, [profile]);
  const previewData: Preview = pick ? { ...pick, color: ornamentHex(form), shape: form.shape } : null;

  async function hang(e: FormEvent) {
    e.preventDefault();
    if (ornDone) {
      setMessage({ kind: "err", text: `แขวนครบ ${ornLimit} ลูกในห้องนี้แล้ว ลองไปอวยพรจังหวัดอื่นดูนะ` });
      return;
    }
    if (!form.name.trim()) {
      setWishTab("text");
      setMessage({ kind: "err", text: "กรุณาใส่ชื่อที่จะแสดงบนลูกบอล" });
      return;
    }
    if (!pick) {
      setMessage({ kind: "err", text: "แตะที่ต้นคริสต์มาสเพื่อเลือกตำแหน่งก่อน" });
      notify("err", "แตะที่ต้นคริสต์มาสเพื่อเลือกตำแหน่งก่อน");
      return;
    }
    setSubmitting(true);
    setMessage(null);
    const wid = startWork({ title: "กำลังแขวนคำอวยพรของคุณ", steps: ["ส่งคำอวยพร", "แขวนบนต้น"] });
    try {
      const res = await fetch("/api/christmas/ornament", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, ...pick, room: roomId, clientId: getClientId(), social: profile?.social ?? {} }),
      });
      const data = await readJson<{ error?: string; ornament?: Ornament; left?: number; limit?: number }>(res);
      if (typeof data.left === "number") setOrnLeft(data.left);
      if (typeof data.limit === "number") setOrnLimit(data.limit);
      if (!res.ok || !data.ornament) throw new Error(data.error ?? "แขวนไม่สำเร็จ");
      setLocal((l) => [data.ornament!, ...l].slice(0, 20));
      rememberMyOrnament(data.ornament.id);
      mineJustHung.current.add(data.ornament.id);
      setMyOrns(myOrnamentIds());
      const leftNow = typeof data.left === "number" ? data.left : null;
      sfx("hang");
      finishWork(wid, "แขวนคำอวยพรบนต้นแล้ว", leftNow === null ? undefined : leftNow > 0 ? `แขวนได้อีก ${leftNow} ลูกในห้องนี้` : "ครบสิทธิ์ในห้องนี้แล้ว ขอบคุณนะ");
      setJustMade({ kind: "ornament", ornament: data.ornament });
      setPick(null);
      setForm((f) => ({ ...f, wish: "" }));
      setMessage({ kind: "ok", text: "แขวนลูกบอลของคุณแล้ว" });
      setSheetOpen(false);
    } catch (err) {
      dropWork(wid);
      setMessage({ kind: "err", text: err instanceof Error ? err.message : "เกิดข้อผิดพลาด" });
      notify("err", err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setSubmitting(false);
    }
  }

  // แตะต้นคริสต์มาสตรงไหนก็เปิดหน้าแขวนคำอวยพรทันที ไม่ต้องกดปุ่มก่อน
  const onPick = useCallback((height: number, angle: number) => {
    setPick({ height, angle });
    setFocus(null);
    setSheetOpen(true);
  }, []);

  // ---------- การ์ดอวยพร: โต๊ะออกแบบ โซนคำอวยพร ----------
  function saveProfileAndClose(p: Profile) {
    const first = profile === null; // ตั้งชื่อครั้งแรก: จางไปโต๊ะออกแบบการ์ดต่อทันที
    saveProfile(p);
    setProfile(p);
    setProfileEdit(false);
    if (!first) return;
    setLeavingOnboard(true);
    setTimeout(() => {
      setLeavingOnboard(false);
      setStudioMandatory(true);
      setStudioEnter(true);
      setStudioOpen(true);
    }, 620);
  }

  // ลิงก์แชร์การ์ด: ?card=<id> เปิดการ์ดนั้นก่อนเข้าร่วมห้อง
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("card");
    if (!id) return;
    fetch(`/api/christmas/card?room=${roomId}&id=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { card?: CardRecord } | null) => {
        if (d?.card) setSharedCard(d.card);
      })
      .catch(() => undefined);
  }, [roomId]);

  // การ์ดใหม่สุด (ที่แขวนบนรั้วในฉาก) และจำนวนทั้งหมดของห้อง
  const refreshCards = useCallback(async () => {
    setCardsLoading(true);
    try {
      // หมู่บ้านแขวนได้มากกว่า 1,000 ใบ แต่ API ส่งได้หน้าละ 300 ใบ จึงโหลดต่อกันจนครบที่แขวนได้
      const PAGE = 300;
      const all: CardListItem[] = [];
      let total = 0;
      for (let page = 1; page <= Math.ceil(ZONE_CAPACITY / PAGE); page++) {
        const res = await fetch(`/api/christmas/card?room=${roomId}&size=${PAGE}&page=${page}&light=wall`, { cache: "no-store" });
        const data = (await res.json()) as { cards?: CardListItem[]; total?: number };
        if (typeof data.total === "number") total = data.total;
        all.push(...(data.cards ?? []));
        if (!data.cards || data.cards.length < PAGE || all.length >= Math.min(total, ZONE_CAPACITY)) break;
      }
      setCards(all.slice(0, ZONE_CAPACITY));
      setZoneTotal(total);
    } catch {
      /* ลองใหม่รอบถัดไป */
    } finally {
      setCardsLoading(false);
    }
  }, [roomId]);
  useEffect(() => {
    refreshCards();
  }, [refreshCards]);

  // ขอการ์ดเต็มใบจากเซิร์ฟเวอร์ (รายการที่โหลดไว้มีแค่ข้อมูลซอง)
  const fetchCard = useCallback(
    async (id: string): Promise<CardRecord | null> => {
      try {
        const res = await fetch(`/api/christmas/card?room=${roomId}&id=${encodeURIComponent(id)}`, { cache: "no-store" });
        const data = (await res.json()) as { card?: CardRecord; error?: string };
        if (data.card) return data.card;
        notifyRef.current("err", data.error ?? "เปิดการ์ดใบนี้ไม่ได้ ลองใหม่อีกครั้ง");
      } catch {
        notifyRef.current("err", "เปิดการ์ดไม่สำเร็จ ลองใหม่อีกครั้ง");
      }
      return null;
    },
    [roomId],
  );

  // กดซองบนกำแพงในฉาก: ขอตัวเต็มแล้วเปิดอ่าน
  const openCard = useCallback(
    async (id: string) => {
      setCardOpening(true);
      const c = await fetchCard(id);
      setCardOpening(false);
      if (c) setZoneReveal(c);
    },
    [fetchCard],
  );

  // รายการทั้งหมดในโซน: โหลดทีละ 60 ใบ ตามที่ผู้ใช้กดขอเพิ่ม
  const loadZone = useCallback(
    async (page: number) => {
      setZoneBusy(true);
      try {
        const res = await fetch(`/api/christmas/card?room=${roomId}&size=60&page=${page}&light=list`, { cache: "no-store" });
        const data = (await res.json()) as { cards?: CardListItem[]; total?: number };
        if (data.cards) {
          const incoming = data.cards;
          setZoneAll((prev) => (page === 1 ? incoming : [...prev, ...incoming.filter((c) => !prev.some((p) => p.id === c.id))]));
          setZonePage(page);
        }
        if (typeof data.total === "number") setZoneTotal(data.total);
      } catch {
        /* ลองกดอีกครั้ง */
      } finally {
        setZoneBusy(false);
      }
    },
    [roomId],
  );
  useEffect(() => {
    if (zoneList) loadZone(1);
  }, [zoneList, loadZone]);
  // ขณะเปิดโซนคำอวยพรให้รีเฟรชรายการทุก 15 วินาที
  useEffect(() => {
    if (!zoneOpen) return;
    refreshCards();
    const t = setInterval(refreshCards, 15000);
    return () => clearInterval(t);
  }, [zoneOpen, refreshCards]);

  async function likeCard(id: string) {
    if (likedWishes.has(id)) return;
    setLikedWishes((set) => new Set(set).add(id));
    setCards((list) => list.map((c) => (c.id === id ? { ...c, likes: c.likes + 1 } : c)));
    setZoneAll((list) => list.map((c) => (c.id === id ? { ...c, likes: c.likes + 1 } : c)));
    try {
      await fetch("/api/christmas/card/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, id, clientId: getClientId() }),
      });
    } catch {
      /* ไม่เป็นไร ครั้งหน้าลองใหม่ได้ */
    }
  }

  // การ์ดที่แสดงในโซนคำอวยพร (เฉพาะการ์ดที่ผู้ใช้ส่ง ลูกบอลบนต้นแยกต่างหาก)

  // แสดงข้อความแจ้งเตือนชั่วคราว
  const notify = useCallback((kind: "ok" | "err", text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2800);
  }, []);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  pushActivityRef.current = pushActivity;

  return (
    <div
      className={`xmas-stage ${zoneOpen ? "is-zone" : ""} ${snowPlay ? "is-snowplay" : ""} ${exploring ? "is-exploring" : ""} ${skating ? "is-skating" : ""} ${place ? "is-place" : ""} ${doorGo ? "is-leaving" : ""}`}
      style={{ "--sky-top": room.skyTop, "--sky-bottom": room.skyBottom, "--room-accent": room.accent } as CSSProperties}
    >
      {/* พื้นหลังท้องฟ้าค่ำและดาว */}
      <div className="xmas-sky" aria-hidden />
      <RoomSkyline kind={room.skyline} />
      <Backdrop />

      {webglOk ? (
        <TreeScene
          scenery={sceneryOf(room)}
          onReady={(h) => {
            treeRef.current = h;
            if (process.env.NODE_ENV !== "production") Object.assign(window as object, { __tree: h });
            setSceneReady(true);
          }}
          ornaments={ornaments}
          preview={previewData}
          reducedMotion={reduced}
          onPick={onPick}
          onOrnamentClick={(o) => setFocus(o)}
          onError={() => setWebglOk(false)}
          ground={room.ground}
          giants={(state?.giants ?? []).map((g) => ({ name: g.name, message: g.message, spot: g.spot ?? 0, look: g.look, social: g.social }))}
          onGiantClick={(g) => {
            const def = GIANT_POSITIONS[g.spot] ?? GIANT_POSITIONS[0];
            const info: GiantInfo = { name: g.name, message: g.message, spot: g.spot, social: g.social, look: g.look };
            setTip({
              kicker: "บ้านหิมะ Exclusive",
              title: g.name,
              cta: "ดูป้าย",
              x: def.x,
              y: 1.6,
              z: def.z,
              open: () => setGiantCard(info),
              close: () => treeRef.current?.focusGiant(null),
            });
          }}
          decor={decor}
          markerSlot={markerSlot}
          zoneCards={cards}
          rounds={rounds}
          onZoneCardClick={(id) => openCard(id)}
          onAwayChange={setAway}
          onZoneStop={(index, total) => setZoneStop({ index, total })}
          pickMode={pickMode ? "doll" : giantPick ? "giant" : false}
          giantPickState={giantPick}
          onGiantPick={(spot) => {
            if (!giantPick) return;
            if (spot === null) {
              setPickNote({ tone: "warn", text: "ตรงนี้ตั้งบ้านไม่ได้ (ใกล้ต้น ทางเดิน โซน หรือของตกแต่ง) แตะกรอบสีเขียว" });
              return;
            }
            if (giantPick.taken.includes(spot)) return setPickNote({ tone: "warn", text: `จุด ${spot + 1} มีคนซื้อไปแล้ว เลือกกรอบสีเขียว` });
            if (giantPick.held.includes(spot)) return setPickNote({ tone: "warn", text: `จุด ${spot + 1} มีคนกำลังจองอยู่ เลือกกรอบสีเขียว` });
            setGiantPick({ ...giantPick, spot });
            setPickNote({ tone: "ok", text: `จุด ${spot + 1} ว่าง ตั้งบ้านได้` });
          }}
          onGroundPick={(slot) => {
            if (slot === null) {
              setPickNote({ tone: "warn", text: "ตรงนี้วางไม่ได้ (ทางเดิน โซน หรือของตกแต่ง) ลองแตะช่องสีเขียว" });
              return;
            }
            const owner = decor.find((d) => d.slot === slot);
            if (owner) {
              setPickNote({ tone: "warn", text: `ช่อง ${slot + 1} มี ${owner.name} วางแล้ว เลือกช่องสีเขียว` });
              return;
            }
            setMarkerSlot(slot);
            setDecorSlot(slot);
            setPickNote({ tone: "ok", text: `ช่อง ${slot + 1} ว่าง` });
          }}
          onDecorClick={(d) => {
            const pos = SLOT_POSITIONS[d.slot] ?? SLOT_POSITIONS[0];
            // กล้องบินไปหาตุ๊กตาทันทีเหมือนเดิม แล้วคำอธิบายลอยข้างตุ๊กตา
            treeRef.current?.focusDecor(d);
            setTip({
              kicker: "ตุ๊กตาหิมะ",
              title: d.name,
              cta: "ดูรายละเอียด",
              x: pos.x,
              y: 1.35, // เหนือหมวก ป้ายจึงไม่บังหน้าและหมวกของตุ๊กตา
              z: pos.z,
              open: () => {
                setDecorFocus(d);
                setFocus(null);
              },
              close: () => treeRef.current?.focusDecor(null),
            });
          }}
          snowing={snowOn}
          crowd={{ count: online?.count ?? 0, seed: room.id }}
          hunt={{ seed: huntSeed, found: huntFound }}
          onGiftFound={onGiftFound}
          onSantaGift={onSantaGift}
          onCampfire={() => setCampfireOpen(true)}
          onSantaDrop={() => {
            sfx("drop");
            // บอกครั้งเดียวต่อรอบบิน ไม่ให้เด้งทุกกล่อง
            const flight = Math.floor(Date.now() / 120000);
            if (santaToldRef.current !== flight) {
              santaToldRef.current = flight;
              notifyRef.current("ok", "ซานตาโปรยของขวัญลงในลานแล้ว ลองมองหาดูสิ");
            }
          }}
          greetName={profile?.name ?? ""}
          play={play}
          gifts={acts.santa ? gifts : []}
          onZoneTap={(k) => goPlace(k)}
          onPileGift={(g) => setPileGift(g)}
          onSkateStar={(n) => {
            setSkateStars(n);
            earnCoins("skate", 1);
            sfx("star");
            setSkateBest((b) => {
              const nb = Math.max(b, n);
              try {
                localStorage.setItem("xmas-skate-best", String(nb));
              } catch {
                /* ไม่เป็นไร */
              }
              return nb;
            });
          }}
          onSnowHit={(kind, pts) => {
            snowScore.add(kind, pts);
            earnCoins("snow", pts);
            sfx("hit");
          }}
          onSnowThrow={snowScore.thrown}
          onSnowSplat={() => {
            setSplatN((n) => n + 1);
            sfx("miss");
          }}
          onSnowTap={() => notify("ok", coarse ? "แตะค้างไว้นิ่ง ๆ สักครู่เพื่อเล็ง แล้วปล่อยเพื่อปา" : "กดเมาส์ค้างไว้นิ่ง ๆ สักครู่เพื่อเล็ง แล้วปล่อยเพื่อปา")}
          onSnowLock={setSnowLock}
          onExplore={setExploring}
          onMeteor={() => setMeteorSeen((n) => n + 1)}
          onScopeLock={setScopeLocked}
          onRide={setRide}
          onSpin={setSpin}
          onTour={(t) => {
            setTour(t);
            tourOnRef.current = t.on;
            if (!t.on && afterTourRef.current) {
              const pending = afterTourRef.current;
              afterTourRef.current = null;
              window.setTimeout(() => setJustMade(pending), 500);
            }
          }}
          key={room.id}
        />
      ) : (
        <div className="xmas-fallback" role="note">
          เบราว์เซอร์นี้แสดงภาพ 3 มิติไม่ได้ แต่ยังดูคำอวยพรได้ทางด้านขวา
        </div>
      )}

      {activity.length > 0 && !zoneOpen && !pickMode && !focus && giantPick === null && (
        <div className="xact" aria-live="polite">
          {activity.map((a) => (
            <span key={a.id} className="xact-row">
              <i className="xact-dot" aria-hidden />
              {a.n > 1 ? `มีคนแขวนคำอวยพรเพิ่ม ${a.n} ลูก` : `${a.who} เพิ่งแขวนคำอวยพร`}
            </span>
          ))}
        </div>
      )}

      {tour.on && (
        <div className="xtour" role="status">
          <span className="xtour-cap">{tour.caption}</span>
          <div className="xtour-dots" aria-hidden>
            {Array.from({ length: tour.total }, (_, i) => (
              <i key={i} className={i <= tour.step ? "is-on" : ""} />
            ))}
          </div>
          <button type="button" className="xtour-skip" onClick={() => treeRef.current?.tour(false)}>
            ข้ามทัวร์
          </button>
        </div>
      )}
      {justMade && !shareOf && (
        <div className="xjm" role="status">
          <span className="xjm-spark" aria-hidden>
            <Icon name="sparkle" size={18} />
          </span>
          <span className="xjm-text">
            <b>{justMade.kind === "ornament" ? "แขวนลูกบอลแล้ว" : justMade.kind === "card" ? "ส่งการ์ดแล้ว" : "วางตุ๊กตาหิมะแล้ว"}</b>
            <em>อวดเพื่อนด้วยรูปสวย ๆ เลยไหม</em>
          </span>
          <button type="button" className="xjm-go" onClick={() => { setShareOf(justMade); setJustMade(null); }}>
            <Icon name="share" size={16} />
            แชร์เลย
          </button>
          <button type="button" className="xjm-x" aria-label="ปิด" onClick={() => setJustMade(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {shareOf && (
        <ShareCardModal
          subject={shareOf}
          roomName={room.name}
          stats={{
            region: room.region,
            hung,
            capacity: TREE_CAPACITY,
            order: shareOf.kind === "ornament" ? (orderOf.get(shareOf.ornament.id) ?? null) : null,
            days: xmasDays,
            roomUrl: typeof window !== "undefined" ? `${window.location.origin}/Christmas?room=${roomId}` : "",
          }}
          onClose={() => setShareOf(null)}
        />
      )}

      {/* โปรไฟล์: ครั้งแรกหลังเปิดของขวัญ แสดงบนฉากโต๊ะ แล้วจางเข้าสู่โต๊ะออกแบบการ์ด */}
      {(profile === null || leavingOnboard) && (
        <div className={`xc-onboard ${leavingOnboard ? "is-leaving" : ""}`}>
          <div className="xc-table" aria-hidden>
            <span className="xc-light l1" />
            <span className="xc-light l2" />
            <span className="xc-light l3" />
          </div>
          <ProfileCard initial={profile ?? null} editing={false} onSave={saveProfileAndClose} submitLabel="บันทึกแล้วไปโต๊ะออกแบบการ์ด" />
        </div>
      )}
      {profileEdit && profile && (
        <ProfileCard initial={profile} editing onSave={saveProfileAndClose} onCancel={() => setProfileEdit(false)} />
      )}

      {supportOpen && (
        <SupportModal
          roomId={room.id}
          onClose={() => setSupportOpen(false)}
          defaultName={profile?.name ?? ""}
          social={profile?.social}
          onPaid={(name) => {
            setSupportOpen(false);
            notify("ok", `ขอบคุณ ${name} สำหรับการสนับสนุนทีมงาน`);
          }}
        />
      )}

      {exclusiveOpen && (
        <ExclusiveModal
          roomId={room.id}
          roomName={room.name}
          hidden={giantPick !== null}
          pickedSpot={giantPicked}
          onPickOnScene={(taken, held, current) => {
            setPickNote(null);
            setGiantPick({ taken, held, spot: current });
          }}
          onClose={() => setExclusiveOpen(false)}
          defaultName={profile?.name ?? ""}
          social={profile?.social}
          onPaid={(kind, name) => {
            setExclusiveOpen(false);
            const at = Date.now();
            if (kind === "giant") {
              pendingLocate.current = { kind: "giant", name, at };
              startWork({ title: "กำลังตั้งบ้านหิมะ Exclusive ของคุณ", steps: ["ชำระเงินแล้ว", "ตั้งบ้านบนลาน", "ขึ้นป้าย"], step: 1, wait: { kind: "giant", name, at } });
            }
            if (kind === "message") {
              startWork({ title: "กำลังส่งข้อความขึ้นจอ", steps: ["ชำระเงินแล้ว", "จัดคิว", "ขึ้นจอ"], step: 1, wait: { kind: "message", name, at } });
            }
            pollNowRef.current();
          }}
        />
      )}


      {skyShow && <SkyOverlay key={skyShow.id} show={skyShow} onDone={() => setSkyShow(null)} />}

      {/* ข้อความแจ้งเตือนชั่วคราว */}
      {campfireOpen && (
        <CampfireChat
          roomId={room.id}
          roomName={room.name}
          defaultName={profile?.name ?? ""}
          onClose={() => {
            setCampfireOpen(false);
            treeRef.current?.focusCampfire(false);
          }}
        />
      )}
      <WorkQueue works={works} onDismiss={dropWork} />
      <PendingOrdersWatch roomId={room.id} notify={notify} hideButton={exclusiveOpen || supportOpen || decorOpen || studioOpen || zoneOpen || pickMode || giantPick !== null || feedOpen || rankOpen || inviteOpen || chooseOpen || !!focus} />
      {giantCard && (
        <GiantBanner
          info={giantCard}
          onClose={() => {
            setGiantCard(null);
            treeRef.current?.focusGiant(null);
          }}
        />
      )}
      {tip && (
        <div ref={tipRef} className="xmas-tip" role="dialog" aria-label="ข้อมูลที่แตะ">
          <span className="xmas-tip-kicker">{tip.kicker}</span>
          <b>{tip.title}</b>
          <div className="xmas-tip-actions">
            <button
              type="button"
              onClick={() => {
                const open = tip.open;
                setTip(null);
                open();
              }}
            >
              {tip.cta}
            </button>
            <button
              type="button"
              className="xmas-tip-x"
              onClick={() => {
                const close = tip.close;
                setTip(null);
                close();
              }}
              aria-label="ปิดคำอธิบาย"
            >
              ×
            </button>
          </div>
        </div>
      )}


      {toast && (
        <div key={toast.id} className={`xmas-toast ${toast.kind}`} role="status">
          {toast.text}
        </div>
      )}

      {/* แถบบน */}
      <header className="xmas-top">
        <div className="xmas-brand">
          <span className="xmas-brand-star" aria-hidden>
            <Icon name="star" size={20} />
          </span>
          <div>
            <b>
              <span className="xmas-brand-pre">ต้นคริสต์มาส</span>
              {room.name}
            </b>
            {/* มือถือ: ชื่อจังหวัดเป็นปุ่มแคปซูลเดียว กดแล้วไปเลือกจังหวัด (จอแคบใส่ปุ่มแยกไม่พอ) */}
            <a href="/Christmas?pick=1" className="xmas-room-pill" aria-label={`${room.name} · เปลี่ยนจังหวัด`} onClick={goSwitchRoom}>
              <Icon name="swapPlace" size={14} />
              <span>{room.name}</span>
              <svg className="xmas-room-pill-caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden>
                <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
            <small>
              <span className="xmas-region">{room.region}</span>
              {xmasDays !== null && (
                <span className="xmas-countdown">{xmasDays > 0 ? ` · อีก ${xmasDays} วันถึงคริสต์มาส` : xmasDays === 0 ? " · สุขสันต์วันคริสต์มาส" : ""}</span>
              )}{" "}
              <a href="/Christmas?pick=1" className="xmas-switch-link" title="ไปหน้าเลือกจังหวัด" onClick={goSwitchRoom}>
                <Icon name="swapPlace" size={14} />
                เปลี่ยนจังหวัด
              </a>
            </small>
          </div>
        </div>
        <div className="xmas-top-right">
          <div className={`xmas-live ${loadError ? "is-off" : ""}`} aria-live="polite">
            <span className="xmas-live-dot" />
            {loadError ? "กำลังเชื่อมต่อใหม่…" : null}
            {online && (
              <span className="xmas-online">
                {online.count}
                <span className="xmas-online-cap">/{online.capacity}</span>
                <span className="xmas-online-unit"> คน</span>
              </span>
            )}
          </div>
          <div className="xmas-tools" role="group" aria-label="ประวัติและอันดับ">
            <button
              type="button"
              className={`xmas-tool ${feedOpen ? "is-on" : ""}`}
              aria-pressed={feedOpen}
              onClick={() => {
                setFeedOpen((v) => !v);
                setRankOpen(false);
              }}
            >
              <Icon name="clock" size={15} />
              <span>ประวัติ</span>
            </button>
            <button
              type="button"
              className={`xmas-tool ${rankOpen ? "is-on" : ""}`}
              aria-pressed={rankOpen}
              onClick={() => {
                setRankOpen((v) => !v);
                setFeedOpen(false);
              }}
            >
              <Icon name="trophy" size={15} />
              <span>อันดับ</span>
            </button>
          </div>
          <button
            type="button"
            className="xmas-guide-btn xmas-photo-btn"
            aria-label="ถ่ายรูปลานไปแชร์"
            title="ถ่ายรูปลานไปแชร์"
            disabled={photoBusy || !sceneReady}
            onClick={async () => {
              const shot = treeRef.current?.snapshot() ?? "";
              if (!shot) return notify("err", "เครื่องนี้ถ่ายรูปจากฉากสามมิติไม่ได้");
              setPhotoBusy(true);
              try {
                const { drawPlazaPhoto } = await import("./ridePhoto");
                const mine = myInRoom[0];
                setPlazaShot(true);
                setPhoto(
                  await drawPlazaPhoto({
                    roomName: room.name,
                    hung,
                    goal: TREE_CAPACITY,
                    rank: race && race.rank > 0 ? race.rank : null,
                    wish: mine?.wish,
                    by: mine?.name,
                    shot,
                  }),
                );
              } catch {
              } finally {
                setPhotoBusy(false);
              }
            }}
          >
            <Icon name="sparkle" size={15} />
          </button>
          <button type="button" className="xmas-guide-btn" aria-label="ดูคู่มือการใช้งาน" title="ดูคู่มือการใช้งาน" onClick={() => setGuideOn(true)}>
            ?
          </button>
          <button type="button" className={`xmas-music-toggle ${musicOn ? "is-on" : ""}`} aria-pressed={musicOn} aria-label={musicOn ? "ปิดเสียง" : "เปิดเสียง"} title={musicOn ? "ปิดเสียง (เพลงคลอและเสียงประกอบ)" : "เปิดเสียง"} onClick={toggleMusic}>
            <Icon name="music" size={15} />
            <span className="xmas-music-bars" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          </button>
          <button type="button" className={`xmas-snow-toggle ${snowOn ? "is-on" : ""}`} role="switch" aria-checked={snowOn} aria-label="หิมะตก" onClick={toggleSnow}>
            <span className="xmas-snow-track" aria-hidden>
              <span className="xmas-snow-knob">
                <Icon name="snow" size={13} />
              </span>
            </span>
            <span className="xmas-snow-label">หิมะ</span>
          </button>
          <button type="button" className="xmas-switch is-donate" onClick={() => setSupportOpen(true)}>
            สนับสนุน
          </button>
        </div>
      </header>

      {/* ปุ่ม Event เด่น ๆ ชวนเข้าหมู่บ้านปั้นหิมะ (ซ่อนเองในโหมดที่กล้องถูกยึด ดู event.css) */}
      <EventButton onOpen={() => setEventOpen(true)} />
      {eventOpen && <EventPanel roomId={room.id} roomName={room.name} onClose={() => setEventOpen(false)} />}

      {/* เมนูหลัก: แขวน ตกแต่ง ชวนเพื่อน และสนับสนุน (บ้านหิมะ Exclusive) */}
      <nav className="xmas-actions" aria-label="เมนูกิจกรรม">
        <button className="xmas-action" data-studio-btn onClick={() => { setFeedOpen(false); setChooseOpen(true); }}>
          <Icon name="bauble" size={18} /> คำอวยพร
        </button>
        <button className="xmas-action" data-zone-btn onClick={() => { setZoneOpen(true); treeRef.current?.flyToZone(); }}>
          <Icon name="sparkle" size={18} /> โซนคำอวยพร
        </button>
        <button
          className="xmas-action"
          data-decor-btn
          data-tip="สร้างตุ๊กตาหิมะแล้ววางรอบต้น"
          onClick={() => {
            setDecorSlot(null); // เปิดจากเมนูให้เริ่มช่องใหม่ ไม่ค้างช่องที่เพิ่งวาง
            setDecorOpen(true);
          }}
        >
          <Icon name="snowman" size={18} /> ตกแต่งตุ๊กตาหิมะ
        </button>
        {/* โซนแยก: ปั้นตุ๊กตาเองอิสระ แล้วตั้งในหมู่บ้านของจังหวัด (คนละอย่างกับตุ๊กตาวางรอบต้นข้างบน) */}
        <a
          className="xmas-action"
          href={`/Christmas/village?room=${room.id}`}
          data-village-btn
          data-tip="ปั้นตุ๊กตาเองแบบอิสระ แล้วตั้งในหมู่บ้านของจังหวัด"
          onClick={(e) => {
            e.preventDefault();
            villageTrip.go(`/Christmas/village?room=${room.id}`, room.name, `หมู่บ้าน${room.name}`);
          }}
        >
          <Icon name="sparkle" size={18} /> หมู่บ้านปั้นหิมะ <span className="xmas-new">ใหม่</span>
        </a>
        <button className="xmas-action" data-invite-btn onClick={() => setInviteOpen(true)}>
          <Icon name="users" size={18} /> ชวนเพื่อน
        </button>
        <button className="xmas-action is-exclusive" data-exclusive-btn onClick={() => setExclusiveOpen(true)}>
          <Icon name="crown" size={18} /> Exclusive
        </button>
        <button className="xmas-action is-donate-phone xmas-action-phone" onClick={() => setSupportOpen(true)}>
          <Icon name="heart" size={18} /> สนับสนุน
        </button>
        <button className="xmas-action xmas-action-mobile" onClick={() => {
          setFeedOpen(true);
          setRankOpen(false);
        }}>
          <Icon name="clock" size={18} /> ประวัติล่าสุด
        </button>
      </nav>

      {/* ตัวนับคำอวยพรบนต้น 0/999 และภารกิจช่วยกันแขวนให้ครบ (แตะเพื่อดูภารกิจและชวนเพื่อน) */}
      {snowPlay && !zoneOpen && (
        <SnowballHud
          score={snowScore.score}
          best={snowScore.best}
          streak={snowScore.streak}
          throws={snowScore.throws}
          coarse={coarse}
          fps={snowLock !== "off"}
          onHelp={() => setSnowTut(true)}
          onExit={() => setSnowPlay(false)}
        />
      )}
      {snowPlay && !zoneOpen && <SnowAim state={snowLock} />}
      {snowPlay && !zoneOpen && coarse && <SnowJoystick onMove={snowMove} />}
      {snowPlay && <SnowSplat n={splatN} />}
      {exploring && !zoneOpen && (
        <div className="xexp-hud" role="status">
          <span className="xexp-hint">{coarse ? "ลากจอเพื่อหันมอง · จอยสติ๊กมุมซ้ายล่างเพื่อเดิน" : "ลากเมาส์เพื่อหันมอง · W A S D หรือลูกศรเพื่อเดิน"}</span>
          <button type="button" className="xexp-exit" onClick={stopExplore}>
            ออกจากโหมดเดิน
          </button>
        </div>
      )}
      {exploring && !zoneOpen && coarse && <SnowJoystick onMove={snowMove} />}
      {snowTut && <SnowballTutorial coarse={coarse} fps={snowLock !== "off"} onClose={() => setSnowTut(false)} />}
      {webglOk && giftDone && <SceneLoader dataReady={state !== null || loadError} />}
      {/* สถานที่: แผงล่าง หน้าจอลานสเก็ต โรงงานห่อของขวัญ ป้ายของขวัญ และพลุพร้อมกันทุกจังหวัด */}
      {place === "santa" && !wrapOpen && <SantaPanel left={giftLeft} limit={giftLimit} total={giftTotal} onWrap={() => setWrapOpen(true)} onBack={leavePlace} />}
      {place === "rink" && !skating && <RinkPanel best={skateBest} onStart={startSkating} onBack={leavePlace} />}
      {place === "rink" && skating && <SkateHud stars={skateStars} best={skateBest} coarse={coarse} onSpin={() => treeRef.current?.skateSpin()} onExit={stopSkating} />}
      {skating && coarse && <SnowJoystick onMove={snowMove} />}
      {place === "market" && <MarketPanel coins={coins} left={ornLeft} limit={ornLimit} onShop={() => setShopOpen(true)} onBack={leavePlace} />}
      {place === "carousel" && (
        <CarouselPanel
          spinning={spin.spinning}
          boarding={spin.boarding}
          rings={spin.rings}
          combo={spin.combo}
          best={spin.best}
          laps={spin.laps}
          aim={spin.aim}
          ready={spin.ready}
          hit={spin.hit}
          total={ringsTaken}
          coarse={coarse}
          onSpin={(on) => treeRef.current?.spin(on)}
          onGrab={() => {
            const r = treeRef.current?.grabRing();
            if (!r || !r.units) return;
            // หนึ่งหน่วย = 3 เหรียญ (อัตรา ring ในเซิร์ฟเวอร์) กดเป๊ะแล้วคอมโบคูณเพิ่มได้ถึงสามหน่วย
            earnCoins("ring", r.units);
            setRingsTaken((n) => {
              const next = n + 1;
              try {
                localStorage.setItem("xmas-carousel-rings", String(next));
              } catch {
                /* โหมดส่วนตัว: จำได้เฉพาะรอบนี้ */
              }
              return next;
            });
          }}
          onBack={leavePlace}
        />
      )}
      {place === "ferris" && (
        <FerrisPanel
          riding={ride.riding}
          boarding={ride.boarding}
          height={ride.height}
          atTop={ride.atTop}
          turns={ride.turns}
          rides={ridesTaken}
          coarse={coarse}
          busy={photoBusy}
          onRide={(on) => {
            treeRef.current?.ride(on);
            if (on) {
              setRidesTaken((n) => {
                const next = n + 1;
                try {
                  localStorage.setItem("xmas-ferris-rides", String(next));
                } catch {
                  /* โหมดส่วนตัว: จำได้เฉพาะรอบนี้ */
                }
                return next;
              });
            }
          }}
          onPhoto={async () => {
            const shot = treeRef.current?.snapshot() ?? "";
            if (!shot) return notify("err", "เครื่องนี้ถ่ายรูปจากฉากสามมิติไม่ได้");
            setPhotoBusy(true);
            setPlazaShot(false);
            try {
              const { drawRidePhoto } = await import("./ridePhoto");
              setPhoto(await drawRidePhoto({ roomName: room.name, height: ride.height, hung: hung, shot }));
            } finally {
              setPhotoBusy(false);
            }
          }}
          onBack={leavePlace}
        />
      )}
      {shopOpen && (
        <MarketShop
          roomId={roomId}
          onClose={() => setShopOpen(false)}
          onBought={() => {
            refreshQuota();
            flushCoins();
          }}
        />
      )}
      {photo && (
        <div className="xmas-modal-back" role="presentation" onClick={() => setPhoto(null)}>
          <div className="xfr-photo" role="dialog" aria-modal="true" aria-label="รูปวิวจากชิงช้าสวรรค์" onClick={(e) => e.stopPropagation()}>
            <button className="xsup-x" onClick={() => setPhoto(null)} aria-label="ปิด">
              <Icon name="close" size={18} />
            </button>
            <span className="xmas-mission-kicker">{plazaShot ? `โปสการ์ดจาก${room.name}` : "โปสการ์ดจากที่สูง"}</span>
            <img src={photo} alt={plazaShot ? `รูปต้นคริสต์มาสของ${room.name}` : "รูปวิวลานจากชิงช้าสวรรค์"} />
            <div className="xfr-photo-act">
              <button
                type="button"
                className="xpl-cta"
                onClick={async () => {
                  const { downloadPhoto } = await import("./ridePhoto");
                  downloadPhoto(photo, `${plazaShot ? "tree" : "ferris"}-${room.id}-${Date.now()}.png`);
                }}
              >
                บันทึกรูป
              </button>
              <button type="button" className="xpl-cta is-ghost" onClick={() => setPhoto(null)}>
                ถ่ายใหม่
              </button>
            </div>
          </div>
        </div>
      )}
      {place === "observatory" && (
        <ObservatoryPanel
          showAt={acts.fireworksAt}
          minutes={acts.fireworksMinutes}
          now={serverNow}
          scoping={scoping}
          locked={scopeLocked}
          meteors={meteorSeen}
          coarse={coarse}
          onScope={() => {
            treeRef.current?.scope(!scoping);
            setScoping(!scoping);
            if (scoping) setScopeLocked(false);
            else setMeteorSeen(0);
          }}
          onLock={() => {
            treeRef.current?.scopeLock(!scopeLocked);
            setScopeLocked(!scopeLocked);
          }}
          onBack={leavePlace}
        />
      )}
      {skateTut && (
        <PlaceTutorial
          id="skate"
          onClose={() => setSkateTut(false)}
          steps={[
            { title: coarse ? "แตะแล้วลากนิ้วเพื่อไถล" : "ใช้ WASD หรือลูกศรเพื่อไถล", text: coarse ? "แตะตรงไหนก็ได้บนจอแล้วลากนิ้วไปทางที่อยากไป หรือใช้จอยซ้ายล่าง ยิ่งลากไกลยิ่งเร่งแรง ปล่อยนิ้วแล้วจะไถลต่อเองบนน้ำแข็ง" : "กดค้างเพื่อเร่งไปทางนั้น ปล่อยแล้วจะไถลต่อเองบนน้ำแข็ง หรือคลิกค้างแล้วลากเมาส์ก็ได้", art: <SkateArt coarse={coarse} step={0} /> },
            { title: "เก็บดาว และหมุนตัวโชว์", text: coarse ? "ไถลไปชนดาวทองเพื่อเก็บ แตะสองครั้งเร็ว ๆ หรือกดปุ่มหมุนตัวเพื่อหมุนโชว์ ชนขอบลานแล้วจะเด้งกลับ" : "ไถลไปชนดาวทองเพื่อเก็บ กด Space เพื่อหมุนตัวโชว์ ชนขอบลานแล้วจะเด้งกลับ", art: <SkateArt coarse={coarse} step={1} /> },
          ]}
        />
      )}
      {wrapOpen && (
        <GiftWrap
          roomId={roomId}
          defaultName={profile?.name ?? ""}
          onClose={() => setWrapOpen(false)}
          onSending={(phase) => {
            if (phase === "start") giftWork.current = startWork({ title: "กำลังวางของขวัญใต้ต้น", steps: ["ส่งของขวัญ", "วางใต้ต้น"] });
            else if (giftWork.current) {
              dropWork(giftWork.current);
              giftWork.current = null;
            }
          }}
          onPlaced={(g, left) => {
            setWrapOpen(false);
            setGiftLeft(left);
            setGifts((prev) => [g, ...prev.filter((x) => x.id !== g.id)]);
            setGiftTotal((n) => n + 1);
            setPlace(null);
            treeRef.current?.dropGift(g);
            sfx("place");
            if (giftWork.current) finishWork(giftWork.current, "วางของขวัญใต้ต้นแล้ว", "ทุกคนในห้องเห็นกล่องของคุณ");
            else notify("ok", "วางของขวัญใต้ต้นแล้ว ทุกคนในห้องเห็นกล่องของคุณ");
            giftWork.current = null;
          }}
        />
      )}
      {pileGift && !place && <GiftTag gift={pileGift} onClose={() => setPileGift(null)} />}
      {acts.observatory && (
        <FireworksShow
          showAt={acts.fireworksAt}
          minutes={acts.fireworksMinutes}
          now={serverNow}
          onStart={() => treeRef.current?.celebrate()}
          onBurst={() => treeRef.current?.launchFirework(["gold", "red", "green", "blue", "white"][Math.floor(Math.random() * 5)])}
        />
      )}
      {!place && !snowPlay && !zoneOpen && !feedOpen && !rankOpen && !focus && !pickMode && giantPick === null && (
        <div className="xmas-mission">
          <button
            type="button"
            className={`xmas-tree-count ${hung >= TREE_CAPACITY ? "is-full" : ""} ${missionOpen ? "is-open" : ""}`}
            aria-expanded={missionOpen}
            aria-label={`ภารกิจ แขวนแล้ว ${hung} จาก ${TREE_CAPACITY} ลูก แตะเพื่อดูรายละเอียด`}
            onClick={() => setMissionOpen((v) => !v)}
          >
            <span className="xmas-tree-count-label">{rounds > 0 ? `ต้นที่ ${rounds + 1}` : "แขวนแล้ว"}</span>
            <b>{hung.toLocaleString("th-TH")}</b>
            <span className="xmas-tree-count-max">/ {TREE_CAPACITY}</span>
            <span className="xmas-tree-count-bar" aria-hidden>
              <i style={{ width: `${Math.max(hungPct, hung > 0 ? 1 : 0)}%` }} />
            </span>
            <span className="xmas-tree-count-pct">{hung > 0 && hungPct === 0 ? "<1%" : `${hungPct}%`}</span>
            {rounds > 0 && (
              <span className="xmas-tree-done" aria-label={`แขวนเต็มไปแล้ว ${rounds} ต้น`}>
                <Icon name="tree" size={13} />
                {rounds} ต้น
              </span>
            )}
            <span className="xmas-mission-tag" aria-hidden>ภารกิจ</span>
          </button>
          {!missionOpen && (
            <button
              type="button"
              className={`xmas-acts-toggle ${actsOpen ? "is-open" : ""}`}
              aria-expanded={actsOpen}
              aria-controls="xmas-acts"
              aria-label={actsOpen ? "ซ่อนปุ่มกิจกรรม" : "แสดงปุ่มกิจกรรม"}
              onClick={toggleActs}
            >
              <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
                {actsOpen ? (
                  <path d="M5 12.5 10 7.5l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                ) : (
                  <g fill="currentColor">
                    <rect x="3" y="3" width="5.5" height="5.5" rx="1.6" />
                    <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.6" />
                    <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.6" />
                    <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.6" />
                  </g>
                )}
              </svg>
              <span className="xmas-acts-toggle-tx">{actsOpen ? "ซ่อน" : "กิจกรรม"}</span>
              {!actsOpen && huntTotal > 0 && huntFound.length < huntTotal && <i className="xmas-acts-dot" aria-hidden />}
            </button>
          )}
          {!missionOpen && actsOpen && (
            <div className="xmas-acts" id="xmas-acts">
            {race && race.rank > 0 && (
              <button
                type="button"
                className={`xrace-chip ${race.champion ? "is-champ" : ""}`}
                onClick={() => setMissionOpen(true)}
                aria-label={`อันดับ ${race.rank} จาก ${race.total} จังหวัด แตะเพื่อดูกระดานแข่ง`}
              >
                <Icon name="trophy" size={15} />
                <b>
                  {race.champion ? "แชมป์" : `#${race.rank}`}
                  <small>/{race.total}</small>
                </b>
                <span>{raceLine(race)}</span>
              </button>
            )}
            {huntTotal > 0 && (
              <button
                type="button"
                className={`xhunt-chip ${huntFound.length >= huntTotal ? "is-done" : ""}`}
                onClick={() => {
                  setHuntOpen((v) => !v);
                }}
                aria-expanded={huntOpen}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                  <path d="M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9zM3 7h18v4H3zM12 7v14M12 7c-1.5-3.5-5.5-3.5-5.5-1S9 7 12 7zm0 0c1.5-3.5 5.5-3.5 5.5-1S15 7 12 7z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
                {huntFound.length >= huntTotal ? "ล่าของขวัญครบแล้ว" : "ล่าของขวัญ"}
                <b>
                  {Math.min(huntFound.length, huntTotal)}/{huntTotal}
                </b>
              </button>
            )}
            {acts.snowball && (
              <button type="button" className="xsb-chip" onClick={startSnow}>
                <span className="xsb-chip-ball" aria-hidden />
                ปาหิมะ
                {snowScore.score > 0 && <b>{snowScore.score}</b>}
              </button>
            )}
            {(
              <button type="button" className="xsb-chip xexp-chip" onClick={startExplore}>
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
                  <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                  <circle cx="12" cy="10" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
                เดินสำรวจ
              </button>
            )}
            {(
              <button
                type="button"
                className="xsb-chip xcf-chip"
                onClick={() => {
                  treeRef.current?.focusCampfire(true);
                  setCampfireOpen(true);
                }}
              >
                <Icon name="fire" size={16} />
                กองไฟคุยกัน
              </button>
            )}
            {<CoinChip coins={coins} onOpen={() => setShopOpen(true)} />}
            {(acts.santa || acts.rink || acts.observatory || acts.ferris || acts.carousel || acts.market) && (
              <PlacesMenu
                zones={{ santa: acts.santa, rink: acts.rink, observatory: acts.observatory, ferris: acts.ferris, carousel: acts.carousel, market: acts.market }}
                giftTotal={giftTotal}
                skateBest={skateBest}
                ridesTaken={ridesTaken}
                ringsTaken={ringsTaken}
                coins={coins}
                showAt={acts.fireworksAt}
                now={serverNow}
                onGo={goPlace}
              />
            )}
            </div>
          )}
          {huntOpen && !missionOpen && huntTotal > 0 && (
            <div className="xhunt-pop" role="dialog" aria-label="ล่าของขวัญประจำวัน">
              <button type="button" className="xmas-mission-x" aria-label="ปิด" onClick={() => setHuntOpen(false)}>
                ×
              </button>
              <span className="xmas-mission-kicker">กิจกรรมประจำวัน</span>
              <b className="xmas-mission-title">ล่าของขวัญ {huntTotal} กล่อง</b>
              <p>กล่องของขวัญเรืองแสงซ่อนอยู่ทั่วลาน หมุนและซูมกล้องหา แล้วแตะเพื่อเปิด แต่ละกล่องมีคำอวยพรนำโชค ตำแหน่งเปลี่ยนใหม่ทุกวัน</p>
              <div className="xhunt-dots" aria-label={`เจอแล้ว ${huntFound.length} จาก ${huntTotal}`}>
                {Array.from({ length: huntTotal }, (_, i) => i).map((i) => (
                  <i key={i} className={huntFound.includes(i) ? "is-on" : ""} />
                ))}
              </div>
              {huntFound.length < huntTotal ? (
                <p className="xhunt-hint" aria-live="polite">
                  เบาะแส: กล่องที่ใกล้ที่สุดอยู่{huntHint?.area ?? "ในลาน"}
                  {huntHint && (
                    <span className="xhunt-dir">
                      <i className={`is-${{ หน้า: "up", ซ้าย: "left", ขวา: "right", หลัง: "down" }[huntHint.side]}`} aria-hidden />
                      {huntHint.side === "หน้า" ? "อยู่ข้างหน้า" : huntHint.side === "หลัง" ? "อยู่ด้านหลัง" : `อยู่ทาง${huntHint.side}มือ`} · ห่างราว {huntHint.dist} ม.
                    </span>
                  )}
                </p>
              ) : (
                <p className="xhunt-hint">เก่งมาก! พรุ่งนี้มีกล่องชุดใหม่ซ่อนอยู่ที่อื่น</p>
              )}
              {play.greet && <p className="xhunt-tip">แตะคนที่เดินอยู่ในลานเพื่อทักทายได้ด้วยนะ</p>}
            </div>
          )}
          {myInRoom.length > 0 && !missionOpen && (
            <button type="button" className="xmo-find" onClick={() => openMyOrnament()} aria-label={`ไปที่ลูกบอลของฉัน มี ${myInRoom.length} ลูก`}>
              <span className="xmo-find-dot" aria-hidden />
              ลูกบอลของฉัน
              {myInRoom.length > 1 && <b>{myInRoom.length}</b>}
            </button>
          )}
          {missionOpen && (
            <div className="xmas-mission-pop" role="dialog" aria-label="ภารกิจช่วยกันแขวนให้ครบ">
              <button type="button" className="xmas-mission-x" aria-label="ปิด" onClick={() => setMissionOpen(false)}>
                ×
              </button>
              <span className="xmas-mission-kicker">ภารกิจของทั้งห้อง</span>
              {race && race.rank > 0 && (
                <div className="xrace-board">
                  <div className="xrace-head">
                    <b>
                      {race.champion ? "แชมป์" : "อันดับ"} #{race.rank}
                    </b>
                    <span>จาก {race.total} จังหวัด</span>
                  </div>
                  <ul className="xrace-ladder">
                    {race.ahead && (
                      <li>
                        <i>#{race.rank - 1}</i>
                        <b>{race.ahead.name}</b>
                        <em>{rowLabel(race.ahead.hung)}</em>
                      </li>
                    )}
                    <li className="is-me">
                      <i>#{race.rank}</i>
                      <b>{room.name}</b>
                      <em>{rowLabel(race.hung)}</em>
                    </li>
                    {race.behind && (
                      <li>
                        <i>#{race.rank + 1}</i>
                        <b>{race.behind.name}</b>
                        <em>{rowLabel(race.behind.hung)}</em>
                      </li>
                    )}
                  </ul>
                  <p className="xrace-gap">{raceLine(race)}</p>
                  <a
                    className="xrace-more"
                    href="/Christmas?pick=1"
                    onClick={(e) => {
                      // ไปหน้าเลือกจังหวัดแบบเดียวกับปุ่ม "เปลี่ยนห้อง" (ไม่เล่นหน้าลูกแก้วซ้ำ มีเมฆเดินทาง)
                      e.preventDefault();
                      if (doorGo) return;
                      markInternalNav();
                      markJourney({ from: room.name });
                      treeRef.current?.depart();
                      setDoorGo(true);
                    }}
                  >
                    ดูกระดานแข่งทั้ง {race.total} จังหวัด <Icon name="next" size={14} />
                  </a>
                </div>
              )}
              <b className="xmas-mission-title">
                {rounds > 0 ? `${room.name}เต็มไปแล้ว ${rounds} ต้น` : `ช่วยกันแขวนให้ครบ ${TREE_CAPACITY} ลูก`}
              </b>
              <p>
                {rounds > 0
                  ? `รวมแล้ว ${grand.toLocaleString("th-TH")} คำอวยพร · อีก ${(TREE_CAPACITY - hung).toLocaleString("th-TH")} ลูกต้นที่ ${rounds + 1} จะเต็มอีกต้น`
                  : `อีก ${(TREE_CAPACITY - hung).toLocaleString("th-TH")} ลูก ต้นจะเต็มและทั้งห้องได้ชมพลุฉลองกับออร่าทองพร้อมกัน ยิ่งชวนเพื่อนมาช่วยยิ่งเต็มไว`}
              </p>
              <div className="xmas-mission-steps">
                {[100, 333, 666, TREE_CAPACITY].map((m) => (
                  <span key={m} className={hung >= m ? "is-done" : ""}>
                    <Icon name={hung >= m ? "star" : "starOutline"} size={13} /> {m}
                  </span>
                ))}
              </div>
              <div className="xmas-mission-actions">
                <button
                  type="button"
                  className="xmas-mission-btn is-gold"
                  onClick={() => {
                    setMissionOpen(false);
                    setInviteOpen(true);
                  }}
                >
                  ชวนเพื่อนมาช่วย
                </button>
                {hung < TREE_CAPACITY && (
                  <button
                    type="button"
                    className="xmas-mission-btn"
                    onClick={() => {
                      setMissionOpen(false);
                      setFeedOpen(false);
                      setChooseOpen(true);
                    }}
                  >
                    แขวนคำอวยพร
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {huntDone && (
        <div className="xmas-celebrate xhunt-done" role="dialog" aria-modal="true" aria-label="ล่าของขวัญครบแล้ว" onClick={() => setHuntDone(false)}>
          <div className="xmas-celebrate-card" onClick={(e) => e.stopPropagation()}>
            <span className="xmas-mission-kicker">ล่าของขวัญประจำวัน</span>
            <h2>เจอครบทั้ง {huntTotal} กล่องแล้ว!</h2>
            <p>ขอให้คำอวยพรนำโชคทุกข้อเป็นจริงนะ พรุ่งนี้กลับมาหากล่องชุดใหม่ได้อีก</p>
            <button type="button" className="xmas-submit" aria-label="ปิด" onClick={() => setHuntDone(false)}>
              เยี่ยมเลย
            </button>
          </div>
        </div>
      )}
      {/* ฉลองต้นครบ 999 คำอวยพร */}
      {celebrateOpen && (
        <Celebrate
          roomName={room.name}
          total={TREE_CAPACITY}
          message={celebrateMsg}
          onClose={() => setCelebrateOpen(false)}
          onInvite={() => setInviteOpen(true)}
        />
      )}

      {/* แถบข้อความวิ่งด้านบน */}
      <Ticker
        items={weaveTicker(
          [
            ...feed.exclusive.slice(0, 6).map((e) => ({
              key: `e-${e.id}`,
              name: e.name,
              text: e.message || "บ้านหิมะ Exclusive ของห้องนี้",
              tier: "exclusive" as const,
            })),
            ...feed.supporters.slice(0, 6).map((s) => ({
              key: `s-${s.id}`,
              name: s.name,
              text: s.message || "ร่วมสนับสนุนทีม DevEveryday",
              tier: "support" as const,
            })),
          ],
          ornaments.length === 0 && feed.exclusive.length === 0 && feed.supporters.length === 0
            ? [{ key: "welcome", text: "ยินดีต้อนรับสู่ต้นคริสต์มาส แขวนคำอวยพรของคุณเป็นคนแรกได้เลย" }]
            : ornaments.slice(0, 10).map((o) => ({
                key: `w-${o.id}`,
                name: o.name,
                text: o.wish || "ขอให้มีความสุขในวันคริสต์มาส",
              })),
        )}
      />

      {villageTrip.veil}
      {doorGo && <JourneyVeil mode="leave" from={room.name} to="เลือกห้องใหม่" onDone={() => window.location.assign("/Christmas?pick=1")} />}
      {arrive && !doorGo && <JourneyVeil mode="arrive" to={arrive} hold={!sceneReady && webglOk} onDone={() => setArrive(null)} />}

      <GuideSpotlight
        active={guideOn && giftDone && !!profile && !tour.on && !studioOpen && !chooseOpen && !sheetOpen && !zoneOpen && !inviteOpen && !decorOpen && !exclusiveOpen && !supportOpen && !profileEdit && !feedOpen && !rankOpen && !focus && !shareOf && !sharedCard && !exclusiveDraft}
        onDone={finishGuide}
      />

      {inviteOpen && (
        <InviteModal
          roomId={room.id}
          roomName={room.name}
          online={online?.count ?? 0}
          capacity={online?.capacity ?? 150}
          hung={hung}
          goal={TREE_CAPACITY}
          onClose={() => setInviteOpen(false)}
        />
      )}

      {/* แถบเลือกช่องบนฉาก: แตะช่องสีเขียวบนพื้น แล้วกดใช้ช่องนี้ */}
      {giantPick && (
        <div className="xz-pick" role="group" aria-label="เลือกพื้นที่ตั้งบ้านหิมะ Exclusive บนลาน">
          <span className={`xz-pick-note is-${pickNote?.tone ?? "idle"}`}>{pickNote?.text ?? "แตะกรอบสีเขียวเพื่อเลือกจุดตั้งบ้าน · ลากเพื่อเลื่อนดู บีบนิ้วหรือกด +/− เพื่อซูม (ส้ม = มีคนจอง · แดง = ซื้อแล้ว)"}</span>
          <div className="xz-pick-actions">
            <button type="button" className="xz-hud-btn is-ghost xz-pick-zoom" onClick={() => treeRef.current?.zoomBy(0.75)} aria-label="ซูมเข้า">
              +
            </button>
            <button type="button" className="xz-hud-btn is-ghost xz-pick-zoom" onClick={() => treeRef.current?.zoomBy(1.33)} aria-label="ซูมออก">
              −
            </button>
            <button
              type="button"
              className="xz-hud-btn"
              disabled={pickNote?.tone !== "ok" || giantPick.spot === null}
              onClick={() => {
                if (giantPick.spot !== null) setGiantPicked({ spot: giantPick.spot, at: Date.now() });
                setGiantPick(null);
              }}
            >
              ใช้จุดนี้
            </button>
            <button type="button" className="xz-hud-btn is-ghost" onClick={() => setGiantPick(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      )}
      {pickMode && (
        <div className="xz-pick" role="group" aria-label="เลือกพื้นที่วางตุ๊กตาบนลาน">
          <span className={`xz-pick-note is-${pickNote?.tone ?? "idle"}`}>{pickNote?.text ?? "แตะช่องสีเขียวเพื่อเลือกที่วางตุ๊กตา · ลากเพื่อเลื่อนดู บีบนิ้วหรือกด +/− เพื่อซูม"}</span>
          <div className="xz-pick-actions">
            <button type="button" className="xz-hud-btn is-ghost xz-pick-zoom" onClick={() => treeRef.current?.zoomBy(0.75)} aria-label="ซูมเข้า">
              +
            </button>
            <button type="button" className="xz-hud-btn is-ghost xz-pick-zoom" onClick={() => treeRef.current?.zoomBy(1.33)} aria-label="ซูมออก">
              −
            </button>
            <button
              type="button"
              className="xz-hud-btn"
              disabled={pickNote?.tone !== "ok"}
              onClick={() => {
                setPickMode(false);
                setDecorOpen(true);
              }}
            >
              ใช้ช่องนี้
            </button>
            <button
              type="button"
              className="xz-hud-btn is-ghost"
              onClick={() => {
                setPickMode(false);
                setDecorOpen(true);
              }}
            >
              ยกเลิก
            </button>
          </div>
        </div>
      )}

      {decorOpen && (
        <DecorModal
          roomId={room.id}
          roomName={room.name}
          decor={decor}
          initialSlot={decorSlot}
          defaultName={profile?.name ?? ""}
          social={profile?.social}
          onExclusive={(d) => {
            setExclusiveDraft(d);
            setDecorOpen(false);
            setMarkerSlot(null);
          }}
          onPickOnMap={() => {
            setDecorOpen(false);
            setPickNote(null);
            setPickMode(true);
          }}
          onClose={() => {
            setDecorOpen(false);
            setMarkerSlot(null);
          }}
          onPlaced={(d) => {
            setDecorOpen(false);
            setMarkerSlot(null);
            setDecorSlot(null);
            const wid = startWork({ title: "กำลังวางตุ๊กตาหิมะลงลาน", steps: ["บันทึกแล้ว", "วางลงลาน"], step: 1 });
            void refreshDecor().then(() => finishWork(wid, `วางตุ๊กตาหิมะของ ${d.name} แล้ว`, `อยู่ช่อง ${d.slot + 1} รอบต้นคริสต์มาส`));
            treeRef.current?.locate({ kind: "decor", slot: d.slot });
            sfx("place");
            setJustMade({ kind: "snowman", decor: d });
          }}
        />
      )}

      {exclusiveDraft && (
        <ExclusiveModal
          decor={exclusiveDraft}
          roomId={room.id}
          roomName={room.name}
          onClose={() => setExclusiveDraft(null)}
          onPaid={(kind, name) => {
            setExclusiveDraft(null);
            if (kind === "decor") {
              const at = Date.now();
              pendingLocate.current = { kind: "decor", name, at };
              startWork({ title: "กำลังนำตุ๊กตาหิมะ Exclusive ขึ้นลาน", steps: ["ชำระเงินแล้ว", "จัดวางบนลาน", "ขึ้นลาน"], step: 1, wait: { kind: "decor", name, at } });
              void refreshDecor();
            }
          }}
          defaultName={profile?.name ?? ""}
          social={profile?.social}
        />
      )}

      {decorFocus && (
        <DecorInfoCard
          d={decorFocus}
          onClose={() => {
            setDecorFocus(null);
            treeRef.current?.focusDecor(null);
          }}
          onLiked={(id, likes) => {
            setDecorFocus((f) => (f && f.id === id ? { ...f, likes } : f));
            refreshDecor();
          }}
          onShareImage={() => setShareOf({ kind: "snowman", decor: decorFocus })}
        />
      )}

      {/* ปุ่มซูมบนฉาก: ซูมเข้า ออก และกลับมุมมองเริ่มต้น (มือถือกดหรือบีบนิ้วได้ คอมใช้ลูกล้อเมาส์) */}
      <div className={`xmas-zoom ${zoneOpen ? "is-zone" : ""} ${pickMode || giantPick ? "is-pick" : ""}`} role="group" aria-label="ซูมภาพ">
        <button type="button" onClick={() => treeRef.current?.zoomBy(0.8)} aria-label="ซูมเข้า">
          <Icon name="plus" size={18} />
        </button>
        <button type="button" onClick={() => treeRef.current?.zoomBy(1.25)} aria-label="ซูมออก">
          <Icon name="minus" size={18} />
        </button>
        <button type="button" onClick={() => treeRef.current?.resetView()} aria-label="กลับมุมมองเริ่มต้น">
          <Icon name="reset" size={17} />
        </button>
      </div>

      {/* การ์ดคำอวยพรของลูกบอลที่คลิก กล้องจะเลื่อนไปดูลูกบอลนั้นใกล้ ๆ */}
      <MyOrnamentPins
        treeRef={treeRef}
        ids={myInRoom.map((o) => o.id)}
        hidden={
          !sceneReady || !giftDone || guideOn || zoneOpen || away || !!focus || studioOpen || chooseOpen || sheetOpen || decorOpen || exclusiveOpen || supportOpen || inviteOpen || !!shareOf || pickMode || giantPick !== null || doorGo || celebrateOpen || profileEdit
        }
        onOpen={(id) => openMyOrnament(id)}
      />
      {focus && (
        <div className={`xmas-focus ${focusMine ? "is-mine" : ""}`} role="dialog" aria-label="คำอวยพร">
          <button className="xmas-x" onClick={() => setFocus(null)} aria-label="ปิด">
            <Icon name="close" size={18} />
          </button>
          <div className="xmas-focus-head">
            <span className="xmas-focus-orb" aria-hidden>
              <OrnamentPreview color={focus.color} hex={focus.hex} shape={focus.shape} finish={focus.finish} mini />
            </span>
            <div className="xmas-focus-who">
              <span className="xmas-focus-tag">
                {SHAPE_LABEL[focus.shape]} · {colorLabel(focus)}
                {focus.finish && focus.finish !== "gloss" ? ` · ${FINISH_LABEL[focus.finish]}` : ""}
                {focusMine && <em className="xmas-focus-mine">ของคุณ</em>}
              </span>
              <b>{focus.name}</b>
              <SocialLinks social={focus.social} />
            </div>
          </div>
          <blockquote className="xmas-focus-wish">{focus.wish || "ขอให้มีความสุขในวันคริสต์มาส"}</blockquote>
          <div className="xmas-focus-meta">
            <span>
              {orderOf.get(focus.id) ? `ลูกที่ ${orderOf.get(focus.id)!.toLocaleString("th-TH")} ของต้น · ` : ""}
              {new Date(focus.createdAt).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </span>
            <button type="button" className="xmas-focus-back" data-esc-home onClick={() => setFocus(null)}>
              กลับมุมเดิม
            </button>
          </div>
          <div className="xmas-focus-actions">
            <button
              type="button"
              className={`xmas-like-wish ${likedWishes.has(focus.id) ? "is-on" : ""}`}
              aria-pressed={likedWishes.has(focus.id)}
              onClick={() => likeWish(focus.id)}
              disabled={likedWishes.has(focus.id) || focus.id === "preview"}
            >
              <Icon name="heart" size={15} />
              {likedWishes.has(focus.id) ? "ถูกใจแล้ว" : "ถูกใจ"}
              <span>{(board.counts[focus.id] ?? 0) + (likedWishes.has(focus.id) && !board.counts[focus.id] ? 1 : 0)}</span>
            </button>
            {focusMine && (
              <button type="button" className="xmas-focus-share" onClick={() => setShareOf({ kind: "ornament", ornament: focus })}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
                  <path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                แชร์เป็นการ์ด
              </button>
            )}
          </div>
          {focusMine && myInRoom.length > 1 && (
            <button
              type="button"
              className="xmas-focus-next"
              onClick={() => {
                const i = myInRoom.findIndex((o) => o.id === focus.id);
                openMyOrnament(myInRoom[(i + 1) % myInRoom.length].id);
              }}
            >
              ลูกถัดไปของฉัน ({myInRoom.findIndex((o) => o.id === focus.id) + 1}/{myInRoom.length}) <Icon name="next" size={14} />
            </button>
          )}
        </div>
      )}

      {chooseOpen && (
        <div className="xc-choose-back" role="presentation" onClick={() => setChooseOpen(false)}>
          <div className="xc-choose" role="dialog" aria-modal="true" aria-label="เลือกแบบคำอวยพร" onClick={(e) => e.stopPropagation()}>
            <p className="xc-kicker">คำอวยพร · {room.name}</p>
            <h2>อยากอวยพรแบบไหน</h2>
            <button
              type="button"
              className="xc-choose-opt"
              onClick={() => {
                setChooseOpen(false);
                setStudioMandatory(false);
                setStudioEnter(false);
                setStudioOpen(true);
              }}
            >
              <span className="xc-choose-ico" aria-hidden>
                <Icon name="bauble" size={26} />
              </span>
              <span>
                <b>
                  ทำการ์ดอวยพร
                  {cardLeft !== null && <em className={`xq-badge ${cardLeft === 0 ? "is-done" : ""}`}>{cardLeft === 0 ? "ครบแล้ว" : `เหลือ ${cardLeft}/${cardLimit} ใบ`}</em>}
                </b>
                <small>ออกแบบการ์ด ตกแต่งซอง เขียนข้อความได้หลายกล่อง แล้วส่งไปโซนคำอวยพร ส่งได้ {cardLimit} ใบต่อห้อง</small>
              </span>
            </button>
            {/* ต้นเต็มแล้วแขวนไม่ได้อีก บอกตั้งแต่ตรงนี้ ไม่ใช่ให้กรอกจนเสร็จแล้วค่อยเด้งว่าเต็ม */}
            <button
              type="button"
              className={`xc-choose-opt ${treeFull ? "is-off" : ""}`}
              disabled={treeFull}
              onClick={() => {
                if (treeFull) return;
                setChooseOpen(false);
                setSheetOpen(true);
                setFeedOpen(false);
                setPanelPulse((n) => n + 1);
              }}
            >
              <span className="xc-choose-ico" aria-hidden>
                <Icon name="tree" size={26} />
              </span>
              <span>
                <b>
                  แขวนคำอวยพร
                  {treeFull ? (
                    <em className="xq-badge is-done">เต็มทุกต้นแล้ว</em>
                  ) : (
                    ornLeft !== null && <em className={`xq-badge ${ornDone ? "is-done" : ""}`}>{ornDone ? "ครบแล้ว" : `เหลือ ${ornLeft}/${ornLimit} ลูก`}</em>
                  )}
                </b>
                <small>
                  {treeFull
                    ? `${room.name}แขวนครบทุกต้นแล้ว แต่ยังทำการ์ดอวยพรส่งเข้าโซนได้ไม่จำกัดจำนวนคน`
                    : `แขวนลูกบอลบนต้นคริสต์มาส เลือกสี รูปทรง และเขียนคำอวยพรสั้น ๆ แขวนได้ ${ornLimit} ลูกต่อห้อง`}
                </small>
              </span>
            </button>
            {treeFull && (
              <a
                className="xc-choose-other"
                href="/Christmas?pick=1"
                onClick={(e) => {
                  e.preventDefault();
                  if (doorGo) return;
                  setChooseOpen(false);
                  markInternalNav();
                  markJourney({ from: room.name });
                  treeRef.current?.depart();
                  setDoorGo(true);
                }}
              >
                หรือไปช่วยจังหวัดอื่นที่ต้นยังไม่เต็ม <Icon name="next" size={14} />
              </a>
            )}
          </div>
        </div>
      )}

      {sharedCard && (
        <CardReveal
          key={sharedCard.id}
          card={sharedCard}
          room={roomId}
          liked={likedWishes.has(sharedCard.id)}
          onLike={() => likeCard(sharedCard.id)}
          onShareImage={() => setShareOf({ kind: "card", card: sharedCard })}
          onClose={() => {
            setSharedCard(null);
            try {
              const u = new URL(window.location.href);
              u.searchParams.delete("card");
              window.history.replaceState(null, "", u.toString());
            } catch {
              /* ไม่เป็นไร */
            }
          }}
        />
      )}

      {studioOpen && (
        <CardStudio
          roomId={roomId}
          roomName={room.name}
          defaultName={profile?.name ?? ""}
          social={profile?.social}
          mandatory={studioMandatory}
          enter={studioEnter}
          onClose={() => {
            setStudioOpen(false);
            refreshQuota();
          }}
          onSent={(card) => {
            const firstCard = studioMandatory; // ใบบังคับของผู้ใช้ใหม่
            refreshQuota();
            setStudioOpen(false);
            setStudioMandatory(false);
            setStudioEnter(false);
            setCards((list) => [card, ...list.filter((c) => c.id !== card.id)]);
            rememberMyCard(card.id);
            setMineIds(myCardIds());
            notify("ok", "การ์ดของคุณถูกส่งไปโซนคำอวยพรแล้ว");
            refreshCards();
            if (firstCard) {
              // ผู้ใช้ใหม่เพิ่งทำการ์ดใบแรก: พาทัวร์ลานก่อน แล้วค่อยชวนแชร์ตอนทัวร์จบ
              // (ถ้าเปิดแผงชวนแชร์ทันที ผู้ใช้จะแตะปิดแผงแล้วทัวร์ถูกยกเลิกกลางคัน)
              afterTourRef.current = { kind: "card", card };
              window.setTimeout(() => {
                treeRef.current?.tour(true);
                // ถ้าทัวร์เริ่มไม่ได้ (กล้องติดโหมดอื่นอยู่) ก็ขึ้นแผงชวนแชร์ตามปกติ ไม่ให้ค้างหาย
                window.setTimeout(() => {
                  if (!afterTourRef.current || tourOnRef.current) return;
                  const pending = afterTourRef.current;
                  afterTourRef.current = null;
                  setJustMade(pending);
                }, 900);
              }, 700);
            } else {
              setJustMade({ kind: "card", card });
            }
          }}
        />
      )}

      {/* โซนคำอวยพรอยู่บนแผนที่: แถบควบคุมรวมเป็นกองเดียวเหนือเมนู จึงไม่ซ้อนกันแม้ปุ่มขึ้นบรรทัดใหม่ */}
      {zoneOpen && !zoneList && (
        <div className="xz-dock">
      {/* เลื่อนชมทีละกำแพง: ทุกหน้ากำแพงมีจุดยืนมองตรง ๆ จึงเห็นซองครบทุกใบ ไม่มีใบไหนถูกบัง */}
      {zoneStop && zoneTotal > 0 && (
        <div className="xz-nav" role="group" aria-label="เลื่อนชมกำแพงการ์ด">
          <button type="button" className="xz-nav-btn" aria-label="กำแพงก่อนหน้า" onClick={() => treeRef.current?.zoneStep(-1)}>
            ‹
          </button>
          <span className="xz-nav-label">
            กำแพง {zoneStop.index + 1}/{zoneStop.total}
            <small className="xz-nav-count">{zoneTotal} ใบ</small>
          </span>
          <button type="button" className="xz-nav-btn" aria-label="กำแพงถัดไป" onClick={() => treeRef.current?.zoneStep(1)}>
            ›
          </button>
        </div>
      )}
        <div className="xz-hud" role="toolbar" aria-label="โซนคำอวยพร">
          <span className="xz-hud-count">
            โซนคำอวยพร · {zoneTotal} ใบ
            <span className="xz-hud-hint-text">{zoneTotal === 0 ? " · ยังไม่มีการ์ดในโซนนี้" : " · แตะซองบนกำแพงเพื่อเปิดการ์ด"}</span>
          </span>
          <button type="button" className={`xz-hud-btn ${zoneTotal > 0 ? "is-hint" : ""}`} onClick={() => setZoneList(true)} disabled={zoneTotal === 0}>
            ดูรายการ
          </button>
          {zonePins.some((p) => mineIds.has(p.id)) && (
            <button
              type="button"
              className="xz-hud-btn"
              onClick={() => {
                const mine = zonePins.find((p) => mineIds.has(p.id));
                if (mine) treeRef.current?.focusZoneCard(mine.id);
              }}
            >
              การ์ดของฉัน
            </button>
          )}
          <button
            type="button"
            className="xz-hud-btn is-ghost"
            data-esc-home
            onClick={() => {
              setZoneList(false);
              setZoneOpen(false);
              treeRef.current?.returnView();
            }}
          >
            กลับมุมเดิม
          </button>
        </div>
        </div>
      )}
      {zoneOpen && !zoneList && zonePins.length > 0 && (
        <div className="xz-pins">
          {zonePins.map((p) => {
            const mine = mineIds.has(p.id);
            if (!mine) return null;
            // การ์ดนอกจอ: แสดงเฉพาะการ์ดของเราเป็นลูกศรที่ขอบจอ แตะแล้วกล้องบินไปหา
            if (!p.visible) {
              if (!mine) return null;
              return (
                <button
                  key={p.id}
                  type="button"
                  className="xz-pin is-mine is-edge"
                  style={{ left: p.x, top: p.y }}
                  aria-label="การ์ดของคุณอยู่นอกจอ แตะเพื่อไป"
                  onClick={() => treeRef.current?.focusZoneCard(p.id)}
                >
                  <span className="xz-pin-arrow" style={{ transform: `rotate(${p.angle}deg)` }} aria-hidden>
                    <Icon name="next" size={18} />
                  </span>
                  <span className={`xz-pin-label xz-pin-label-edge ${p.x < window.innerWidth / 2 ? "at-left" : "at-right"}`}>การ์ดของคุณ</span>
                </button>
              );
            }
            return (
              <button
                key={p.id}
                type="button"
                className={`xz-pin ${mine ? "is-mine" : ""}`}
                style={{ left: p.x, top: p.y }}
                aria-label={mine ? "การ์ดของคุณ" : "ซองคำอวยพร"}
                title={mine ? "การ์ดของคุณ" : "ดูคำอวยพร"}
                onClick={() => openCard(p.id)}
              >
                {mine && <span className="xz-pin-label">การ์ดของคุณ</span>}
              </button>
            );
          })}
        </div>
      )}
      {zoneOpen && zoneList && (
        <WishZone
          cards={zoneAll}
          total={zoneTotal}
          hasMore={zoneAll.length < zoneTotal}
          liked={likedWishes}
          loading={zoneBusy}
          room={roomId}
          onLoadMore={() => loadZone(zonePage + 1)}
          onLike={(id) => likeCard(id)}
          onShareCard={(card) => setShareOf({ kind: "card", card })}
          onOpenCard={fetchCard}
          onClose={() => setZoneList(false)}
        />
      )}
      {!zoneOpen && away && !place && (
        <div className="xz-hud" role="toolbar" aria-label="กลับมุมเดิม">
          <button type="button" className="xz-hud-btn is-ghost" data-esc-home onClick={() => treeRef.current?.returnView()}>
            กลับมุมเดิม
          </button>
        </div>
      )}
      {cardOpening && !zoneReveal && (
        <div className="xz-opening" role="status">
          <span className="xz-opening-dot" aria-hidden />
          กำลังเปิดการ์ด…
        </div>
      )}

      {zoneReveal && (
        <CardReveal
          key={zoneReveal.id}
          card={zoneReveal}
          room={roomId}
          liked={likedWishes.has(zoneReveal.id)}
          onLike={() => likeCard(zoneReveal.id)}
          onClose={() => setZoneReveal(null)}
        />
      )}

      {/* แผงแขวนลูกบอล */}
      {sheetOpen && (
      <section key={panelPulse} className={`xmas-panel glass xmas-wish ${sheetOpen ? "is-open" : ""} ${panelPulse ? "is-pulse" : ""}`} aria-label="แขวนคำอวยพร">
        <button className="xmas-sheet-toggle" onClick={() => setSheetOpen((v) => !v)} aria-expanded={sheetOpen}>
          {sheetOpen ? "ปิดแผง" : "แขวนคำอวยพรของคุณ"}
        </button>
        <form onSubmit={hang} className={`xmas-form xmas-wish-form ${wishTab === "text" ? "is-text-tab" : ""}`}>
          <div className="xmas-build-top">
            <button type="button" className="xmas-form-close" onClick={() => setSheetOpen(false)} aria-label="ปิดแผงแขวนคำอวยพร">
              <Icon name="close" size={18} />
            </button>
            <p className="xmas-kicker">แขวนคำอวยพร</p>
            <div className="xmas-build-preview xmas-ornament-preview">
              <OrnamentPreview color={form.color} hex={form.hex} shape={form.shape} finish={form.finish} />
              <span className="xow-chip">
                <i style={{ background: ornamentHex(form) }} aria-hidden />
                {SHAPE_LABEL[form.shape]} · {colorLabel(form)} · {FINISH_LABEL[form.finish]}
              </span>
            </div>
            <p className={`xmas-build-slot ${pick ? "is-set" : ""}`}>
              {pick ? `เลือกตำแหน่งแล้ว · ความสูง ${Math.round(pick.height * 100)}%` : "แตะที่ต้นคริสต์มาสเพื่อเลือกตำแหน่ง"}
            </p>
          </div>

          <div className="xmas-part-tabs" role="tablist" aria-label="หมวดลูกบอล">
            {(
              [
                ["color", "สีลูกบอล"],
                ["shape", "รูปทรง"],
                ["text", "ข้อความ"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={wishTab === id} className={wishTab === id ? "is-on" : ""} onClick={() => setWishTab(id)}>
                {label}
              </button>
            ))}
          </div>

          <div className="xmas-part-body" role="tabpanel">
            {wishTab === "color" && (
              <div className="xow-color">
                <div className="xow-swatches" role="radiogroup" aria-label="สีลูกบอล">
                  {ORNAMENT_COLORS.map((c) => {
                    const on = !form.hex && form.color === c;
                    return (
                      <button
                        type="button"
                        key={c}
                        role="radio"
                        aria-checked={on}
                        aria-label={COLOR_INFO[c].label}
                        title={COLOR_INFO[c].label}
                        className={`xow-sw ${on ? "is-on" : ""}`}
                        style={{ "--sw": COLOR_INFO[c].hex } as CSSProperties}
                        onClick={() => setForm({ ...form, color: c, hex: undefined })}
                      />
                    );
                  })}
                  <label className={`xow-sw is-custom ${form.hex ? "is-on" : ""}`} title="เลือกสีเอง" style={form.hex ? ({ "--sw": form.hex } as CSSProperties) : undefined}>
                    <input
                      type="color"
                      value={ornamentHex(form)}
                      aria-label="เลือกสีเอง"
                      onChange={(e) => setForm({ ...form, hex: isHex(e.target.value) ? e.target.value.toLowerCase() : undefined })}
                    />
                  </label>
                </div>
                <div className="xow-row">
                  <p className="xow-picked">
                    <b>{colorLabel(form)}</b>
                    {form.hex ? <span className="xow-hex">{form.hex.toUpperCase()}</span> : null}
                  </p>
                  <div className="xow-finish" role="radiogroup" aria-label="ผิวลูกบอล">
                    {ORNAMENT_FINISHES.map((fi) => (
                      <button key={fi} type="button" role="radio" aria-checked={form.finish === fi} className={`is-${fi} ${form.finish === fi ? "is-on" : ""}`} onClick={() => setForm({ ...form, finish: fi })}>
                        <i aria-hidden style={{ "--sw": ornamentHex(form) } as CSSProperties} />
                        {FINISH_LABEL[fi]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {wishTab === "shape" && (
              <>
                <div className="xow-shapes" aria-label="รูปทรงลูกบอล">
                  {ORNAMENT_SHAPES.map((sh) => {
                    // รูปทรงพิเศษที่ยังไม่ได้แลก: กดแล้วพาไปร้านแทนที่จะเลือกไม่ได้เฉย ๆ
                    const locked = isSpecialShape(sh) && !ownedShapes.includes(sh);
                    return (
                      <button
                        type="button"
                        key={sh}
                        className={`xow-shape ${form.shape === sh ? "is-on" : ""} ${locked ? "is-locked" : ""}`}
                        aria-pressed={form.shape === sh}
                        title={locked ? `${SHAPE_LABEL[sh]} · แลกที่ตลาดคริสต์มาส ${SPECIAL_PRICE[sh]} เหรียญ` : SHAPE_LABEL[sh]}
                        onClick={() => (locked ? setShopOpen(true) : setForm({ ...form, shape: sh }))}
                      >
                        <OrnamentPreview color={form.color} hex={form.hex} shape={sh} finish={form.finish} mini />
                        <span>{SHAPE_LABEL[sh]}</span>
                        {locked && (
                          <i className="xow-lock" aria-hidden>
                            <Icon name="star" size={11} />
                          </i>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {wishTab === "text" && (
              <div className="xmas-wish-text">
                <label className="xmas-field">
                  <span className="xmas-field-label">ชื่อที่จะแสดงบนลูกบอล</span>
                  <input value={form.name} maxLength={20} required onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="เช่น ฟ้า" autoComplete="nickname" />
                </label>
                <button type="button" className="xmas-link-btn xmas-profile-edit" onClick={() => setProfileEdit(true)}>
                  {profile?.social && Object.keys(profile.social).length > 0 ? "แก้ไขชื่อและโซเชียล" : "เพิ่มลิงก์ Instagram / Facebook"}
                </button>
                <label className="xmas-field">
                  <span className="xmas-field-label">
                    คำอวยพร <em>{form.wish.length}/140</em>
                  </span>
                  <textarea value={form.wish} maxLength={140} rows={4} onChange={(e) => setForm({ ...form, wish: e.target.value })} placeholder="ขอให้ปีนี้…" />
                </label>
                <button
                  type="button"
                  className="xmas-preview-btn"
                  onClick={() =>
                    setFocus({ id: "preview", name: form.name.trim() || "ชื่อของคุณ", wish: form.wish.trim(), color: form.color, hex: form.hex, finish: form.finish, shape: form.shape, height: 0.5, angle: 0, createdAt: Date.now() })
                  }
                >
                  ดูตัวอย่างการ์ดคำอวยพร
                </button>
              </div>
            )}
          </div>

          <div className="xmas-build-foot">
            {message && <p className={`xmas-msg ${message.kind}`}>{message.text}</p>}
            {ornLeft !== null && (
              <p className={`xq-line ${ornDone ? "is-done" : ""}`}>
                <span className="xq-pips" aria-hidden>
                  {Array.from({ length: ornLimit }, (_, i) => (
                    <i key={i} className={i < ornLimit - ornLeft ? "is-used" : ""} />
                  ))}
                </span>
                {ornDone ? `แขวนครบ ${ornLimit} ลูกในห้องนี้แล้ว` : `แขวนได้อีก ${ornLeft} จาก ${ornLimit} ลูกในห้องนี้`}
                <span className="xq-coins">
                  <i className="xmk-coin" aria-hidden />
                  {coins.toLocaleString("th-TH")}
                </span>
              </p>
            )}
            {/* หมดสิทธิ์แล้วไม่ควรเป็นทางตัน: แลกเพิ่มได้ตรงนี้เลยถ้าเหรียญพอ */}
            {ornDone && (
              <button type="button" className="xq-swap" onClick={() => setShopOpen(true)}>
                <i className="xmk-coin" aria-hidden />
                {coins >= 120 ? "แลกสิทธิ์เพิ่ม 1 ใบ · 120 เหรียญ" : `แลกสิทธิ์เพิ่มต้องใช้ 120 เหรียญ · ขาดอีก ${(120 - coins).toLocaleString("th-TH")}`}
              </button>
            )}
            <button className="xmas-submit" disabled={submitting || ornDone}>
              {submitting ? "กำลังแขวน…" : ornDone ? "ครบสิทธิ์ในห้องนี้แล้ว" : pick ? "แขวนลูกบอลบนต้น" : "เลือกตำแหน่งก่อนแขวน"}
            </button>
          </div>
        </form>
      </section>
      )}

      {/* แผงแท็บ: คำอวยพร / Exclusive / สนับสนุนทีม */}
      <FeedPanel
        wishes={ornaments}
        decor={decor}
        feed={feed}
        onWishClick={(o) => setFocus(o)}
        mobileOpen={feedOpen}
        onMobileClose={() => setFeedOpen(false)}
      />
      <RankPanel
        board={board}
        wishes={ornaments}
        open={rankOpen}
        onClose={() => setRankOpen(false)}
        onWishClick={(o) => {
          setRankOpen(false);
          setFocus(o);
        }}
      />
    </div>
  );
}
