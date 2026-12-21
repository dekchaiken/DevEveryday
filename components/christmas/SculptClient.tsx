"use client";

// ลานปั้นของหมู่บ้านปั้นหิมะ: ฉากปั้นเต็มจอ แถบเครื่องมือมุมขวาล่าง ถาดของตกแต่งด้านซ้าย
// ปั้นเสร็จกด "ตั้งในหมู่บ้าน" ตุ๊กตาจะไปยืนในหมู่บ้านของจังหวัดนี้ (คนละหนึ่งตัว บันทึกซ้ำ = แก้ตัวเดิม)
// ระหว่างปั้นเก็บร่างไว้ในเครื่องเรื่อย ๆ ปิดหน้าไปแล้วกลับมาปั้นต่อได้
// โซนนี้แยกจากลานหลัก ไม่เกี่ยวกับช่องตุ๊กตาในลาน
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { STAMPS, packStrokes } from "@/lib/christmas/sculpt";
import { ITEMS_MAX, NAME_MAX, PROP_COLORS, PROP_GROUPS, PROPS, type SavedWork } from "@/lib/christmas/villageWork";
import { getClientId } from "./clientId";
import type { SculptApi, SculptTool, StudioState } from "./SculptStudio";
import "./village.css";
import { Coach, STUDIO_STEPS, useCoach } from "./Coach";
import { Pager, swipeHandlers } from "./Pager";
import { usePaged } from "./usePaged";
import { Icon, type IconName } from "./Icon";
import { SubmitDialog } from "./SubmitDialog";
import { loadProfile, saveProfile } from "./profile";
import { useJourneyArrive, useJourneyGo } from "./useJourney";

// ฉากสามมิติโหลดเฉพาะฝั่งเบราว์เซอร์ หน้าจึงขึ้นเร็วและไม่พังตอนเรนเดอร์ฝั่งเซิร์ฟเวอร์
const SculptStudio = dynamic(() => import("./SculptStudio"), {
  ssr: false,
  loading: () => <div className="xs-stage xv-loading">กำลังเตรียมลานหิมะ…</div>,
});

