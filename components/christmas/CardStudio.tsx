"use client";

// โต๊ะออกแบบการ์ดอวยพร (รุ่นที่ 2)
// คอม: การ์ดใหญ่ตรงกลาง แผงเครื่องมือด้านขวา ลาก/ย่อขยาย/หมุน/ลบ/ทำสำเนา ได้ที่ตัวของตกแต่งบนการ์ดโดยตรง
//       (ล้อเมาส์ = ย่อขยาย, Shift+ล้อ = หมุน, Delete = ลบ, ลูกศร = ขยับ)
// มือถือ: การ์ดด้านบน แผงด้านล่าง ลากได้ ใช้สองนิ้วบีบ/หมุน และมีปุ่มปรับขนาด/หมุนในแผงด้วย
// ตรวจข้อมูลก่อนส่ง (ชื่อ + ข้อความอย่างน้อย 1 กล่อง) แล้วเล่นแอนิเมชันพับการ์ด ใส่ซอง ปิดผนึก และบินออกไป
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import {
  CARDS_PER_PERSON,
  DEFAULT_CARD,
  EFFECT_LABEL,
  ENV_PATTERN_LABEL,
  ENV_PATTERNS,
  ENVELOPES,
  ENVELOPE_LABEL,
  FONT_KEYS,
  FONT_LABEL,
  MAX_ENV_PROPS,
  MAX_PROPS,
  MAX_TEXTS,
  NAME_MAX,
  PROP_LABEL,
  TEXT_ALIGNS,
  TEXT_BG_LABEL,
  TEXT_BGS,
  TEXT_COLORS,
  TEXT_EFFECTS,
  TEXT_MAX,
  THEME_GROUPS,
  THEME_LABEL,
  textsOf,
  type CardProp,
  type CardRecord,
  type CardSpec,
  type EnvPattern,
  type StickerKind,
  type TextItem,
} from "@/lib/christmas/cardSpec";
import type { Social } from "@/lib/christmas/social";
import { getClientId } from "./clientId";
import { CardView, FONT_CSS, type EditTarget, type HandleAction } from "./CardView";
import { EnvelopeArt, PropArt } from "./CardProps";
import { Icon } from "./Icon";
import "./wishcards.css";
import "./cardstudio.css";
import { readJson } from "@/lib/christmas/apiJson";

const STEPS = [
  { key: "theme", label: "แบบการ์ด" },
  { key: "deco", label: "ตกแต่ง" },
  { key: "text", label: "ข้อความ" },
  { key: "env", label: "ซอง" },
  { key: "send", label: "ส่ง" },
] as const;

const PALETTE: { label: string; kinds: StickerKind[] }[] = [
  { label: "คริสต์มาส", kinds: ["bell", "star", "tree", "bauble", "ornament_star", "ornament_heart", "snowflake", "santa_hat", "reindeer", "sleigh", "stocking", "sock", "wreath", "holly", "mistletoe", "poinsettia", "berries", "pine_branch", "candle", "nutcracker", "drum", "music", "north_pole", "letter"] },
  { label: "สัตว์น่ารัก", kinds: ["snowman", "elf", "angel", "penguin", "polar_bear", "bear", "fox", "hedgehog", "puppy", "kitten", "cat", "seal_pup", "owl", "bunny", "bird", "butterfly"] },
  { label: "ขนม", kinds: ["candy", "candy_heart", "lollipop", "cookie", "gingerbread", "cupcake", "candy_round", "chocolate", "cocoa", "marshmallow", "mug", "house"] },
  { label: "ของขวัญ", kinds: ["gift", "gift_stack", "present_blue", "ribbon", "bow", "tag", "stamp", "seal", "crown", "heart", "sparkle", "firework"] },
  { label: "หน้าหนาว", kinds: ["mitten", "scarf", "earmuffs", "ice_skate", "sled", "igloo", "snowball", "snowglobe", "icicle", "moon", "cloud", "rainbow", "mushroom", "flower", "lantern", "pinecone"] },
];

const PAPER_COLORS = ["#d8b48a", "#0c3026", "#ffffff", "#d6f0fb", "#9f1239", "#0f172a", "#fde68a", "#fbcfe8", "#c8323f", "#2f8a5a", "#1d2350", "#efe3c8"];
const ENV_COLORS = ["#b91c3c", "#d9a93a", "#1f7a4d", "#f4efe3", "#f9a8d4", "#93c5fd", "#7c3aed", "#0f172a", "#fb923c", "#a3e635", "#2dd4bf", "#8b5a2b"];
const INK_COLORS = ["#ffffff", "#fde68a", "#dc2626", "#15803d", "#1d4ed8", "#111827"];
const LABEL_COLORS = ["#fffaf0", "#fde68a", "#fecaca", "#bbf7d0", "#bfdbfe", "#1f2b22", "#c8323f", "#7c3aed"];
const WISH_CHIPS = [
  "สุขสันต์วันคริสต์มาส",
  "ขอให้ปีใหม่มีแต่รอยยิ้ม",
  "Merry Christmas!",
  "ขอให้สุขภาพแข็งแรงตลอดปี",
  "ขอบคุณที่อยู่ข้างกันเสมอ",
  "Happy New Year 2027",
];

