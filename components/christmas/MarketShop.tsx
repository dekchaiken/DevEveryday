"use client";

// ร้านแลกของที่ตลาดคริสต์มาส: ใช้เหรียญเทศกาลที่ได้จากเกมในลาน แลกสิทธิ์แขวนลูกบอลเพิ่ม
//
// ราคาและเพดานตั้งไว้ที่เซิร์ฟเวอร์ (lib/christmas/shop.ts) หน้านี้แค่แสดงกับยิงคำขอ
// เพดานวันละ 5 สิทธิ์ต่อห้องเป็นตัวกันต้นเฟ้อ จึงต้องบอกผู้เล่นให้ชัดว่าเหลืออีกเท่าไร
import { useCallback, useEffect, useState } from "react";
import { Icon } from "./Icon";
import { OrnamentPreview } from "./OrnamentPreview";
import { SHAPE_LABEL } from "@/lib/christmas/ornamentStyle";
import type { OrnamentShape } from "@/lib/christmas/types";
import { getClientId } from "./clientId";
import { onCoins, refreshCoins } from "./coins";
import "./market.css";
import { readJson } from "@/lib/christmas/apiJson";

export type ShopState = { coins: number; bought: number; todayLeft: number; left: number; limit: number; owned?: string[] };
type Pack = { slots: number; price: number; off: number };
type ShapeItem = { id: OrnamentShape; price: number };

export function CoinChip({ coins, onOpen }: { coins: number; onOpen: () => void }) {
  return (
    <button type="button" className="xmk-chip" onClick={onOpen} aria-label={`เหรียญเทศกาล ${coins} เหรียญ · เปิดร้านแลกของ`}>
      <span className="xmk-coin" aria-hidden />
      <b>{coins.toLocaleString("th-TH")}</b>
      <small>เหรียญ</small>
    </button>
  );
}

