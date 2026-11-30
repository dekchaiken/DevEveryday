"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Ornament, OrnamentFinish, OrnamentShape } from "@/lib/christmas/types";
import type { CardRecord } from "@/lib/christmas/cardSpec";
import type { Decor } from "@/lib/christmas/decor";
import { CARD_RATIO, drawCardFace } from "./cardCanvas";
import { requestSnowmanImage } from "./snowmanRender";
import { withDefaults } from "@/lib/christmas/snowman";
import { colorLabel, FINISH_LABEL, ornamentHex, SHAPE_LABEL } from "@/lib/christmas/ornamentStyle";
import { socialLinks } from "@/lib/christmas/social";
import { Icon } from "./Icon";

// การ์ดแชร์คำอวยพร วาดด้วย canvas ทั้งหมด (ไม่ใช้รูปภายนอก) มี 2 ขนาด:
// สตอรี่ 9:16 (1080×1920) สำหรับ Story IG / Facebook และโพสต์ 4:5 (1080×1350) สำหรับฟีด
// เลือกได้ 4 ธีม บนการ์ดมีลูกบอลจริงตามรูปทรงและสีที่แขวน สถานะต้นของห้อง และเครดิตเล็ก ๆ ของเว็บ

export type ShareStats = {
  region: string;
  hung: number; // ลูกบนต้นตอนนี้
  capacity: number; // เต็มต้นกี่ลูก
  order: number | null; // ลูกนี้เป็นลูกที่เท่าไหร่ของต้น
  days: number | null; // อีกกี่วันถึงคริสต์มาส
  roomUrl: string; // ลิงก์เข้าห้องนี้
};

export type ShareFormat = "story" | "post";
export type ShareThemeId = "forest" | "snow" | "midnight" | "candy";

const SIZE: Record<ShareFormat, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  post: { w: 1080, h: 1350 },
};


type Theme = {
  id: ShareThemeId;
  label: string;
  swatch: string; // สีตัวอย่างบนปุ่มเลือกธีม (CSS)
  ink: string; // ตัวอักษรบนพื้นหลัง
  sub: string;
  accent: string;
  string: string; // สีเชือกแขวนและฝาลูกบอล
  panel: { top: string; bottom: string; ink: string; sub: string; accent: string; border: string; inner: string };
  track: string; // ราวของแถบความคืบหน้า
  bg: (x: CanvasRenderingContext2D, w: number, h: number) => void;
};

// ---------- เครื่องมือวาด ----------
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function roundRect(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}

function wrapLines(x: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  // ตัดคำภาษาไทยด้วย Intl.Segmenter ถ้ามี ไม่งั้นตัดทีละตัวอักษร
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment: (t: string) => Iterable<{ segment: string }> } }).Segmenter;
  const parts = Seg ? [...new Seg("th", { granularity: "word" }).segment(text)].map((s) => s.segment) : [...text];
  const lines: string[] = [];
  let cur = "";
  for (const part of parts) {
    const next = cur + part;
    if (x.measureText(next).width > maxWidth && cur.trim()) {
      lines.push(cur.trim());
      cur = part.trimStart();
      // คำเดียวยาวเกินบรรทัด: ตัดทีละตัวอักษร
      while (x.measureText(cur).width > maxWidth) {
        let cut = cur.length - 1;
        while (cut > 1 && x.measureText(cur.slice(0, cut)).width > maxWidth) cut--;
        lines.push(cur.slice(0, cut));
        cur = cur.slice(cut);
      }
    } else {
      cur = next;
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && x.measureText(last + "…").width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = last + "…";
    return kept;
  }
  return lines;
}

// ตัดบรรทัดให้ยาวใกล้เคียงกัน (เหมือน text-wrap: balance) ไม่ให้เหลือคำเดียวโดดในบรรทัดสุดท้าย
function balancedLines(x: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const base = wrapLines(x, text, maxWidth, maxLines);
  if (base.length < 2 || base[base.length - 1].endsWith("…")) return base;
  let lo = maxWidth * 0.5;
  let hi = maxWidth;
  let best = base;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const ls = wrapLines(x, text, mid, maxLines);
    if (ls.length === base.length && !ls[ls.length - 1].endsWith("…")) {
      best = ls;
      hi = mid;
    } else lo = mid;
  }
  return best;
}