// เครื่องมือในแถบล่าง: ไอคอน ชื่อ คำใบ้สั้นบนหัวจอ และการ์ดพรีวิว (ใช้ทำอะไร ใช้ยังไง แยกเมาส์/นิ้ว)
type ToolInfo = { k: SculptTool; label: string; icon: IconName; hint: string; what: string; mouse: string; touch: string };
const TOOLS: ToolInfo[] = [
  {
    k: "ball",
    label: "ปั้นก้อน",
    icon: "snowball",
    hint: "กดบนพื้นแล้วลากเพื่อกลิ้งก้อนให้โต · ลากขึ้นไปบนก้อนเดิมแล้วปล่อยเพื่อซ้อน",
    what: "กลิ้งก้อนหิมะบนพื้นให้โตขึ้นเรื่อย ๆ แล้วยกไปซ้อนเป็นตัวตุ๊กตา",
    mouse: "กดเมาส์ค้างบนพื้นแล้วลากไปมา ก้อนจะกลิ้งและโตตามระยะทาง ลากขึ้นไปบนก้อนเดิมแล้วปล่อยเพื่อซ้อน",
    touch: "แตะค้างบนพื้นแล้วลากนิ้วไปมา ก้อนจะกลิ้งและโตตามระยะทาง ลากขึ้นไปบนก้อนเดิมแล้วยกนิ้วเพื่อซ้อน",
  },
  {
    k: "add",
    label: "เติม",
    icon: "addSnow",
    hint: "กดค้างหรือลากบนตัวเพื่อโปะหิมะ · กดบนพื้นเพื่อเริ่มก้อนใหม่",
    what: "โปะหิมะเพิ่มทีละกำ ทำแก้มป่อง พุง แขนก้อนกลม",
    mouse: "กดค้างหรือลากบนตัวตุ๊กตา กดค้างที่เดิมจะโปะหนาขึ้น ปรับขนาดแปรงได้ที่แถบด้านล่าง",
    touch: "แตะค้างหรือลากนิ้วบนตัวตุ๊กตา แตะค้างที่เดิมจะโปะหนาขึ้น ปรับขนาดแปรงได้ที่แถบด้านล่าง",
  },
  {
    k: "sub",
    label: "ขุด",
    icon: "dig",
    hint: "ลากบนตัวเพื่อขุดออก ลากซ้ำที่เดิมจะลึกขึ้น",
    what: "ตักหิมะออก ทำเอว คอ หรือร่องต่าง ๆ",
    mouse: "ลากเมาส์บนตัวตุ๊กตา ลากซ้ำที่เดิมจะลึกขึ้น",
    touch: "ลากนิ้วบนตัวตุ๊กตา ลากซ้ำที่เดิมจะลึกขึ้น",
  },
  {
    k: "smooth",
    label: "เกลี่ย",
    icon: "smooth",
    hint: "ลากบนผิวที่ขรุขระให้เรียบเนียน",
    what: "ลูบผิวหิมะให้เรียบ ลบรอยต่อระหว่างก้อน",
    mouse: "ลากวนบนผิวที่ขรุขระหรือรอยต่อ ยิ่งลากนานยิ่งเนียน",
    touch: "ลากนิ้ววนบนผิวที่ขรุขระหรือรอยต่อ ยิ่งลากนานยิ่งเนียน",
  },
  {
    k: "drill",
    label: "เจาะ",
    icon: "drill",
    hint: "แตะเพื่อเจาะรู หรือลากเพื่อสลักเป็นร่อง เช่น ปาก คิ้ว",
    what: "เจาะรูหรือสลักร่อง สำหรับตา ปาก คิ้ว กระดุม",
    mouse: "คลิกเพื่อเจาะรู กดค้างเพื่อเจาะลึก หรือลากเพื่อสลักเป็นเส้น",
    touch: "แตะเพื่อเจาะรู แตะค้างเพื่อเจาะลึก หรือลากนิ้วเพื่อสลักเป็นเส้น",
  },
  {
    k: "cut",
    label: "เลื่อย",
    icon: "saw",
    hint: "ลากเส้นผ่านส่วนที่จะตัด ฝั่งที่เล็กกว่าจะถูกตัดทิ้ง",
    what: "ตัดหิมะเป็นแนวตรง ทำฐานเรียบหรือหัวตัด",
    mouse: "ลากเมาส์เป็นเส้นผ่านส่วนที่จะตัด ฝั่งที่เล็กกว่าจะถูกตัดทิ้ง",
    touch: "ลากนิ้วเป็นเส้นผ่านส่วนที่จะตัด ฝั่งที่เล็กกว่าจะถูกตัดทิ้ง",
  },
  {
    k: "stamp",
    label: "แม่พิมพ์",
    icon: "stamp",
    hint: "เลือกรูปแล้วแตะบนตัว จะปั๊มเป็นลายนูน",
    what: "ปั๊มลายนูน หัวใจ ดาว กล่อง วงกลม ลงบนตัว",
    mouse: "เลือกรูปที่แถบด้านล่าง แล้วคลิกบนตัวตรงที่จะปั๊ม",
    touch: "เลือกรูปที่แถบด้านล่าง แล้วแตะบนตัวตรงที่จะปั๊ม",
  },
  {
    k: "paint",
    label: "ทาสี",
    icon: "brush",
    hint: "เลือกสีแล้วลากบนตัว · สีขาวคือลบสีกลับเป็นหิมะ",
    what: "ระบายสีบนหิมะ แก้มแดง ลายผ้า หรือแต้มจุด",
    mouse: "เลือกสีด้านล่าง แล้วลากเมาส์บนตัว สีขาวใช้ลบสีกลับเป็นหิมะ",
    touch: "เลือกสีด้านล่าง แล้วลากนิ้วบนตัว สีขาวใช้ลบสีกลับเป็นหิมะ",
  },
  {
    k: "deco",
    label: "ของแต่ง",
    icon: "decorate",
    hint: "เลือกของจากถาด แล้วแตะบนตัวตรงที่จะวาง",
    what: "หมวก ผ้าพันคอ ตา จมูก และของประดับกว่า 40 ชิ้น",
    mouse: "เลือกชิ้นจากถาดแล้วคลิกบนตัว คลิกชิ้นที่วางแล้วเพื่อปรับขนาด หมุน สี หรือลากลงถังขยะ",
    touch: "เลือกชิ้นจากถาดแล้วแตะบนตัว แตะชิ้นที่วางแล้วเพื่อปรับขนาด หมุน หรือเปลี่ยนสี",
  },
  {
    k: "orbit",
    label: "หมุนดู",
    icon: "orbit",
    hint: "ลากเพื่อหมุนดูรอบตัว · ล้อเมาส์หรือสองนิ้วเพื่อซูม",
    what: "หมุนกล้องดูรอบตัวตุ๊กตา ซูมเข้าออก",
    mouse: "ลากเมาส์เพื่อหมุน หมุนล้อเมาส์เพื่อซูม (เครื่องมืออื่นใช้คลิกขวาลากเพื่อหมุนได้)",
    touch: "ลากนิ้วเพื่อหมุน ใช้สองนิ้วถ่างหรือหุบเพื่อซูม (เครื่องมืออื่นใช้สองนิ้วหมุนได้)",
  },
];

