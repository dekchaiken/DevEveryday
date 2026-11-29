"use client";

import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { textsOf, type CardSpec, type FontKey } from "@/lib/christmas/cardSpec";
import { PropArt } from "./CardProps";
import "./cardfonts.css";
import "./wishcards.css";
import "./cardstudio.css";

// ฟอนต์ของกล่องข้อความ: มาตรฐานใช้ฟอนต์ของแอป ฟอนต์อื่นมีสำรองเป็นฟอนต์ไทยเสมอ
export const FONT_CSS: Record<FontKey, string> = {
  plex: "var(--font-thai), 'IBM Plex Sans Thai', system-ui, sans-serif",
  mitr: "'Mitr', 'IBM Plex Sans Thai', sans-serif",
  prompt: "'Prompt', 'IBM Plex Sans Thai', sans-serif",
  kanit: "'Kanit', 'IBM Plex Sans Thai', sans-serif",
  pattaya: "'Pattaya', 'Mitr', sans-serif",
  sriracha: "'Sriracha', 'Mitr', cursive",
  pacifico: "'Pacifico', 'Mitr', cursive",
  xmas: "'Mountains of Christmas', 'Mitr', cursive",
  itim: "'Itim', 'Mitr', sans-serif",
  mali: "'Mali', 'Mitr', cursive",
  charm: "'Charm', 'Mitr', cursive",
  chonburi: "'Chonburi', 'Mitr', serif",
  srisakdi: "'Srisakdi', 'Mitr', serif",
  kodchasan: "'Kodchasan', 'Mitr', sans-serif",
  niramit: "'Niramit', 'IBM Plex Sans Thai', sans-serif",
  dancing: "'Dancing Script', 'Mitr', cursive",
};

export type EditTarget = { kind: "prop"; index: number } | { kind: "text"; id: string };
export type HandleAction = "move" | "resize" | "rotate" | "delete" | "dup";

// ปุ่มจับบนชิ้นที่เลือก: มุมขวาล่าง = ย่อขยาย, จุดบน = หมุน, มุมขวาบน = ลบ, มุมซ้ายบน = ทำสำเนา
// ขนาดปุ่มคงที่แม้ชิ้นถูกขยาย (หารด้วยสเกลของชิ้น)
function Handles({ s, onHandle }: { s: number; onHandle: (a: HandleAction, e: ReactPointerEvent<HTMLElement>) => void }) {
  const st = { "--inv": 1 / s } as CSSProperties;
  const down = (a: HandleAction) => (e: ReactPointerEvent<HTMLElement>) => {
    e.stopPropagation();
    onHandle(a, e);
  };
  return (
    <span className="xcs-handles" style={st} aria-hidden>
      <span className="xcs-h is-rot" onPointerDown={down("rotate")} title="หมุน" />
      <span className="xcs-h is-del" onPointerDown={down("delete")} title="ลบ">
        ×
      </span>
      <span className="xcs-h is-dup" onPointerDown={down("dup")} title="ทำสำเนา">
        +
      </span>
      <span className="xcs-h is-size" onPointerDown={down("resize")} title="ย่อ/ขยาย" />
    </span>
  );
}

// การ์ดหนึ่งใบแบบ 3 มิติ: เอียงตามเมาส์หรือนิ้ว ของตกแต่งและข้อความวางได้อิสระ
export function CardView({
  spec,
  tilt = true, // เปิดการขยับอัตโนมัติของการ์ด
  cardRef,
  selected,
  onPropDown,
  selectedText,
  onTextDown,
  onHandle,
  className,
}: {
  spec: CardSpec;
  tilt?: boolean;
  cardRef?: RefObject<HTMLDivElement | null>;
  selected?: number | null;
  onPropDown?: (index: number, e: ReactPointerEvent<HTMLDivElement>) => void;
  selectedText?: string | null;
  onTextDown?: (id: string, e: ReactPointerEvent<HTMLDivElement>) => void;
  onHandle?: (t: EditTarget, a: HandleAction, e: ReactPointerEvent<HTMLElement>) => void;
  className?: string;
}) {
  const own = useRef<HTMLDivElement>(null);
  const ref = cardRef ?? own;
  const texts = textsOf(spec);
  const cardStyle = spec.bgColor ? ({ "--base": spec.bgColor } as CSSProperties) : undefined;

  return (
    <div className={`xc-card-wrap ${className ?? ""}`}>
      <div ref={ref} className={`xc-card xc-theme-${spec.theme} xc-env-${spec.envelope} ${spec.bgColor ? "has-bg" : ""} ${tilt ? "is-idle" : ""}`} style={cardStyle}>
        <div className="xc-card-face">
          <div className="xc-card-deco" aria-hidden />
          <div className="xc-card-frame" aria-hidden />
          <div className="xc-card-props">
            {spec.props.map((p, i) => (
              <div
                key={i}
                className={`xc-prop ${selected === i ? "is-sel" : ""} ${onPropDown ? "is-drag" : ""}`}
                style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: `translate(-50%, -50%) rotate(${p.r}deg) scale(${p.s})` }}
                onPointerDown={onPropDown ? (e) => onPropDown(i, e) : undefined}
              >
                <PropArt kind={p.kind} />
                {selected === i && onHandle && <Handles s={p.s} onHandle={(a, e) => onHandle({ kind: "prop", index: i }, a, e)} />}
              </div>
            ))}
          </div>
          {texts.map((t) => (
            <div
              key={t.id}
              className={`xc-text ${t.effect !== "none" ? `fx-${t.effect}` : ""} ${t.bg ? `bg-${t.bg}` : ""} ${t.align ? `al-${t.align}` : ""} ${selectedText === t.id ? "is-sel" : ""} ${onTextDown ? "is-drag" : ""} ${t.text ? "" : "is-empty"}`}
              style={
                {
                  left: `${t.x * 100}%`,
                  top: `${t.y * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${t.r}deg) scale(${t.s})`,
                  fontFamily: FONT_CSS[t.font],
                  color: t.color,
                  fontWeight: t.bold ? 700 : 400,
                  fontStyle: t.italic ? "italic" : "normal",
                  textAlign: t.align ?? "center",
                  "--tc": t.color,
                  "--tb": t.bgColor ?? "#fffaf0",
                } as CSSProperties
              }
              onPointerDown={onTextDown ? (e) => onTextDown(t.id, e) : undefined}
            >
              <span className="xc-text-in">
                <span className="xc-text-tx">{t.text || "แตะเพื่อพิมพ์ข้อความ"}</span>
              </span>
              {selectedText === t.id && onHandle && <Handles s={t.s} onHandle={(a, e) => onHandle({ kind: "text", id: t.id }, a, e)} />}
            </div>
          ))}
          {spec.name && <span className="xc-card-sign">— {spec.name}</span>}
        </div>
        <div className="xc-card-shine" aria-hidden />
      </div>
    </div>
  );
}