// ตัวอักษรห่าง ๆ แบบป้ายหัวเรื่อง (canvas บางเครื่องยังไม่รองรับ letterSpacing)
function spaced(x: CanvasRenderingContext2D, text: string, cx: number, y: number, gap: number) {
  const chars = [...text];
  const widths = chars.map((c) => x.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
  let px = cx - total / 2;
  const align = x.textAlign;
  x.textAlign = "left";
  chars.forEach((c, i) => {
    x.fillText(c, px, y);
    px += widths[i] + gap;
  });
  x.textAlign = align;
}

// ใส่ตัวอักษรให้พอดีความกว้าง ลดขนาดลงถ้ายาวเกิน
function fitFont(x: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxWidth: number, min: number) {
  let s = size;
  x.font = `${weight} ${s}px ${family}`;
  while (s > min && x.measureText(text).width > maxWidth) {
    s -= 2;
    x.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

function snowDots(x: CanvasRenderingContext2D, w: number, h: number, color: string, n: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    x.globalAlpha = 0.2 + r() * 0.55;
    x.fillStyle = color;
    x.beginPath();
    x.arc(r() * w, r() * h, 1.2 + r() * 3.4, 0, Math.PI * 2);
    x.fill();
  }
  x.globalAlpha = 1;
}

function flake(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ex = cx + Math.cos(a) * r;
    const ey = cy + Math.sin(a) * r;
    x.moveTo(cx, cy);
    x.lineTo(ex, ey);
    const bx = cx + Math.cos(a) * r * 0.6;
    const by = cy + Math.sin(a) * r * 0.6;
    x.moveTo(bx, by);
    x.lineTo(bx + Math.cos(a + 0.6) * r * 0.3, by + Math.sin(a + 0.6) * r * 0.3);
    x.moveTo(bx, by);
    x.lineTo(bx + Math.cos(a - 0.6) * r * 0.3, by + Math.sin(a - 0.6) * r * 0.3);
  }
  x.stroke();
}

function pineSilhouette(x: CanvasRenderingContext2D, cx: number, base: number, size: number) {
  for (let t = 0; t < 4; t++) {
    const top = base - size + t * size * 0.2;
    const half = size * (0.18 + t * 0.09);
    x.beginPath();
    x.moveTo(cx, top);
    x.lineTo(cx + half, top + size * 0.34);
    x.lineTo(cx - half, top + size * 0.34);
    x.closePath();
    x.fill();
  }
  x.fillRect(cx - size * 0.04, base - size * 0.12, size * 0.08, size * 0.14);
}

// ---------- ธีม ----------
const THEMES: Theme[] = [
  {
    id: "forest",
    label: "ป่าสนทอง",
    swatch: "linear-gradient(135deg, #12402f, #061b13)",
    ink: "#fbf3dc",
    sub: "rgba(251,243,220,0.72)",
    accent: "#e8c776",
    string: "#d7b267",
    panel: { top: "#fffdf6", bottom: "#f3ead4", ink: "#1d2b22", sub: "#6f6a5a", accent: "#a57a2c", border: "#c9a255", inner: "rgba(201,162,85,0.45)" },
    track: "rgba(251,243,220,0.16)",
    bg: (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#12402f");
      g.addColorStop(0.6, "#0c3022");
      g.addColorStop(1, "#05170f");
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      const glow = x.createRadialGradient(w / 2, h * 0.3, 20, w / 2, h * 0.3, w * 0.75);
      glow.addColorStop(0, "rgba(232,199,118,0.28)");
      glow.addColorStop(1, "rgba(232,199,118,0)");
      x.fillStyle = glow;
      x.fillRect(0, 0, w, h);
      x.fillStyle = "rgba(3,16,10,0.55)";
      pineSilhouette(x, w * 0.1, h + 20, h * 0.3);
      pineSilhouette(x, w * 0.92, h + 30, h * 0.36);
      snowDots(x, w, h, "#fffaf0", Math.round(h / 16), 11);
      x.strokeStyle = "rgba(232,199,118,0.5)";
      x.lineWidth = 2;
      roundRect(x, 34, 34, w - 68, h - 68, 40);
      x.stroke();
    },
  },
  {
    id: "snow",
    label: "หิมะมินิมอล",
    swatch: "linear-gradient(135deg, #fbf8f1, #e9e2d3)",
    ink: "#1f2a24",
    sub: "rgba(31,42,36,0.62)",
    accent: "#b3283c",
    string: "#9a8a6a",
    panel: { top: "#ffffff", bottom: "#fbf9f4", ink: "#1f2a24", sub: "#7a7466", accent: "#b3283c", border: "rgba(31,42,36,0.14)", inner: "rgba(31,42,36,0)" },
    track: "rgba(31,42,36,0.1)",
    bg: (x, w, h) => {
      x.fillStyle = "#f7f3ea";
      x.fillRect(0, 0, w, h);
      const r = rng(7);
      x.strokeStyle = "rgba(31,42,36,0.08)";
      x.lineWidth = 2;
      for (let i = 0; i < Math.round(h / 90); i++) flake(x, r() * w, r() * h, 10 + r() * 16);
      // ริบบิ้นสีเล็ก ๆ ที่มุมบน
      const conf = ["#b3283c", "#2f6b4c", "#d6a23c"];
      for (let i = 0; i < 26; i++) {
        x.fillStyle = conf[i % 3];
        x.globalAlpha = 0.7;
        const side = i % 2 === 0;
        const cx = side ? 60 + r() * 220 : w - 60 - r() * 220;
        const cy = 50 + r() * 150;
        x.save();
        x.translate(cx, cy);
        x.rotate(r() * Math.PI);
        x.fillRect(-7, -2.5, 14, 5);
        x.restore();
      }
      x.globalAlpha = 1;
      x.strokeStyle = "rgba(31,42,36,0.85)";
      x.lineWidth = 2;
      roundRect(x, 34, 34, w - 68, h - 68, 36);
      x.stroke();
    },
  },
  {
    id: "midnight",
    label: "คืนดาวทอง",
    swatch: "linear-gradient(135deg, #1a2a5c, #050814)",
    ink: "#f4f1e6",
    sub: "rgba(244,241,230,0.66)",
    accent: "#f0cf7a",
    string: "#e0bd6a",
    panel: { top: "rgba(255,255,255,0.10)", bottom: "rgba(255,255,255,0.04)", ink: "#f8f4e8", sub: "rgba(248,244,232,0.66)", accent: "#f0cf7a", border: "rgba(240,207,122,0.75)", inner: "rgba(240,207,122,0.22)" },
    track: "rgba(244,241,230,0.14)",
    bg: (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#1a2a5c");
      g.addColorStop(0.55, "#0c1533");
      g.addColorStop(1, "#04060f");
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      // แถบแสงออโรราจาง ๆ
      const a = x.createLinearGradient(0, h * 0.05, w, h * 0.35);
      a.addColorStop(0, "rgba(90,200,170,0)");
      a.addColorStop(0.5, "rgba(90,200,170,0.12)");
      a.addColorStop(1, "rgba(120,110,220,0)");
      x.fillStyle = a;
      x.fillRect(0, 0, w, h * 0.5);
      const r = rng(23);
      for (let i = 0; i < Math.round(h / 9); i++) {
        const sx = r() * w;
        const sy = r() * h * 0.9;
        const s = r();
        x.fillStyle = `rgba(255,248,225,${0.25 + s * 0.7})`;
        x.beginPath();
        x.arc(sx, sy, 0.8 + s * 2.4, 0, Math.PI * 2);
        x.fill();
        if (s > 0.94) {
          x.strokeStyle = "rgba(255,248,225,0.5)";
          x.lineWidth = 1.5;
          x.beginPath();
          x.moveTo(sx - 12, sy);
          x.lineTo(sx + 12, sy);
          x.moveTo(sx, sy - 12);
          x.lineTo(sx, sy + 12);
          x.stroke();
        }
      }
      // จันทร์เสี้ยว
      const mx = w - 170;
      const my = 190;
      const mg = x.createRadialGradient(mx, my, 10, mx, my, 160);
      mg.addColorStop(0, "rgba(255,236,180,0.35)");
      mg.addColorStop(1, "rgba(255,236,180,0)");
      x.fillStyle = mg;
      x.fillRect(mx - 170, my - 170, 340, 340);
      // จันทร์เสี้ยวจริง: วาดวงกลมแล้วเจาะออกด้วยอีกวง บนผ้าใบแยก จึงไม่มีจานสีทึบโผล่
      const moon = document.createElement("canvas");
      moon.width = 140;
      moon.height = 140;
      const m = moon.getContext("2d");
      if (m) {
        m.fillStyle = "#fbecc4";
        m.beginPath();
        m.arc(70, 70, 58, 0, Math.PI * 2);
        m.fill();
        m.globalCompositeOperation = "destination-out";
        m.beginPath();
        m.arc(96, 52, 52, 0, Math.PI * 2);
        m.fill();
        x.drawImage(moon, mx - 70, my - 70);
      }
      x.fillStyle = "rgba(2,4,12,0.6)";
      pineSilhouette(x, w * 0.08, h + 10, h * 0.24);
      pineSilhouette(x, w * 0.95, h + 20, h * 0.3);
    },
  },
  {
    id: "candy",
    label: "แดงลูกกวาด",
    swatch: "repeating-linear-gradient(135deg, #a51d31 0 10px, #fff6ec 10px 16px)",
    ink: "#fff6ec",
    sub: "rgba(255,246,236,0.76)",
    accent: "#ffd98a",
    string: "#ffe6b0",
    panel: { top: "#fffaf3", bottom: "#f8ecdc", ink: "#5a1320", sub: "#8a5d5f", accent: "#b3283c", border: "#b3283c", inner: "rgba(179,40,60,0.3)" },
    track: "rgba(255,246,236,0.2)",
    bg: (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#b0223a");
      g.addColorStop(1, "#6a0f1f");
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      // ขอบลายลูกกวาด
      const band = 30;
      x.save();
      x.beginPath();
      x.rect(0, 0, w, h);
      x.rect(band, band, w - band * 2, h - band * 2);
      x.clip("evenodd");
      x.fillStyle = "#fff6ec";
      x.fillRect(0, 0, w, h);
      x.fillStyle = "#c8243b";
      for (let i = -h; i < w + h; i += 44) {
        x.beginPath();
        x.moveTo(i, 0);
        x.lineTo(i + 22, 0);
        x.lineTo(i + 22 + h, h);
        x.lineTo(i + h, h);
        x.closePath();
        x.fill();
      }
      x.restore();
      x.strokeStyle = "rgba(255,217,138,0.7)";
      x.lineWidth = 2;
      roundRect(x, band + 16, band + 16, w - (band + 16) * 2, h - (band + 16) * 2, 28);
      x.stroke();
      snowDots(x, w, h, "#fff6ec", Math.round(h / 20), 31);
      const glow = x.createRadialGradient(w / 2, h * 0.3, 20, w / 2, h * 0.3, w * 0.7);
      glow.addColorStop(0, "rgba(255,217,138,0.22)");
      glow.addColorStop(1, "rgba(255,217,138,0)");
      x.fillStyle = glow;
      x.fillRect(0, 0, w, h);
    },
  },
];
export const SHARE_THEMES = THEMES.map((t) => ({ id: t.id, label: t.label, swatch: t.swatch }));

// ---------- ลูกบอลตามรูปทรงจริง ----------
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function drawOrnament(x: CanvasRenderingContext2D, shape: OrnamentShape, base: string, finish: OrnamentFinish, cx: number, cy: number, r: number, stringTop: number, stringColor: string) {
  const topY = shape === "star" ? cy - r * 1.02 : shape === "gift" ? cy - r * 0.95 : shape === "tree" ? cy - r * 1.05 : cy - r * 0.98;
  // เชือกและฝาครอบ
  x.strokeStyle = stringColor;
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(cx, stringTop);
  x.lineTo(cx, topY - r * 0.16);
  x.stroke();
  x.beginPath();
  x.arc(cx, topY - r * 0.2, r * 0.07, 0, Math.PI * 2);
  x.stroke();
  if (shape !== "gift" && shape !== "cane") {
    const cap = x.createLinearGradient(cx - r * 0.18, 0, cx + r * 0.18, 0);
    cap.addColorStop(0, "#8a6a2a");
    cap.addColorStop(0.5, "#f3d68a");
    cap.addColorStop(1, "#8a6a2a");
    x.fillStyle = cap;
    roundRect(x, cx - r * 0.17, topY - r * 0.14, r * 0.34, r * 0.18, r * 0.04);
    x.fill();
  }

  // เงาฟุ้งด้านหลัง
  const halo = x.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2);
  halo.addColorStop(0, "rgba(255,230,160,0.35)");
  halo.addColorStop(1, "rgba(255,230,160,0)");
  x.fillStyle = halo;
  x.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);

  const matte = finish === "matte";
  const body = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.08, cx, cy, r * 1.15);
  body.addColorStop(0, shade(base, matte ? 0.3 : 0.7));
  body.addColorStop(0.35, base);
  body.addColorStop(1, shade(base, matte ? -0.4 : -0.55));
  x.fillStyle = body;

  if (shape === "ball") {
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fill();
    // แถบลายทองรอบลูก
    x.save();
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.clip();
    x.strokeStyle = "rgba(255,233,170,0.75)";
    x.lineWidth = r * 0.06;
    x.beginPath();
    x.ellipse(cx, cy + r * 0.12, r * 1.02, r * 0.22, 0, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = "rgba(255,240,200,0.8)";
    for (let i = -3; i <= 3; i++) {
      x.beginPath();
      x.arc(cx + i * r * 0.28, cy + r * 0.12 + Math.cos((i / 3) * 1.2) * r * 0.2 - r * 0.02, r * 0.035, 0, Math.PI * 2);
      x.fill();
    }
    x.restore();
  } else if (shape === "star") {
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r * 1.05 : r * 0.46;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
    x.closePath();
    x.fill();
    x.strokeStyle = "rgba(255,240,200,0.7)";
    x.lineWidth = r * 0.04;
    x.stroke();
  } else if (shape === "bell") {
    x.beginPath();
    x.moveTo(cx - r * 0.18, cy - r * 0.95);
    x.quadraticCurveTo(cx - r * 0.62, cy - r * 0.9, cx - r * 0.66, cy - r * 0.1);
    x.quadraticCurveTo(cx - r * 0.7, cy + r * 0.55, cx - r * 1.02, cy + r * 0.72);
    x.lineTo(cx + r * 1.02, cy + r * 0.72);
    x.quadraticCurveTo(cx + r * 0.7, cy + r * 0.55, cx + r * 0.66, cy - r * 0.1);
    x.quadraticCurveTo(cx + r * 0.62, cy - r * 0.9, cx + r * 0.18, cy - r * 0.95);
    x.closePath();
    x.fill();
    x.fillStyle = "rgba(255,233,170,0.85)";
    roundRect(x, cx - r * 1.02, cy + r * 0.6, r * 2.04, r * 0.16, r * 0.08);
    x.fill();
    const cl = x.createRadialGradient(cx - r * 0.06, cy + r * 0.86, 2, cx, cy + r * 0.9, r * 0.2);
    cl.addColorStop(0, "#fff1c2");
    cl.addColorStop(1, "#a8812f");
    x.fillStyle = cl;
    x.beginPath();
    x.arc(cx, cy + r * 0.9, r * 0.17, 0, Math.PI * 2);
    x.fill();
  } else if (shape === "heart") {
    x.beginPath();
    x.moveTo(cx, cy + r * 0.95);
    x.bezierCurveTo(cx - r * 0.5, cy + r * 0.55, cx - r * 1.1, cy + r * 0.15, cx - r * 1.0, cy - r * 0.35);
    x.bezierCurveTo(cx - r * 0.9, cy - r * 0.95, cx - r * 0.25, cy - r * 1.0, cx, cy - r * 0.45);
    x.bezierCurveTo(cx + r * 0.25, cy - r * 1.0, cx + r * 0.9, cy - r * 0.95, cx + r * 1.0, cy - r * 0.35);
    x.bezierCurveTo(cx + r * 1.1, cy + r * 0.15, cx + r * 0.5, cy + r * 0.55, cx, cy + r * 0.95);
    x.fill();
  } else if (shape === "snowflake") {
    x.save();
    x.strokeStyle = body;
    x.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const ex = Math.cos(a);
      const ey = Math.sin(a);
      x.lineWidth = r * 0.16;
      x.beginPath();
      x.moveTo(cx, cy);
      x.lineTo(cx + ex * r, cy + ey * r);
      x.stroke();
      x.lineWidth = r * 0.1;
      for (const sd of [-1, 1]) {
        const bx = cx + ex * r * 0.58;
        const by = cy + ey * r * 0.58;
        x.beginPath();
        x.moveTo(bx, by);
        x.lineTo(bx + Math.cos(a + sd * 0.8) * r * 0.32, by + Math.sin(a + sd * 0.8) * r * 0.32);
        x.stroke();
      }
    }
    x.beginPath();
    x.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
    x.fill();
    x.restore();
  } else if (shape === "cane") {
    x.save();
    x.lineCap = "round";
    x.lineWidth = r * 0.3;
    x.strokeStyle = body;
    x.beginPath();
    x.moveTo(cx - r * 0.25, cy + r * 1.0);
    x.lineTo(cx - r * 0.25, cy - r * 0.35);
    x.arc(cx + r * 0.2, cy - r * 0.35, r * 0.45, Math.PI, 0);
    x.lineTo(cx + r * 0.65, cy - r * 0.15);
    x.stroke();
    x.strokeStyle = "rgba(255,255,255,0.9)";
    x.setLineDash([r * 0.16, r * 0.22]);
    x.lineWidth = r * 0.3;
    x.stroke();
    x.setLineDash([]);
    x.restore();
  } else if (shape === "drop") {
    x.beginPath();
    x.moveTo(cx, cy - r * 0.98);
    x.bezierCurveTo(cx + r * 0.6, cy - r * 0.9, cx + r * 0.95, cy - r * 0.1, cx + r * 0.85, cy + r * 0.3);
    x.bezierCurveTo(cx + r * 0.7, cy + r * 0.8, cx + r * 0.2, cy + r * 1.0, cx, cy + r * 1.25);
    x.bezierCurveTo(cx - r * 0.2, cy + r * 1.0, cx - r * 0.7, cy + r * 0.8, cx - r * 0.85, cy + r * 0.3);
    x.bezierCurveTo(cx - r * 0.95, cy - r * 0.1, cx - r * 0.6, cy - r * 0.9, cx, cy - r * 0.98);
    x.fill();
  } else if (shape === "tree") {
    x.beginPath();
    const tiers: [number, number][] = [
      [-1.05, 0],
      [-0.45, 0.55],
      [-0.45, 0.3],
      [0.2, 0.85],
      [0.2, 0.55],
      [0.95, 1.1],
    ];
    x.moveTo(cx, cy + r * tiers[0][0]);
    tiers.slice(1).forEach(([ty, tw]) => x.lineTo(cx + r * tw, cy + r * ty));
    [...tiers].reverse().slice(0, -1).forEach(([ty, tw]) => x.lineTo(cx - r * tw, cy + r * ty));
    x.closePath();
    x.fill();
  } else if (shape === "crystal") {
    x.beginPath();
    x.moveTo(cx, cy - r * 1.0);
    x.lineTo(cx + r * 0.62, cy - r * 0.05);
    x.lineTo(cx, cy + r * 1.2);
    x.lineTo(cx - r * 0.62, cy - r * 0.05);
    x.closePath();
    x.fill();
    x.strokeStyle = "rgba(255,255,255,0.45)";
    x.lineWidth = r * 0.03;
    x.beginPath();
    x.moveTo(cx, cy - r * 1.0);
    x.lineTo(cx - r * 0.2, cy - r * 0.05);
    x.lineTo(cx, cy + r * 1.2);
    x.moveTo(cx - r * 0.62, cy - r * 0.05);
    x.lineTo(cx + r * 0.62, cy - r * 0.05);
    x.stroke();
  } else {
    // กล่องของขวัญพร้อมริบบิ้นและโบว์
    const s = r * 1.7;
    roundRect(x, cx - s / 2, cy - s / 2 + r * 0.1, s, s, r * 0.12);
    x.fill();
    x.fillStyle = "rgba(255,240,205,0.95)";
    x.fillRect(cx - r * 0.13, cy - s / 2 + r * 0.1, r * 0.26, s);
    x.fillRect(cx - s / 2, cy + r * 0.1 - r * 0.13, s, r * 0.26);
    x.strokeStyle = "rgba(255,240,205,0.95)";
    x.lineWidth = r * 0.14;
    x.lineCap = "round";
    x.beginPath();
    x.ellipse(cx - r * 0.3, cy - s / 2 - r * 0.05, r * 0.3, r * 0.17, -0.5, 0, Math.PI * 2);
    x.moveTo(cx + r * 0.6, cy - s / 2 - r * 0.05);
    x.ellipse(cx + r * 0.3, cy - s / 2 - r * 0.05, r * 0.3, r * 0.17, 0.5, 0, Math.PI * 2);
    x.stroke();
    x.lineCap = "butt";
  }

  // กากเพชร: จุดประกายเล็ก ๆ ทั่วตัว (สุ่มแบบคงที่ วาดซ้ำได้ภาพเดิม)
  if (finish === "glitter") {
    const g = rng(Math.round(cx + cy));
    for (let i = 0; i < 90; i++) {
      const a = g() * Math.PI * 2;
      const d = Math.sqrt(g()) * r * 0.85;
      x.fillStyle = g() > 0.4 ? "rgba(255,255,255,0.9)" : "rgba(255,240,200,0.6)";
      x.beginPath();
      x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1 + g() * 2.2, 0, Math.PI * 2);
      x.fill();
    }
  }
  // ประกายแสงสะท้อน (ผิวด้านไม่มี)
  if (shape !== "gift" && shape !== "snowflake" && shape !== "cane" && !matte) {
    const hl = x.createRadialGradient(cx - r * 0.38, cy - r * 0.42, 1, cx - r * 0.38, cy - r * 0.42, r * 0.34);
    hl.addColorStop(0, "rgba(255,255,255,0.85)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = hl;
    x.beginPath();
    x.arc(cx - r * 0.38, cy - r * 0.42, r * 0.34, 0, Math.PI * 2);
    x.fill();
  }
}