export function MarketShop({ roomId, onClose, onBought }: { roomId: string; onClose: () => void; onBought: () => void }) {
  const [s, setS] = useState<ShopState | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [shapes, setShapes] = useState<ShapeItem[]>([]);
  const [busy, setBusy] = useState(0);
  const [note, setNote] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch(`/api/christmas/shop?room=${roomId}&clientId=${encodeURIComponent(getClientId())}`, { cache: "no-store" });
      // ของเดิมไม่ได้ดูสถานะตอบกลับ ถ้าเซิร์ฟเวอร์ตอบ 500 (ตัวหน้าไม่ใช่ JSON)
      // จะไปตกที่ catch แล้วหน้าร้านว่างเปล่าโดยไม่มีปุ่มให้ลองใหม่
      if (!res.ok) throw new Error(String(res.status));
      const d = (await res.json()) as ShopState & { packs?: Pack[]; shapes?: ShapeItem[] };
      setS(d);
      if (d.packs) setPacks(d.packs);
      if (d.shapes) setShapes(d.shapes);
      setNote((n) => (n?.kind === "err" ? null : n)); // โหลดใหม่สำเร็จแล้ว เก็บข้อความแจ้งพลาดเดิมออก
    } catch {
      setFailed(true);
      setNote({ kind: "err", text: "โหลดข้อมูลร้านไม่ได้ ลองใหม่อีกครั้ง" });
    }
  }, [roomId]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const off = onCoins((c) => setS((p) => (p ? { ...p, coins: c } : p)));
    return () => {
      off();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function buy(slots: number) {
    setBusy(slots);
    setNote(null);
    try {
      const res = await fetch("/api/christmas/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, clientId: getClientId(), slots }),
      });
      const d = await readJson<ShopState & { ok?: boolean; got?: number; error?: string }>(res);
      if (d.coins !== undefined) setS({ coins: d.coins, bought: d.bought, todayLeft: d.todayLeft, left: d.left, limit: d.limit });
      if (!res.ok || !d.ok) {
        setNote({ kind: "err", text: d.error ?? "แลกไม่สำเร็จ" });
        return;
      }
      setNote({ kind: "ok", text: `ได้สิทธิ์แขวนเพิ่ม ${d.got} ลูกแล้ว ไปแขวนได้เลย` });
      void refreshCoins();
      onBought();
    } catch {
      setNote({ kind: "err", text: "เครือข่ายมีปัญหา ลองใหม่อีกครั้ง" });
    } finally {
      setBusy(0);
    }
  }

  async function buyShape(id: OrnamentShape, price: number) {
    setBusy(-1);
    setNote(null);
    try {
      const res = await fetch("/api/christmas/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, clientId: getClientId(), shape: id }),
      });
      const d = await readJson<ShopState & { ok?: boolean; error?: string }>(res);
      if (d.coins !== undefined) setS({ coins: d.coins, bought: d.bought, todayLeft: d.todayLeft, left: d.left, limit: d.limit, owned: d.owned });
      if (!res.ok || !d.ok) {
        setNote({ kind: "err", text: d.error ?? "แลกไม่สำเร็จ" });
        return;
      }
      setNote({ kind: "ok", text: `ปลดล็อก${SHAPE_LABEL[id]}แล้ว เลือกใช้ได้ทุกห้องเลย` });
      void refreshCoins();
      onBought();
    } catch {
      setNote({ kind: "err", text: "เครือข่ายมีปัญหา ลองใหม่อีกครั้ง" });
    } finally {
      setBusy(0);
    }
  }

  const coins = s?.coins ?? 0;
  const owned = s?.owned ?? [];
  const capped = !!s && s.todayLeft <= 0;
  return (
    <div className="xmas-modal-back" role="presentation" onClick={onClose}>
      <div className="xmk" role="dialog" aria-modal="true" aria-labelledby="xmk-title" onClick={(e) => e.stopPropagation()}>
        <button className="xsup-x" onClick={onClose} aria-label="ปิด">
          <Icon name="close" size={18} />
        </button>
        <header className="xmk-head">
          <span className="xmas-mission-kicker">ตลาดคริสต์มาส</span>
          <h2 id="xmk-title">แลกสิทธิ์แขวนลูกบอล</h2>
          <p>เล่นเกมในลานแล้วได้เหรียญเทศกาล เอามาแลกสิทธิ์แขวนคำอวยพรเพิ่มจากโควตาฟรีได้</p>
        </header>

        <div className="xmk-wallet">
          <span className="xmk-coin is-big" aria-hidden />
          {s ? <b>{coins.toLocaleString("th-TH")}</b> : <span className="xmk-sk xmk-sk-coins" aria-hidden />}
          <small>{s ? "เหรียญที่มี" : "กำลังเปิดร้าน"}</small>
          {s && (
            <em>
              แขวนได้อีก {s.left} จาก {s.limit} ลูก{s.bought > 0 ? ` (แลกมาแล้ว ${s.bought})` : ""}
            </em>
          )}
          {failed && <em className="xmk-wallet-err">ยังอ่านยอดเหรียญไม่ได้</em>}
        </div>

        <div className="xmk-packs" aria-busy={!s && !failed}>
          {!packs.length && failed && <p className="xmk-empty">ยังต่อกับร้านไม่ได้ กดลองใหม่ด้านล่าง</p>}
          {!packs.length &&
            !failed &&
            [0, 1, 2].map((i) => (
              <div key={i} className="xmk-pack is-sk" aria-hidden>
                <span className="xmk-sk xmk-sk-title" />
                <span className="xmk-sk xmk-sk-price" />
                <span className="xmk-sk xmk-sk-note" />
              </div>
            ))}
          {packs.map((p) => {
            const can = coins >= p.price && !capped && p.slots <= (s?.todayLeft ?? 0);
            return (
              <button key={p.slots} type="button" className={`xmk-pack ${p.off ? "is-deal" : ""}`} disabled={!can || busy > 0} onClick={() => buy(p.slots)}>
                {p.off > 0 && <em className="xmk-off">ลด {p.off}%</em>}
                <b>{p.slots} สิทธิ์</b>
                <span className="xmk-price">
                  <i className="xmk-coin" aria-hidden />
                  {p.price.toLocaleString("th-TH")}
                </span>
                {p.off > 0 && <s>{(p.slots * 120).toLocaleString("th-TH")}</s>}
                <small>{busy === p.slots ? "กำลังแลก…" : coins >= p.price ? "แลกเลย" : `ขาดอีก ${(p.price - coins).toLocaleString("th-TH")}`}</small>
              </button>
            );
          })}
        </div>

        {note && (
          <p className={`xmas-msg ${note.kind}`}>
            {note.text}
            {failed && (
              <button type="button" className="xmk-retry" onClick={() => void load()}>
                ลองใหม่
              </button>
            )}
          </p>
        )}
        <p className="xmk-cap">{!s ? "จำกัดวันละ 5 สิทธิ์ต่อห้อง เพื่อให้ต้นเป็นของทุกคน" : capped ? "วันนี้แลกครบ 5 สิทธิ์แล้ว พรุ่งนี้มาใหม่ได้" : `วันนี้แลกได้อีก ${s.todayLeft} สิทธิ์ (จำกัดวันละ 5 เพื่อให้ต้นเป็นของทุกคน)`}</p>

        {!shapes.length && !failed && (
          <div className="xmk-shapes" aria-hidden>
            <span className="xmk-sk xmk-sk-kicker" />
            <span className="xmk-sk xmk-sk-line" />
            <div className="xmk-shape-row">
              {[0, 1, 2].map((i) => (
                <div key={i} className="xmk-shape is-sk">
                  <span className="xmk-sk xmk-sk-orb" />
                  <span className="xmk-sk xmk-sk-title" />
                </div>
              ))}
            </div>
          </div>
        )}
        {shapes.length > 0 && (
          <div className="xmk-shapes">
            <span className="xmas-mission-kicker">ลูกบอลพิเศษ · แลกที่นี่เท่านั้น</span>
            <p>ปลดล็อกครั้งเดียวใช้ได้ทุกห้องตลอดงาน และทุกคนที่มาดูต้นจะเห็นรูปทรงนี้ด้วย</p>
            <div className="xmk-shape-row">
              {shapes.map((sh) => {
                const has = owned.includes(sh.id);
                return (
                  <button
                    key={sh.id}
                    type="button"
                    className={`xmk-shape ${has ? "is-own" : ""}`}
                    disabled={has || coins < sh.price || busy !== 0}
                    onClick={() => buyShape(sh.id, sh.price)}
                  >
                    <OrnamentPreview color="gold" shape={sh.id} finish="gloss" mini />
                    <b>{SHAPE_LABEL[sh.id]}</b>
                    {has ? (
                      <small className="is-own">ปลดล็อกแล้ว</small>
                    ) : (
                      <span className="xmk-price is-sm">
                        <i className="xmk-coin" aria-hidden />
                        {sh.price}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="xmk-earn">
          <span className="xmas-mission-kicker">หาเหรียญได้จาก</span>
          <ul>
            <li>
              <b>ปาก้อนหิมะ</b> 1 แต้ม = 1 เหรียญ
            </li>
            <li>
              <b>ลานสเก็ต</b> 1 ดาว = 3 เหรียญ
            </li>
            <li>
              <b>ม้าหมุน</b> คว้าห่วง 1 ห่วง = 3 เหรียญ (กดเป๊ะติดกันได้ถึง 9)
            </li>
            <li>
              <b>ล่าของขวัญ</b> 1 กล่อง = 10 เหรียญ
            </li>
          </ul>
          <small>1 สิทธิ์ = 120 เหรียญ ราวห้านาทีของการเล่น</small>
        </div>
      </div>
    </div>
  );
}
