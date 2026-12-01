"use client";

import { useId } from "react";
import type { OrnamentColor, OrnamentFinish, OrnamentShape } from "@/lib/christmas/types";
import { ornamentHex, shadeHex, SHAPE_LABEL } from "@/lib/christmas/ornamentStyle";

// ตัวอย่างลูกบอลแบบ SVG: ไล่เฉดจากสีจริง มีแสงสะท้อนตามผิว (เงา ด้าน กากเพชร)
// mini = ไอคอนเล็กในปุ่มเลือกรูปทรงและในแผงดูลูกบอล (ไม่มีเชือกและเงาพื้น)
export function OrnamentPreview({
  color,
  hex,
  shape,
  finish = "gloss",
  mini = false,
}: {
  color: OrnamentColor;
  hex?: string;
  shape: OrnamentShape;
  finish?: OrnamentFinish;
  mini?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const base = ornamentHex({ color, hex });
  const light = shadeHex(base, finish === "matte" ? 0.25 : 0.55);
  const dark = shadeHex(base, finish === "matte" ? -0.35 : -0.55);
  const fill = `url(#o${uid})`;
  const gloss = finish !== "matte";
  const hl = gloss ? "rgba(255,255,255,0.6)" : "rgba(255,255,255,0.16)";
  return (
    <svg viewBox={mini ? "20 30 160 160" : "0 0 200 200"} className={mini ? "xmas-orn-mini" : "xmas-ornament-art"} role="img" aria-label={`ตัวอย่าง${SHAPE_LABEL[shape]}`}>
      <defs>
        <radialGradient id={`o${uid}`} cx="35%" cy="30%" r="78%">
          <stop offset="0" stopColor={light} />
          <stop offset="0.55" stopColor={base} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
        <linearGradient id={`g${uid}`} x1="0" x2="1">
          <stop offset="0" stopColor="#8a6a2a" />
          <stop offset="0.5" stopColor="#f3d68a" />
          <stop offset="1" stopColor="#8a6a2a" />
        </linearGradient>
        {finish === "glitter" && (
          <pattern id={`s${uid}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">
            <circle cx="2" cy="2" r="1.1" fill="rgba(255,255,255,0.85)" />
            <circle cx="6.5" cy="5.5" r="0.8" fill="rgba(255,255,255,0.55)" />
            <circle cx="4" cy="7.5" r="0.6" fill="rgba(0,0,0,0.25)" />
          </pattern>
        )}
        <clipPath id={`c${uid}`}>
          <Body shape={shape} fill="#000" />
        </clipPath>
      </defs>
      {!mini && <path d="M100 0 L100 36" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeDasharray="3 3" />}
      {!mini && <ellipse cx="100" cy="188" rx="50" ry="6" fill="rgba(0,0,0,0.28)" />}
      {shape !== "gift" && shape !== "cane" && <rect x="90" y="40" width="20" height="12" rx="3" fill={`url(#g${uid})`} />}
      <Body shape={shape} fill={fill} />
      {finish === "glitter" && <rect x="0" y="0" width="200" height="200" fill={`url(#s${uid})`} clipPath={`url(#c${uid})`} />}
      {shape === "gift" && (
        <>
          <rect x="93" y="66" width="14" height="104" fill="#f5e6b8" />
          <rect x="46" y="80" width="108" height="6" fill="#f5e6b8" opacity="0.9" />
          <path d="M100 66 C 80 44, 64 58, 98 66 M100 66 C 120 44, 136 58, 102 66" stroke="#f5e6b8" strokeWidth="6" fill="none" strokeLinecap="round" />
        </>
      )}
      {shape === "cane" && (
        <path d="M86 176 L86 86 A 22 22 0 0 1 130 86 L130 96" stroke="rgba(255,255,255,0.9)" strokeWidth="18" fill="none" strokeDasharray="9 12" clipPath={`url(#c${uid})`} />
      )}
      {shape === "bell" && <circle cx="100" cy="158" r="10" fill={dark} />}
      <Highlight shape={shape} color={hl} />
    </svg>
  );
}

function Body({ shape, fill }: { shape: OrnamentShape; fill: string }) {
  switch (shape) {
    case "ball":
      return <circle cx="100" cy="110" r="58" fill={fill} />;
    case "star":
      return <path d="M100 50 L115 92 L160 96 L125 123 L136 166 L100 141 L64 166 L75 123 L40 96 L85 92 Z" fill={fill} strokeLinejoin="round" />;
    case "bell":
      return <path d="M100 48 Q140 48 146 112 Q152 140 166 150 L34 150 Q48 140 54 112 Q60 48 100 48 Z" fill={fill} />;
    case "gift":
      return (
        <>
          <rect x="52" y="82" width="96" height="88" rx="6" fill={fill} />
          <rect x="46" y="66" width="108" height="22" rx="5" fill={fill} />
        </>
      );
    case "heart":
      return <path d="M100 172 C 70 146, 36 122, 40 88 C 44 58, 82 50, 100 78 C 118 50, 156 58, 160 88 C 164 122, 130 146, 100 172 Z" fill={fill} />;
    case "snowflake":
      return (
        <g fill={fill}>
          {[0, 60, 120].map((a) => (
            <rect key={a} x="94" y="52" width="12" height="116" rx="6" transform={`rotate(${a} 100 110)`} />
          ))}
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <g key={a} transform={`rotate(${a} 100 110)`}>
              <rect x="96" y="58" width="8" height="26" rx="4" transform="rotate(40 100 78)" />
              <rect x="96" y="58" width="8" height="26" rx="4" transform="rotate(-40 100 78)" />
            </g>
          ))}
          <circle cx="100" cy="110" r="14" />
        </g>
      );
    case "cane":
      return <path d="M86 176 L86 86 A 22 22 0 0 1 130 86 L130 96" stroke={fill} strokeWidth="18" fill="none" strokeLinecap="round" />;
    case "drop":
      return <path d="M100 52 C 132 56, 150 92, 146 120 C 140 150, 118 168, 100 178 C 82 168, 60 150, 54 120 C 50 92, 68 56, 100 52 Z" fill={fill} />;
    case "tree":
      return <path d="M100 48 L126 92 L114 92 L144 134 L126 134 L156 174 L44 174 L74 134 L56 134 L86 92 L74 92 Z" fill={fill} strokeLinejoin="round" />;
    case "crystal":
      return <path d="M100 48 L140 112 L100 180 L60 112 Z M100 48 L118 112 L100 180 L82 112 Z" fill={fill} fillRule="nonzero" />;
    case "lantern":
      return (
        <>
          <path d="M100 52 C 142 62, 156 96, 156 114 C 156 132, 142 166, 100 176 C 58 166, 44 132, 44 114 C 44 96, 58 62, 100 52 Z" fill={fill} />
          <rect x="74" y="46" width="52" height="12" rx="4" fill={fill} />
          <rect x="74" y="170" width="52" height="12" rx="4" fill={fill} />
        </>
      );
    case "comet":
      return (
        <>
          <path d="M100 160 L74 96 L126 96 Z" fill={fill} opacity="0.55" />
          <circle cx="100" cy="84" r="36" fill={fill} />
        </>
      );
    case "wreath":
      return (
        <>
          <circle cx="100" cy="108" r="54" fill="none" stroke={fill} strokeWidth="26" />
          <path d="M100 168 l-22 16 6-22 -18-12 22-2 12-20 12 20 22 2 -18 12 6 22z" fill={fill} />
        </>
      );
  }
}

// แสงสะท้อนตามรูปทรง
function Highlight({ shape, color }: { shape: OrnamentShape; color: string }) {
  switch (shape) {
    case "ball":
      return <ellipse cx="78" cy="88" rx="15" ry="9" fill={color} transform="rotate(-25 78 88)" />;
    case "bell":
      return <ellipse cx="82" cy="100" rx="8" ry="18" fill={color} transform="rotate(12 82 100)" />;
    case "heart":
      return <ellipse cx="70" cy="86" rx="12" ry="7" fill={color} transform="rotate(-30 70 86)" />;
    case "drop":
      return <ellipse cx="82" cy="96" rx="9" ry="16" fill={color} transform="rotate(15 82 96)" />;
    case "crystal":
      return <path d="M100 48 L82 112 L100 120 Z" fill={color} opacity="0.7" />;
    case "star":
      return <path d="M100 56 L108 90 L96 92 Z" fill={color} opacity="0.7" />;
    case "lantern":
      return <ellipse cx="74" cy="100" rx="9" ry="20" fill={color} transform="rotate(10 74 100)" />;
    case "comet":
      return <ellipse cx="86" cy="70" rx="11" ry="7" fill={color} transform="rotate(-25 86 70)" />;
    default:
      return null;
  }
}