function fontStacks() {
  const css = typeof window !== "undefined" ? getComputedStyle(document.documentElement) : null;
  const thai = css?.getPropertyValue("--font-thai").trim() || '"IBM Plex Sans Thai"';
  const mono = css?.getPropertyValue("--font-mono").trim() || '"JetBrains Mono"';
  return { thai: `${thai}, "Noto Sans Thai", sans-serif`, mono: `${mono}, ${thai}, ui-monospace, monospace` };
}

// ---------- สิ่งที่จะแชร์ ----------
// แชร์ได้สามอย่าง: ลูกบอลบนต้น การ์ดอวยพร และตุ๊กตาหิมะ
// ทั้งสามใช้โครงการ์ดเดียวกัน ต่างกันแค่รูปหลักกับเนื้อหาในแผง
export type ShareSubject =
  | { kind: "ornament"; ornament: Ornament }
  | { kind: "card"; card: CardRecord }
  | { kind: "snowman"; decor: Decor };

type Panel = {
  kicker: string;
  name: string;
  links: string;
  quote: string | null; // ไม่มี = ไม่ต้องเว้นที่ให้คำอวยพร (เช่นการ์ดที่มีข้อความอยู่ในรูปแล้ว)
  meta: string;
};

const dateTH = (t: number) => new Date(t).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });

