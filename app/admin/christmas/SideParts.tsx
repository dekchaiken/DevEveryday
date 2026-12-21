"use client";

// ส่วนประกอบของเมนูข้างหลังบ้าน: ไอคอนเส้นของแต่ละเมนู และกล่องบอกว่าข้อมูลเก็บอยู่ที่ไหน
import { useCallback, useEffect, useState } from "react";

export type NavIconName = "live" | "overview" | "orders" | "crown" | "card" | "bauble" | "play" | "log" | "shield" | "gear" | "logout";

export function NavIcon({ name }: { name: NavIconName }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const body = (() => {
    switch (name) {
      case "live":
        return (
          <>
            <path {...p} d="M3 12h3.5l2.5-6 4 12 2.5-6H21" />
          </>
        );
      case "overview":
        return (
          <>
            <rect {...p} x="3.5" y="3.5" width="7" height="7" rx="1.6" />
            <rect {...p} x="13.5" y="3.5" width="7" height="4.5" rx="1.6" />
            <rect {...p} x="13.5" y="11" width="7" height="9.5" rx="1.6" />
            <rect {...p} x="3.5" y="13.5" width="7" height="7" rx="1.6" />
          </>
        );
      case "orders":
        return (
          <>
            <path {...p} d="M6 3.5h12a1 1 0 0 1 1 1V20l-2.5-1.5L14 20l-2-1.5L10 20l-2.5-1.5L5 20V4.5a1 1 0 0 1 1-1z" />
            <path {...p} d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
          </>
        );
      case "crown":
        return <path {...p} d="M4 8l4 4 4-6 4 6 4-4-1.5 10h-13zM5.5 20.5h13" />;
      case "card":
        return (
          <>
            <rect {...p} x="3.5" y="5.5" width="17" height="13" rx="2" />
            <path {...p} d="M3.5 7.5l8.5 6 8.5-6" />
          </>
        );
      case "bauble":
        return (
          <>
            <circle {...p} cx="12" cy="14" r="6.5" />
            <path {...p} d="M10 7.8V5.5h4v2.3M12 5.5V3.5M8 14c1.5 1.2 6.5 1.2 8 0" />
          </>
        );
      case "play":
        return (
          <>
            <path {...p} d="M12 3.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.9l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" />
          </>
        );
      case "log":
        return (
          <>
            <path {...p} d="M5 4.5h14M5 9.5h14M5 14.5h9M5 19.5h6" />
          </>
        );
      case "shield":
        return (
          <>
            <path {...p} d="M12 3.5l7.5 3v5.5c0 4.5-3.2 7.6-7.5 9-4.3-1.4-7.5-4.5-7.5-9V6.5z" />
            <path {...p} d="M9 12l2 2 4-4" />
          </>
        );
      case "gear":
        return (
          <>
            <circle {...p} cx="12" cy="12" r="3" />
            <path {...p} d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4L6 18M18 18l-1.6-1.6M7.6 7.6L6 6" />
          </>
        );
      case "logout":
        return (
          <>
            <path {...p} d="M14 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4" />
            <path {...p} d="M10 8l-4 4 4 4M6 12h9" />
          </>
        );
    }
  })();
  return (
    <svg className="adm-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      {body}
    </svg>
  );
}

type Store = { kind: "upstash" | "vps" | "supabase" | "memory"; label: string; host: string; ok: boolean; ms: number; error?: string; region: string | null; checkedAt: number };

const KIND_SHORT: Record<Store["kind"], string> = { upstash: "Upstash", vps: "VPS ของทีม", supabase: "Supabase", memory: "ชั่วคราว" };

// กล่องสถานะฐานข้อมูล: บอกว่าข้อมูลของเว็บวิ่งไปเก็บที่ไหน (ชนิด + โฮสต์) ตอบเร็วแค่ไหน และติดต่อได้ไหม
export function StoreStatus() {
  const [s, setS] = useState<Store | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/christmas/storage", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setS((await res.json()) as Store);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), 30000);
    return () => window.clearInterval(id);
  }, [load]);

  const tone = failed || (s && !s.ok) ? "bad" : s?.kind === "memory" ? "warn" : s ? (s.ms > 800 ? "warn" : "ok") : "wait";
  const title = s ? `${s.label}${s.host ? ` · ${s.host}` : ""}${s.region ? ` · เซิร์ฟเวอร์เว็บโซน ${s.region}` : ""}` : "กำลังตรวจ…";
  return (
    <button type="button" className={`adm-store is-${tone}`} onClick={() => void load()} title={`${title} · กดเพื่อตรวจใหม่`}>
      <span className="adm-store-k">
        <i aria-hidden />
        ข้อมูลเก็บที่
      </span>
      <b>{s ? KIND_SHORT[s.kind] : "…"}</b>
      <span className="adm-store-host">{s ? s.host || "ไม่มีฐานข้อมูลถาวร" : failed ? "ตรวจไม่ได้" : "กำลังตรวจ…"}</span>
      <span className="adm-store-ms">
        {failed ? "ติดต่อไม่ได้" : !s ? "" : !s.ok ? `ติดต่อไม่ได้ · ${s.error ?? ""}` : s.kind === "memory" ? "ข้อมูลหายเมื่อรีสตาร์ท" : `ตอบใน ${s.ms} ms`}
      </span>
    </button>
  );
}
