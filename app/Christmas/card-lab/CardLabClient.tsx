"use client";

import { useEffect, useRef, useState } from "react";
import { CardView } from "@/components/christmas/CardView";
import { renderCardCanvas } from "@/components/christmas/cardCanvas";
import { CARD_THEMES, type CardRecord, type CardSpec, type CardTheme } from "@/lib/christmas/cardSpec";
import { drawShareCard, type ShareSubject } from "@/components/christmas/ShareCard";
import { DEFAULT_SNOW } from "@/lib/christmas/snowman";
import type { Decor } from "@/lib/christmas/decor";
import type { Ornament } from "@/lib/christmas/types";

// การ์ดตัวอย่างที่ใช้ของตกแต่ง ข้อความหลายกล่อง เอฟเฟกต์ และพื้นหลังกล่องครบทุกแบบ
function sample(theme: CardTheme): CardSpec {
  return {
    theme,
    envelope: "red",
    name: "สมหญิง",
    props: [
      { kind: "tree", x: 0.16, y: 0.16, r: -8, s: 1 },
      { kind: "bauble", x: 0.84, y: 0.2, r: 12, s: 0.9 },
      { kind: "holly", x: 0.2, y: 0.84, r: 0, s: 1.1 },
      { kind: "snowman", x: 0.82, y: 0.82, r: 6, s: 1 },
    ],
    envProps: [],
    texts: [
      { id: "a", text: "สุขสันต์\nวันคริสต์มาส", x: 0.5, y: 0.3, r: -3, s: 1, font: "chonburi", color: "#b91c3c", bold: true, italic: false, effect: "outline", bg: "pill", bgColor: "#fffaf0" },
      { id: "b", text: "ขอให้ปีนี้มีแต่เรื่องดี ๆ นะ", x: 0.5, y: 0.56, r: 0, s: 0.8, font: "itim", color: "#1f2b22", bold: false, italic: false, effect: "shadow", bg: "note", bgColor: "#fff7d6" },
      { id: "c", text: "รักเสมอ", x: 0.5, y: 0.72, r: 2, s: 0.75, font: "charm", color: "#b9862a", bold: true, italic: true, effect: "gold" },
    ],
  };
}

const STATS = { region: "ภาคกลาง", hung: 412, capacity: 999, order: 412, days: 25, roomUrl: "https://example.com/Christmas?room=bangkok" };

// รูปแชร์ทั้งสามแบบ วาดด้วย drawShareCard ตัวจริง
function ShareRow({ theme }: { theme: CardTheme }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    const card: CardRecord = { ...sample(theme), id: "c1", room: "bangkok", createdAt: Date.now(), likes: 12 };
    const ornament: Ornament = { id: "o1", name: "สมหญิง", wish: "ขอให้ปีนี้สุขภาพแข็งแรงกันทุกคนนะ", color: "gold", shape: "ball", finish: "gloss", createdAt: Date.now() } as Ornament;
    const decor: Decor = { ...DEFAULT_SNOW, id: "d1", room: "bangkok", slot: 4, name: "ต้นข้าว", createdAt: Date.now(), likes: 7 } as unknown as Decor;
    const subjects: ShareSubject[] = [
      { kind: "ornament", ornament },
      { kind: "card", card },
      { kind: "snowman", decor },
    ];
    (async () => {
      const made: HTMLCanvasElement[] = [];
      for (const s of subjects) made.push(await drawShareCard(s, "กรุงเทพฯ", STATS, "forest", "story"));
      if (!alive || !box.current) return;
      made.forEach((c) => {
        c.style.width = "240px";
        c.style.height = "auto";
        c.style.borderRadius = "10px";
      });
      box.current.replaceChildren(...made);
    })();
    return () => {
      alive = false;
    };
  }, [theme]);
  return <div ref={box} style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 24 }} />;
}

export default function CardLabClient() {
  const [theme, setTheme] = useState<CardTheme>("kraft");
  const box = useRef<HTMLDivElement>(null);
  const spec = sample(theme);

  useEffect(() => {
    let alive = true;
    renderCardCanvas(sample(theme), 640).then((c) => {
      if (!alive || !box.current) return;
      box.current.replaceChildren(c);
      c.style.width = "100%";
      c.style.height = "auto";
      c.style.borderRadius = "16px";
    });
    return () => {
      alive = false;
    };
  }, [theme]);

  return (
    <main style={{ minHeight: "100dvh", background: "#14241d", color: "#f7f2e6", padding: 20, fontFamily: "var(--font-thai), sans-serif" }}>
      <h1 style={{ fontSize: 18, marginTop: 0 }}>เทียบการ์ดจริง (ซ้าย) กับการ์ดที่วาดลง canvas (ขวา)</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
        {CARD_THEMES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTheme(t)}
            style={{
              padding: "5px 10px",
              borderRadius: 999,
              border: "1px solid rgba(232,209,154,0.5)",
              background: t === theme ? "#e8d19a" : "transparent",
              color: t === theme ? "#2a1d10" : "#f7f2e6",
              cursor: "pointer",
              font: "inherit",
              fontSize: 12,
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20, maxWidth: 820 }}>
        <div style={{ width: "100%" }}>
          <CardView spec={spec} tilt={false} />
        </div>
        <div ref={box} style={{ width: "100%" }} />
      </div>
      <h2 style={{ fontSize: 16, marginTop: 28 }}>รูปแชร์: ลูกบอล · การ์ด · ตุ๊กตาหิมะ</h2>
      <ShareRow theme={theme} />
    </main>
  );
}
