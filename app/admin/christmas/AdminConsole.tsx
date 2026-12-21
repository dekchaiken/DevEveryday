"use client";

// หลังบ้านคริสต์มาส: เมนูด้านข้างแบ่งเป็นหมวด ภาพรวม คำสั่งซื้อ Exclusive การ์ด ข้อมูล log คำต้องห้าม และตั้งค่า
// แจ้งเตือนคำสั่งใหม่และการชำระเงินเป็นกล่องข้อความมุมจอ (และส่งต่อผ่าน Webhook ถ้าตั้งค่าไว้)
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CHANNELS, channelLabel, channelOf, type ChannelSum } from "@/lib/christmas/channels";
import "./admin.css";
import { XMAS_SHOW_AT, type ActivityConfig } from "@/lib/christmas/activities";
import type { GiftRecord } from "@/lib/christmas/giftSpec";
import { Monitor } from "./Monitor";
import { NavIcon, StoreStatus, type NavIconName } from "./SideParts";

// แปลงเวลาสำหรับช่องกรอกวันเวลา ให้เป็นเวลาไทยเสมอ ไม่ขึ้นกับเขตเวลาของเครื่องแอดมิน
const BKK = 7 * 3600_000;
const toBkkInput = (ms: number) => new Date(ms + BKK).toISOString().slice(0, 16);
const fromBkkInput = (v: string) => {
  const t = Date.parse(`${v}:00Z`);
  return Number.isFinite(t) ? t - BKK : null;
};

type Config = {
  enabled: boolean;
  payMode: "manual" | "gateway" | "paynoi" | "stripe";
  stripeMethods: "both" | "card" | "promptpay";
  stripeExpireMin: number;
  stripeDescriptor: string;
  presetPrices: number[];
  customMin: number;
  customMax: number;
  decorPrice: number;
  messagePrice: number;
  blockedWords: string[];
  allowedWords?: string[];
  celebrateMessage: string;
  activities: ActivityConfig;
  contest?: { on: boolean; endsAt: number; announceAt: number; prizes: [number, number, number]; thanks: string };
};
// ค่าตั้งต้นของการประกวด (ตรงกับ lib/christmas/contest.ts) ใช้ตอนการตั้งค่าเก่ายังไม่มีช่องนี้
const CONTEST_DEFAULT = {
  on: true,
  endsAt: Date.UTC(2026, 11, 31, 16, 59, 59),
  announceAt: Date.UTC(2027, 0, 1, 3, 0, 0),
  prizes: [800, 450, 250] as [number, number, number],
  thanks: "ขอบคุณทุกคนที่มาร่วมปั้นตุ๊กตาหิมะ แต่งตัวให้น่ารัก และส่งหัวใจให้กันในหมู่บ้านปั้นหิมะ ทุกตัวสวยในแบบของตัวเอง สวัสดีปีใหม่ ขอให้ปีนี้อบอุ่นเหมือนหมู่บ้านของเรานะ",
};
type Order = { id: string; room: string; kind: string; source?: string; amount: number; name: string; message: string; mode: string; status: string; createdAt: number; paidAt: number | null; providerRef: string };
type Dash = {
  config: Config;
  env: { storage: boolean; omise: boolean; promptpay: boolean; alerts: boolean; paynoi: boolean; stripe?: boolean; stripeHook?: boolean; stripeTest?: boolean };
  totals: { online: number; ornaments: number; revenue: number; paidCount: number; awaitingCount: number; giantTaken: number; giantCapacity: number };
  rooms: { id: string; name: string; online: number; capacity: number; ornaments: number; giants: number; giant: { name: string; message: string; amount: number } | null }[];
  orders: Order[];
  channels?: ChannelSum[];
};
type Ornament = { id: string; room: string; name: string; wish: string; color: string; shape: string; createdAt: number };
type Decor = { id: string; room: string; slot: number; name: string; hat: string; scarf: string; body: string; createdAt: number; likes: number };
type ShowEvent = { id: string; room: string; kind: string; text: string; by: string; theme?: string; startAt: number };
type Giant = { room: string; spot: number; name: string; message: string; amount: number; paidAt: number; orderId: string; social: Record<string, string> | null };
type Card = { id: string; room: string; name: string; theme: string; createdAt: number; wish?: string; texts?: { text?: string }[] };
type Log = { id: string; at: number; type: string; room: string; actor: string; text: string };
type Flag = { kind: string; room: string; id: string; slot?: number; text: string };
type Toast = { id: number; tone: "gold" | "ok" | "bad"; text: string };
type Section = "monitor" | "overview" | "orders" | "giants" | "cards" | "data" | "play" | "log" | "filter" | "settings";

// เมนูข้างแบ่งเป็นหมวด อ่านง่ายกว่ารายการยาวแถวเดียว
const NAV: { id: Section; label: string; icon: NavIconName; group: string }[] = [
  { id: "monitor", label: "เรียลไทม์", icon: "live", group: "ติดตาม" },
  { id: "overview", label: "ภาพรวม", icon: "overview", group: "ติดตาม" },
  { id: "orders", label: "คำสั่งซื้อ", icon: "orders", group: "รายรับ" },
  { id: "giants", label: "Exclusive", icon: "crown", group: "รายรับ" },
  { id: "cards", label: "การ์ดอวยพร", icon: "card", group: "เนื้อหาในลาน" },
  { id: "data", label: "ลูกบอล · ตุ๊กตา", icon: "bauble", group: "เนื้อหาในลาน" },
  { id: "play", label: "กิจกรรมในลาน", icon: "play", group: "เนื้อหาในลาน" },
  { id: "log", label: "Log", icon: "log", group: "ระบบ" },
  { id: "filter", label: "คำต้องห้าม", icon: "shield", group: "ระบบ" },
  { id: "settings", label: "ตั้งค่า", icon: "gear", group: "ระบบ" },
];
const NAV_GROUPS = [...new Set(NAV.map((n) => n.group))];
const TITLE: Record<Section, string> = Object.fromEntries(NAV.map((n) => [n.id, n.label])) as Record<Section, string>;

const STATUS_TH: Record<string, string> = { awaiting_payment: "รอชำระ", paid: "จ่ายแล้ว", cancelled: "ยกเลิก", refunded: "คืนเงินแล้ว" };
const KIND_TH: Record<string, string> = { giant: "Exclusive", support: "สนับสนุนทีม", decor: "ตุ๊กตา Exclusive", message: "ข้อความขึ้นจอ" };
const LOG_TH: Record<string, string> = {
  ornament: "แขวนลูกบอล",
  decor: "วางตุ๊กตา",
  like: "ถูกใจ",
  order: "สั่งสนับสนุน",
  paid: "ชำระแล้ว",
  event: "ส่งเหตุการณ์",
  config: "ตั้งค่า",
  moderation: "ลบ/ล้าง",
  blocked: "ถูกกรอง",
  card: "การ์ด",
};
const ROOM_NAME: Record<string, string> = { bangkok: "กรุงเทพฯ", chiangmai: "เชียงใหม่", khonkaen: "ขอนแก่น", phuket: "ภูเก็ต" };
const roomLabel = (id: string) => ROOM_NAME[id] ?? id;
const fmt = (t: number) => new Date(t).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "medium" });
const ago = (t: number) => {
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s} วิ`;
  if (s < 3600) return `${Math.floor(s / 60)} นาที`;
  if (s < 86400) return `${Math.floor(s / 3600)} ชม.`;
  return `${Math.floor(s / 86400)} วัน`;
};
const toggleIn = (set: Set<string>, k: string) => {
  const n = new Set(set);
  if (n.has(k)) n.delete(k);
  else n.add(k);
  return n;
};
const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
function downloadCsv(name: string, rows: unknown[][]) {
  const body = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminConsole() {
  const [section, setSection] = useState<Section>("monitor");
  const [dash, setDash] = useState<Dash | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const toastId = useRef(0);

  const toast = useCallback((tone: Toast["tone"], text: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-4), { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/christmas/dashboard", { cache: "no-store" });
    if (res.status === 401) {
      window.location.href = "/admin/login";
      return;
    }
    if (!res.ok) return;
    const d = (await res.json()) as Dash;
    if (seen.current) {
      for (const o of d.orders) {
        if (o.status === "awaiting_payment" && !seen.current.has(o.id)) {
          toast("gold", `มีคำสั่งใหม่ ${channelLabel(o)} ฿${o.amount} · ${o.name} (${roomLabel(o.room)})`);
        }
      }
    }
    seen.current = new Set(d.orders.map((o) => o.id));
    setDash(d);
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);
  // ข้อมูลหลังบ้านทั้งชุด (นับลูกบอลทุกจังหวัด ~150 คำสั่งต่อครั้ง) ดึงซ้ำเฉพาะตอนอยู่หน้าอื่นและแท็บเปิดอยู่
  // หน้าเรียลไทม์มีข้อมูลสดของตัวเองที่ประหยัดกว่าอยู่แล้ว
  useEffect(() => {
    if (section === "monitor") return;
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 15000);
    return () => clearInterval(id);
  }, [load, section]);

  // สั่งลบหรือล้างแบบชุด แล้วสรุปผลเป็นกล่องข้อความ
  const moderate = useCallback(
    async (items: object[]) => {
      setBusy(true);
      const res = await fetch("/api/admin/christmas/moderate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }) });
      const data = (await res.json().catch(() => ({}))) as { results?: { ok: boolean; note: string }[]; error?: string };
      setBusy(false);
      if (!res.ok) toast("bad", data.error ?? "ทำรายการไม่สำเร็จ");
      else {
        const ok = (data.results ?? []).filter((r) => r.ok).length;
        toast("ok", `สำเร็จ ${ok} จาก ${items.length} รายการ`);
      }
      load();
      return res.ok;
    },
    [load, toast],
  );

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  const awaiting = dash?.orders.filter((o) => o.status === "awaiting_payment").length ?? 0;

  return (
    <div className="adm">
      <aside className="adm-side">
        <div className="adm-brand">
          <span className="adm-mark" aria-hidden>
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M12 2.5l2.3 5.2 5.7.5-4.3 3.8 1.3 5.6L12 14.7l-5 2.9 1.3-5.6L4 8.2l5.7-.5z" fill="currentColor" />
            </svg>
          </span>
          <div>
            <b>หลังบ้านคริสต์มาส</b>
            <small>DevEveryday</small>
          </div>
        </div>
        <nav className="adm-nav" aria-label="เมนูหลังบ้าน">
          {NAV_GROUPS.map((g) => (
            <div key={g} className="adm-nav-group" role="group" aria-label={g}>
              <span className="adm-nav-label">{g}</span>
              {NAV.filter((n) => n.group === g).map((n) => (
                <button key={n.id} type="button" className={section === n.id ? "is-on" : ""} aria-current={section === n.id ? "page" : undefined} onClick={() => setSection(n.id)}>
                  <NavIcon name={n.icon} />
                  <span className="adm-nav-tx">{n.label}</span>
                  {n.id === "monitor" && <i className="adm-nav-live" aria-hidden />}
                  {n.id === "orders" && awaiting > 0 && <em className="adm-badge">{awaiting}</em>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="adm-side-foot">
          <StoreStatus />
          <button type="button" className="adm-logout" onClick={logout}>
            <NavIcon name="logout" />
            ออกจากระบบ
          </button>
        </div>
      </aside>

      <main className="adm-main">
        <header className="adm-top">
          <div>
            <p className="adm-kicker">ต้นคริสต์มาสกรุงเทพฯ และห้องอื่น</p>
            <h1>{TITLE[section]}</h1>
          </div>
          <div className="adm-status">
            {dash && (
              <>
                <Pill ok={dash.env.storage} label="ฐานข้อมูล" />
                <Pill ok={dash.config.enabled} label={dash.config.enabled ? "เปิดรับ" : "ปิดรับ"} />
                <Pill ok={dash.env.alerts} label="แจ้งเตือน" />
              </>
            )}
            {busy && <span className="adm-busy">กำลังทำรายการ…</span>}
          </div>
        </header>

        {section === "monitor" && <Monitor />}
        {!dash && section !== "monitor" && <p className="adm-empty">กำลังโหลดข้อมูล…</p>}
        {dash && section === "overview" && <Overview dash={dash} go={setSection} moderate={moderate} reload={load} toast={toast} />}
        {dash && section === "orders" && <Orders dash={dash} reload={load} toast={toast} />}
        {dash && section === "giants" && <GiantsSection dash={dash} reload={load} toast={toast} />}
        {dash && section === "cards" && <CardsSection dash={dash} reload={load} toast={toast} />}
        {dash && section === "data" && <DataSection dash={dash} moderate={moderate} />}
        {dash && section === "data" && <VillageModeration dash={dash} toast={toast} />}
        {dash && section === "play" && <ActivitiesSection dash={dash} reload={load} toast={toast} />}
        {section === "log" && <LogSection toast={toast} />}
        {dash && section === "filter" && <FilterSection dash={dash} moderate={moderate} reload={load} toast={toast} />}
        {dash && section === "settings" && <Settings dash={dash} reload={load} toast={toast} />}
      </main>

      <div className="adm-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`adm-toast ${t.tone}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}


