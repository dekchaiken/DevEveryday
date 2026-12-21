"use client";

// หน้าต่างแชทรอบกองไฟของจังหวัด: เปิดเมื่อแตะกองไฟในฉาก
// ไม่มีการเลื่อนจอ: แสดงข้อความล่าสุดเท่าที่พอดีกล่อง (ข้อความใหม่อยู่ล่าง) ดูข้อความเก่ากว่าด้วยปุ่มเปลี่ยนหน้า
// ระหว่างเปิดหน้าต่างจะดึงข้อความใหม่ทุก 4 วินาที (หยุดเมื่อปิดหรือสลับแท็บ)
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { Pager, swipeHandlers } from "./Pager";
import { usePaged } from "./usePaged";
import { getClientId } from "./clientId";
import "./campfire.css";
import { readJson } from "@/lib/christmas/apiJson";

type Msg = { id: string; name: string; text: string; at: number; mine: boolean };
const MAX = 140;
const NAME_KEY = "xmas-campfire-name";

function ago(at: number) {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 45) return "เมื่อกี้";
  if (s < 3600) return `${Math.round(s / 60)} นาที`;
  if (s < 86400) return `${Math.round(s / 3600)} ชม.`;
  return `${Math.round(s / 86400)} วัน`;
}

export function CampfireChat({ roomId, roomName, defaultName, onClose }: { roomId: string; roomName: string; defaultName: string; onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [name, setName] = useState(defaultName);
  const [editName, setEditName] = useState(false);
  const [err, setErr] = useState("");
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const n = localStorage.getItem(NAME_KEY);
      if (n) setName(n);
    } catch {
      /* ไม่มีที่เก็บ */
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/christmas/campfire?room=${roomId}&clientId=${encodeURIComponent(getClientId())}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { messages: Msg[] };
      setMsgs(d.messages);
    } catch {
      /* เน็ตหลุด ลองใหม่รอบหน้า */
    } finally {
      setLoaded(true);
    }
  }, [roomId]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 4000);
    return () => window.clearInterval(id);
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // ข้อความยาวสุด 2 บรรทัดต่อฟอง ความสูงจึงคงที่ แบ่งหน้าได้แม่น (หน้าแรก = ล่าสุด)
  const paged = usePaged(msgs, { minW: 200, rowH: 72, gap: 6, fixedCols: 1 });
  const shown = [...paged.slice].reverse();

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    setErr("");
    try {
      const r = await fetch("/api/christmas/campfire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: roomId, clientId: getClientId(), name: name.trim(), text: t }),
      });
      const d = await readJson<{ messages?: Msg[]; error?: string }>(r);
      if (!r.ok) {
        setErr(d.error ?? "ส่งไม่สำเร็จ ลองใหม่อีกครั้ง");
        return;
      }
      setText("");
      if (d.messages) setMsgs(d.messages);
      paged.goTo(0);
      inputRef.current?.focus();
    } catch {
      setErr("ส่งไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
    } finally {
      setSending(false);
    }
  };

  const saveName = (n: string) => {
    const v = n.replace(/\s+/g, " ").trim().slice(0, 20);
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v);
    } catch {
      /* ไม่มีที่เก็บ */
    }
  };

  return (
    <div className="xcf-back" onClick={onClose}>
      <section className="xcf" role="dialog" aria-modal="true" aria-label={`ห้องแชทกองไฟ ${roomName}`} onClick={(e) => e.stopPropagation()}>
        <header className="xcf-head">
          <span className="xcf-flame" aria-hidden>
            <Icon name="fire" size={30} />
          </span>
          <div className="xcf-title">
            <h2>กองไฟ{roomName}</h2>
            <p>นั่งผิงไฟ คุยกับคนในจังหวัดเดียวกัน</p>
          </div>
          <button type="button" className="xcf-x" onClick={onClose} aria-label="ปิด">
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="xcf-list" ref={paged.ref} {...swipeHandlers(paged.next, paged.prev)}>
          {!loaded ? (
            <p className="xcf-empty">กำลังจุดไฟ…</p>
          ) : msgs.length === 0 ? (
            <div className="xcf-empty">
              <Icon name="chat" size={28} />
              <p>ยังไม่มีใครคุยเลย ทักทายเป็นคนแรกสิ</p>
            </div>
          ) : (
            shown.map((m) => (
              <div key={m.id} className={`xcf-msg${m.mine ? " mine" : ""}`}>
                <div className="xcf-meta">
                  <b>{m.mine ? "คุณ" : m.name}</b>
                  <span>{ago(m.at)}</span>
                </div>
                <p title={m.text}>{m.text}</p>
              </div>
            ))
          )}
        </div>
        {paged.pages > 1 && (
          <div className="xcf-pager">
            <span>{paged.page === 0 ? "ข้อความล่าสุด" : "ข้อความก่อนหน้า"}</span>
            {/* หน้าแรกคือข้อความล่าสุด ปุ่มซ้าย = ย้อนไปข้อความเก่ากว่า */}
            <Pager page={paged.pages - 1 - paged.page} pages={paged.pages} prev={paged.next} next={paged.prev} label="ข้อความ" />
          </div>
        )}

        <div className="xcf-who">
          {editName ? (
            <input
              autoFocus
              className="xcf-name"
              defaultValue={name}
              maxLength={20}
              placeholder="ชื่อที่ใช้คุย"
              aria-label="ชื่อที่ใช้คุย"
              onBlur={(e) => {
                saveName(e.currentTarget.value);
                setEditName(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          ) : (
            <button type="button" className="xcf-namebtn" onClick={() => setEditName(true)}>
              คุยในชื่อ <b>{name || "ผู้มาเยือน"}</b>
              <Icon name="pencil" size={14} />
            </button>
          )}
        </div>
        <form
          className="xcf-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value.slice(0, MAX))} maxLength={MAX} placeholder="พิมพ์ข้อความ…" aria-label="ข้อความ" enterKeyHint="send" />
          <span className="xcf-count" aria-hidden>
            {MAX - text.length}
          </span>
          <button type="submit" disabled={!text.trim() || sending} aria-label="ส่ง">
            <Icon name="send" size={18} />
          </button>
        </form>
        {err && (
          <p className="xcf-err" role="alert">
            {err}
          </p>
        )}
        <p className="xcf-note">ข้อความเก็บไว้ 60 ข้อความล่าสุด สุภาพกันนะ คำไม่เหมาะสมจะส่งไม่ได้</p>
      </section>
    </div>
  );
}