function subjectName(s: ShareSubject) {
  return s.kind === "ornament" ? s.ornament.name : s.kind === "card" ? s.card.name : s.decor.name;
}
function subjectSocial(s: ShareSubject) {
  return s.kind === "ornament" ? s.ornament.social : s.kind === "card" ? s.card.social : s.decor.social;
}

function panelOf(s: ShareSubject, stats: ShareStats): Panel {
  const links = socialLinks(subjectSocial(s))
    .map((l) => l.label)
    .join("  ·  ");
  if (s.kind === "ornament") {
    const o = s.ornament;
    return {
      kicker: "คำอวยพรจาก",
      name: o.name,
      links,
      quote: o.wish?.trim() || "ขอให้มีความสุขในวันคริสต์มาส",
      meta: `${SHAPE_LABEL[o.shape]} · ${colorLabel(o)}${o.finish && o.finish !== "gloss" ? ` · ${FINISH_LABEL[o.finish]}` : ""}  ·  แขวนเมื่อ ${dateTH(o.createdAt)}`,
    };
  }
  if (s.kind === "card") {
    const c = s.card;
    return {
      kicker: "การ์ดอวยพรจาก",
      name: c.name,
      links,
      quote: null,
      meta: `${c.likes > 0 ? `ถูกใจ ${c.likes.toLocaleString("th-TH")}  ·  ` : ""}ส่งเข้าโซนคำอวยพรเมื่อ ${dateTH(c.createdAt)}`,
    };
  }
  const d = s.decor;
  return {
    kicker: "ตุ๊กตาหิมะของ",
    name: d.name,
    links,
    quote: null,
    meta: `ช่องที่ ${d.slot + 1}${d.likes > 0 ? `  ·  ถูกใจ ${d.likes.toLocaleString("th-TH")}` : ""}  ·  วางเมื่อ ${dateTH(d.createdAt)}`,
  };
}