// สีที่เข้ากับธีมคริสต์มาส ไม่ใช่วงล้อสีเต็มรูปแบบ จะได้ไม่ออกมาจัดจ้านเกินฉาก
const COLORS: { hex: number; label: string }[] = [
  { hex: 0xffffff, label: "หิมะ (ลบสี)" },
  { hex: 0xc0354c, label: "แดงเบอร์รี" },
  { hex: 0x2f7a4a, label: "เขียวสน" },
  { hex: 0xe0a83a, label: "ทอง" },
  { hex: 0x3f74b8, label: "ฟ้าน้ำแข็ง" },
  { hex: 0xf2a7b8, label: "ชมพูลูกกวาด" },
  { hex: 0x7a4a2a, label: "น้ำตาลไม้" },
  { hex: 0x2b2b30, label: "ดำถ่าน" },
];

const BRUSHED: SculptTool[] = ["add", "sub", "smooth", "drill", "stamp", "paint"];
const hexCss = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

type Draft = { at: number; work: SavedWork };
const draftKey = (room: string) => `xmas-vil-draft:${room}`;
const NAME_KEY = "xmas-vil-name";
function readDraft(room: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(room)) ?? "null") as Draft | null;
    return d && typeof d.at === "number" && d.work?.strokes ? d : null;
  } catch {
    return null;
  }
}
function dropDraft(room: string) {
  try {
    localStorage.removeItem(draftKey(room));
  } catch {
    // ที่เก็บในเครื่องใช้ไม่ได้ (โหมดส่วนตัว) ก็แค่ไม่มีร่าง
  }
}

type Mine = { id: string; v: number; updatedAt: number; name: string };