type Drag =
  | { mode: "move"; t: EditTarget; host: "card" | "env"; ox: number; oy: number }
  | { mode: "resize"; t: EditTarget; host: "card" | "env"; cx: number; cy: number; d0: number; s0: number }
  | { mode: "rotate"; t: EditTarget; host: "card" | "env"; cx: number; cy: number; a0: number; r0: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function CardStudio({
  roomId,
  roomName,
  defaultName = "",
  social,
  onClose,
  onSent,
  mandatory = false,
  enter = false,
}: {
  roomId: string;
  roomName: string;
  defaultName?: string;
  social?: Social;
  onClose: () => void;
  onSent: (card: CardRecord) => void;
  mandatory?: boolean;
  enter?: boolean;
}) {
  const [spec, setSpec] = useState<CardSpec>({ ...DEFAULT_CARD, name: defaultName, texts: [] });
  const [step, setStep] = useState(0);
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  const [sel, setSel] = useState<EditTarget | null>(null);
  const [envSel, setEnvSel] = useState<number | null>(null);
  const [cat, setCat] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [tried, setTried] = useState(false); // กดส่งแล้วอย่างน้อยหนึ่งครั้ง (แสดงช่องที่ยังขาด)
  const [left, setLeft] = useState<number | null>(null);
  const [limit, setLimit] = useState(CARDS_PER_PERSON);
  const [sending, setSending] = useState<null | "fold" | "insert" | "seal" | "fly">(null);
  const [shake, setShake] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const envRef = useRef<HTMLDivElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const pinch = useRef<{ ids: Map<number, { x: number; y: number }>; d0: number; a0: number; s0: number; r0: number } | null>(null);

  useEffect(() => {
    fetch(`/api/christmas/card?room=${roomId}&clientId=${encodeURIComponent(getClientId())}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { left?: number; limit?: number }) => {
        if (typeof d.limit === "number") setLimit(d.limit);
        setLeft(typeof d.left === "number" ? d.left : CARDS_PER_PERSON);
      })
      .catch(() => setLeft(CARDS_PER_PERSON));
  }, [roomId]);

  const texts = textsOf(spec);
  const filled = texts.filter((t) => t.text.trim() !== "");
  const nameOk = spec.name.trim() !== "";
  const textOk = filled.length > 0;
  const quotaOk = left !== 0;
  const canSend = nameOk && textOk && quotaOk;
  const missing = [!textOk && "ข้อความอวยพรอย่างน้อย 1 กล่อง", !nameOk && "ชื่อผู้ส่ง"].filter(Boolean) as string[];

  const goStep = (i: number) => {
    setStep(i);
    setVisited((v) => new Set(v).add(i));
    setSel(null);
    setEnvSel(null);
    setErr("");
  };

  // ---------- แก้ไขของบนการ์ด/ซอง ----------
  const patchProp = useCallback((host: "card" | "env", i: number, fn: (p: CardProp) => CardProp) => {
    setSpec((s) => (host === "card" ? { ...s, props: s.props.map((p, j) => (j === i ? fn(p) : p)) } : { ...s, envProps: s.envProps.map((p, j) => (j === i ? fn(p) : p)) }));
  }, []);
  const patchText = useCallback((id: string, patch: Partial<TextItem>) => {
    setSpec((s) => ({ ...s, texts: textsOf(s).map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  }, []);
  const getTarget = (t: EditTarget, host: "card" | "env") => {
    if (t.kind === "text") return texts.find((x) => x.id === t.id) ?? null;
    return (host === "card" ? spec.props : spec.envProps)[t.index] ?? null;
  };
  const setTransform = (t: EditTarget, host: "card" | "env", v: { x?: number; y?: number; s?: number; r?: number }) => {
    if (t.kind === "text") patchText(t.id, v);
    else patchProp(host, t.index, (p) => ({ ...p, ...v }));
  };
  const removeTarget = (t: EditTarget, host: "card" | "env") => {
    if (t.kind === "text") setSpec((s) => ({ ...s, texts: textsOf(s).filter((x) => x.id !== t.id) }));
    else setSpec((s) => (host === "card" ? { ...s, props: s.props.filter((_, j) => j !== t.index) } : { ...s, envProps: s.envProps.filter((_, j) => j !== t.index) }));
    if (host === "card") setSel(null);
    else setEnvSel(null);
  };
  const dupTarget = (t: EditTarget, host: "card" | "env") => {
    if (t.kind === "text") {
      if (texts.length >= MAX_TEXTS) return setErr(`เพิ่มข้อความได้สูงสุด ${MAX_TEXTS} กล่อง`);
      const src = texts.find((x) => x.id === t.id);
      if (!src) return;
      const id = crypto.randomUUID();
      setSpec((s) => ({ ...s, texts: [...textsOf(s), { ...src, id, x: clamp(src.x + 0.06, 0.05, 0.95), y: clamp(src.y + 0.06, 0.05, 0.95) }] }));
      setSel({ kind: "text", id });
      return;
    }
    const list = host === "card" ? spec.props : spec.envProps;
    const max = host === "card" ? MAX_PROPS : MAX_ENV_PROPS;
    if (list.length >= max) return setErr(`ใส่ของตกแต่งได้สูงสุด ${max} ชิ้น`);
    const src = list[t.index];
    const copy = { ...src, x: clamp(src.x + 0.07, 0.05, 0.95), y: clamp(src.y + 0.07, 0.05, 0.95) };
    setSpec((s) => (host === "card" ? { ...s, props: [...s.props, copy] } : { ...s, envProps: [...s.envProps, copy] }));
    if (host === "card") setSel({ kind: "prop", index: list.length });
    else setEnvSel(list.length);
  };

  function hostRect(host: "card" | "env") {
    return (host === "card" ? cardRef.current : envRef.current)?.getBoundingClientRect() ?? null;
  }
  function begin(t: EditTarget, host: "card" | "env", mode: HandleAction, e: ReactPointerEvent<HTMLElement>) {
    e.preventDefault();
    if (mode === "delete") return removeTarget(t, host);
    if (mode === "dup") return dupTarget(t, host);
    const r = hostRect(host);
    const item = getTarget(t, host);
    if (!r || !item) return;
    const cx = r.left + item.x * r.width;
    const cy = r.top + item.y * r.height;
    if (mode === "move") drag.current = { mode, t, host, ox: e.clientX - cx, oy: e.clientY - cy };
    if (mode === "resize") drag.current = { mode, t, host, cx, cy, d0: Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy)), s0: item.s };
    if (mode === "rotate") drag.current = { mode, t, host, cx, cy, a0: Math.atan2(e.clientY - cy, e.clientX - cx), r0: item.r };
  }
  useEffect(() => {
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const r = hostRect(d.host);
      if (!r) return;
      if (d.mode === "move") {
        const x = clamp((ev.clientX - d.ox - r.left) / r.width, 0.03, 0.97);
        const y = clamp((ev.clientY - d.oy - r.top) / r.height, 0.03, 0.97);
        setTransform(d.t, d.host, { x, y });
      } else if (d.mode === "resize") {
        const k = Math.hypot(ev.clientX - d.cx, ev.clientY - d.cy) / d.d0;
        setTransform(d.t, d.host, { s: +clamp(d.s0 * k, 0.5, d.t.kind === "text" ? 2.5 : 2).toFixed(3) });
      } else {
        let deg = d.r0 + ((Math.atan2(ev.clientY - d.cy, ev.clientX - d.cx) - d.a0) * 180) / Math.PI;
        deg = ((deg + 540) % 360) - 180;
        // ดูดเข้ามุมตรง (0 / ±90) เมื่อใกล้
        for (const snap of [0, 90, -90, 180, -180]) if (Math.abs(deg - snap) < 4) deg = snap;
        setTransform(d.t, d.host, { r: Math.round(deg) });
      }
    };
    const up = () => (drag.current = null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  });

  // สองนิ้วบนการ์ด: บีบ = ย่อขยาย บิด = หมุน (ชิ้นที่เลือกอยู่)
  const curSel = step === 3 ? (envSel !== null ? ({ kind: "prop", index: envSel } as EditTarget) : null) : sel;
  const curHost: "card" | "env" = step === 3 ? "env" : "card";
  function stageDown(e: ReactPointerEvent<HTMLDivElement>) {
    // แตะที่ว่าง (ไม่ใช่ของตกแต่ง ข้อความ หรือจุดจับ) = เลิกเลือก
    if (!(e.target as HTMLElement).closest(".xc-prop, .xc-text, .xcs-h, .xcs-envsel")) {
      setSel(null);
      setEnvSel(null);
      return;
    }
    if (e.pointerType !== "touch" || !curSel) return;
    const p = pinch.current ?? { ids: new Map(), d0: 0, a0: 0, s0: 1, r0: 0 };
    p.ids.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p.ids.size === 2) {
      const [a, b] = [...p.ids.values()];
      const item = getTarget(curSel, curHost);
      p.d0 = Math.hypot(b.x - a.x, b.y - a.y);
      p.a0 = Math.atan2(b.y - a.y, b.x - a.x);
      p.s0 = item?.s ?? 1;
      p.r0 = item?.r ?? 0;
      drag.current = null;
    }
    pinch.current = p;
  }
  function stageMove(e: ReactPointerEvent<HTMLDivElement>) {
    const p = pinch.current;
    if (!p || !p.ids.has(e.pointerId) || !curSel) return;
    p.ids.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (p.ids.size !== 2) return;
    const [a, b] = [...p.ids.values()];
    const k = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(10, p.d0);
    const rot = ((Math.atan2(b.y - a.y, b.x - a.x) - p.a0) * 180) / Math.PI;
    setTransform(curSel, curHost, { s: +clamp(p.s0 * k, 0.5, curSel.kind === "text" ? 2.5 : 2).toFixed(3), r: Math.round(clamp(p.r0 + rot, -180, 180)) });
  }
  function stageUp(e: ReactPointerEvent<HTMLDivElement>) {
    const p = pinch.current;
    if (!p) return;
    p.ids.delete(e.pointerId);
    if (p.ids.size === 0) pinch.current = null;
  }
  // ล้อเมาส์บนชิ้นที่เลือก: ย่อขยาย (Shift = หมุน)
  function stageWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (!curSel) return;
    const item = getTarget(curSel, curHost);
    if (!item) return;
    if (e.shiftKey) setTransform(curSel, curHost, { r: Math.round(clamp(item.r + (e.deltaY > 0 ? 5 : -5), -180, 180)) });
    else setTransform(curSel, curHost, { s: +clamp(item.s * (e.deltaY > 0 ? 0.94 : 1.06), 0.5, curSel.kind === "text" ? 2.5 : 2).toFixed(3) });
  }
  // แป้นพิมพ์: Delete ลบ ลูกศรขยับ (ไม่ทำงานตอนพิมพ์อยู่)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT")) return;
      if (!curSel) return;
      const item = getTarget(curSel, curHost);
      if (!item) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removeTarget(curSel, curHost);
      }
      const n = e.shiftKey ? 0.05 : 0.01;
      const mv: Record<string, [number, number]> = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] };
      if (mv[e.key]) {
        e.preventDefault();
        setTransform(curSel, curHost, { x: clamp(item.x + mv[e.key][0], 0.03, 0.97), y: clamp(item.y + mv[e.key][1], 0.03, 0.97) });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------- เพิ่มของ ----------
  function addSticker(kind: StickerKind, host: "card" | "env") {
    const list = host === "card" ? spec.props : spec.envProps;
    const max = host === "card" ? MAX_PROPS : MAX_ENV_PROPS;
    if (list.length >= max) return setErr(`ใส่ของตกแต่งบน${host === "card" ? "การ์ด" : "ซอง"}ได้สูงสุด ${max} ชิ้น`);
    setErr("");
    const p: CardProp = { kind, x: 0.25 + Math.random() * 0.5, y: host === "card" ? 0.2 + Math.random() * 0.45 : 0.3 + Math.random() * 0.35, r: Math.round(Math.random() * 24 - 12), s: host === "card" ? 1 : 0.85 };
    setSpec((s) => (host === "card" ? { ...s, props: [...s.props, p] } : { ...s, envProps: [...s.envProps, p] }));
    if (host === "card") setSel({ kind: "prop", index: list.length });
    else setEnvSel(list.length);
  }
  function addText(text = "") {
    if (texts.length >= MAX_TEXTS) return setErr(`เพิ่มข้อความได้สูงสุด ${MAX_TEXTS} กล่อง`);
    setErr("");
    const id = crypto.randomUUID();
    const t: TextItem = { id, text: text.slice(0, TEXT_MAX), x: 0.5, y: [0.62, 0.3, 0.8, 0.45][texts.length] ?? 0.5, r: 0, s: 1, font: texts.length === 0 ? "charm" : "itim", color: TEXT_COLORS[0], bold: false, italic: false, effect: "none" };
    setSpec((s) => ({ ...s, texts: [...textsOf(s), t] }));
    setSel({ kind: "text", id });
    window.setTimeout(() => textArea.current?.focus(), 60);
  }

  // ---------- ส่ง: พับการ์ด ใส่ซอง ปิดผนึก บินไปโซนคำอวยพร ----------
  const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  async function playSend() {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    setSending("fold");
    await wait(1100);
    setSending("insert");
    await wait(1000);
    setSending("seal");
    await wait(900);
    setSending("fly");
    await wait(1300);
  }
  async function send() {
    setTried(true);
    if (!canSend) {
      setShake(true);
      window.setTimeout(() => setShake(false), 500);
      if (!quotaOk) setErr(`ส่งการ์ดครบ ${limit} ใบในห้องนี้แล้ว`);
      else if (!textOk) setErr("ยังไม่มีข้อความอวยพร กดที่รายการด้านบนเพื่อไปเพิ่ม");
      else {
        setErr("กรุณาใส่ชื่อผู้ส่ง");
        nameInput.current?.focus();
      }
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/christmas/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...spec, texts: filled, room: roomId, social: social ?? {}, clientId: getClientId() }),
      });
      const data = await readJson<{ card?: CardRecord; error?: string; left?: number }>(res);
      if (!res.ok || !data.card) {
        if (res.status === 409) setLeft(0);
        throw new Error(data.error ?? "ส่งการ์ดไม่สำเร็จ");
      }
      setLeft(typeof data.left === "number" ? data.left : null);
      setSel(null);
      await playSend();
      onSent(data.card);
    } catch (e) {
      setSending(null);
      setErr(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  function next() {
    // ขั้นข้อความต้องมีอย่างน้อย 1 กล่องก่อนไปต่อ (การ์ดอวยพรต้องมีคำอวยพร)
    if (step === 2 && !textOk) {
      setTried(true);
      setShake(true);
      window.setTimeout(() => setShake(false), 500);
      setErr("เพิ่มข้อความอวยพรอย่างน้อย 1 กล่องก่อนไปขั้นถัดไป");
      return;
    }
    goStep(step + 1);
  }

  const selText = sel?.kind === "text" ? texts.find((t) => t.id === sel.id) ?? null : null;
  const selProp = step === 1 && sel?.kind === "prop" ? spec.props[sel.index] ?? null : null;
  const selEnvProp = step === 3 && envSel !== null ? spec.envProps[envSel] ?? null : null;
  const stepDone = useMemo(() => [true, spec.props.length > 0 || visited.has(1), textOk, visited.has(3), canSend], [spec.props.length, visited, textOk, canSend]);
  const envStyleProps = { envelope: spec.envelope, color: spec.envColor, pattern: spec.envPattern, ink: spec.envInk };

  // แถบปรับขนาด/หมุนบนมือถือ (คอมใช้ปุ่มจับบนตัวชิ้นแทน)
  function touchTools(t: EditTarget, host: "card" | "env", item: { s: number; r: number }) {
    const maxS = t.kind === "text" ? 2.5 : 2;
    return (
      <div className="xcs-tools only-touch" role="group" aria-label="ปรับชิ้นที่เลือก">
        <button type="button" onClick={() => setTransform(t, host, { s: +clamp(item.s - 0.12, 0.5, maxS).toFixed(2) })} aria-label="เล็กลง">
          <Icon name="minus" size={14} />
        </button>
        <button type="button" onClick={() => setTransform(t, host, { s: +clamp(item.s + 0.12, 0.5, maxS).toFixed(2) })} aria-label="ใหญ่ขึ้น">
          <Icon name="plus" size={14} />
        </button>
        <button type="button" onClick={() => setTransform(t, host, { r: clamp(item.r - 15, -180, 180) })} aria-label="หมุนซ้าย">
          <Icon name="undo" size={14} />
        </button>
        <button type="button" onClick={() => setTransform(t, host, { r: clamp(item.r + 15, -180, 180) })} aria-label="หมุนขวา">
          <Icon name="redo" size={14} />
        </button>
        <button type="button" onClick={() => dupTarget(t, host)} aria-label="ทำสำเนา">
          สำเนา
        </button>
        <button type="button" className="is-danger" onClick={() => removeTarget(t, host)} aria-label="ลบ">
          ลบ
        </button>
      </div>
    );
  }

  function palette(host: "card" | "env") {
    const list = host === "card" ? spec.props : spec.envProps;
    const max = host === "card" ? MAX_PROPS : MAX_ENV_PROPS;
    return (
      <>
        <div className="xcs-subhead">
          <h3>{host === "card" ? "ของตกแต่งการ์ด" : "สติ๊กเกอร์บนซอง"}</h3>
          <span className={`xcs-count ${list.length >= max ? "is-full" : ""}`}>
            {list.length}/{max}
          </span>
        </div>
        <div className="xcs-tabs" role="tablist" aria-label="หมวดสติ๊กเกอร์">
          {PALETTE.map((g, i) => (
            <button key={g.label} type="button" role="tab" aria-selected={cat === i} className={cat === i ? "is-on" : ""} onClick={() => setCat(i)}>
              {g.label}
            </button>
          ))}
        </div>
        <div className="xcs-stickers">
          {PALETTE[cat].kinds.map((k) => (
            <button key={k} type="button" onClick={() => addSticker(k, host)} disabled={list.length >= max} aria-label={`เพิ่ม${PROP_LABEL[k]}`} title={PROP_LABEL[k]}>
              <PropArt kind={k} />
            </button>
          ))}
        </div>
      </>
    );
  }

  const showEnv = step === 3;
  return (
    <div className={`xc-studio xcs ${enter ? "is-enter" : ""} ${sending ? "is-sending" : ""}`} role="dialog" aria-modal="true" aria-label="ออกแบบการ์ดอวยพร">
      <div className="xcs-desk" aria-hidden>
        <span className="xcs-bokeh b1" />
        <span className="xcs-bokeh b2" />
        <span className="xcs-bokeh b3" />
      </div>

      <header className="xcs-top">
        {mandatory ? (
          <span className="xcs-ic-spacer" aria-hidden />
        ) : (
          <button type="button" className="xcs-ic" onClick={onClose} aria-label="ปิดโต๊ะออกแบบการ์ด">
            <Icon name="close" size={18} />
          </button>
        )}
        <div className="xcs-title">
          <span className="xcs-kicker">การ์ดอวยพร · {roomName}</span>
          <h2>ออกแบบการ์ดของคุณ</h2>
        </div>
        <span className="xcs-quota">{left === null ? "" : left === 0 ? "ส่งครบแล้ว" : `ส่งได้อีก ${left} ใบ`}</span>
        <nav className="xcs-steps" aria-label="ขั้นตอน">
          {STEPS.map((s, i) => (
            <button key={s.key} type="button" className={`${i === step ? "is-on" : ""} ${stepDone[i] && i !== step ? "is-done" : ""} ${tried && ((i === 2 && !textOk) || (i === 4 && !nameOk)) ? "is-need" : ""}`} aria-current={i === step ? "step" : undefined} onClick={() => goStep(i)}>
              <i>{stepDone[i] && i !== step ? <Icon name="check" size={12} /> : i + 1}</i>
              <span>
                {s.label}
                {(i === 2 || i === 4) && <em aria-label="จำเป็น">*</em>}
              </span>
            </button>
          ))}
        </nav>
      </header>

      <main className="xcs-body">
        <section
          className={`xcs-stage ${showEnv ? "is-env" : ""}`}
          onPointerDown={stageDown}
          onPointerMove={stageMove}
          onPointerUp={stageUp}
          onPointerCancel={stageUp}
          onWheel={stageWheel}
          onClick={(e) => {
            // แตะพื้นที่ว่าง = เลิกเลือก
            if (e.target === e.currentTarget) {
              setSel(null);
              setEnvSel(null);
            }
          }}
        >
          {showEnv ? (
            <div className="xcs-env-wrap" ref={envRef}>
              <EnvelopeArt
                {...envStyleProps}
                props={spec.envProps}
                selected={envSel}
                onPropDown={(i, e) => {
                  setEnvSel(i);
                  begin({ kind: "prop", index: i }, "env", "move", e);
                }}
                className="xcs-env-hero"
              />
              {selEnvProp && envSel !== null && (
                <EnvHandles
                  prop={selEnvProp}
                  onHandle={(a, e) => begin({ kind: "prop", index: envSel }, "env", a, e)}
                />
              )}
            </div>
          ) : (
            <CardView
              spec={spec}
              cardRef={cardRef}
              selected={step === 1 && sel?.kind === "prop" ? sel.index : null}
              onPropDown={
                step === 1
                  ? (i, e) => {
                      setSel({ kind: "prop", index: i });
                      begin({ kind: "prop", index: i }, "card", "move", e);
                    }
                  : undefined
              }
              selectedText={step === 2 && sel?.kind === "text" ? sel.id : null}
              onTextDown={
                step === 2
                  ? (id, e) => {
                      setSel({ kind: "text", id });
                      begin({ kind: "text", id }, "card", "move", e);
                    }
                  : undefined
              }
              onHandle={step === 1 || step === 2 ? (t, a, e) => begin(t, "card", a, e) : undefined}
              tilt={step === 0 || step === 4}
              className="xcs-card"
            />
          )}
          <p className="xcs-hint">
            {step === 0 && "เลือกแบบและสีกระดาษ การ์ดด้านบนเปลี่ยนตามทันที"}
            {step === 1 && (sel ? "ลากเพื่อย้าย · จุดมุมขวาล่างย่อขยาย · จุดด้านบนหมุน" : "เลือกสติ๊กเกอร์จากแผง แล้วลากบนการ์ดได้เลย")}
            {step === 2 && (sel ? "ลากข้อความไปวางได้ทุกที่ · ปรับขนาด/หมุนที่จุดจับ" : "เพิ่มกล่องข้อความ หรือแตะข้อความบนการ์ดเพื่อแก้")}
            {step === 3 && "เลือกสีและลายซอง แล้วติดสติ๊กเกอร์ให้ซองดูพิเศษ"}
            {step === 4 && "ตรวจการ์ดและซองอีกครั้ง แล้วกดส่งได้เลย"}
          </p>
          {step === 4 && (
            <div className="xcs-mini-env" aria-hidden>
              <EnvelopeArt {...envStyleProps} props={spec.envProps} />
            </div>
          )}
        </section>

        <aside className={`xcs-panel ${shake ? "is-shake" : ""}`}>
          <div className="xcs-panel-scroll">
            {step === 0 && (
              <>
                {THEME_GROUPS.map((g) => (
                  <div key={g.label} className="xcs-group">
                    <h3>{g.label}</h3>
                    <div className="xcs-themes" role="radiogroup" aria-label={`แบบการ์ด${g.label}`}>
                      {g.themes.map((t) => (
                        <button key={t} type="button" role="radio" aria-checked={spec.theme === t} className={spec.theme === t ? "is-on" : ""} onClick={() => setSpec({ ...spec, theme: t, bgColor: undefined })}>
                          <span className={`xcs-theme-sw xc-card xc-theme-${t}`}>
                            <span className="xc-card-deco" />
                          </span>
                          <span>{THEME_LABEL[t]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="xcs-group">
                  <h3>สีกระดาษ</h3>
                  <ColorRow value={spec.bgColor} colors={PAPER_COLORS} onPick={(c) => setSpec({ ...spec, bgColor: c })} onReset={() => setSpec({ ...spec, bgColor: undefined })} resetLabel="สีของแบบ" />
                </div>
              </>
            )}

            {step === 1 && (
              <>
                {palette("card")}
                {selProp && sel?.kind === "prop" && (
                  <div className="xcs-selcard">
                    <span className="xcs-selcard-art">
                      <PropArt kind={selProp.kind} />
                    </span>
                    <b>{PROP_LABEL[selProp.kind]}</b>
                    <small className="only-mouse">ลากจุดจับบนการ์ดเพื่อย่อขยายหรือหมุน · Delete เพื่อลบ</small>
                    {touchTools(sel, "card", selProp)}
                  </div>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div className="xcs-subhead">
                  <h3>
                    กล่องข้อความ <em className={`xcs-req ${tried && !textOk ? "is-err" : ""}`}>จำเป็นอย่างน้อย 1 กล่อง</em>
                  </h3>
                  <span className="xcs-count">
                    {texts.length}/{MAX_TEXTS}
                  </span>
                </div>
                <div className="xcs-textlist">
                  {texts.map((t, i) => (
                    <button key={t.id} type="button" className={`${sel?.kind === "text" && sel.id === t.id ? "is-on" : ""} ${t.text.trim() ? "" : "is-empty"}`} onClick={() => setSel({ kind: "text", id: t.id })}>
                      <span style={{ fontFamily: FONT_CSS[t.font] }}>{t.text.trim() || `ข้อความ ${i + 1} (ว่าง)`}</span>
                    </button>
                  ))}
                  <button type="button" className="is-add" onClick={() => addText()} disabled={texts.length >= MAX_TEXTS}>
                    + เพิ่มกล่องข้อความ
                  </button>
                </div>
                {!selText && (
                  <div className="xcs-group">
                    <h3>คำอวยพรสำเร็จรูป</h3>
                    <div className="xcs-chips">
                      {WISH_CHIPS.map((w) => (
                        <button key={w} type="button" onClick={() => addText(w)} disabled={texts.length >= MAX_TEXTS}>
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {selText && sel?.kind === "text" && (
                  <div className="xcs-textedit">
                    <label className={`xcs-field ${tried && !selText.text.trim() ? "is-err" : ""}`}>
                      <span>
                        ข้อความ <small>{selText.text.length}/{TEXT_MAX}</small>
                      </span>
                      <textarea ref={textArea} value={selText.text} maxLength={TEXT_MAX} rows={2} placeholder="พิมพ์คำอวยพรได้ทั้งไทยและอังกฤษ" onChange={(e) => patchText(selText.id, { text: e.target.value })} />
                    </label>
                    <div className="xcs-group">
                      <h3>ฟอนต์</h3>
                      <div className="xcs-fonts">
                        {FONT_KEYS.map((f) => (
                          <button key={f} type="button" className={selText.font === f ? "is-on" : ""} aria-pressed={selText.font === f} onClick={() => patchText(selText.id, { font: f })} style={{ fontFamily: FONT_CSS[f] }}>
                            <b>สุขสันต์ Aa</b>
                            <small>{FONT_LABEL[f]}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="xcs-group">
                      <h3>สีตัวอักษร</h3>
                      <ColorRow value={selText.color} colors={[...TEXT_COLORS]} onPick={(c) => patchText(selText.id, { color: c })} />
                    </div>
                    <div className="xcs-group">
                      <h3>รูปแบบ</h3>
                      <div className="xcs-seg">
                        <button type="button" className={selText.bold ? "is-on" : ""} aria-pressed={selText.bold} onClick={() => patchText(selText.id, { bold: !selText.bold })}>
                          <b>B</b>
                        </button>
                        <button type="button" className={selText.italic ? "is-on" : ""} aria-pressed={selText.italic} onClick={() => patchText(selText.id, { italic: !selText.italic })}>
                          <i>I</i>
                        </button>
                        {TEXT_ALIGNS.map((a) => (
                          <button key={a} type="button" className={(selText.align ?? "center") === a ? "is-on" : ""} aria-label={`จัด${a === "left" ? "ซ้าย" : a === "right" ? "ขวา" : "กลาง"}`} onClick={() => patchText(selText.id, { align: a })}>
                            <AlignIcon a={a} />
                          </button>
                        ))}
                      </div>
                      <div className="xcs-pills">
                        {TEXT_EFFECTS.map((fx) => (
                          <button key={fx} type="button" className={`${selText.effect === fx ? "is-on" : ""}`} onClick={() => patchText(selText.id, { effect: fx })}>
                            <span className={`xcs-fx-demo fx-${fx}`} style={{ "--tc": selText.color } as CSSProperties}>
                              Aa
                            </span>
                            {EFFECT_LABEL[fx]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="xcs-group">
                      <h3>พื้นหลังข้อความ</h3>
                      <div className="xcs-pills">
                        {TEXT_BGS.map((b) => (
                          <button key={b} type="button" className={(selText.bg ?? "none") === b ? "is-on" : ""} onClick={() => patchText(selText.id, { bg: b === "none" ? undefined : b })}>
                            <span className={`xcs-bg-demo bg-${b}`} />
                            {TEXT_BG_LABEL[b]}
                          </button>
                        ))}
                      </div>
                      {selText.bg && <ColorRow value={selText.bgColor} colors={LABEL_COLORS} onPick={(c) => patchText(selText.id, { bgColor: c })} />}
                    </div>
                    {touchTools(sel, "card", selText)}
                  </div>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <div className="xcs-group">
                  <h3>สีซอง</h3>
                  <div className="xcs-envs">
                    {ENVELOPES.map((e) => (
                      <button key={e} type="button" className={!spec.envColor && spec.envelope === e ? "is-on" : ""} aria-label={`ซอง${ENVELOPE_LABEL[e]}`} onClick={() => setSpec({ ...spec, envelope: e, envColor: undefined })}>
                        <EnvelopeArt envelope={e} pattern={spec.envPattern} ink={spec.envInk} />
                      </button>
                    ))}
                  </div>
                  <ColorRow value={spec.envColor} colors={ENV_COLORS} onPick={(c) => setSpec({ ...spec, envColor: c })} onReset={() => setSpec({ ...spec, envColor: undefined })} resetLabel="สีมาตรฐาน" />
                </div>
                <div className="xcs-group">
                  <h3>ลายซอง</h3>
                  <div className="xcs-patterns">
                    {ENV_PATTERNS.map((p: EnvPattern) => (
                      <button key={p} type="button" className={(spec.envPattern ?? "plain") === p ? "is-on" : ""} onClick={() => setSpec({ ...spec, envPattern: p === "plain" ? undefined : p })}>
                        <EnvelopeArt envelope={spec.envelope} color={spec.envColor} pattern={p} ink={spec.envInk} />
                        <span>{ENV_PATTERN_LABEL[p]}</span>
                      </button>
                    ))}
                  </div>
                  {spec.envPattern && (
                    <>
                      <h3>สีลาย</h3>
                      <ColorRow value={spec.envInk} colors={INK_COLORS} onPick={(c) => setSpec({ ...spec, envInk: c })} onReset={() => setSpec({ ...spec, envInk: undefined })} resetLabel="อัตโนมัติ" />
                    </>
                  )}
                </div>
                {palette("env")}
                {selEnvProp && envSel !== null && (
                  <div className="xcs-selcard">
                    <span className="xcs-selcard-art">
                      <PropArt kind={selEnvProp.kind} />
                    </span>
                    <b>{PROP_LABEL[selEnvProp.kind]}</b>
                    {touchTools({ kind: "prop", index: envSel }, "env", selEnvProp)}
                  </div>
                )}
              </>
            )}

            {step === 4 && (
              <>
                <label className={`xcs-field ${tried && !nameOk ? "is-err" : ""}`}>
                  <span>
                    ชื่อผู้ส่ง <em className="xcs-req">จำเป็น</em> <small>{spec.name.length}/{NAME_MAX}</small>
                  </span>
                  <input ref={nameInput} value={spec.name} maxLength={NAME_MAX} placeholder="ชื่อที่จะแสดงบนการ์ด เช่น ฟ้า" onChange={(e) => setSpec({ ...spec, name: e.target.value })} />
                  {tried && !nameOk && <small className="xcs-err">กรุณาใส่ชื่อผู้ส่ง</small>}
                </label>
                <ul className="xcs-check">
                  <li className="is-ok">
                    <i>
                      <Icon name="check" size={12} />
                    </i>{" "}
                    แบบการ์ด: {THEME_LABEL[spec.theme]}
                  </li>
                  <li className={textOk ? "is-ok" : "is-bad"}>
                    <i>{textOk ? <Icon name="check" size={12} /> : "!"}</i>
                    {textOk ? `ข้อความ ${filled.length} กล่อง` : "ยังไม่มีข้อความอวยพร"}
                    {!textOk && (
                      <button type="button" onClick={() => goStep(2)}>
                        ไปเพิ่ม
                      </button>
                    )}
                  </li>
                  <li className="is-ok">
                    <i>
                      <Icon name="check" size={12} />
                    </i>{" "}
                    ของตกแต่ง {spec.props.length + spec.envProps.length} ชิ้น
                  </li>
                  <li className={nameOk ? "is-ok" : "is-bad"}>
                    <i>{nameOk ? <Icon name="check" size={12} /> : "!"}</i>
                    {nameOk ? `ผู้ส่ง: ${spec.name}` : "ยังไม่ได้ใส่ชื่อผู้ส่ง"}
                  </li>
                </ul>
                <p className="xcs-note">{left === 0 ? `ส่งการ์ดครบ ${limit} ใบในห้องนี้แล้ว ลองไปอวยพรห้องอื่นดูนะ` : `การ์ดจะไปอยู่ที่โซนคำอวยพร ทุกคนเปิดอ่านและกดถูกใจได้ · ส่งได้อีก ${left ?? limit} ใบในห้องนี้`}</p>
              </>
            )}
          </div>

          <footer className="xcs-foot">
            {err && (
              <p className="xcs-msg" role="alert">
                {err}
              </p>
            )}
            {step === 4 && missing.length > 0 && tried && <p className="xcs-missing">ยังขาด: {missing.join(" · ")}</p>}
            <div className="xcs-nav">
              {step === 0 && mandatory ? (
                <span className="xcs-btn-spacer" aria-hidden />
              ) : (
                <button type="button" className="xcs-btn is-ghost" onClick={() => (step === 0 ? onClose() : goStep(step - 1))}>
                  {step === 0 ? "ยกเลิก" : "ย้อนกลับ"}
                </button>
              )}
              {step < STEPS.length - 1 ? (
                <button type="button" className="xcs-btn" onClick={next}>
                  ถัดไป · {STEPS[step + 1].label}
                </button>
              ) : (
                <button type="button" className={`xcs-btn is-send ${canSend ? "" : "is-off"}`} onClick={send} disabled={busy}>
                  {busy ? "กำลังส่ง…" : !quotaOk ? "ส่งครบแล้ว" : "ส่งการ์ดไปโซนคำอวยพร"}
                </button>
              )}
            </div>
          </footer>
        </aside>
      </main>

      {sending && <SendSequence spec={spec} phase={sending} />}
    </div>
  );
}

// ปุ่มจับของสติ๊กเกอร์บนซอง (ซองไม่ได้ใช้ CardView จึงวาดกรอบเอง)
function EnvHandles({ prop, onHandle }: { prop: CardProp; onHandle: (a: HandleAction, e: ReactPointerEvent<HTMLElement>) => void }) {
  const down = (a: HandleAction) => (e: ReactPointerEvent<HTMLElement>) => {
    e.stopPropagation();
    onHandle(a, e);
  };
  return (
    <span className="xcs-envsel" style={{ left: `${prop.x * 100}%`, top: `${prop.y * 100}%`, transform: `translate(-50%, -50%) rotate(${prop.r}deg)`, width: `${16 * prop.s}%` }}>
      <span className="xcs-handles is-env">
        <span className="xcs-h is-rot" onPointerDown={down("rotate")} />
        <span className="xcs-h is-del" onPointerDown={down("delete")}>
          ×
        </span>
        <span className="xcs-h is-dup" onPointerDown={down("dup")}>
          +
        </span>
        <span className="xcs-h is-size" onPointerDown={down("resize")} />
      </span>
    </span>
  );
}

function ColorRow({ value, colors, onPick, onReset, resetLabel }: { value?: string; colors: string[]; onPick: (c: string) => void; onReset?: () => void; resetLabel?: string }) {
  return (
    <div className="xcs-colors">
      {onReset && (
        <button type="button" className={`xcs-reset ${!value ? "is-on" : ""}`} onClick={onReset}>
          {resetLabel}
        </button>
      )}
      {colors.map((c) => (
        <button key={c} type="button" className={`xcs-dot ${value?.toLowerCase() === c.toLowerCase() ? "is-on" : ""}`} style={{ background: c }} aria-label={`สี ${c}`} onClick={() => onPick(c)} />
      ))}
      <label className="xcs-dot is-custom" title="เลือกสีเอง">
        <input type="color" value={value ?? "#c8323f"} onChange={(e) => onPick(e.target.value)} aria-label="เลือกสีเอง" />
      </label>
    </div>
  );
}

function AlignIcon({ a }: { a: "left" | "center" | "right" }) {
  const lines = a === "left" ? ["M4 6h16", "M4 10h10", "M4 14h16", "M4 18h10"] : a === "right" ? ["M4 6h16", "M10 10h10", "M4 14h16", "M10 18h10"] : ["M4 6h16", "M7 10h10", "M4 14h16", "M7 18h10"];
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      {lines.map((d) => (
        <path key={d} d={d} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ))}
    </svg>
  );
}

// ฉากส่งการ์ด: พับครึ่ง (ครึ่งบนพับลงมา) → การ์ดเลื่อนลงซองที่เปิดฝารออยู่ → ฝาปิด ตราครั่งประทับ → ซองลอยขึ้นบินออกไปพร้อมประกาย
function SendSequence({ spec, phase }: { spec: CardSpec; phase: "fold" | "insert" | "seal" | "fly" }) {
  const env = {
    ...(spec.envColor ? { "--env": spec.envColor, "--env-front": `color-mix(in srgb, ${spec.envColor} 82%, #000)` } : {}),
    ...(spec.envInk ? { "--ink": spec.envInk } : {}),
  } as CSSProperties;
  return (
    <div className={`xcs-send is-${phase}`} aria-live="polite">
      <div className="xcs-send-stage">
        <div className={`xcs-send-env xc-env-art xc-env-${spec.envelope} ${spec.envPattern ? `pat-${spec.envPattern}` : ""}`} style={env}>
          <span className="xc-env-body" />
          {spec.envPattern && <span className="xc-env-pat" />}
          <div className="xcs-send-card">
            <div className="xcs-fold-bottom">
              <CardView spec={spec} tilt={false} />
            </div>
            <div className="xcs-fold-top">
              <div className="xcs-fold-face">
                <CardView spec={spec} tilt={false} />
              </div>
              <div className="xcs-fold-back" />
            </div>
          </div>
          <span className="xc-env-pocket" />
          {spec.envPattern && <span className="xc-env-pat is-front" />}
          <span className="xcs-send-flap" />
          <span className="xcs-seal" aria-hidden>
            <svg viewBox="0 0 24 24">
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="#fde2e8" />
            </svg>
          </span>
        </div>
        <span className="xcs-trail" aria-hidden>
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ "--i": i } as CSSProperties} />
          ))}
        </span>
      </div>
      <p className="xcs-send-cap">{phase === "fold" ? "กำลังพับการ์ด…" : phase === "insert" ? "ใส่การ์ดลงซอง…" : phase === "seal" ? "ปิดผนึกด้วยตราหัวใจ…" : "ส่งไปที่โซนคำอวยพรแล้ว!"}</p>
    </div>
  );
}