// รูปตุ๊กตาหิมะ: เรนเดอร์ 3 มิติแยกแล้วส่งกลับมาเป็น URL
function snowmanImage(d: Decor, size: number): Promise<HTMLImageElement | null> {
  const parts = withDefaults(d) as unknown as Record<string, string>;
  return new Promise((res) => {
    const done = (url: string) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = url;
    };
    const hit = requestSnowmanImage(parts, "full", size, done);
    if (hit) done(hit);
    // ถ้าวาดไม่เสร็จใน 6 วินาที ปล่อยผ่านไปโดยไม่มีรูป ดีกว่าค้าง
    setTimeout(() => res(null), 6000);
  });
}

// ---------- วาดการ์ด ----------
export async function drawShareCard(subject: ShareSubject, roomName: string, stats: ShareStats, themeId: ShareThemeId, format: ShareFormat): Promise<HTMLCanvasElement> {
  const F = fontStacks();
  try {
    await Promise.all([document.fonts.load(`600 60px ${F.thai}`), document.fonts.load(`400 40px ${F.thai}`), document.fonts.load(`700 30px ${F.mono}`)]);
  } catch {
    /* ใช้ฟอนต์สำรองของเครื่อง */
  }
  const t = THEMES.find((th) => th.id === themeId) ?? THEMES[0];
  const { w: W, h: H } = SIZE[format];
  const story = format === "story";
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  if (!x) return c;
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  t.bg(x, W, H);
  const cx = W / 2;
  const P = panelOf(subject, stats);

  // ---- หัวการ์ด: ปี ชื่อจังหวัด ภูมิภาค
  let y = story ? 150 : 112;
  x.fillStyle = t.accent;
  x.font = `700 ${story ? 28 : 24}px ${F.mono}`;
  spaced(x, `MERRY CHRISTMAS ${new Date().getFullYear()}`, cx, y, story ? 7 : 6);
  y += story ? 78 : 62;
  x.fillStyle = t.sub;
  x.font = `400 ${story ? 40 : 34}px ${F.thai}`;
  x.fillText(subject.kind === "ornament" ? "ต้นคริสต์มาส" : subject.kind === "card" ? "โซนคำอวยพร" : "ลานตุ๊กตาหิมะ", cx, y);
  y += story ? 104 : 84;
  x.fillStyle = t.ink;
  fitFont(x, roomName, 600, story ? 112 : 92, F.thai, W - 200, 60);
  x.fillText(roomName, cx, y);
  y += story ? 58 : 48;
  x.fillStyle = t.sub;
  x.font = `400 ${story ? 32 : 28}px ${F.thai}`;
  const dayText = stats.days === null || stats.days < 0 ? null : stats.days > 0 ? `อีก ${stats.days} วันถึงคริสต์มาส` : "สุขสันต์วันคริสต์มาส";
  const head = [stats.region, subject.kind === "ornament" && stats.order ? `ลูกที่ ${stats.order.toLocaleString("th-TH")} ของต้นนี้` : null, story ? null : dayText]
    .filter(Boolean)
    .join("  ·  ");
  fitFont(x, head, 400, story ? 32 : 28, F.thai, W - 160, 20);
  x.fillText(head, cx, y);

  // ---- รูปหลัก: ลูกบอล การ์ด หรือตุ๊กตาหิมะ
  // การ์ดกับตุ๊กตาใช้พื้นที่ที่เหลือจริง ๆ จึงต้องกันที่ให้แผง แถบสถานะ และท้ายการ์ดก่อน
  // ไม่งั้นรูปใหญ่จะดันทุกอย่างลงไปทับกัน
  const padE = story ? 64 : 46;
  const nameSizeE = story ? 54 : 44;
  const estPanelH = padE + 34 + 20 + nameSizeE + (P.links ? 46 : 0) + 10 + 30 + 36 + padE - 10;
  const reserve = (story ? 70 : 46) + estPanelH + (story ? 212 : 150) + (story ? 150 : 124) + 30;
  let heroBottom = y;
  if (subject.kind === "ornament") {
    const o = subject.ornament;
    // คำอวยพรยาว: ย่อลูกบอลลงให้คำอวยพรมีที่แสดงครบ
    const wishLen = [...(o.wish?.trim() ?? "")].length;
    const compact = wishLen > (story ? 110 : 70);
    const r = story ? (compact ? 78 : 118) : compact ? 56 : 78;
    const ornY = y + (story ? (compact ? 186 : 262) : compact ? 132 : 172);
    drawOrnament(x, o.shape, ornamentHex(o), o.finish ?? "gloss", cx, ornY, r, y + (story ? 64 : 48), t.string);
    heroBottom = ornY + r + (story ? (compact ? 80 : 110) : compact ? 50 : 66) - (story ? 70 : 46);
  } else if (subject.kind === "card") {
    // การ์ดอวยพรเป็นพระเอกของรูป จึงวาดให้ใหญ่ที่สุดเท่าที่พื้นที่เหลือ
    const topGap = story ? 86 : 56;
    const cardW = Math.max(240, Math.min(W - (story ? 230 : 300), (H - y - topGap - reserve) * CARD_RATIO));
    const cardH = cardW / CARD_RATIO;
    const cardX = cx - cardW / 2;
    const cardY = y + topGap;
    x.save();
    x.shadowColor = "rgba(0,0,0,0.42)";
    x.shadowBlur = 60;
    x.shadowOffsetY = 24;
    roundRect(x, cardX, cardY, cardW, cardH, 16 * (cardW / 320));
    x.fillStyle = "#000";
    x.fill();
    x.restore();
    await drawCardFace(x, subject.card, cardX, cardY, cardW, cardH);
    heroBottom = cardY + cardH;
  } else {
    const topGap = story ? 60 : 36;
    const box = Math.max(240, Math.min(story ? 620 : 460, H - y - topGap - reserve + (story ? 48 : 30)));
    const img = await snowmanImage(subject.decor, 640);
    if (img) x.drawImage(img, cx - box / 2, y + topGap, box, box);
    heroBottom = y + topGap + box * 0.92;
  }

  // ---- แผงรายละเอียด: วัดก่อนเพื่อให้สูงพอดีเนื้อหา
  const panelW = W - (story ? 160 : 150);
  const panelX = (W - panelW) / 2;
  const panelY = heroBottom + (story ? 70 : 46);
  const pad = story ? 64 : 46;
  const nameSize = story ? 54 : 44;
  const hasQuote = P.quote !== null;
  const fixedH = pad + 34 + 20 + nameSize + (P.links ? 46 : 0) + (hasQuote ? 44 : 10) + 30 + 36 + pad - 10;
  // พื้นที่ที่เหลือให้คำอวยพร: เว้นที่ให้แถบสถานะต้นและท้ายการ์ดเสมอ ไม่ให้ทับกัน
  const footH = story ? 150 : 124;
  const statsNeed = story ? 250 : 120;
  const avail = H - footH - statsNeed - panelY;
  // ใส่เครื่องหมายคำพูดติดคำแรกและคำสุดท้าย (ไม่ให้ ” ตกไปอยู่บรรทัดใหม่คนเดียว)
  const quoted = (size: number, maxLines: number) => {
    x.font = `500 ${size}px ${F.thai}`;
    const ls = balancedLines(x, P.quote ?? "", panelW - 150, Math.max(1, maxLines));
    ls[0] = `“${ls[0]}`;
    ls[ls.length - 1] = `${ls[ls.length - 1]}”`;
    return ls;
  };
  // ลองจากตัวใหญ่ไปเล็ก เลือกขนาดแรกที่ใส่ได้ครบโดยไม่ต้องตัดท้าย
  const sizes = story ? [58, 50, 44, 40] : [46, 40, 36, 32];
  let wishSize = sizes[0];
  let lines: string[] = [];
  if (hasQuote) {
    for (const size of sizes) {
      const lh = Math.round(size * 1.42);
      const fit = Math.min(story ? 8 : 4, Math.floor((avail - fixedH) / lh));
      const ls = quoted(size, fit);
      wishSize = size;
      lines = ls;
      if (!ls[ls.length - 1].includes("…")) {
        // คำอวยพรสั้นใช้ตัวใหญ่สุด ยาวปานกลาง (4 บรรทัดขึ้นไป) ลดลงหนึ่งขั้นให้อ่านสบาย
        if (size === sizes[0] && ls.length >= (story ? 4 : 3) && sizes.length > 1) continue;
        break;
      }
    }
  }
  const lineH = Math.round(wishSize * 1.42);
  const panelH = fixedH + lines.length * lineH;

  x.save();
  x.shadowColor = "rgba(0,0,0,0.28)";
  x.shadowBlur = 50;
  x.shadowOffsetY = 18;
  roundRect(x, panelX, panelY, panelW, panelH, 44);
  const paper = x.createLinearGradient(0, panelY, 0, panelY + panelH);
  paper.addColorStop(0, t.panel.top);
  paper.addColorStop(1, t.panel.bottom);
  x.fillStyle = paper;
  x.fill();
  x.restore();
  x.lineWidth = 3;
  x.strokeStyle = t.panel.border;
  roundRect(x, panelX, panelY, panelW, panelH, 44);
  x.stroke();
  x.lineWidth = 1.5;
  x.strokeStyle = t.panel.inner;
  roundRect(x, panelX + 14, panelY + 14, panelW - 28, panelH - 28, 32);
  x.stroke();

  x.textAlign = "center";
  let py = panelY + pad + 26;
  x.fillStyle = t.panel.accent;
  x.font = `600 ${story ? 28 : 24}px ${F.thai}`;
  spaced(x, P.kicker, cx, py, 3);
  py += 20 + nameSize;
  x.fillStyle = t.panel.ink;
  fitFont(x, P.name, 600, nameSize, F.thai, panelW - 120, 30);
  x.fillText(P.name, cx, py);
  if (P.links) {
    py += 46;
    x.fillStyle = t.panel.sub;
    fitFont(x, P.links, 400, story ? 30 : 26, F.mono, panelW - 120, 18);
    x.fillText(P.links, cx, py);
  }
  // เส้นคั่นพร้อมข้าวหลามตัด
  py += 34;
  const dg = x.createLinearGradient(cx - 170, 0, cx + 170, 0);
  dg.addColorStop(0, "rgba(0,0,0,0)");
  dg.addColorStop(0.5, t.panel.border);
  dg.addColorStop(1, "rgba(0,0,0,0)");
  x.strokeStyle = dg;
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(cx - 170, py);
  x.lineTo(cx + 170, py);
  x.stroke();
  x.fillStyle = t.panel.accent;
  x.beginPath();
  x.moveTo(cx, py - 8);
  x.lineTo(cx + 8, py);
  x.lineTo(cx, py + 8);
  x.lineTo(cx - 8, py);
  x.closePath();
  x.fill();
  if (hasQuote) {
    py += 10 + lineH * 0.82;
    x.fillStyle = t.panel.ink;
    x.font = `500 ${wishSize}px ${F.thai}`;
    lines.forEach((line, i) => x.fillText(line, cx, py + i * lineH));
    py += (lines.length - 1) * lineH + 62;
  } else {
    py += 56;
  }
  x.fillStyle = t.panel.sub;
  x.font = `400 ${story ? 27 : 24}px ${F.thai}`;
  fitFont(x, P.meta, 400, story ? 27 : 24, F.thai, panelW - 110, 18);
  x.fillText(P.meta, cx, py);

  // ---- สถานะต้น: แถบความคืบหน้า ลูกที่ยังขาด และวันถึงคริสต์มาส
  const statsY = panelY + panelH + (story ? 70 : 50);
  const barX = panelX + 10;
  const barW = panelW - 20;
  const left = Math.max(0, stats.capacity - stats.hung);
  const pct = Math.min(1, stats.hung / Math.max(1, stats.capacity));
  x.textAlign = "left";
  x.fillStyle = t.ink;
  x.font = `600 ${story ? 34 : 30}px ${F.thai}`;
  x.fillText(`แขวนแล้ว ${stats.hung.toLocaleString("th-TH")} / ${stats.capacity.toLocaleString("th-TH")}`, barX, statsY);
  x.textAlign = "right";
  x.fillStyle = t.accent;
  x.font = `600 ${story ? 30 : 26}px ${F.thai}`;
  x.fillText(left > 0 ? `อีก ${left.toLocaleString("th-TH")} ลูกจะครบต้น` : "ต้นนี้ครบแล้ว 🎉", barX + barW, statsY);
  const by = statsY + (story ? 28 : 22);
  const bh = story ? 16 : 14;
  x.fillStyle = t.track;
  roundRect(x, barX, by, barW, bh, bh / 2);
  x.fill();
  if (pct > 0) {
    const fg = x.createLinearGradient(barX, 0, barX + barW, 0);
    fg.addColorStop(0, shade(t.accent.length === 7 ? t.accent : "#e8c776", -0.15));
    fg.addColorStop(1, t.accent);
    x.fillStyle = fg;
    roundRect(x, barX, by, Math.max(bh, barW * pct), bh, bh / 2);
    x.fill();
  }
  x.textAlign = "center";
  if (story && dayText) {
    x.font = `500 ${story ? 30 : 26}px ${F.thai}`;
    const tw = x.measureText(dayText).width + 56;
    const pillY = by + bh + (story ? 40 : 28);
    const ph = story ? 58 : 50;
    x.fillStyle = t.track;
    roundRect(x, cx - tw / 2, pillY, tw, ph, ph / 2);
    x.fill();
    x.fillStyle = t.ink;
    x.fillText(dayText, cx, pillY + ph * 0.66);
  }

  // ---- ท้ายการ์ด: ชวนมาแขวน + ลิงก์ + เครดิตเล็ก ๆ
  const host = typeof window !== "undefined" ? window.location.host : "";
  x.fillStyle = t.sub;
  x.font = `400 ${story ? 30 : 26}px ${F.thai}`;
  x.fillText(subject.kind === "ornament" ? "มาแขวนคำอวยพรบนต้นเดียวกัน" : subject.kind === "card" ? "มาทำการ์ดอวยพรของคุณบ้าง" : "มาวางตุ๊กตาหิมะของคุณบ้าง", cx, H - footH);
  x.fillStyle = t.ink;
  x.font = `700 ${story ? 30 : 26}px ${F.mono}`;
  x.fillText(`${host}/Christmas`, cx, H - footH + (story ? 46 : 38));
  x.fillStyle = t.sub;
  x.font = `500 ${story ? 22 : 20}px ${F.mono}`;
  spaced(x, "DevEveryDay ♥", cx, H - (story ? 62 : 58), 3);
  return c;
}