export default function SculptClient({ roomId, roomName }: { roomId: string; roomName: string }) {
  const api = useRef<SculptApi | null>(null);
  const binRef = useRef<HTMLDivElement>(null);
  const coach = useCoach("xmas:coach:studio");
  // การ์ดพรีวิวเครื่องมือ: เอาเมาส์ชี้ (คอม) หรือเลือกเครื่องมือ (มือถือ แสดงสักครู่แล้วหายเอง)
  const [peek, setPeek] = useState<{ k: SculptTool; why: "hover" | "pick" } | null>(null);
  const [touchUi, setTouchUi] = useState(false);
  const peekTimer = useRef(0);
  useEffect(() => setTouchUi(window.matchMedia("(pointer: coarse)").matches), []);
  const showPeek = (k: SculptTool, why: "hover" | "pick") => {
    window.clearTimeout(peekTimer.current);
    setPeek({ k, why });
    if (why === "pick") peekTimer.current = window.setTimeout(() => setPeek((p) => (p?.why === "pick" ? null : p)), 3200);
  };
  const hidePeek = (why: "hover" | "pick") => setPeek((p) => (p?.why === why ? null : p));
  const peekTool = peek ? TOOLS.find((t) => t.k === peek.k) ?? null : null;
  const [state, setState] = useState<StudioState>({
    canUndo: false,
    canRedo: false,
    strokes: 0,
    items: 0,
    selected: false,
    sel: null,
    overBin: false,
  });
  const [tool, setTool] = useState<SculptTool>("ball");
  const [hint, setHint] = useState(TOOLS[0].hint);
  const [brush, setBrush] = useState(0.11);
  const [color, setColor] = useState(COLORS[1].hex);
  const [stamp, setStamp] = useState(0);
  const [straight, setStraight] = useState(false);
  const [group, setGroup] = useState<(typeof PROP_GROUPS)[number]>("หัว");
  const [picked, setPicked] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [askReset, setAskReset] = useState(false);
  const [ready, setReady] = useState(false);
  const [mine, setMine] = useState<Mine | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveThumb, setSaveThumb] = useState<string | null>(null);
  const [editingAtOpen, setEditingAtOpen] = useState(false);
  const [ig, setIg] = useState("");
  useEffect(() => setIg(loadProfile()?.social?.ig ?? ""), []); // จำไว้ตอนเปิด (บันทึกเสร็จ mine จะมีค่าเสมอ)
  // ปุ่มกลับและไปดูในหมู่บ้าน: ม่านเมฆเดินทางแบบเดียวกับหน้าอื่น
  const journey = useJourneyGo();
  const arriveVeil = useJourneyArrive("ลานปั้นหิมะ");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  // เวลาที่บันทึกล่าสุด: ตัวตั้งเวลาเก็บร่างที่ค้างจากการแก้ก่อนกดบันทึก ต้องไม่ไปเขียนร่างทับหลังบันทึกแล้ว
  // (ไม่งั้นเปิดใหม่จะขึ้นว่า "ปั้นต่อจากร่าง" ทั้งที่เหมือนตัวที่บันทึกไว้ทุกอย่าง)
  const savedAt = useRef(0);

  const onReady = useCallback((a: SculptApi) => {
    api.current = a;
    setReady(true);
  }, []);

  // ตอนเปิดหน้า: มีร่างในเครื่องที่ใหม่กว่างานที่บันทึก = ปั้นต่อจากร่าง ไม่งั้นโหลดตัวที่ตั้งไว้ในหมู่บ้านมาแก้
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    (async () => {
      try {
        setName(localStorage.getItem(NAME_KEY) ?? "");
      } catch {
        // ไม่มีชื่อที่จำไว้ก็ไม่เป็นไร
      }
      const draft = readDraft(roomId);
      let saved: Mine | null = null;
      try {
        const r = await fetch(`/api/christmas/village?room=${roomId}&clientId=${encodeURIComponent(getClientId())}`);
        const j = (await r.json()) as {
          items?: (Mine & { id: string })[];
          mine?: string | null;
        };
        const hit = j.items?.find((x) => x.id === j.mine);
        if (hit)
          saved = {
            id: hit.id,
            v: hit.v,
            updatedAt: hit.updatedAt,
            name: hit.name,
          };
      } catch {
        // โหลดรายชื่อไม่ได้ (เน็ตหลุด) ยังปั้นได้ตามปกติ แค่ไม่รู้ว่าเคยตั้งไว้
      }
      if (!alive) return;
      setMine(saved);
      if (saved) setName((n) => n || saved!.name);
      if (draft && (!saved || draft.at > saved.updatedAt)) {
        if (api.current?.load(draft.work)) setHint("ปั้นต่อจากที่ค้างไว้ในเครื่องนี้");
        return;
      }
      if (saved) {
        try {
          const w = (await (await fetch(`/api/christmas/village/work?room=${roomId}&id=${saved.id}&v=${saved.v}`)).json()) as SavedWork;
          if (alive && api.current?.load(w)) setHint("โหลดตุ๊กตาของคุณในหมู่บ้านมาแก้ต่อแล้ว");
        } catch {
          // โหลดงานเดิมไม่ได้ เริ่มจากตุ๊กตาพื้นฐานไปก่อน
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [ready, roomId]);

  // เก็บร่างลงเครื่องหลังหยุดมือสักครู่ เฉพาะเมื่อมีการแก้จริง (เปิดหน้ามาเฉย ๆ ไม่ทับร่างเดิม)
  useEffect(() => {
    if (!ready || !state.canUndo) return;
    const changedAt = Date.now();
    const id = window.setTimeout(() => {
      if (savedAt.current >= changedAt) return;
      const w = api.current?.work();
      if (!w) return;
      try {
        const draft: Draft = {
          at: Date.now(),
          work: { strokes: packStrokes(w.strokes), items: w.items },
        };
        localStorage.setItem(draftKey(roomId), JSON.stringify(draft));
      } catch {
        // ที่เก็บเต็มหรือใช้ไม่ได้ ข้ามไป งานยังอยู่บนจอ
      }
    }, 1500);
    return () => window.clearTimeout(id);
  }, [ready, roomId, state]);

  const save = async () => {
    const a = api.current;
    const nm = name.trim();
    if (!a || !nm || saving) return;
    setSaving(true);
    setSaveErr("");
    try {
      const w = a.work();
      const res = await fetch("/api/christmas/village", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room: roomId,
          clientId: getClientId(),
          name: nm,
          // IG ใช้ติดต่อผู้ชนะประกวด (ไม่บังคับ) จำไว้ในโปรไฟล์เดียวกับลานคริสต์มาส
          social: ig.trim() ? { ...(loadProfile()?.social ?? {}), ig: ig.trim() } : (loadProfile()?.social ?? {}),
          work: { strokes: packStrokes(w.strokes), items: w.items },
          thumb: a.snapshot(),
        }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        v?: number;
        error?: string;
      };
      if (!res.ok || !j.ok || !j.id) {
        setSaveErr(j.error ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
        return;
      }
      try {
        localStorage.setItem(NAME_KEY, nm);
      } catch {
        // จำชื่อไม่ได้ก็ไม่เป็นไร
      }
      {
        const prof = loadProfile();
        if (ig.trim() || prof) saveProfile({ name: prof?.name || nm, social: { ...(prof?.social ?? {}), ...(ig.trim() ? { ig: ig.trim() } : {}) } });
      }
      savedAt.current = Date.now();
      dropDraft(roomId);
      setMine({ id: j.id, v: j.v ?? 1, updatedAt: Date.now(), name: nm });
      setSavedId(j.id);
    } catch {
      setSaveErr("เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
    } finally {
      setSaving(false);
    }
  };
  const onState = useCallback((s: StudioState) => setState(s), []);

  const choose = (t: SculptTool) => {
    setTool(t);
    setPicked(null);
    api.current?.setTool(t);
    setHint(TOOLS.find((x) => x.k === t)?.hint ?? "");
  };

  // รูปย่อของตกแต่งวาดตอนเปิดถาดครั้งแรก ไม่ถ่วงตอนโหลดหน้า
  useEffect(() => {
    if (tool !== "deco" || Object.keys(thumbs).length || !api.current) return;
    let alive = true;
    const id = window.setTimeout(() => void api.current?.thumbs().then((t) => alive && setThumbs(t)), 30);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [tool, thumbs]);

  // ปุ่มลัดบนคอม: ⌘Z / Ctrl+Z ย้อนกลับ, ⇧⌘Z / Ctrl+Y ทำซ้ำ
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) api.current?.undo();
      else if ((k === "z" && e.shiftKey) || k === "y") api.current?.redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const items = useMemo(() => PROPS.filter((p) => p.group === group), [group]);
  // ถาดของแต่งแบ่งหน้าให้พอดีกล่อง (ไม่ต้องเลื่อน) จอมือถือช่องเตี้ยกว่า
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 820px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const trayPage = usePaged(items, { minW: narrow ? 76 : 96, rowH: narrow ? 82 : 96, gap: narrow ? 6 : 8, resetKey: group });
  const showBin = tool === "deco" || state.selected || !!state.carrying;

  return (
    <main className={state.selected ? "xv has-sel" : "xv"}>
      <header className="xv-top">
        <Link
          className="xv-btn"
          href={`/Christmas/village?room=${roomId}`}
          aria-label="กลับไปหมู่บ้าน"
          onClick={(e) => {
            e.preventDefault();
            journey.go(`/Christmas/village?room=${roomId}`, "ลานปั้นหิมะ", `หมู่บ้าน${roomName}`);
          }}
        >
          <Icon name="back" size={16} /> <span className="xv-back-label">หมู่บ้าน</span>
        </Link>
        <div className="xv-title">
          <b>ลานปั้นหิมะ</b>
          <small>{roomName}</small>
        </div>
        <div className="xv-actions">
          <button type="button" className="xv-btn xv-help" onClick={coach.show} aria-label="วิธีเล่น">
            <Icon name="help" size={17} />
            <span className="xv-lbl">วิธีเล่น</span>
          </button>
          <button type="button" className="xv-btn" onClick={() => api.current?.undo()} disabled={!state.canUndo} title="ย้อนกลับ (Ctrl+Z)" aria-label="ย้อนกลับ">
            <Icon name="undo" size={17} />
            <span className="xv-lbl">ย้อนกลับ</span>
          </button>
          <button type="button" className="xv-btn" onClick={() => api.current?.redo()} disabled={!state.canRedo} title="ทำซ้ำ (Ctrl+Y)" aria-label="ทำซ้ำ">
            <Icon name="redo" size={17} />
            <span className="xv-lbl">ทำซ้ำ</span>
          </button>
          <button type="button" className="xv-btn" onClick={() => setAskReset(true)}>
            เริ่มใหม่
          </button>
          <button
            type="button"
            className="xv-btn is-main"
            disabled={!ready}
            onClick={() => {
              setSavedId(null);
              setSaveErr("");
              try {
                setSaveThumb(api.current?.snapshot(240) ?? null);
              } catch {
                setSaveThumb(null);
              }
              setEditingAtOpen(!!mine);
              setSaveOpen(true);
            }}
          >
            <Icon name="trophy" size={16} />
            <span>{mine ? "บันทึก" : "ส่งประกวด"}</span>
          </button>
        </div>
      </header>

      <section className="xv-body">
        <SculptStudio onState={onState} onHint={setHint} onReady={onReady} binRef={binRef} />

        <p className="xv-hint" aria-live="polite">
          {hint}
        </p>
        <p className="xv-count">
          ของแต่ง {state.items}/{ITEMS_MAX}
        </p>

        {saveOpen && (
          <SubmitDialog
            roomId={roomId}
            roomName={roomName}
            editing={editingAtOpen}
            name={name}
            setName={setName}
            nameMax={NAME_MAX}
            saving={saving}
            error={saveErr}
            savedId={savedId}
            thumb={saveThumb}
            ig={ig}
            setIg={setIg}
            onSubmit={() => void save()}
            onClose={() => setSaveOpen(false)}
            onView={() => savedId && journey.go(`/Christmas/village?room=${roomId}&focus=${savedId}`, "ลานปั้นหิมะ", `หมู่บ้าน${roomName}`)}
          />
        )}

        {askReset && (
          <div className="xv-ask" role="dialog" aria-label="เริ่มใหม่">
            <p>เริ่มปั้นใหม่ทั้งหมด? ที่ปั้นไว้จะหายไป</p>
            <div>
              <button
                type="button"
                className="xv-btn is-main"
                onClick={() => {
                  api.current?.reset(true);
                  dropDraft(roomId);
                  setAskReset(false);
                }}
              >
                ตุ๊กตาพื้นฐาน
              </button>
              <button
                type="button"
                className="xv-btn"
                onClick={() => {
                  api.current?.reset(false);
                  dropDraft(roomId);
                  setAskReset(false);
                  choose("add");
                }}
              >
                ลานว่าง
              </button>
              <button type="button" className="xv-btn" onClick={() => setAskReset(false)}>
                ยกเลิก
              </button>
            </div>
          </div>
        )}

        {tool === "deco" && (
          <aside className="xv-tray" aria-label="ถาดของตกแต่ง">
            <nav className="xv-tabs">
              {PROP_GROUPS.map((g) => (
                <button key={g} type="button" className={group === g ? "is-on" : ""} aria-pressed={group === g} onClick={() => setGroup(g)}>
                  {g}
                </button>
              ))}
            </nav>
            <div className="xv-gridwrap" ref={trayPage.ref} {...swipeHandlers(trayPage.prev, trayPage.next)}>
            <div className="xv-grid" role="listbox" aria-label={`ของตกแต่งหมวด${group}`} style={{ gridTemplateColumns: `repeat(${trayPage.cols}, minmax(0, 1fr))` }}>
              {trayPage.slice.map((p) => (
                <button
                  key={p.k}
                  type="button"
                  role="option"
                  aria-selected={picked === p.k}
                  className={picked === p.k ? "xv-item is-on" : "xv-item"}
                  onClick={() => {
                    const next = picked === p.k ? null : p.k;
                    setPicked(next);
                    api.current?.pickItem(next);
                  }}
                >
                  {thumbs[p.k] ? <img src={thumbs[p.k]} alt="" width={48} height={48} /> : <span className="xv-item-dot" aria-hidden />}
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
            </div>
            <div className="xv-traypager">
              <Pager page={trayPage.page} pages={trayPage.pages} prev={trayPage.prev} next={trayPage.next} label="หน้าของแต่ง" />
            </div>
          </aside>
        )}

        <div ref={binRef} className={`xv-bin${showBin ? " is-show" : ""}${state.overBin ? " is-hot" : ""}`} aria-hidden={!showBin}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden>
            <path d="M5 7h14l-1.2 12.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7Zm3-3h8l1 2H7l1-2Z" fill="currentColor" />
          </svg>
          <span>ลากมาทิ้ง</span>
        </div>

        <div className="xv-dock">
          {state.sel ? (
            <div className="xv-edit" aria-label="ปรับของที่เลือก">
              <div className="xv-edit-grid">
                {(
                  [
                    ["ขนาด", "sc", 0.35, 3, 0.01],
                    ["หมุน", "rot", -Math.PI, Math.PI, 0.01],
                    ["เอียง", "tl", -1.2, 1.2, 0.01],
                    ["ยก", "lf", -0.06, 0.2, 0.002],
                  ] as const
                ).map(([label, key, min, max, step]) => (
                  <label key={key} className="xv-slider">
                    <span>{label}</span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={state.sel ? state.sel[key] : 0}
                      onChange={(e) => api.current?.itemLive({ [key]: Number(e.target.value) })}
                      onPointerUp={() => api.current?.itemCommit()}
                      onKeyUp={() => api.current?.itemCommit()}
                      onTouchEnd={() => api.current?.itemCommit()}
                      onBlur={() => api.current?.itemCommit()}
                    />
                  </label>
                ))}
              </div>
              <div className="xv-edit-row">
                {state.sel.tint && (
                  <div className="xv-swatches" role="radiogroup" aria-label="สีของชิ้นนี้">
                    {PROP_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        role="radio"
                        aria-checked={state.sel?.c === c.hex}
                        aria-label={c.label}
                        title={c.label}
                        className={state.sel?.c === c.hex ? "is-on" : ""}
                        style={{ background: hexCss(c.hex) }}
                        onClick={() => {
                          api.current?.itemLive({ c: c.hex });
                          api.current?.itemCommit();
                        }}
                      />
                    ))}
                  </div>
                )}
                <div className="xv-edit-actions">
                  <button type="button" className="xv-btn" onClick={() => api.current?.itemAction("duplicate")}>
                    ทำสำเนา
                  </button>
                  <button type="button" className="xv-btn is-danger" onClick={() => api.current?.itemAction("delete")}>
                    ลบ
                  </button>
                  <button type="button" className="xv-btn is-main" onClick={() => api.current?.itemAction("done")}>
                    เสร็จ
                  </button>
                </div>
              </div>
            </div>
          ) : (
            (BRUSHED.includes(tool) || tool === "cut") && (
              <div className="xv-ctx">
                {BRUSHED.includes(tool) && (
                  <label className="xv-size">
                    ขนาด
                    <input
                      type="range"
                      min={0.05}
                      max={0.22}
                      step={0.01}
                      value={brush}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setBrush(v);
                        api.current?.setBrush(v);
                      }}
                    />
                  </label>
                )}
                {tool === "paint" && (
                  <div className="xv-swatches" role="radiogroup" aria-label="สี">
                    {COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        role="radio"
                        aria-checked={color === c.hex}
                        aria-label={c.label}
                        title={c.label}
                        className={color === c.hex ? "is-on" : ""}
                        style={{ background: hexCss(c.hex) }}
                        onClick={() => {
                          setColor(c.hex);
                          api.current?.setColor(c.hex);
                        }}
                      />
                    ))}
                  </div>
                )}
                {tool === "stamp" && (
                  <div className="xv-seg" role="radiogroup" aria-label="รูปแม่พิมพ์">
                    {STAMPS.map((s, i) => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={stamp === i}
                        className={stamp === i ? "is-on" : ""}
                        onClick={() => {
                          setStamp(i);
                          api.current?.setStamp(i);
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
                {tool === "cut" && (
                  <button
                    type="button"
                    className={straight ? "xv-btn is-on" : "xv-btn"}
                    aria-pressed={straight}
                    onClick={() => {
                      setStraight(!straight);
                      api.current?.setStraight(!straight);
                    }}
                  >
                    ตัดตรง {straight ? "เปิด" : "ปิด"}
                  </button>
                )}
              </div>
            )
          )}

          {peekTool && (
            <div className="xv-peek" id="xv-peek" role="tooltip" key={peekTool.k}>
              <span className={`xv-peek-art is-${peekTool.k}`} aria-hidden>
                <Icon name={peekTool.icon} size={34} />
              </span>
              <span className="xv-peek-text">
                <b>{peekTool.label}</b>
                <small>{peekTool.what}</small>
                <em>{touchUi ? peekTool.touch : peekTool.mouse}</em>
              </span>
            </div>
          )}
          <nav className="xv-tools" role="radiogroup" aria-label="เครื่องมือ">
            {TOOLS.map((t) => (
              <button
                key={t.k}
                type="button"
                role="radio"
                aria-checked={tool === t.k}
                className={tool === t.k ? "is-on" : ""}
                onClick={() => {
                  choose(t.k);
                  showPeek(t.k, "pick");
                }}
                onPointerEnter={(e) => e.pointerType === "mouse" && showPeek(t.k, "hover")}
                onPointerLeave={(e) => e.pointerType === "mouse" && hidePeek("hover")}
                onFocus={() => showPeek(t.k, "hover")}
                onBlur={() => hidePeek("hover")}
                aria-describedby={peek?.k === t.k ? "xv-peek" : undefined}
              >
                <Icon name={t.icon} size={18} />
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </section>
      {coach.open && <Coach title="วิธีปั้น" steps={STUDIO_STEPS} onClose={coach.close} />}
      {journey.veil}
      {arriveVeil}
    </main>
  );
}