// แถวค่าที่ต้องคัดลอกไปวางที่อื่น (ชื่อตัวแปร ลิงก์ หรือรายการเหตุการณ์)
function CopyRow({ label, value, copied, onCopy, wrap = false }: { label: string; value: string; copied: string; onCopy: (v: string, label: string) => void; wrap?: boolean }) {
  return (
    <div className="adm-copy">
      <span className="adm-copy-label">{label}</span>
      <code className={wrap ? "adm-copy-val is-wrap" : "adm-copy-val"}>{value}</code>
      <button type="button" className="adm-btn" onClick={() => onCopy(value, value)}>
        {copied === value ? "คัดลอกแล้ว" : "คัดลอก"}
      </button>
    </div>
  );
}

function Pill({ ok, label }: { ok: boolean; label: string }) {
  return <span className={`adm-pill ${ok ? "ok" : "warn"}`}>{label}</span>;
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "gold" | "ok" | "warn" }) {
  return (
    <div className={`adm-stat ${tone ?? ""}`}>
      <small>{label}</small>
      <b>{value}</b>
      {hint && <span>{hint}</span>}
    </div>
  );
}

// ---------- ภาพรวม ----------
function Overview({
  dash,
  go,
  moderate,
  reload,
  toast,
}: {
  dash: Dash;
  go: (s: Section) => void;
  moderate: (items: object[]) => Promise<boolean>;
  reload: () => void;
  toast: (t: Toast["tone"], s: string) => void;
}) {
  const t = dash.totals;
  const awaiting = dash.orders.filter((o) => o.status === "awaiting_payment");
  async function confirmOrder(id: string) {
    const res = await fetch(`/api/admin/christmas/orders/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm" }) });
    const data = (await res.json()) as { error?: string };
    toast(res.ok ? "ok" : "bad", res.ok ? "ยืนยันการโอนแล้ว" : data.error ?? "ยืนยันไม่สำเร็จ");
    reload();
  }
  return (
    <>
      <section className="adm-stats">
        <Stat label="ออนไลน์ทุกห้อง" value={`${t.online}`} hint={`${dash.rooms.length} ห้อง`} />
        <Stat label="ลูกบอลที่แขวน" value={`${t.ornaments}`} />
        <Stat label="ยอดจ่ายแล้ว" value={`฿${t.revenue.toLocaleString("th-TH")}`} hint={`${t.paidCount} รายการ`} tone="gold" />
        <Stat label="รอชำระ" value={`${t.awaitingCount}`} tone={t.awaitingCount > 0 ? "warn" : undefined} hint="ดูที่คำสั่งซื้อ" />
        <Stat label="Exclusive จองแล้ว" value={`${t.giantTaken} / ${t.giantCapacity}`} hint="ทุกห้องรวมกัน" />
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>รอยืนยันการโอน</h2>
          <button type="button" className="adm-link" onClick={() => go("orders")}>
            ดูทั้งหมด
          </button>
        </header>
        {awaiting.length === 0 ? (
          <p className="adm-empty">ไม่มีรายการที่รอยืนยัน</p>
        ) : (
          <ul className="adm-list">
            {awaiting.slice(0, 8).map((o) => (
              <li key={o.id}>
                <div>
                  <b>฿{o.amount}</b> <span className="adm-muted">{channelLabel(o)} · {o.name}</span>
                  <small>{roomLabel(o.room)} · เมื่อ {ago(o.createdAt)} ที่แล้ว</small>
                </div>
                {o.mode === "manual" ? (
                  <button type="button" className="adm-btn primary" onClick={() => confirmOrder(o.id)}>
                    ยืนยันการโอน
                  </button>
                ) : (
                  <span className="adm-muted">Omise ยืนยันอัตโนมัติ</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>ห้อง</h2>
        </header>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>ห้อง</th>
                <th>ออนไลน์</th>
                <th>ลูกบอล</th>
                <th>Exclusive</th>
                <th>Exclusive ปัจจุบัน</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {dash.rooms.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>
                    <div className="adm-bar">
                      <span style={{ width: `${Math.min(100, (r.online / r.capacity) * 100)}%` }} />
                    </div>
                    <small>
                      {r.online} / {r.capacity} คน
                    </small>
                  </td>
                  <td>{r.ornaments}</td>
                  <td>{r.giants}</td>
                  <td>{r.giant ? `${r.giant.name} · ฿${r.giant.amount}` : "—"}</td>
                  <td>
                    <button
                      type="button"
                      className="adm-btn danger"
                      onClick={() => {
                        if (confirm(`ล้างลูกบอล คิวเหตุการณ์ และตุ๊กตาหิมะทั้งหมดของห้อง${r.name}? ทำย้อนกลับไม่ได้`)) moderate([{ action: "clear_room", room: r.id }]);
                      }}
                    >
                      ล้างห้องนี้
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// ---------- คำสั่งซื้อ: กรอง เลือกหลายรายการ ยืนยันพร้อมกัน ----------
function Orders({ dash, reload, toast }: { dash: Dash; reload: () => void; toast: (t: Toast["tone"], s: string) => void }) {
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all"); // ที่มาของเงิน (channel)
  const [room, setRoom] = useState("all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState(false);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return dash.orders.filter(
      (o) =>
        (status === "all" || o.status === status) &&
        (kind === "all" || channelOf(o) === kind) &&
        (room === "all" || o.room === room) &&
        (!needle || `${o.name} ${o.message} ${o.id}`.toLowerCase().includes(needle)),
    );
  }, [dash.orders, status, kind, room, q]);

  const confirmable = (o: Order) => o.status === "awaiting_payment" && o.mode === "manual";
  const checkable = (o: Order) => o.status === "awaiting_payment" && o.mode === "paynoi";

  async function checkPaynoi(ids: string[]) {
    setWorking(true);
    let paid = 0;
    let failed = 0;
    const seen: string[] = [];
    let lastError = "";
    for (const id of ids) {
      const res = await fetch(`/api/admin/christmas/orders/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check_paynoi" }) });
      const data = (await res.json()) as { status?: string; paynoi?: string; error?: string };
      if (!res.ok) {
        failed++;
        lastError = data.error ?? "";
      } else if (data.status === "paid") paid++;
      else seen.push(data.paynoi ? `paynoi: ${data.paynoi}` : "ไม่มีสถานะ");
    }
    setWorking(false);
    const detail = seen.length ? ` · ${[...new Set(seen)].join(", ")}` : "";
    toast(failed === 0 && paid > 0 ? "ok" : "bad", `ตรวจ paynoi ${ids.length} รายการ · ยืนยันแล้ว ${paid}${detail}${failed ? ` · ผิดพลาด ${failed}${lastError ? ` (${lastError})` : ""}` : ""}`);
    reload();
  }

  async function confirmOne(id: string) {
    const res = await fetch(`/api/admin/christmas/orders/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm" }) });
    const data = (await res.json()) as { error?: string };
    toast(res.ok ? "ok" : "bad", res.ok ? "ยืนยันการโอนแล้ว" : data.error ?? "ยืนยันไม่สำเร็จ");
    reload();
  }

  async function confirmPicked() {
    const ids = rows.filter((o) => picked.has(o.id) && confirmable(o)).map((o) => o.id);
    if (ids.length === 0) return toast("bad", "เลือกรายการที่รอโอนแบบ manual ก่อน");
    if (!confirm(`ยืนยันการโอน ${ids.length} รายการ?`)) return;
    setWorking(true);
    let ok = 0;
    for (const id of ids) {
      const res = await fetch(`/api/admin/christmas/orders/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm" }) });
      if (res.ok) ok++;
    }
    setWorking(false);
    setPicked(new Set());
    toast(ok === ids.length ? "ok" : "bad", `ยืนยันสำเร็จ ${ok} จาก ${ids.length} รายการ`);
    reload();
  }

  const allShown = rows.length > 0 && rows.every((o) => picked.has(o.id));

  return (
    <>
      {dash.channels && (
        <section className="adm-card">
          <header className="adm-card-head">
            <h2>ที่มาของเงิน</h2>
          </header>
          <p className="adm-hint">นับจากคำสั่งล่าสุด 1,000 รายการ ยอดเงินนับเฉพาะที่จ่ายแล้ว กดแถวเพื่อกรองตารางด้านล่าง</p>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>ที่มา</th>
                  <th>จ่ายแล้ว</th>
                  <th>ยอดรวม</th>
                  <th>รอจ่าย</th>
                </tr>
              </thead>
              <tbody>
                {dash.channels.map((c) => (
                  <tr key={c.id} onClick={() => setKind(kind === c.id ? "all" : c.id)} className={`adm-row-pick ${kind === c.id ? "is-on" : ""}`}>
                    <td>
                      <b>{c.label}</b>
                      <small className="adm-block">{c.where}</small>
                    </td>
                    <td>{c.paidCount} รายการ</td>
                    <td>฿{c.paidAmount.toLocaleString("th-TH")}</td>
                    <td>{c.awaitingCount || "-"}</td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <b>รวมทั้งหมด</b>
                  </td>
                  <td>{dash.channels.reduce((s, c) => s + c.paidCount, 0)} รายการ</td>
                  <td>
                    <b>฿{dash.channels.reduce((s, c) => s + c.paidAmount, 0).toLocaleString("th-TH")}</b>
                  </td>
                  <td>{dash.channels.reduce((s, c) => s + c.awaitingCount, 0) || "-"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="adm-card">
        <div className="adm-toolbar">
          <div className="adm-seg" role="group" aria-label="สถานะ">
            {[
              ["all", "ทั้งหมด"],
              ["awaiting_payment", "รอชำระ"],
              ["paid", "จ่ายแล้ว"],
            ].map(([v, l]) => (
              <button key={v} type="button" className={status === v ? "is-on" : ""} onClick={() => setStatus(v)}>
                {l}
              </button>
            ))}
          </div>
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="ที่มาของเงิน">
            <option value="all">ทุกที่มา</option>
            {CHANNELS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="ห้อง">
            <option value="all">ทุกห้อง</option>
            {dash.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อ ข้อความ หรือรหัส" aria-label="ค้นหา" />
          <a className="adm-btn" href="/api/admin/christmas/orders/export">
            ส่งออก CSV
          </a>
        </div>

        {dash.orders.some(checkable) && (
          <div className="adm-bulk">
            <span>มีรายการ paynoi ที่รอชำระ {dash.orders.filter(checkable).length} รายการ</span>
            <button type="button" className="adm-btn primary" onClick={() => checkPaynoi(dash.orders.filter(checkable).map((o) => o.id))} disabled={working}>
              ตรวจทั้งหมดกับ paynoi
            </button>
          </div>
        )}
        {picked.size > 0 && (
          <div className="adm-bulk">
            <span>เลือกแล้ว {picked.size} รายการ</span>
            <button type="button" className="adm-btn primary" onClick={confirmPicked} disabled={working}>
              {working ? "กำลังยืนยัน…" : "ยืนยันการโอนที่เลือก"}
            </button>
            <button type="button" className="adm-btn" onClick={() => setPicked(new Set())}>
              ยกเลิกการเลือก
            </button>
          </div>
        )}

        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="เลือกทั้งหมด"
                    checked={allShown}
                    onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((o) => o.id)) : new Set())}
                  />
                </th>
                <th>เวลา</th>
                <th>ห้อง</th>
                <th>มาจาก</th>
                <th>ผู้สั่ง</th>
                <th>ยอด</th>
                <th>โหมด</th>
                <th>สถานะ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td>
                    <input type="checkbox" aria-label={`เลือก ${o.name}`} checked={picked.has(o.id)} onChange={() => setPicked((p) => toggleIn(p, o.id))} disabled={!confirmable(o)} />
                  </td>
                  <td title={fmt(o.createdAt)}>{ago(o.createdAt)} ที่แล้ว</td>
                  <td>{roomLabel(o.room)}</td>
                  <td>{channelLabel(o)}</td>
                  <td>
                    {o.name}
                    {o.message && <small className="adm-block">{o.message}</small>}
                    {o.mode === "paynoi" && o.providerRef && <small className="adm-block adm-mono">paynoi: {o.providerRef}</small>}
                  </td>
                  <td>฿{o.amount}</td>
                  <td>{o.mode === "manual" ? "โอนเอง" : o.mode === "paynoi" ? "paynoi" : "Omise"}</td>
                  <td>
                    <span className={`adm-tag ${o.status}`}>{STATUS_TH[o.status] ?? o.status}</span>
                  </td>
                  <td>
                    {confirmable(o) && (
                      <button type="button" className="adm-btn primary sm" onClick={() => confirmOne(o.id)}>
                        ยืนยัน
                      </button>
                    )}
                    {checkable(o) && (
                      <button type="button" className="adm-btn sm" onClick={() => checkPaynoi([o.id])} disabled={working}>
                        ตรวจ paynoi
                      </button>
                    )}
                    {checkable(o) && (
                      <button
                        type="button"
                        className="adm-btn danger sm"
                        disabled={working}
                        onClick={async () => {
                          if (!confirm(`ยืนยันด้วยมือ ฿${o.amount} ของ ${o.name}?\n\nทำเมื่อตรวจ SMS หรือสลิปแล้วว่าเงินเข้าบัญชีจริงและยอดตรง เท่านั้น ระบบจะบันทึกไว้ใน log`)) return;
                          const res = await fetch(`/api/admin/christmas/orders/${o.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm_manual" }) });
                          const data = (await res.json()) as { error?: string };
                          toast(res.ok ? "ok" : "bad", res.ok ? "ยืนยันด้วยมือแล้ว" : data.error ?? "ยืนยันไม่สำเร็จ");
                          reload();
                        }}
                      >
                        ยืนยันด้วยมือ
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="adm-empty">
                    ไม่พบรายการ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// ---------- Exclusive: ดู ค้นหา และถอดออกทีละหลายรายการ ----------
function GiantsSection({ dash, reload, toast }: { dash: Dash; reload: () => void; toast: (t: Toast["tone"], s: string) => void }) {
  const [room, setRoom] = useState("all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Giant[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const key = (g: Giant) => `${g.room}|${g.spot}`;

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/christmas/giants?room=${room}`, { cache: "no-store" });
    if (res.ok) setRows(((await res.json()) as { giants: Giant[] }).giants);
  }, [room]);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter((g) => !needle || `${g.name} ${g.message}`.toLowerCase().includes(needle));
  }, [rows, q]);

  async function removeMany(list: Giant[]) {
    if (list.length === 0) return;
    if (!confirm(`ถอด ${list.length} ตุ๊กตายักษ์ออกจากจุด? ทำย้อนกลับไม่ได้`)) return;
    let ok = 0;
    for (const g of list) {
      const res = await fetch("/api/admin/christmas/giants", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room: g.room, spot: g.spot }) });
      if (res.ok) ok++;
    }
    toast(ok === list.length ? "ok" : "bad", `ถอดสำเร็จ ${ok} จาก ${list.length} รายการ`);
    setPicked(new Set());
    load();
    reload();
  }

  return (
    <section className="adm-card">
      <p className="adm-hint">
        จองแล้ว {dash.totals.giantTaken} จาก {dash.totals.giantCapacity} จุด (ทุกห้อง)
      </p>
      <div className="adm-toolbar">
        <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="ห้อง">
          <option value="all">ทุกห้อง</option>
          {dash.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อหรือข้อความ" aria-label="ค้นหา" />
      </div>
      {picked.size > 0 && (
        <div className="adm-bulk">
          <span>เลือกแล้ว {picked.size}</span>
          <button type="button" className="adm-btn danger" onClick={() => removeMany((rows ?? []).filter((g) => picked.has(key(g))))}>
            ถอดที่เลือก
          </button>
        </div>
      )}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th />
              <th>ห้อง</th>
              <th>จุด</th>
              <th>ชื่อ</th>
              <th>ข้อความ</th>
              <th>ยอด</th>
              <th>จ่ายเมื่อ</th>
              <th>ลิงก์</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => (
              <tr key={key(g)}>
                <td>
                  <input type="checkbox" aria-label={`เลือกจุด ${g.spot + 1}`} checked={picked.has(key(g))} onChange={() => setPicked((p) => toggleIn(p, key(g)))} />
                </td>
                <td>{roomLabel(g.room)}</td>
                <td>{g.spot + 1}</td>
                <td>{g.name}</td>
                <td>{g.message || "—"}</td>
                <td>฿{g.amount}</td>
                <td>{fmt(g.paidAt)}</td>
                <td>{g.social ? Object.values(g.social).filter(Boolean).length : 0}</td>
                <td>
                  <button type="button" className="adm-btn danger sm" onClick={() => removeMany([g])}>
                    ถอด
                  </button>
                </td>
              </tr>
            ))}
            {rows && shown.length === 0 && (
              <tr>
                <td colSpan={9} className="adm-empty">
                  ยังไม่มี Exclusive ในห้องนี้
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- การ์ดอวยพร: แบ่งหน้า ค้นหาในหน้า ลบทีละหลายใบ ----------
function CardsSection({ dash, reload, toast }: { dash: Dash; reload: () => void; toast: (t: Toast["tone"], s: string) => void }) {
  const [room, setRoom] = useState(dash.rooms[0]?.id ?? "bangkok");
  const [page, setPage] = useState(1);
  const [size] = useState(30);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/christmas/cards?room=${room}&page=${page}&size=${size}`, { cache: "no-store" });
    if (!res.ok) return;
    const d = (await res.json()) as { cards: Card[]; total: number };
    setCards(d.cards);
    setTotal(d.total);
  }, [room, page, size]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    setPage(1);
    setPicked(new Set());
  }, [room]);

  const pages = Math.max(1, Math.ceil(total / size));
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (cards ?? []).filter((c) => !needle || `${c.name} ${c.wish ?? ""} ${(c.texts ?? []).map((t) => t.text ?? "").join(" ")}`.toLowerCase().includes(needle));
  }, [cards, q]);

  async function removeMany(list: Card[]) {
    if (list.length === 0) return;
    if (!confirm(`ลบการ์ด ${list.length} ใบ? ทำย้อนกลับไม่ได้`)) return;
    const res = await fetch("/api/admin/christmas/cards", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: list.map((c) => ({ room: c.room, id: c.id })) }),
    });
    const data = (await res.json()) as { results?: { ok: boolean }[] };
    const ok = (data.results ?? []).filter((r) => r.ok).length;
    toast(res.ok && ok === list.length ? "ok" : "bad", `ลบการ์ดสำเร็จ ${ok} จาก ${list.length} ใบ`);
    setPicked(new Set());
    load();
    reload();
  }

  return (
    <section className="adm-card">
      <div className="adm-toolbar">
        <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="ห้อง">
          {dash.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาในหน้านี้" aria-label="ค้นหาการ์ด" />
        <div className="adm-pager">
          <button type="button" className="adm-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ก่อนหน้า
          </button>
          <span>
            หน้า {page} / {pages} · {total} ใบ
          </span>
          <button type="button" className="adm-btn" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            ถัดไป
          </button>
        </div>
      </div>
      {picked.size > 0 && (
        <div className="adm-bulk">
          <span>เลือกแล้ว {picked.size} ใบ</span>
          <button type="button" className="adm-btn danger" onClick={() => removeMany((cards ?? []).filter((c) => picked.has(c.id)))}>
            ลบที่เลือก
          </button>
          <button type="button" className="adm-btn" onClick={() => setPicked(new Set())}>
            ยกเลิกการเลือก
          </button>
        </div>
      )}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>
                <input type="checkbox" aria-label="เลือกทั้งหน้า" checked={shown.length > 0 && shown.every((c) => picked.has(c.id))} onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((c) => c.id)) : new Set())} />
              </th>
              <th>เวลา</th>
              <th>ผู้ส่ง</th>
              <th>ข้อความ</th>
              <th>ธีม</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.id}>
                <td>
                  <input type="checkbox" aria-label={`เลือกการ์ดของ ${c.name}`} checked={picked.has(c.id)} onChange={() => setPicked((p) => toggleIn(p, c.id))} />
                </td>
                <td title={fmt(c.createdAt)}>{ago(c.createdAt)} ที่แล้ว</td>
                <td>{c.name || "ไม่ระบุชื่อ"}</td>
                <td className="adm-block-cell">{(c.texts ?? []).map((t) => t.text).filter(Boolean).join(" · ") || c.wish || "—"}</td>
                <td>{c.theme}</td>
                <td>
                  <button type="button" className="adm-btn danger sm" onClick={() => removeMany([c])}>
                    ลบ
                  </button>
                </td>
              </tr>
            ))}
            {cards && shown.length === 0 && (
              <tr>
                <td colSpan={6} className="adm-empty">
                  ไม่มีการ์ดในหน้านี้
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- ข้อมูล: ลูกบอล ตุ๊กตา เหตุการณ์ ลบทีละหลายรายการ ----------
type DataKind = "ornament" | "decor" | "event" | "order";
function DataSection({ dash, moderate }: { dash: Dash; moderate: (items: object[]) => Promise<boolean> }) {
  const [kind, setKind] = useState<DataKind>("ornament");
  const [room, setRoom] = useState("all");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ ornaments: Ornament[]; decor: Decor[]; events: ShowEvent[] } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/christmas/items?room=${room}`, { cache: "no-store" });
    if (res.ok) setItems((await res.json()) as { ornaments: Ornament[]; decor: Decor[]; events: ShowEvent[] });
  }, [room]);

  useEffect(() => {
    load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [load]);
  useEffect(() => setPicked(new Set()), [kind, room]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const m = (s: string) => !needle || s.toLowerCase().includes(needle);
    if (kind === "ornament") return (items?.ornaments ?? []).filter((o) => m(`${o.name} ${o.wish}`));
    if (kind === "decor") return (items?.decor ?? []).filter((d) => m(d.name));
    if (kind === "event") return (items?.events ?? []).filter((e) => m(`${e.by} ${e.text}`));
    return [];
  }, [kind, items, q]);

  const keyOf = (r: { id: string; room: string }) => `${r.room}|${r.id}`;

  async function deletePicked() {
    const selected = rows.filter((r) => picked.has(keyOf(r as { id: string; room: string })));
    if (selected.length === 0) return;
    if (!confirm(`ลบ ${selected.length} รายการที่เลือก? ทำย้อนกลับไม่ได้`)) return;
    const actions = selected.map((r) => {
      const x = r as { room: string; id: string; slot?: number };
      if (kind === "ornament") return { action: "delete_ornament", room: x.room, id: x.id };
      if (kind === "decor") return { action: "delete_decor", room: x.room, slot: x.slot };
      return { action: "delete_event", room: x.room, id: x.id };
    });
    await moderate(actions);
    setPicked(new Set());
    load();
  }

  const selectableKinds: { id: DataKind; label: string }[] = [
    { id: "ornament", label: `ลูกบอล (${items?.ornaments.length ?? 0})` },
    { id: "decor", label: `ตุ๊กตา (${items?.decor.length ?? 0})` },
    { id: "event", label: `เหตุการณ์ (${items?.events.length ?? 0})` },
  ];

  return (
    <section className="adm-card">
      <div className="adm-toolbar">
        <div className="adm-seg" role="tablist">
          {selectableKinds.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} className={kind === k.id ? "is-on" : ""} onClick={() => setKind(k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="ห้อง">
          <option value="all">ทุกห้อง</option>
          {dash.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหา" aria-label="ค้นหา" />
      </div>
      {picked.size > 0 && (
        <div className="adm-bulk">
          <span>เลือกแล้ว {picked.size}</span>
          <button type="button" className="adm-btn danger" onClick={deletePicked}>
            ลบที่เลือก
          </button>
          <button type="button" className="adm-btn" onClick={() => setPicked(new Set())}>
            ยกเลิกการเลือก
          </button>
        </div>
      )}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="เลือกทั้งหมด"
                  checked={rows.length > 0 && rows.every((r) => picked.has(keyOf(r as { id: string; room: string })))}
                  onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => keyOf(r as { id: string; room: string }))) : new Set())}
                />
              </th>
              <th>ห้อง</th>
              <th>{kind === "event" ? "ประเภท" : "ชื่อ"}</th>
              <th>{kind === "decor" ? "สี" : kind === "event" ? "ข้อความ" : "คำอวยพร"}</th>
              <th>เวลา</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const x = r as Ornament & Decor & ShowEvent;
              const k = keyOf(x);
              return (
                <tr key={k}>
                  <td>
                    <input type="checkbox" checked={picked.has(k)} onChange={() => setPicked((p) => toggleIn(p, k))} aria-label="เลือกรายการ" />
                  </td>
                  <td>{roomLabel(x.room)}</td>
                  <td>{kind === "event" ? x.kind : x.name || x.by}</td>
                  <td className="adm-block-cell">{kind === "decor" ? `${x.body} / ${x.hat}` : kind === "event" ? x.text : x.wish || "—"}</td>
                  <td>{fmt(kind === "event" ? x.startAt : x.createdAt)}</td>
                  <td>
                    <button type="button" className="adm-btn danger sm" onClick={() => moderate([{ action: kind === "ornament" ? "delete_ornament" : kind === "decor" ? "delete_decor" : "delete_event", room: x.room, id: x.id, slot: x.slot }])}>
                      ลบ
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="adm-empty">
                  ไม่มีรายการ
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- Log: กรองได้ละเอียด ส่งออกเฉพาะที่กรองแล้ว ล้างทั้งหมดได้ในคำสั่งเดียว ----------
function LogSection({ toast }: { toast: (t: Toast["tone"], s: string) => void }) {
  const [type, setType] = useState("all");
  const [room, setRoom] = useState("all");
  const [actor, setActor] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(300);
  const [logs, setLogs] = useState<Log[] | null>(null);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ type, room, actor, q, limit: String(limit) });
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    const res = await fetch(`/api/admin/christmas/logs?${p}`, { cache: "no-store" });
    if (res.ok) setLogs(((await res.json()) as { logs: Log[] }).logs);
  }, [type, room, actor, q, from, to, limit]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function clearAll() {
    if (!confirm("ล้าง log ทั้งหมด? (ระบบจะบันทึกว่ามีการล้าง)")) return;
    const res = await fetch("/api/admin/christmas/logs", { method: "DELETE" });
    toast(res.ok ? "ok" : "bad", res.ok ? "ล้าง log แล้ว" : "ล้าง log ไม่สำเร็จ");
    load();
  }

  function exportShown() {
    const rows = [["เวลา", "ประเภท", "ห้อง", "ผู้ดำเนินการ", "รายละเอียด"], ...(logs ?? []).map((l) => [new Date(l.at).toISOString(), LOG_TH[l.type] ?? l.type, roomLabel(l.room), l.actor, l.text])];
    downloadCsv(`logs-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  return (
    <section className="adm-card">
      <div className="adm-filters">
        <div className="adm-chips" role="group" aria-label="ประเภท">
          {[["all", "ทั้งหมด"], ...Object.entries(LOG_TH)].map(([v, l]) => (
            <button key={v} type="button" className={type === v ? "is-on" : ""} onClick={() => setType(v)}>
              {l}
            </button>
          ))}
        </div>
        <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="ห้อง">
          <option value="all">ทุกห้อง</option>
          {Object.entries(ROOM_NAME).map(([id, n]) => (
            <option key={id} value={id}>
              {n}
            </option>
          ))}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาในรายละเอียด" aria-label="ค้นหาใน log" />
        <input value={actor} onChange={(e) => setActor(e.target.value)} placeholder="ผู้ดำเนินการ เช่น admin" aria-label="ผู้ดำเนินการ" />
        <label className="adm-date">
          จาก <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="adm-date">
          ถึง <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} aria-label="จำนวนแถว">
          {[100, 300, 1000].map((n) => (
            <option key={n} value={n}>
              {n} แถว
            </option>
          ))}
        </select>
      </div>
      <div className="adm-toolbar">
        <span className="adm-muted">พบ {logs?.length ?? 0} รายการ</span>
        <button type="button" className="adm-btn" onClick={exportShown} disabled={!logs?.length}>
          ส่งออกที่กรองแล้ว (CSV)
        </button>
        <button type="button" className="adm-btn danger" onClick={clearAll}>
          ล้าง log ทั้งหมด
        </button>
        <button type="button" className="adm-btn" onClick={() => { setType("all"); setRoom("all"); setActor(""); setQ(""); setFrom(""); setTo(""); }}>
          ล้างตัวกรอง
        </button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>เวลา</th>
              <th>ประเภท</th>
              <th>ห้อง</th>
              <th>ผู้ดำเนินการ</th>
              <th>รายละเอียด</th>
            </tr>
          </thead>
          <tbody>
            {(logs ?? []).map((l) => (
              <tr key={l.id}>
                <td className="adm-nowrap">{fmt(l.at)}</td>
                <td>
                  <span className={`adm-tag log-${l.type}`}>{LOG_TH[l.type] ?? l.type}</span>
                </td>
                <td>{roomLabel(l.room)}</td>
                <td>{l.actor}</td>
                <td className="adm-block-cell">{l.text}</td>
              </tr>
            ))}
            {logs && logs.length === 0 && (
              <tr>
                <td colSpan={5} className="adm-empty">
                  ไม่พบ log ตามตัวกรอง
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- คำต้องห้าม: จัดรายการคำ ตรวจหาข้อมูลที่ตรง แล้วลบทีละหลายรายการ ----------
function FilterSection({
  dash,
  moderate,
  reload,
  toast,
}: {
  dash: Dash;
  moderate: (items: object[]) => Promise<boolean>;
  reload: () => void;
  toast: (t: Toast["tone"], s: string) => void;
}) {
  const [words, setWords] = useState<string[]>(dash.config.blockedWords);
  const [draft, setDraft] = useState("");
  const [allowed, setAllowed] = useState<string[]>(dash.config.allowedWords ?? []);
  const [allowDraft, setAllowDraft] = useState("");
  const [testText, setTestText] = useState("");
  const [testResult, setTestResult] = useState<{ text: string; word: string | null } | null>(null);
  const [stats, setStats] = useState<{ hits: { word: string; count: number; last: number }[]; recent: Log[]; builtin: string[]; builtinAllowed: string[] } | null>(null);
  const loadStats = useCallback(async () => {
    const res = await fetch("/api/admin/christmas/blocked", { cache: "no-store" });
    if (res.ok) setStats(await res.json());
  }, []);
  useEffect(() => {
    void loadStats();
  }, [loadStats]);
  async function runTest() {
    if (!testText.trim()) return;
    const res = await fetch("/api/admin/christmas/blocked", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: testText, blockedWords: words }) });
    const d = (await res.json().catch(() => ({}))) as { word?: string | null };
    setTestResult({ text: testText, word: d.word ?? null });
  }
  function addAllowed() {
    const add = allowDraft.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
    setAllowed((w) => [...new Set([...w, ...add])].slice(0, 200));
    setAllowDraft("");
  }
  async function resetStats() {
    if (!confirm("ล้างตัวนับคำที่ถูกบล็อก? (log ยังอยู่)")) return;
    await fetch("/api/admin/christmas/blocked", { method: "DELETE" });
    void loadStats();
  }
  const [flagged, setFlagged] = useState<{ flagged: Flag[]; orders: { id: string; room: string; status: string; text: string }[]; blockedWords: number } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  function addWords() {
    const add = draft.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
    setWords((w) => [...new Set([...w, ...add])].slice(0, 200));
    setDraft("");
  }
  async function save() {
    const res = await fetch("/api/admin/christmas/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...dash.config, blockedWords: words, allowedWords: allowed }),
    });
    toast(res.ok ? "ok" : "bad", res.ok ? "บันทึกคำต้องห้ามและคำยกเว้นแล้ว" : "บันทึกไม่สำเร็จ");
    reload();
  }
  async function scan() {
    const res = await fetch("/api/admin/christmas/scan", { cache: "no-store" });
    setFlagged((await res.json()) as typeof flagged);
    setPicked(new Set());
  }
  const k = (f: Flag) => `${f.room}|${f.kind}|${f.id}`;

  async function deleteFlagged(list: Flag[]) {
    if (list.length === 0) return;
    if (!confirm(`ลบ ${list.length} รายการที่ตรงคำต้องห้าม? ทำย้อนกลับไม่ได้`)) return;
    await moderate(list.map((f) => (f.kind === "ornament" ? { action: "delete_ornament", room: f.room, id: f.id } : f.kind === "decor" ? { action: "delete_decor", room: f.room, slot: f.slot } : { action: "delete_event", room: f.room, id: f.id })));
    scan();
  }

  return (
    <>
      <section className="adm-card">
        <header className="adm-card-head">
          <h2>คำต้องห้ามที่กำหนดเอง</h2>
          <span className="adm-muted">
            {words.length}/200 คำ · ใช้ร่วมกับรายการพื้นฐาน
          </span>
        </header>
        <p className="adm-hint">
          ระบบจับคำที่เลี่ยงด้วยการเว้นวรรค ใส่จุด อีโมจิ พิมพ์ตัวซ้ำ หรือใช้ตัวเลขแทนตัวอักษรให้เอง เช่น “ค ว ย”, “f.u.c.k”, “sh1t”, “ควยยยย” จึงใส่แค่คำหลักก็พอ
        </p>
        <div className="adm-chips">
          {words.length === 0 && <span className="adm-muted">ยังไม่มีคำที่กำหนดเอง</span>}
          {words.map((w) => (
            <button key={w} type="button" className="chip-x" onClick={() => setWords((x) => x.filter((y) => y !== w))} aria-label={`เอา ${w} ออก`}>
              {w} ×
            </button>
          ))}
        </div>
        <div className="adm-toolbar">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addWords())} placeholder="พิมพ์คำแล้วกด Enter (คั่นด้วยจุลภาคได้ วางทีละหลายคำได้)" aria-label="คำต้องห้าม" />
          <button type="button" className="adm-btn" onClick={addWords}>
            เพิ่ม
          </button>
        </div>
        {stats && (
          <details className="adm-fold">
            <summary>คำพื้นฐานที่ระบบบล็อกอยู่แล้ว ({stats.builtin.length} คำ)</summary>
            <div className="adm-chips is-static">
              {stats.builtin.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
          </details>
        )}
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>คำยกเว้น (ไม่ต้องบล็อก)</h2>
          <span className="adm-muted">คำปกติที่มีคำต้องห้ามซ่อนอยู่ข้างใน</span>
        </header>
        <p className="adm-hint">เช่น ใส่คำต้องห้าม “แม่ง” แล้วยกเว้น “แม่งาน” · ระบบยกเว้นคำที่พบบ่อยให้แล้ว เช่น หีบ เหี่ยว สัสดี แกงกะหรี่ ควายธนู</p>
        <div className="adm-chips">
          {allowed.length === 0 && <span className="adm-muted">ยังไม่มีคำยกเว้นที่กำหนดเอง</span>}
          {allowed.map((w) => (
            <button key={w} type="button" className="chip-x" onClick={() => setAllowed((x) => x.filter((y) => y !== w))} aria-label={`เอา ${w} ออก`}>
              {w} ×
            </button>
          ))}
        </div>
        <div className="adm-toolbar">
          <input value={allowDraft} onChange={(e) => setAllowDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addAllowed())} placeholder="คำที่ไม่ต้องบล็อก แล้วกด Enter" aria-label="คำยกเว้น" />
          <button type="button" className="adm-btn" onClick={addAllowed}>
            เพิ่ม
          </button>
          <button type="button" className="adm-btn primary" onClick={save}>
            บันทึกคำต้องห้ามและคำยกเว้น
          </button>
        </div>
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>ลองพิมพ์ทดสอบ</h2>
          <span className="adm-muted">ใช้รายการคำที่เห็นด้านบน (ยังไม่ต้องกดบันทึกก็ลองได้)</span>
        </header>
        <div className="adm-toolbar">
          <input value={testText} onChange={(e) => setTestText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void runTest())} placeholder="พิมพ์ข้อความที่อยากลอง เช่น สุขสันต์วันคริสต์มาส" aria-label="ข้อความทดสอบ" />
          <button type="button" className="adm-btn" onClick={() => void runTest()}>
            ตรวจ
          </button>
        </div>
        {testResult && (
          <p className={`adm-test ${testResult.word ? "is-bad" : "is-ok"}`} role="status">
            {testResult.word ? (
              <>
                ถูกบล็อกด้วยคำว่า <b>“{testResult.word}”</b>
              </>
            ) : (
              "ผ่าน ไม่ถูกบล็อก"
            )}
          </p>
        )}
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>คำที่บล็อกข้อความไปแล้ว</h2>
          <div className="adm-toolbar is-tight">
            <button type="button" className="adm-btn" onClick={() => void loadStats()}>
              โหลดใหม่
            </button>
            <button type="button" className="adm-btn danger" onClick={() => void resetStats()}>
              ล้างตัวนับ
            </button>
          </div>
        </header>
        {!stats && <p className="adm-empty">กำลังโหลด…</p>}
        {stats && stats.hits.length === 0 && <p className="adm-empty">ยังไม่มีข้อความไหนถูกบล็อก</p>}
        {stats && stats.hits.length > 0 && (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>คำ</th>
                  <th>บล็อกไป (ครั้ง)</th>
                  <th>ล่าสุด</th>
                </tr>
              </thead>
              <tbody>
                {stats.hits.map((h) => (
                  <tr key={h.word}>
                    <td>
                      <b>{h.word}</b>
                    </td>
                    <td>{h.count.toLocaleString("th-TH")}</td>
                    <td className="adm-muted">{h.last ? new Date(h.last).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {stats && stats.recent.length > 0 && (
          <>
            <h3 className="adm-subhead">ข้อความล่าสุดที่ถูกบล็อก</h3>
            <ul className="adm-blocklog">
              {stats.recent.map((l) => {
                const m = /^\[([^\]]+)\]\s*(.*)$/.exec(l.text);
                return (
                  <li key={l.id}>
                    <time>{new Date(l.at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" })}</time>
                    {m ? <em>{m[1]}</em> : <em className="is-old">ก่อนมีตัวนับ</em>}
                    <span>{m ? m[2] : l.text}</span>
                    <small>{roomLabel(l.room)}</small>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>ตรวจหาข้อมูลที่ตรงคำต้องห้าม</h2>
          <button type="button" className="adm-btn primary" onClick={scan}>
            ตรวจเลย
          </button>
        </header>
        {!flagged && <p className="adm-empty">กดตรวจเพื่อดูรายการ</p>}
        {flagged && (
          <>
            <p className="adm-hint">
              พบ {flagged.flagged.length} รายการในลูกบอล ตุ๊กตา และเหตุการณ์ · ออเดอร์ที่ตรง {flagged.orders.length} (แสดงเพื่อตรวจเท่านั้น ลบไม่ได้จากหน้านี้)
            </p>
            {picked.size > 0 && (
              <div className="adm-bulk">
                <span>เลือกแล้ว {picked.size}</span>
                <button type="button" className="adm-btn danger" onClick={() => deleteFlagged(flagged.flagged.filter((f) => picked.has(k(f))))}>
                  ลบที่เลือก
                </button>
                <button type="button" className="adm-btn danger" onClick={() => deleteFlagged(flagged.flagged)}>
                  ลบทั้งหมดที่พบ
                </button>
              </div>
            )}
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th />
                    <th>ประเภท</th>
                    <th>ห้อง</th>
                    <th>ข้อความ</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {flagged.flagged.map((f) => (
                    <tr key={k(f)}>
                      <td>
                        <input type="checkbox" checked={picked.has(k(f))} onChange={() => setPicked((p) => toggleIn(p, k(f)))} aria-label="เลือกรายการ" />
                      </td>
                      <td>{f.kind === "ornament" ? "ลูกบอล" : f.kind === "decor" ? "ตุ๊กตา" : "เหตุการณ์"}</td>
                      <td>{roomLabel(f.room)}</td>
                      <td className="adm-block-cell">{f.text}</td>
                      <td>
                        <button type="button" className="adm-btn danger sm" onClick={() => deleteFlagged([f])}>
                          ลบ
                        </button>
                      </td>
                    </tr>
                  ))}
                  {flagged.flagged.length === 0 && (
                    <tr>
                      <td colSpan={5} className="adm-empty">
                        ไม่พบรายการที่ตรงคำต้องห้าม
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}

// ---------- กิจกรรมในลาน: เปิด/ปิดและปรับค่าแต่ละกิจกรรม มีผลกับผู้เล่นภายในราว 30 วินาที ----------
type ActKey = keyof ActivityConfig;
const ACT_GROUPS: { title: string; note: string; toggle: ActKey; extra?: { key: ActKey; label: string; kind: "num" | "bool" | "datetime"; min?: number; max?: number; unit?: string; note?: string }[] }[] = [
  {
    title: "ผู้คนเดินเล่นในลาน",
    note: "หุ่นคนเดินชมต้นไม้ อ่านการ์ด นั่งม้านั่ง คุยกัน จำนวนเพิ่มตามคนออนไลน์",
    toggle: "crowd",
    extra: [
      { key: "crowdMax", label: "จำนวนสูงสุด (คอม)", kind: "num", min: 4, max: 60, unit: "คน", note: "มือถือใช้ครึ่งหนึ่งเพื่อให้ลื่น" },
      { key: "greet", label: "แตะคนแล้วหันมาทักด้วยชื่อ", kind: "bool" },
    ],
  },
  {
    title: "ล่าของขวัญประจำวัน",
    note: "กล่องของขวัญซ่อนทั่วลาน ตำแหน่งเปลี่ยนทุกวันและต่างกันในแต่ละห้อง",
    toggle: "giftHunt",
    extra: [{ key: "huntCount", label: "จำนวนกล่องต่อวัน", kind: "num", min: 1, max: 10, unit: "กล่อง" }],
  },
  {
    title: "เกมปาก้อนหิมะ",
    note: "กดค้างเพื่อเล็ง ปล่อยตอนวงแหวนอยู่ในช่องทอง ปาโดนเป้ากวางหรือคนในลานได้คะแนน",
    toggle: "snowball",
    extra: [
      { key: "snowTargets", label: "เป้ากวางเรนเดียร์ลอยรอบลาน (+3 คะแนน)", kind: "bool" },
      { key: "snowThrowBack", label: "คนที่โดนปามีโอกาสปาคืน (หิมะกระเด็นใส่จอ)", kind: "bool" },
    ],
  },
  {
    title: "บ้านซานต้า · โรงงานห่อของขวัญ",
    note: "ผู้เล่นห่อของขวัญ (กล่อง กระดาษ ริบบิ้น โบว์ ป้าย) แล้ววางใต้ต้นคริสต์มาสให้ทุกคนในห้องเห็น ข้อความบนป้ายผ่านตัวกรองคำต้องห้าม",
    toggle: "santa",
    extra: [{ key: "giftQuota", label: "ของขวัญต่อคนต่อห้อง", kind: "num", min: 1, max: 10, unit: "กล่อง" }],
  },
  {
    title: "ลานสเก็ตน้ำแข็ง",
    note: "ผู้เล่นเข้าไปไถลเล่นเอง ลากนิ้วหรือใช้ WASD เก็บดาวทองบนลาน หมุนตัวโชว์ได้",
    toggle: "rink",
  },
  {
    title: "หอดูดาวบนเนิน · พลุพร้อมกันทุกจังหวัด",
    note: "นับถอยหลังสู่คืนคริสต์มาส 10 วินาทีสุดท้ายขึ้นจอทุกคนพร้อมกัน แล้วพลุขึ้นทุกห้องตามเวลาที่ตั้ง (ใช้นาฬิกาเซิร์ฟเวอร์ ทุกเครื่องตรงกัน)",
    toggle: "observatory",
    extra: [
      { key: "fireworksAt", label: "เวลาเริ่มพลุ (เวลาไทย)", kind: "datetime" },
      { key: "fireworksMinutes", label: "ยิงพลุนาน", kind: "num", min: 1, max: 30, unit: "นาที" },
    ],
  },
  {
    title: "ชิงช้าสวรรค์",
    note: "วงล้อชะลอลงมาจอดรับที่ชานชาลาก่อน แล้วพาขึ้นไปนั่งในกระเช้า หมุนชมวิวทั้งลาน หันกล้องเองได้ และถ่ายรูปวิวจากจุดสูงสุดเก็บไว้",
    toggle: "ferris",
  },
  {
    title: "ม้าหมุน · เกมคว้าห่วงทอง",
    note: "ผู้เล่นขึ้นไปนั่งบนหลังกวางเรนเดียร์หรือในเลื่อนซานต้า พอหมุนผ่านแขนจ่ายห่วงให้กดคว้าให้ทันจังหวะ ได้ห่วงละ 3 เหรียญเทศกาล เอาไปแลกของที่ตลาดได้",
    toggle: "carousel",
  },
  {
    title: "ตลาดคริสต์มาส · ร้านแลกสิทธิ์แขวน",
    note: "เล่นเกมในลานได้เหรียญเทศกาล (ปาหิมะ 1 แต้ม = 1 เหรียญ · ดาวสเก็ต 1 ดวง = 3 · ห่วงทองม้าหมุน 1 ห่วง = 3 · กล่องของขวัญ 1 กล่อง = 10) เอามาแลกสิทธิ์แขวนลูกบอลเพิ่มได้ที่ตลาด 1 สิทธิ์ 120 เหรียญ แลกทีละมากลดราคา จำกัดวันละ 5 สิทธิ์ต่อคนต่อห้อง",
    toggle: "market",
  },
  {
    title: "สอนวิธีเล่นครั้งแรก",
    note: "แสดงคำแนะนำพร้อมภาพเคลื่อนไหวเมื่อผู้เล่นเปิดกิจกรรมครั้งแรก (กดปุ่ม ? เพื่อดูซ้ำได้เสมอ)",
    toggle: "tutorial",
  },
];

function ActivitiesSection({ dash, reload, toast }: { dash: Dash; reload: () => void; toast: (t: Toast["tone"], s: string) => void }) {
  const [acts, setActs] = useState<ActivityConfig>(dash.config.activities);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(acts) !== JSON.stringify(dash.config.activities);
  const set = <K extends ActKey>(k: K, v: ActivityConfig[K]) => setActs((a) => ({ ...a, [k]: v }));

  async function save() {
    setSaving(true);
    const res = await fetch("/api/admin/christmas/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...dash.config, activities: acts }),
    });
    const data = (await res.json()) as { error?: string };
    setSaving(false);
    toast(res.ok ? "ok" : "bad", res.ok ? "บันทึกกิจกรรมแล้ว ผู้เล่นจะเห็นภายในราว 30 วินาที" : data.error ?? "บันทึกไม่สำเร็จ");
    if (res.ok) reload();
  }

  return (
    <>
      <section className="adm-card">
        <header className="adm-card-head">
          <h2>กิจกรรมในลาน</h2>
          <span className="adm-muted">{Object.values(ACT_GROUPS).filter((g) => acts[g.toggle]).length}/{ACT_GROUPS.length} เปิดอยู่</span>
        </header>
        <p className="adm-hint">ปิดกิจกรรมแล้วปุ่มและสิ่งของในฉากจะหายไปจากหน้าผู้เล่นทันทีที่โหลดการตั้งค่าใหม่ (ไม่ต้องรีเฟรช)</p>
        <div className="adm-acts">
          {ACT_GROUPS.map((g) => {
            const on = acts[g.toggle] as boolean;
            return (
              <div key={g.toggle} className={`adm-act ${on ? "is-on" : ""}`}>
                <div className="adm-act-head">
                  <div>
                    <b>{g.title}</b>
                    <small>{g.note}</small>
                  </div>
                  <Switch on={on} label={g.title} onChange={(v) => set(g.toggle, v)} />
                </div>
                {g.extra && (
                  <div className="adm-act-extra" aria-disabled={!on}>
                    {g.extra.map((x) =>
                      x.kind === "datetime" ? (
                        <div key={x.key} className="adm-act-num">
                          <span>{x.label}</span>
                          <input
                            type="datetime-local"
                            className="adm-dt"
                            disabled={!on}
                            value={toBkkInput(acts[x.key] as number)}
                            onChange={(e) => {
                              const v = fromBkkInput(e.target.value);
                              if (v) set(x.key, v as never);
                            }}
                          />
                          <span className="adm-dt-row">
                            <button type="button" className="adm-btn" disabled={!on} onClick={() => set(x.key, XMAS_SHOW_AT as never)}>
                              เที่ยงคืนวันคริสต์มาส
                            </button>
                            <button type="button" className="adm-btn" disabled={!on} onClick={() => set(x.key, (Math.ceil((Date.now() + 70_000) / 60000) * 60000) as never)}>
                              ทดสอบในอีก 1 นาที
                            </button>
                          </span>
                          <small>ทดสอบแล้วอย่าลืมกด “เที่ยงคืนวันคริสต์มาส” แล้วบันทึกอีกครั้ง พลุทดสอบจะขึ้นจริงกับทุกคนที่ออนไลน์อยู่</small>
                        </div>
                      ) : x.kind === "num" ? (
                        <label key={x.key} className="adm-act-num">
                          <span>{x.label}</span>
                          <span className="adm-stepper">
                            <button type="button" aria-label={`ลด${x.label}`} disabled={!on || (acts[x.key] as number) <= (x.min ?? 0)} onClick={() => set(x.key, Math.max(x.min ?? 0, (acts[x.key] as number) - 1) as never)}>
                              −
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={x.min}
                              max={x.max}
                              disabled={!on}
                              value={acts[x.key] as number}
                              onChange={(e) => set(x.key, Math.round(Number(e.target.value)) as never)}
                            />
                            <button type="button" aria-label={`เพิ่ม${x.label}`} disabled={!on || (acts[x.key] as number) >= (x.max ?? 99)} onClick={() => set(x.key, Math.min(x.max ?? 99, (acts[x.key] as number) + 1) as never)}>
                              +
                            </button>
                            {x.unit && <em>{x.unit}</em>}
                          </span>
                          {x.note && <small>{x.note}</small>}
                        </label>
                      ) : (
                        <div key={x.key} className="adm-act-bool">
                          <span>{x.label}</span>
                          <Switch on={acts[x.key] as boolean} small disabled={!on} label={x.label} onChange={(v) => set(x.key, v as never)} />
                        </div>
                      ),
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>โควตาต่อคนต่อห้อง</h2>
        </header>
        <p className="adm-hint">นับที่เซิร์ฟเวอร์ตามเครื่องของผู้เล่น รีเฟรชก็ไม่ได้สิทธิ์ใหม่ ลดโควตาแล้วคนที่ใช้เกินไปแล้วจะแขวน/ส่งเพิ่มไม่ได้ (ของเดิมยังอยู่)</p>
        <div className="adm-acts two">
          {(
            [
              { key: "ornamentQuota", label: "ลูกบอลคำอวยพร", unit: "ลูก" },
              { key: "cardQuota", label: "การ์ดอวยพร", unit: "ใบ" },
            ] as const
          ).map((x) => (
            <label key={x.key} className="adm-act adm-act-num is-on">
              <b>{x.label}</b>
              <span className="adm-stepper">
                <button type="button" aria-label={`ลดโควตา${x.label}`} disabled={acts[x.key] <= 1} onClick={() => set(x.key, Math.max(1, acts[x.key] - 1))}>
                  −
                </button>
                <input type="number" inputMode="numeric" min={1} max={20} value={acts[x.key]} onChange={(e) => set(x.key, Math.round(Number(e.target.value)))} />
                <button type="button" aria-label={`เพิ่มโควตา${x.label}`} disabled={acts[x.key] >= 20} onClick={() => set(x.key, Math.min(20, acts[x.key] + 1))}>
                  +
                </button>
                <em>{x.unit} / คน / ห้อง</em>
              </span>
            </label>
          ))}
        </div>
      </section>

      <GiftModeration dash={dash} toast={toast} />

      <div className={`adm-savebar ${dirty ? "is-dirty" : ""}`}>
        <span>{dirty ? "มีการเปลี่ยนแปลงที่ยังไม่บันทึก" : "บันทึกล่าสุดแล้ว"}</span>
        <button type="button" className="adm-btn" disabled={!dirty || saving} onClick={() => setActs(dash.config.activities)}>
          ยกเลิก
        </button>
        <button type="button" className="adm-btn primary" disabled={!dirty || saving} onClick={save}>
          {saving ? "กำลังบันทึก…" : "บันทึกกิจกรรม"}
        </button>
      </div>
    </>
  );
}

// ของขวัญใต้ต้นล่าสุดของห้องที่เลือก ลบชิ้นที่ไม่เหมาะสมได้
function GiftModeration({ dash, toast }: { dash: Dash; toast: (t: Toast["tone"], s: string) => void }) {
  const [room, setRoom] = useState(dash.rooms[0]?.id ?? "bangkok");
  const [list, setList] = useState<GiftRecord[] | null>(null);
  const load = useCallback(async () => {
    setList(null);
    const d = (await fetch(`/api/christmas/gift?room=${room}`, { cache: "no-store" }).then((r) => r.json())) as { gifts?: GiftRecord[] };
    setList(d.gifts ?? []);
  }, [room]);
  useEffect(() => {
    void load();
  }, [load]);
  async function del(g: GiftRecord) {
    const res = await fetch("/api/admin/christmas/moderate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete_gift", room, id: g.id }) });
    const d = (await res.json()) as { results?: { ok: boolean; note: string }[] };
    const r = d.results?.[0];
    toast(r?.ok ? "ok" : "bad", r?.note ?? "ลบไม่สำเร็จ");
    if (r?.ok) setList((l) => (l ?? []).filter((x) => x.id !== g.id));
  }
  return (
    <section className="adm-card">
      <header className="adm-card-head">
        <h2>ของขวัญใต้ต้นล่าสุด</h2>
        <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="เลือกห้อง">
          {dash.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {roomLabel(r.id)}
            </option>
          ))}
        </select>
      </header>
      {list === null ? (
        <p className="adm-muted">กำลังโหลด…</p>
      ) : list.length === 0 ? (
        <p className="adm-empty">ยังไม่มีของขวัญในห้องนี้</p>
      ) : (
        <ul className="adm-gifts">
          {list.map((g) => (
            <li key={g.id}>
              <div>
                <b>{g.name}</b>
                {g.to && <span className="adm-muted"> → {g.to}</span>}
                <small>{g.msg || "(ไม่มีข้อความ)"}</small>
              </div>
              <span className="adm-muted">{ago(g.createdAt)}</span>
              <button type="button" className="adm-btn danger" onClick={() => del(g)}>
                ลบ
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ตุ๊กตาในหมู่บ้านปั้นหิมะ: รูปย่อทุกตัวของจังหวัด ใหม่สุดก่อน ลบได้ (กดสองครั้งยืนยัน เพราะลบแล้วกู้คืนไม่ได้)
type Sculpt = { id: string; name: string; createdAt: number; updatedAt: number; likes: number; v: number; ig?: string };
function VillageModeration({ dash, toast }: { dash: Dash; toast: (t: Toast["tone"], s: string) => void }) {
  const [room, setRoom] = useState(dash.rooms[0]?.id ?? "bangkok");
  const [list, setList] = useState<Sculpt[] | null>(null);
  const [arm, setArm] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const load = useCallback(async () => {
    setList(null);
    setArm(null);
    // 300 ตัวล่าสุด (หมู่บ้านรับได้หลายพันตัว ดึงทั้งหมดในหน้าแอดมินจะหนักเกิน) ตัวที่มีคนกดถูกใจเยอะดูได้ในอันดับ
    const d = (await fetch(`/api/christmas/village?room=${room}&newest=1&limit=300`, { cache: "no-store" }).then((r) => r.json())) as { items?: Sculpt[]; total?: number };
    setList(d.items ?? []);
    setTotal(d.total ?? 0);
  }, [room]);
  useEffect(() => {
    void load();
  }, [load]);
  async function del(x: Sculpt) {
    if (arm !== x.id) {
      setArm(x.id);
      return;
    }
    setArm(null);
    const res = await fetch("/api/admin/christmas/moderate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete_sculpt", room, id: x.id }) });
    const d = (await res.json()) as { results?: { ok: boolean; note: string }[] };
    const r = d.results?.[0];
    toast(r?.ok ? "ok" : "bad", r?.note ?? "ลบไม่สำเร็จ");
    if (r?.ok) setList((l) => (l ?? []).filter((y) => y.id !== x.id));
  }
  return (
    <section className="adm-card">
      <header className="adm-card-head">
        <h2>หมู่บ้านปั้นหิมะ {list ? `· ${total.toLocaleString("th-TH")} ตัว` : ""}</h2>
        <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="เลือกจังหวัด">
          {dash.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {roomLabel(r.id)}
            </option>
          ))}
        </select>
      </header>
      <p className="adm-muted">
        ตุ๊กตาที่คนปั้นเองแล้วตั้งในหมู่บ้าน 300 ตัวล่าสุด ดูรูปย่อแล้วลบตัวที่ไม่เหมาะสมได้ ลบแล้วเจ้าของปั้นตัวใหม่ได้ ·
        ผู้ชนะประกวดดูที่ <a href={`/Christmas/village?room=${room}&rank=1`} target="_blank" rel="noreferrer">อันดับยอดถูกใจ</a> แล้วติดต่อทาง IG ที่ขึ้นไว้
      </p>
      {list === null ? (
        <p className="adm-muted">กำลังโหลด…</p>
      ) : list.length === 0 ? (
        <p className="adm-empty">ยังไม่มีตุ๊กตาในหมู่บ้านนี้</p>
      ) : (
        <ul className="adm-gifts">
          {list.map((x) => (
            <li key={x.id}>
              {/* รูปย่อกับชื่ออยู่ในช่องเดียวกัน แถวจึงยังเป็นสามช่องเหมือนรายการของขวัญ */}
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <img src={`/api/christmas/village/thumb?room=${room}&id=${x.id}&v=${x.v}`} alt="" width={56} height={56} style={{ borderRadius: 10, flex: "0 0 auto" }} />
                <div style={{ display: "grid", minWidth: 0 }}>
                  <b>{x.name}</b>
                  <small>
                    ถูกใจ {x.likes} · แก้ {x.v} ครั้ง ·{" "}
                    {x.ig && (
                      <>
                        <a href={`https://instagram.com/${x.ig}`} target="_blank" rel="noreferrer">
                          IG @{x.ig}
                        </a>{" "}
                        ·{" "}
                      </>
                    )}
                    <a href={`/Christmas/village?room=${room}&focus=${x.id}`} target="_blank" rel="noreferrer">
                      ดูในหมู่บ้าน
                    </a>
                  </small>
                </div>
              </div>
              <span className="adm-muted">{ago(x.updatedAt)}</span>
              <button type="button" className="adm-btn danger" onClick={() => del(x)}>
                {arm === x.id ? "กดอีกครั้งเพื่อลบ" : "ลบ"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Switch({ on, onChange, label, small = false, disabled = false }: { on: boolean; onChange: (v: boolean) => void; label: string; small?: boolean; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`adm-switch ${on ? "is-on" : ""} ${small ? "is-small" : ""}`} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

// ---------- ตั้งค่า: การชำระเงิน ราคา การแจ้งเตือน และการเชื่อมต่อ ----------
function Settings({ dash, reload, toast }: { dash: Dash; reload: () => void; toast: (t: Toast["tone"], s: string) => void }) {
  const [form, setForm] = useState<Config>(dash.config);
  const [presets, setPresets] = useState(dash.config.presetPrices.join(","));
  const [saving, setSaving] = useState(false);
  const [check, setCheck] = useState<{ configured: boolean; ok: boolean; note: string } | null>(null);
  const [testNote, setTestNote] = useState("");
  const [stripeCheck, setStripeCheck] = useState<{ ok: boolean; note: string } | null>(null);
  const [copied, setCopied] = useState("");
  // ที่อยู่เว็บจริงของเครื่องนี้ ใช้ประกอบลิงก์ webhook ให้คัดลอกไปวางที่ Stripe ได้เลย
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      toast("bad", "คัดลอกไม่ได้ ให้ลากเลือกข้อความแล้วคัดลอกเอง");
    }
  }
  async function runStripeCheck() {
    const res = await fetch("/api/admin/christmas/stripe-check", { cache: "no-store" });
    const data = (await res.json()) as { ok: boolean; note: string };
    setStripeCheck(data);
    toast(data.ok ? "ok" : "bad", data.note);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/admin/christmas/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        presetPrices: presets.split(",").map((x) => Number(x.trim())).filter((x) => x > 0),
        customMin: Number(form.customMin),
        customMax: Number(form.customMax),
        stripeExpireMin: Number(form.stripeExpireMin),
      }),
    });
    const data = (await res.json()) as { error?: string };
    setSaving(false);
    toast(res.ok ? "ok" : "bad", res.ok ? "บันทึกการตั้งค่าแล้ว" : data.error ?? "บันทึกไม่สำเร็จ");
    if (res.ok) reload();
  }
  async function runCheck() {
    const res = await fetch("/api/admin/christmas/payment-check", { cache: "no-store" });
    setCheck((await res.json()) as typeof check);
  }
  async function testAlert() {
    const res = await fetch("/api/admin/christmas/notify-test", { method: "POST" });
    const data = (await res.json()) as { note: string; ok: boolean };
    setTestNote(data.note);
    toast(data.ok ? "ok" : "bad", data.note);
  }
  const set = <K extends keyof Config>(k: K, v: Config[K]) => setForm({ ...form, [k]: v });

  return (
    <>
      <section className="adm-card">
        <header className="adm-card-head">
          <h2>การเชื่อมต่อ</h2>
        </header>
        <div className="adm-conn">
          <div>
            <Pill ok={dash.env.storage} label="ฐานข้อมูลถาวร" />
            <small>{dash.env.storage ? "เชื่อมต่อแล้ว" : "ใช้หน่วยความจำชั่วคราว ข้อมูลหายเมื่อรีสตาร์ต"}</small>
          </div>
          <div>
            <Pill ok={dash.env.promptpay} label="PromptPay" />
            <small>{dash.env.promptpay ? "มีเลขบัญชีแล้ว" : "ยังไม่ตั้ง XMAS_PROMPTPAY_ID"}</small>
          </div>
          <div>
            <Pill ok={dash.env.omise} label="Omise" />
            <small>{dash.env.omise ? "มีคีย์แล้ว (ใช้เมื่อโหมด gateway)" : "ยังไม่ตั้ง OMISE_SECRET_KEY"}</small>
          </div>
          <div>
            <Pill ok={dash.env.paynoi} label="paynoi (KBank)" />
            <small>{dash.env.paynoi ? "มีคีย์และเลขพร้อมเพย์แล้ว" : "ยังไม่ตั้ง PAYNOI_API_KEY / PAYNOI_ACCOUNT"}</small>
          </div>
          <div>
            <Pill ok={Boolean(dash.env.stripe && dash.env.stripeHook)} label="Stripe" />
            <small>
              {!dash.env.stripe
                ? "ยังไม่ตั้ง STRIPE_SECRET_KEY"
                : !dash.env.stripeHook
                  ? "มีคีย์แล้ว แต่ยังไม่ตั้ง STRIPE_WEBHOOK_SECRET"
                  : dash.env.stripeTest
                    ? "พร้อมใช้ · โหมดทดสอบ (เงินไม่ออกจริง)"
                    : "พร้อมใช้ · โหมดรับเงินจริง"}
            </small>
          </div>
          <div>
            <Pill ok={dash.env.alerts} label="แจ้งเตือน Webhook" />
            <small>{dash.env.alerts ? "ส่งแจ้งเตือนคำสั่งใหม่และการชำระแล้ว" : "ยังไม่ตั้ง XMAS_ALERT_WEBHOOK_URL"}</small>
          </div>
        </div>
        <div className="adm-toolbar">
          <button type="button" className="adm-btn" onClick={runCheck}>
            ทดสอบการเชื่อม Omise
          </button>
          <button type="button" className="adm-btn" onClick={testAlert}>
            ส่งข้อความทดสอบ Webhook
          </button>
          {check && <span className={check.ok ? "adm-ok" : "adm-bad"}>{check.note}</span>}
          {testNote && !check && <span className="adm-muted">{testNote}</span>}
        </div>
      </section>

      {/* ---------- คู่มือตั้งค่า Stripe แบบทีละขั้น ---------- */}
      <section className="adm-card">
        <header className="adm-card-head">
          <h2>ตั้งค่า Stripe (พร้อมเพย์และบัตร)</h2>
          <span className="adm-muted">ทำตามทีละขั้น ใช้เวลาประมาณ 10 นาที</span>
        </header>

        <div className="adm-conn">
          <div>
            <Pill ok={Boolean(dash.env.stripe)} label="คีย์ลับ" />
            <small>{dash.env.stripe ? (dash.env.stripeTest ? "ตั้งแล้ว · โหมดทดสอบ (เงินไม่ออกจริง)" : "ตั้งแล้ว · โหมดรับเงินจริง") : "ยังไม่ตั้ง STRIPE_SECRET_KEY"}</small>
          </div>
          <div>
            <Pill ok={Boolean(dash.env.stripeHook)} label="ลายเซ็นเว็บฮุก" />
            <small>{dash.env.stripeHook ? "ตั้งแล้ว รับแจ้งเตือนจาก Stripe ได้" : "ยังไม่ตั้ง STRIPE_WEBHOOK_SECRET"}</small>
          </div>
          <div>
            <Pill ok={form.payMode === "stripe"} label="เลือกใช้อยู่" />
            <small>{form.payMode === "stripe" ? "หน้าเว็บกำลังรับเงินผ่าน Stripe" : "ตอนนี้ใช้วิธีอื่นอยู่ เลือก Stripe ได้ที่ช่อง “วิธีชำระ” ด้านล่าง"}</small>
          </div>
        </div>

        <ol className="adm-steps">
          <li>
            <b>สมัคร Stripe แล้วเปิดโหมดทดสอบ</b>
            <p>
              สมัครฟรีที่{" "}
              <a className="adm-link" href="https://dashboard.stripe.com/register" target="_blank" rel="noopener noreferrer">
                dashboard.stripe.com
              </a>{" "}
              เข้าไปแล้วสลับสวิตช์ <b>Test mode</b> ที่มุมขวาบนให้เปิดไว้ก่อน ตอนนี้เงินยังไม่ออกจริง
            </p>
            <p>
              จากนั้นเปิดวิธีจ่ายที่{" "}
              <a className="adm-link" href="https://dashboard.stripe.com/test/settings/payment_methods" target="_blank" rel="noopener noreferrer">
                Settings → Payment methods
              </a>{" "}
              ให้เปิดทั้ง <b>Card</b> และ <b>PromptPay</b>
            </p>
          </li>

          <li>
            <b>คัดลอกคีย์ลับมาใส่ในเว็บ</b>
            <p>
              ไปที่{" "}
              <a className="adm-link" href="https://dashboard.stripe.com/test/apikeys" target="_blank" rel="noopener noreferrer">
                Developers → API keys
              </a>{" "}
              กด <b>Reveal test key</b> ของ <b>Secret key</b> (ขึ้นต้นด้วย <code>sk_test_</code>) แล้วคัดลอกมา
            </p>
            <p>
              เอาไปใส่เป็นตัวแปรชื่อนี้ ใน Vercel → Project → Settings → Environment Variables
              (ถ้ารันในเครื่องให้ใส่ในไฟล์ <code>.env.local</code>)
            </p>
            <CopyRow label="ชื่อตัวแปร" value="STRIPE_SECRET_KEY" copied={copied} onCopy={copyText} />
            <p className="adm-hint">
              คีย์ลับห้ามแปะในแชท ห้ามใส่ในโค้ดหน้าเว็บ และห้าม commit ขึ้น git
              ถ้าเผลอหลุดออกไปให้กด Roll key ที่หน้า API keys ทันที
            </p>
          </li>

          <li>
            <b>บอก Stripe ให้ส่งผลการจ่ายกลับมาที่เว็บ</b>
            <p>
              ไปที่{" "}
              <a className="adm-link" href="https://dashboard.stripe.com/test/webhooks" target="_blank" rel="noopener noreferrer">
                Developers → Webhooks
              </a>{" "}
              กด <b>Add endpoint</b> แล้ววางที่อยู่นี้
            </p>
            <CopyRow label="Endpoint URL" value={`${origin}/api/christmas/webhook/stripe`} copied={copied} onCopy={copyText} />
            <p>ในช่อง Select events ให้ติ๊ก 5 เหตุการณ์นี้</p>
            <CopyRow label="เหตุการณ์ที่ต้องติ๊ก" value="checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired, charge.refunded" copied={copied} onCopy={copyText} wrap />
            <p className="adm-hint">
              ถ้าทดสอบในเครื่องตัวเอง ใช้คำสั่ง <code>stripe listen --forward-to localhost:3000/api/christmas/webhook/stripe</code>{" "}
              แทนการเพิ่ม endpoint แล้วเอา <code>whsec_</code> ที่คำสั่งพิมพ์ออกมาไปใช้ในขั้นถัดไป
            </p>
          </li>

          <li>
            <b>คัดลอกลายเซ็นของเว็บฮุกมาใส่</b>
            <p>
              หลังกดสร้าง endpoint แล้ว ในหน้านั้นจะมี <b>Signing secret</b> (ขึ้นต้นด้วย <code>whsec_</code>) กด Reveal แล้วคัดลอกมาใส่เป็นตัวแปรชื่อนี้
            </p>
            <CopyRow label="ชื่อตัวแปร" value="STRIPE_WEBHOOK_SECRET" copied={copied} onCopy={copyText} />
            <p className="adm-hint">
              ค่านี้คือสิ่งที่ทำให้เว็บรู้ว่าข้อความที่ส่งมาเป็นของ Stripe จริง ถ้าไม่ตั้ง ระบบจะปฏิเสธทุกข้อความที่ส่งเข้ามา
              และ <b>ของโหมดทดสอบกับโหมดจริงเป็นคนละค่า</b> ตอนสลับไปรับเงินจริงต้องสร้าง endpoint ใหม่แล้วเอาค่าใหม่มาใส่
            </p>
          </li>

          <li>
            <b>Redeploy แล้วกลับมากดทดสอบ</b>
            <p>
              ใส่ตัวแปรใน Vercel แล้วต้อง <b>Redeploy</b> หนึ่งครั้งค่าถึงจะมีผล จากนั้นกดปุ่มทดสอบด้านล่าง
              ถ้าขึ้นว่าสำเร็จ ให้เลือก <b>วิธีชำระ = Stripe Checkout</b> ในการ์ดถัดไปแล้วกดบันทึก
            </p>
            <div className="adm-toolbar">
              <button type="button" className="adm-btn" onClick={runStripeCheck}>
                ทดสอบการเชื่อม Stripe
              </button>
              {stripeCheck && <span className={stripeCheck.ok ? "adm-ok" : "adm-bad"}>{stripeCheck.note}</span>}
            </div>
          </li>

          <li>
            <b>ลองจ่ายจริงหนึ่งรอบในโหมดทดสอบ</b>
            <p>
              เปิดหน้าเว็บ กดสนับสนุน แล้วจ่ายด้วยบัตรทดสอบของ Stripe
              <br />
              เลขบัตร <code>4242 4242 4242 4242</code> · วันหมดอายุเป็นวันไหนก็ได้ในอนาคต · CVC สามหลักอะไรก็ได้
            </p>
            <p>
              จ่ายเสร็จแล้วต้องเห็นว่า รายการในหน้า “คำสั่งซื้อ” เปลี่ยนเป็น <b>จ่ายแล้ว</b> เอง
              และมีข้อความเด้งเข้า Discord ถ้าตั้งไว้
            </p>
            <p className="adm-hint">
              ก่อนเปลี่ยนเป็นคีย์จริง ลองให้ครบสี่ข้อนี้: เปิดลิงก์หน้าจ่ายสำเร็จเองโดยไม่จ่ายต้องไม่ได้ของ ·
              ยิงเว็บฮุกปลอมต้องถูกปฏิเสธ · ส่งเหตุการณ์เดิมซ้ำต้องได้ของครั้งเดียว · กดคืนเงินแล้วของต้องหาย
              (รันอัตโนมัติได้ด้วย <code>node scripts/stripe-check.mjs</code>)
            </p>
          </li>
        </ol>

        <div className="adm-form adm-stripe-opts">
          <h3 className="adm-sub">ตัวเลือกของหน้าจ่ายเงิน</h3>
          <label>
            <span>วิธีจ่ายที่เปิดให้เลือก</span>
            <select value={form.stripeMethods} onChange={(e) => set("stripeMethods", e.target.value as Config["stripeMethods"])}>
              <option value="both">พร้อมเพย์และบัตร (แนะนำ)</option>
              <option value="promptpay">พร้อมเพย์อย่างเดียว</option>
              <option value="card">บัตรอย่างเดียว</option>
            </select>
            <small className="adm-hint">ต้องเปิดวิธีนั้นที่ Stripe ด้วย ไม่งั้นหน้าจ่ายเงินจะสร้างไม่สำเร็จ</small>
          </label>
          <label>
            <span>หน้าจ่ายเงินหมดอายุใน (นาที)</span>
            <input
              type="number"
              min={30}
              max={1440}
              value={form.stripeExpireMin}
              onChange={(e) => set("stripeExpireMin", Number(e.target.value) as Config["stripeExpireMin"])}
            />
            <small className="adm-hint">Stripe รับได้ 30 ถึง 1440 นาที · หมดอายุแล้วลูกค้าต้องกดสั่งใหม่ · บ้านหิมะ Exclusive จะไม่เกิน 60 นาทีเสมอเพราะจองจุดไว้เท่านั้น</small>
          </label>
          <label>
            <span>ข้อความในรายการเดินบัญชีของผู้จ่าย</span>
            <input
              value={form.stripeDescriptor}
              maxLength={22}
              placeholder="เช่น DEVEVERYDAY XMAS"
              onChange={(e) => set("stripeDescriptor", e.target.value as Config["stripeDescriptor"])}
            />
            <small className="adm-hint">ใช้ได้เฉพาะ A–Z a–z 0–9 เว้นวรรค จุด และขีด ไม่เกิน 22 ตัว · ช่วยให้คนจำได้ว่าจ่ายอะไร ลดการทักว่าโดนหักเงินมั่ว · เว้นว่างได้</small>
          </label>
          <p className="adm-hint">
            ค่าสามอย่างนี้บันทึกพร้อมกับการตั้งค่าอื่นในการ์ด “ตั้งค่าการสนับสนุน” ด้านล่าง (กดปุ่มบันทึกที่นั่นครั้งเดียว)
          </p>
        </div>
      </section>

      {/* ---------- คู่มือตั้งค่าแจ้งเตือนเข้า Discord ---------- */}
      <section className="adm-card">
        <header className="adm-card-head">
          <h2>แจ้งเตือนเข้า Discord</h2>
          <Pill ok={dash.env.alerts} label={dash.env.alerts ? "ตั้งแล้ว" : "ยังไม่ตั้ง"} />
        </header>
        <ol className="adm-steps">
          <li>
            <b>สร้าง Webhook ในห้อง Discord</b>
            <p>
              เปิด Discord → คลิกขวาที่ห้องที่อยากให้แจ้งเตือน → <b>Edit Channel</b> → <b>Integrations</b> → <b>Webhooks</b> →{" "}
              <b>New Webhook</b> → ตั้งชื่อแล้วกด <b>Copy Webhook URL</b>
            </p>
          </li>
          <li>
            <b>เอา URL มาใส่เป็นตัวแปรนี้</b>
            <CopyRow label="ชื่อตัวแปร" value="XMAS_ALERT_WEBHOOK_URL" copied={copied} onCopy={copyText} />
            <p className="adm-hint">ใส่ใน Vercel แล้ว Redeploy เหมือนกัน · ใช้กับ Slack ได้ด้วยโดยไม่ต้องแก้อะไร</p>
          </li>
          <li>
            <b>กดส่งข้อความทดสอบ</b>
            <p>ถ้าตั้งถูก จะมีข้อความเด้งเข้าห้อง Discord ทันที</p>
            <div className="adm-toolbar">
              <button type="button" className="adm-btn" onClick={testAlert}>
                ส่งข้อความทดสอบเข้า Discord
              </button>
              {testNote && <span className="adm-muted">{testNote}</span>}
            </div>
          </li>
        </ol>
        <p className="adm-hint">
          ระบบจะแจ้งเตือนเมื่อ มีคำสั่งซื้อใหม่ · จ่ายเงินสำเร็จ (บอกยอด ช่องทาง ชนิดของ ชื่อผู้ซื้อ ห้อง และรหัสคำสั่ง) · มีการคืนเงิน
        </p>
      </section>

      <section className="adm-card">
        <header className="adm-card-head">
          <h2>ตั้งค่าการสนับสนุน</h2>
        </header>
        <form onSubmit={save} className="adm-form">
          <label className="adm-check">
            <input type="checkbox" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} /> เปิดรับการสนับสนุน
          </label>
          <label>
            <span>วิธีชำระ</span>
            <select value={form.payMode} onChange={(e) => set("payMode", e.target.value as Config["payMode"])}>
              <option value="manual">โอน PromptPay แล้วแอดมินยืนยันเอง</option>
              <option value="gateway">Omise ยืนยันอัตโนมัติ</option>
              <option value="paynoi">paynoi ตรวจการโอนเข้า KBank อัตโนมัติ</option>
              <option value="stripe">Stripe Checkout (พร้อมเพย์และบัตร) ยืนยันอัตโนมัติ</option>
            </select>
          </label>
          {/* บอกตรงนี้เลยว่าโหมดที่เลือกต้องตั้งตัวแปรอะไรบ้าง ถ้าไม่ตั้งจะรับเงินไม่ได้ */}
          <p className="adm-hint">
            โหมดนี้ต้องตั้งค่าใน Vercel ให้ครบก่อนถึงจะรับเงินได้:{" "}
            <b>
              {form.payMode === "paynoi"
                ? "PAYNOI_API_KEY และ PAYNOI_ACCOUNT"
                : form.payMode === "gateway"
                  ? "OMISE_SECRET_KEY"
                  : form.payMode === "stripe"
                    ? "STRIPE_SECRET_KEY และ STRIPE_WEBHOOK_SECRET (ตั้ง webhook ไปที่ /api/christmas/webhook/stripe)"
                    : "XMAS_PROMPTPAY_ID (เบอร์พร้อมเพย์ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก)"}
            </b>{" "}
            ถ้ายังไม่ตั้ง หน้าเว็บจะขึ้นว่าปิดรับการสนับสนุนชั่วคราว
          </p>
          <label>
            <span>ราคาปุ่มเลือกเร็ว (คั่นด้วยจุลภาค)</span>
            <input value={presets} onChange={(e) => setPresets(e.target.value)} />
          </label>
          <div className="adm-row">
            <label>
              <span>ยอดต่ำสุดที่กรอกเอง</span>
              <input type="number" value={form.customMin} onChange={(e) => set("customMin", Number(e.target.value))} />
            </label>
            <label>
              <span>ยอดสูงสุดที่กรอกเอง</span>
              <input type="number" value={form.customMax} onChange={(e) => set("customMax", Number(e.target.value))} />
            </label>
          </div>
          <div className="adm-row">
            <label>
              <span>ราคาตุ๊กตา Exclusive ต่อตัว (฿)</span>
              <input type="number" value={form.decorPrice} onChange={(e) => set("decorPrice", Number(e.target.value))} />
            </label>
            <label>
              <span>ราคาข้อความขึ้นจอ (฿)</span>
              <input type="number" value={form.messagePrice} onChange={(e) => set("messagePrice", Number(e.target.value))} />
            </label>
          </div>
          <label>
            <span>ข้อความฉลองเมื่อต้นคริสต์มาสแขวนครบ 999 คำอวยพร (ขึ้นให้ทุกคนในห้องเห็น ลงชื่อ ADMIN)</span>
            <textarea rows={3} maxLength={400} value={form.celebrateMessage ?? ""} onChange={(e) => set("celebrateMessage", e.target.value)} />
          </label>
          {(() => {
            const c = form.contest ?? CONTEST_DEFAULT;
            const setC = (patch: Partial<typeof c>) => set("contest", { ...c, ...patch });
            return (
              <fieldset className="adm-fieldset">
                <legend>ประกวดตุ๊กตาหิมะ (หมู่บ้านปั้นหิมะ)</legend>
                <p className="adm-muted">
                  ตัดสินจากยอดถูกใจ อันดับ 1–3 ทั้งประเทศได้รางวัล · หลังปิดโหวตจะกดถูกใจเพิ่มไม่ได้ อันดับจึงนิ่งรอประกาศ ·
                  ถึงวันประกาศ หน้า Event กับหน้าอันดับจะขึ้นผู้ชนะพร้อมข้อความขอบคุณ · ติดต่อผู้ชนะทาง IG ในการ์ดหมู่บ้านปั้นหิมะ
                </p>
                <label className="adm-check">
                  <input type="checkbox" checked={c.on} onChange={(e) => setC({ on: e.target.checked })} /> เปิดการประกวด
                </label>
                <label>
                  <span>ปิดโหวต (เวลาไทย)</span>
                  <input type="datetime-local" className="adm-dt" value={toBkkInput(c.endsAt)} onChange={(e) => { const v = fromBkkInput(e.target.value); if (v) setC({ endsAt: v }); }} />
                </label>
                <label>
                  <span>ประกาศผล (เวลาไทย)</span>
                  <input type="datetime-local" className="adm-dt" value={toBkkInput(c.announceAt)} onChange={(e) => { const v = fromBkkInput(e.target.value); if (v) setC({ announceAt: v }); }} />
                </label>
                <div className="adm-row3">
                  {(["อันดับ 1", "อันดับ 2", "อันดับ 3"] as const).map((l, i) => (
                    <label key={l}>
                      <span>{l} (฿)</span>
                      <input
                        type="number"
                        min={0}
                        value={c.prizes[i]}
                        onChange={(e) => {
                          const p = [...c.prizes] as [number, number, number];
                          p[i] = Math.max(0, Math.round(Number(e.target.value) || 0));
                          setC({ prizes: p });
                        }}
                      />
                    </label>
                  ))}
                </div>
                <p className="adm-muted">รวม ฿{(c.prizes[0] + c.prizes[1] + c.prizes[2]).toLocaleString("th-TH")}</p>
                <label>
                  <span>ข้อความขอบคุณตอนประกาศผล</span>
                  <textarea rows={3} maxLength={500} value={c.thanks} onChange={(e) => setC({ thanks: e.target.value })} />
                </label>
              </fieldset>
            );
          })()}
          <button className="adm-btn primary" disabled={saving}>
            {saving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}
          </button>
        </form>
      </section>
    </>
  );
}