// ---------- หน้าต่างแชร์ ----------
type Target = "story" | "facebook" | "line" | "save" | "link";

export function ShareCardModal({ subject, roomName, stats, onClose }: { subject: ShareSubject; roomName: string; stats: ShareStats; onClose: () => void }) {
  const [theme, setTheme] = useState<ShareThemeId>("forest");
  const [format, setFormat] = useState<ShareFormat>("story");
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(true);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [canFiles, setCanFiles] = useState(false);
  const cache = useRef(new Map<string, { blob: Blob; url: string }>());
  const statsKey = `${stats.hung}|${stats.order}|${stats.days}`;
  const stable = useMemo(() => stats, [statsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      setCanFiles(
        typeof navigator.share === "function" &&
          typeof navigator.canShare === "function" &&
          navigator.canShare({ files: [new File(["x"], "x.png", { type: "image/png" })] }),
      );
    } catch {
      setCanFiles(false);
    }
    const map = cache.current;
    return () => map.forEach((v) => URL.revokeObjectURL(v.url));
  }, []);

  // ตอนพัฒนาเท่านั้น: วาดการ์ดทุกธีมทุกขนาดลงแผ่นเดียวไว้ตรวจงาน (ไม่มีในเวอร์ชันจริง)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __shareSheet?: (room?: string) => Promise<string> }).__shareSheet = async (room) => {
      const cards: HTMLCanvasElement[] = [];
      for (const f of ["story", "post"] as ShareFormat[]) for (const th of THEMES) cards.push(await drawShareCard(subject, room ?? roomName, stable, th.id, f));
      const sheet = document.createElement("canvas");
      const k = 0.36;
      sheet.width = Math.round(1080 * k * 4 + 50);
      sheet.height = Math.round((1920 + 1350) * k + 30);
      const g = sheet.getContext("2d")!;
      g.fillStyle = "#888";
      g.fillRect(0, 0, sheet.width, sheet.height);
      cards.forEach((cv, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        g.drawImage(cv, 10 + col * (1080 * k + 10), 10 + row * (1920 * k + 10), cv.width * k, cv.height * k);
      });
      return URL.createObjectURL(await new Promise<Blob>((res) => sheet.toBlob((b) => res(b!), "image/png")));
    };
  }, [subject, roomName, stable]);

  useEffect(() => {
    let alive = true;
    const key = `${theme}|${format}`;
    const hit = cache.current.get(key);
    if (hit) {
      setBlob(hit.blob);
      setUrl(hit.url);
      setBusy(false);
      return;
    }
    setBusy(true);
    drawShareCard(subject, roomName, stable, theme, format).then((c) =>
      c.toBlob((b) => {
        if (!b) return;
        const u = URL.createObjectURL(b);
        cache.current.set(key, { blob: b, url: u });
        if (!alive) return;
        setBlob(b);
        setUrl(u);
        setBusy(false);
      }, "image/png"),
    );
    return () => {
      alive = false;
    };
  }, [subject, roomName, stable, theme, format]);

  const who = subjectName(subject);
  const doing = subject.kind === "ornament" ? "แขวนคำอวยพรบนต้นคริสต์มาส" : subject.kind === "card" ? "ทำการ์ดอวยพรส่งเข้าโซนคำอวยพรของ" : "วางตุ๊กตาหิมะไว้ที่ลาน";
  const text = `${who} ${doing}${roomName} มาร่วมสนุกด้วยกันนะ`;
  const fileName = `christmas-${roomName}-${subject.kind}-${format}.png`;
  const SUBJECT_LABEL = { ornament: "ลูกบอลคำอวยพร", card: "การ์ดอวยพร", snowman: "ตุ๊กตาหิมะ" } as const;
  const label = SUBJECT_LABEL[subject.kind];

  function save(b: Blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  async function shareFile(b: Blob) {
    await navigator.share({ files: [new File([b], fileName, { type: "image/png" })], title: `${label}คริสต์มาส`, text });
  }

  async function go(target: Target) {
    setMsg(null);
    try {
      if (target === "link") {
        await navigator.clipboard.writeText(stats.roomUrl);
        setMsg({ kind: "ok", text: "คัดลอกลิงก์ห้องแล้ว" });
        return;
      }
      if (target === "line" && !canFiles) {
        window.open(`https://line.me/R/share?text=${encodeURIComponent(`${text}\n${stats.roomUrl}`)}`, "_blank", "noopener");
        setMsg({ kind: "ok", text: "เปิด LINE ในแท็บใหม่แล้ว (แชร์เป็นลิงก์ห้อง) ถ้าอยากแชร์รูป กดบันทึกรูปก่อน" });
        return;
      }
      if (target === "facebook" && !canFiles) {
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(stats.roomUrl)}`, "_blank", "noopener");
        setMsg({ kind: "ok", text: "เปิด Facebook ในแท็บใหม่แล้ว (แชร์เป็นลิงก์ห้อง) ถ้าอยากโพสต์รูป กดบันทึกรูปก่อน" });
        return;
      }
      if (!blob) return;
      if (target === "save") {
        save(blob);
        setMsg({ kind: "ok", text: "บันทึกรูปแล้ว" });
        return;
      }
      if (canFiles) {
        // มือถือ: เปิดเมนูแชร์ของเครื่อง เลือก Instagram (สตอรี่) Facebook หรือ LINE ได้ทันที
        await shareFile(blob);
        return;
      }
      // คอม: แชร์รูปตรงไปแอปไม่ได้ จึงบันทึกรูปให้ แล้วบอกขั้นต่อไป
      save(blob);
      setMsg({ kind: "ok", text: "บันทึกรูปแล้ว เปิด Instagram บนมือถือ แล้วเลือกรูปนี้ลงสตอรี่ได้เลย" });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setMsg({ kind: "err", text: "แชร์ไม่สำเร็จ ลองกดบันทึกรูปแล้วอัปโหลดเองได้" });
    }
  }

  return (
    <div className="xsh-back" role="presentation" onClick={onClose}>
      <div className="xsh" role="dialog" aria-modal="true" aria-label={`แชร์${label}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xsh-x" aria-label="ปิด" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
        <div className={`xsh-stage is-${format}`}>
          <div className="xsh-frame">
            {url && <img src={url} alt={`${label}ของ ${who}`} className={busy ? "is-busy" : ""} />}
            {busy && <span className="xsh-spin" aria-label="กำลังสร้างการ์ด" />}
          </div>
        </div>
        <div className="xsh-side">
          <p className="xsh-kicker">แชร์{label} · {roomName}</p>
          <h2>อวดผลงานของคุณ</h2>

          <span className="xsh-label">ธีม</span>
          <div className="xsh-themes" role="radiogroup" aria-label="ธีมการ์ด">
            {THEMES.map((th) => (
              <button key={th.id} type="button" role="radio" aria-checked={theme === th.id} className={`xsh-theme ${theme === th.id ? "is-on" : ""}`} onClick={() => setTheme(th.id)}>
                <i style={{ background: th.swatch }} aria-hidden />
                <span>{th.label}</span>
              </button>
            ))}
          </div>

          <span className="xsh-label">ขนาด</span>
          <div className="xsh-seg" role="radiogroup" aria-label="ขนาดการ์ด">
            <button type="button" role="radio" aria-checked={format === "story"} className={format === "story" ? "is-on" : ""} onClick={() => setFormat("story")}>
              สตอรี่ 9:16
            </button>
            <button type="button" role="radio" aria-checked={format === "post"} className={format === "post" ? "is-on" : ""} onClick={() => setFormat("post")}>
              โพสต์ 4:5
            </button>
          </div>

          <span className="xsh-label">แชร์ไปที่</span>
          <p className={`xsh-msg ${msg ? `is-${msg.kind}` : ""}`} aria-live="polite">
            {msg?.text ?? (canFiles ? "กดปุ่มแล้วเลือกแอปที่จะแชร์จากเมนูของเครื่อง" : "บนคอม: กด Story IG เพื่อบันทึกรูปไว้อัปโหลดจากมือถือ")}
          </p>
          <div className="xsh-targets">
            <button type="button" className="xsh-t is-ig" onClick={() => go("story")} disabled={!blob}>
              <i aria-hidden>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
                  <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="2" />
                  <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" />
                </svg>
              </i>
              Story IG
            </button>
            <button type="button" className="xsh-t is-fb" onClick={() => go("facebook")}>
              <i aria-hidden>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v6h4v-6h3l1-4h-4V8z" fill="currentColor" />
                </svg>
              </i>
              Facebook
            </button>
            <button type="button" className="xsh-t is-line" onClick={() => go("line")}>
              <i aria-hidden>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s5.9-3.5 8-6C21.3 14.4 22 12.8 22 11c0-4.4-4.5-8-10-8z" fill="currentColor" />
                </svg>
              </i>
              LINE
            </button>
            <button type="button" className="xsh-t" onClick={() => go("save")} disabled={!blob}>
              <i aria-hidden>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </i>
              บันทึกรูป
            </button>
            <button type="button" className="xsh-t" onClick={() => go("link")}>
              <i aria-hidden>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </i>
              คัดลอกลิงก์
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
