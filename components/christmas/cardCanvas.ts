// วาดหน้าการ์ดอวยพรลงบน canvas เพื่อเอาไปทำรูปแชร์
//
// หน้าการ์ดจริงบนเว็บเป็น HTML กับ CSS ซึ่งแปลงเป็นรูปตรง ๆ ไม่ได้อย่างน่าเชื่อถือ
// (foreignObject มีปัญหาเรื่องฟอนต์และ Safari) ไฟล์นี้จึงวาดซ้ำด้วย canvas
// ให้ออกมาหน้าตาเหมือน CSS ใน wishcards.css และ cardstudio.css
//
// สัดส่วนการ์ดคือ 3:4 ค่าที่เป็นพิกเซลตายตัวใน CSS (ขอบ มุมโค้ง ป้ายชื่อ)
// อ้างอิงกับความกว้าง REF แล้วคูณสเกลตามขนาดที่วาดจริง

import { STICKER_SVG } from "@/lib/christmas/stickerArt";
import { textsOf, type CardProp, type CardSpec, type CardTheme, type FontKey, type StickerKind, type TextItem } from "@/lib/christmas/cardSpec";

export const CARD_RATIO = 3 / 4; // กว้าง : สูง
const REF = 320; // ความกว้างอ้างอิงของค่าพิกเซลตายตัวใน CSS

// ---------- สี ----------
function hex(c: string): [number, number, number] {
  const v = c.replace("#", "");
  const n = v.length === 3 ? v.split("").map((d) => d + d).join("") : v;
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}
function rgb(r: number, g: number, b: number) {
  const f = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `rgb(${f(r)} ${f(g)} ${f(b)})`;
}
// เทียบเท่า color-mix(in srgb, a <p>%, b)
function mix(a: string, p: number, b: string) {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  const k = p / 100;
  return rgb(r1 * k + r2 * (1 - k), g1 * k + g2 * (1 - k), b1 * k + b2 * (1 - k));
}

// ---------- รูปทรงพื้นฐาน ----------
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

// linear-gradient ตามมุมแบบ CSS (0deg = ขึ้นบน, 90deg = ไปขวา)
function linear(g: CanvasRenderingContext2D, deg: number, w: number, h: number, stops: [number, string][]) {
  const rad = ((deg - 90) * Math.PI) / 180;
  const len = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
  const cx = w / 2;
  const cy = h / 2;
  const dx = (Math.cos(rad) * len) / 2;
  const dy = (Math.sin(rad) * len) / 2;
  const grad = g.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  for (const [at, col] of stops) grad.addColorStop(Math.max(0, Math.min(1, at)), col);
  return grad;
}

// ตารางจุดแบบ radial-gradient(circle, สี 0 Npx, transparent) ขนาด tile
function dots(g: CanvasRenderingContext2D, w: number, h: number, color: string, r: number, tile: number, offX = 0, offY = 0) {
  g.fillStyle = color;
  for (let y = offY % tile; y < h + tile; y += tile) {
    for (let x = offX % tile; x < w + tile; x += tile) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// repeating-linear-gradient แบบแถบทึบสลับช่องว่าง
function stripes(g: CanvasRenderingContext2D, w: number, h: number, deg: number, color: string, on: number, period: number) {
  const rad = (deg * Math.PI) / 180;
  const span = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(rad);
  g.fillStyle = color;
  for (let p = -span; p < span; p += period) g.fillRect(-span, p, span * 2, on);
  g.restore();
}

// radial-gradient แบบวงรีจาง ๆ ใช้ทำแสงบนพื้นการ์ด
function blob(g: CanvasRenderingContext2D, w: number, h: number, cxp: number, cyp: number, rxp: number, color: string, ryp = rxp) {
  const cx = w * cxp;
  const cy = h * cyp;
  const rx = Math.max(1, w * rxp);
  const ry = Math.max(1, h * ryp);
  g.save();
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// ---------- ลายกระดาษทั้ง 18 แบบ ----------
// สีตัวหนังสือประจำแบบ ใช้กับขอบกรอบและป้ายชื่อ
export const THEME_INK: Record<CardTheme, string> = {
  kraft: "#4a2e18",
  pine: "#f6e7bf",
  candy: "#8f1a2d",
  frost: "#1c4e66",
  berry: "#fff1f2",
  night: "#fef3c7",
  gingham: "#fffaf0",
  gold: "#3a2508",
  mint: "#145c40",
  starry: "#f6d77a",
  aurora: "#e9fff7",
  cocoa: "#fff3e0",
  polka: "#fffaf0",
  pastel: "#7a2e52",
  forest: "#1d4d3a",
  vintage: "#5a3b22",
  snowfall: "#ffffff",
  ribbon: "#fff3d2",
};
const THEME_BASE: Record<CardTheme, string> = {
  kraft: "#d8b48a",
  pine: "#0c3026",
  candy: "#ffffff",
  frost: "#d6f0fb",
  berry: "#9f1239",
  night: "#0f172a",
  gingham: "#c8323f",
  gold: "#c9962f",
  mint: "#e6f8ef",
  starry: "#1d2350",
  aurora: "#0b1f3a",
  cocoa: "#6b4128",
  polka: "#c8323f",
  pastel: "#fde2ef",
  forest: "#e8f2f7",
  vintage: "#efe3c8",
  snowfall: "#3a6ea5",
  ribbon: "#1f6b3f",
};
// สีขอบกรอบที่บางแบบกำหนดไว้ต่างจากสีตัวหนังสือ
const FRAME_COLOR: Partial<Record<CardTheme, string>> = {
  pine: "#e2b93b",
  candy: "#ef4444",
  night: "#fde68a",
  gold: "#fff3c4",
  starry: "#f6d77a",
};

function paintTheme(g: CanvasRenderingContext2D, theme: CardTheme, base: string, w: number, h: number, k: number) {
  const t = (n: number) => n * k; // ขนาดลายปรับตามสเกลการ์ด
  switch (theme) {
    case "kraft":
      g.fillStyle = linear(g, 160, w, h, [[0, mix(base, 85, "#ffffff")], [1, base]]);
      g.fillRect(0, 0, w, h);
      stripes(g, w, h, 35, "rgba(90,50,20,0.09)", t(2), t(9));
      dots(g, w, h, "rgba(255,255,255,0.25)", t(1.8), t(22), t(4.4), t(3.3));
      break;
    case "pine":
      g.fillStyle = linear(g, 170, w, h, [[0, mix(base, 80, "#1f7a4d")], [1, base]]);
      g.fillRect(0, 0, w, h);
      stripes(g, w, h, 60, "rgba(255,255,255,0.05)", t(3), t(14));
      dots(g, w, h, "#e2b93b", t(1.4), t(28));
      break;
    case "candy":
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      stripes(g, w, h, -45, "#ef4444", t(14), t(28));
      g.fillStyle = linear(g, 180, w, h, [[0, "rgba(255,255,255,0.2)"], [1, "rgba(255,255,255,0)"]]);
      g.fillRect(0, 0, w, h);
      break;
    case "frost":
      g.fillStyle = linear(g, 170, w, h, [[0, base], [1, mix(base, 70, "#7dd3fc")]]);
      g.fillRect(0, 0, w, h);
      blob(g, w, h, 0.3, 0.2, 0.55, "rgba(255,255,255,0.9)");
      dots(g, w, h, "#ffffff", t(2), t(26));
      break;
    case "berry":
      g.fillStyle = linear(g, 160, w, h, [[0, mix(base, 80, "#fb7185")], [1, base]]);
      g.fillRect(0, 0, w, h);
      blob(g, w, h, 0.82, 0.8, 0.55, "rgba(0,0,0,0.28)");
      dots(g, w, h, "rgba(255,228,230,0.55)", t(3.2), t(30));
      break;
    case "night":
      g.fillStyle = linear(g, 170, w, h, [[0, mix(base, 85, "#334155")], [1, base]]);
      g.fillRect(0, 0, w, h);
      dots(g, w, h, "rgba(255,255,255,0.7)", t(1.1), t(40), t(13), t(13));
      dots(g, w, h, "rgba(253,230,138,0.95)", t(1.2), t(26));
      break;
    case "gingham":
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.32)";
      for (let x = 0; x < w; x += t(28)) g.fillRect(x, 0, t(14), h);
      for (let y = 0; y < h; y += t(28)) g.fillRect(0, y, w, t(14));
      break;
    case "gold":
      g.fillStyle = linear(g, 135, w, h, [
        [0, mix(base, 60, "#fff4c8")],
        [0.35, base],
        [0.6, mix(base, 70, "#5a3c08")],
        [1, mix(base, 55, "#fff4c8")],
      ]);
      g.fillRect(0, 0, w, h);
      dots(g, w, h, "rgba(255,250,220,0.6)", t(1.2), t(30), t(11), t(11));
      dots(g, w, h, "rgba(255,255,255,0.85)", t(1.2), t(22));
      break;
    case "mint":
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      stripes(g, w, h, 45, "#2fb37f", t(7), t(22));
      stripes(g, w, h, -45, "rgba(255,255,255,0.6)", t(3), t(22));
      break;
    case "starry":
      g.fillStyle = linear(g, 170, w, h, [[0, mix(base, 80, "#4b3a8f")], [1, base]]);
      g.fillRect(0, 0, w, h);
      blob(g, w, h, 0.8, 0.15, 0.4, "rgba(246,215,122,0.35)");
      dots(g, w, h, "rgba(255,255,255,0.9)", t(1.1), t(23), t(17), t(9));
      dots(g, w, h, "#f6d77a", t(1.6), t(34));
      break;
    case "aurora":
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      blob(g, w, h, 0.2, 0.3, 0.6, "rgba(74,222,128,0.55)", 0.45);
      blob(g, w, h, 0.75, 0.25, 0.6, "rgba(168,85,247,0.5)", 0.45);
      blob(g, w, h, 0.5, 0.6, 0.65, "rgba(45,212,191,0.35)", 0.5);
      dots(g, w, h, "rgba(255,255,255,0.8)", t(1), t(25));
      break;
    case "cocoa":
      g.fillStyle = linear(g, 170, w, h, [[0, mix(base, 75, "#b07a4a")], [1, base]]);
      g.fillRect(0, 0, w, h);
      dots(g, w, h, "#ffffff", t(5), t(46), t(13.8), t(13.8));
      dots(g, w, h, "#fde2ef", t(4), t(46), t(32.2), t(32.2));
      break;
    case "polka":
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      dots(g, w, h, "#fffaf0", t(5), t(30));
      dots(g, w, h, "#fffaf0", t(5), t(30), t(15), t(15));
      break;
    case "pastel":
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      blob(g, w, h, 0.15, 0.2, 0.45, "rgba(191,219,254,0.9)", 0.35);
      blob(g, w, h, 0.85, 0.3, 0.45, "rgba(254,240,138,0.8)", 0.35);
      blob(g, w, h, 0.6, 0.85, 0.5, "rgba(187,247,208,0.85)", 0.4);
      break;
    case "forest":
      g.fillStyle = linear(g, 180, w, h, [[0, mix(base, 85, "#9cc3d8")], [0.7, base], [1, base]]);
      g.fillRect(0, 0, w, h);
      dots(g, w, h, "#ffffff", t(2), t(24));
      pineRow(g, w, h);
      break;
    case "vintage":
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      blob(g, w, h, 0.2, 0.3, 0.5, "rgba(120,80,40,0.08)", 0.4);
      blob(g, w, h, 0.8, 0.8, 0.5, "rgba(120,80,40,0.10)", 0.4);
      break;
    case "snowfall":
      g.fillStyle = linear(g, 180, w, h, [[0, mix(base, 75, "#1e3a5f")], [1, base]]);
      g.fillRect(0, 0, w, h);
      dots(g, w, h, "rgba(255,255,255,0.6)", t(1.2), t(17), t(7), t(20));
      dots(g, w, h, "rgba(255,255,255,0.85)", t(1.6), t(26), t(19), t(12));
      dots(g, w, h, "#ffffff", t(2.4), t(38));
      break;
    case "ribbon": {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      dots(g, w, h, "rgba(255,255,255,0.12)", t(1.1), t(14));
      g.fillStyle = "#c8323f";
      g.fillRect(w / 2 - t(16), 0, t(32), h);
      g.fillRect(0, h * 0.42 - t(16), w, t(32));
      break;
    }
  }
}

// แนวต้นสนกับเนินหิมะด้านล่างของแบบ "ป่าสนหิมะ" (แปลงจาก SVG ใน CSS)
function pineRow(g: CanvasRenderingContext2D, w: number, h: number) {
  const bandH = h * 0.32;
  const top = h - bandH;
  const sx = w / 300;
  const sy = bandH / 80;
  const at = (x: number, y: number) => [x * sx, top + y * sy] as const;
  const trees = "0 80V60l15-25 15 25 12-35 18 35 14-45 16 45 12-30 14 30 16-42 16 42 12-28 14 28 18-40 16 40 12-30 14 30 16-38 16 38 10-22V80z";
  // วาดยอดสนเป็นเส้นหักทีละจุดตามพาธเดิม
  const pts: [number, number][] = [[0, 80], [0, 60], [15, 35], [30, 60], [42, 25], [60, 60], [74, 15], [90, 60], [102, 30], [116, 60], [132, 18], [148, 60], [160, 32], [174, 60], [192, 20], [208, 60], [220, 30], [234, 60], [250, 22], [266, 60], [276, 38], [276, 80]];
  void trees;
  g.fillStyle = "#1d4d3a";
  g.beginPath();
  g.moveTo(...at(pts[0][0], pts[0][1]));
  for (const [x, y] of pts.slice(1)) g.lineTo(...at(x, y));
  g.lineTo(w, top + bandH);
  g.lineTo(0, top + bandH);
  g.closePath();
  g.fill();
  // เนินหิมะทับด้านล่าง
  const snow: [number, number][] = [[0, 80], [0, 70], [20, 56], [42, 70], [68, 60], [98, 70], [122, 58], [152, 70], [182, 60], [210, 70], [236, 58], [266, 70], [300, 62], [300, 80]];
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.moveTo(...at(snow[0][0], snow[0][1]));
  for (const [x, y] of snow.slice(1)) g.lineTo(...at(x, y));
  g.closePath();
  g.fill();
}

// ขอบลายสลับสีของแบบโปสการ์ดวินเทจ
function vintageBorder(g: CanvasRenderingContext2D, w: number, h: number, base: string, k: number) {
  const b = 7 * k;
  const seg = 10 * k;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.rect(b, b, w - b * 2, h - b * 2);
  g.clip("evenodd");
  const cols = ["#c8323f", base, "#1f4e8c", base];
  const span = w + h;
  g.translate(w / 2, h / 2);
  g.rotate((-45 * Math.PI) / 180);
  let i = 0;
  for (let p = -span; p < span; p += seg) {
    g.fillStyle = cols[i++ % 4];
    g.fillRect(-span, p, span * 2, seg);
  }
  g.restore();
}

// ---------- สติ๊กเกอร์ ----------
const stickerCache = new Map<StickerKind, HTMLImageElement>();
function stickerImage(kind: StickerKind): Promise<HTMLImageElement> {
  const hit = stickerCache.get(kind);
  if (hit) return Promise.resolve(hit);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="160" height="160">${STICKER_SVG[kind]}</svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return new Promise((res) => {
    const done = () => {
      stickerCache.set(kind, img);
      res(img);
    };
    if (img.complete && img.naturalWidth) done();
    else {
      img.onload = done;
      img.onerror = () => res(img);
    }
  });
}
export async function preloadStickers(props: CardProp[]) {
  await Promise.all([...new Set(props.map((p) => p.kind))].map(stickerImage));
}

// วาดสติ๊กเกอร์ลงบนกรอบขนาด w x h โดยนับพิกัดเป็นสัดส่วน (เรียกหลัง preloadStickers แล้วเท่านั้น)
export function drawProps(g: CanvasRenderingContext2D, props: CardProp[], w: number, h: number) {
  const size = w * 0.15; // .xc-prop { width: 15%; aspect-ratio: 1 }
  for (const p of props) {
    const img = stickerCache.get(p.kind);
    if (!img || !img.naturalWidth) continue;
    g.save();
    g.translate(p.x * w, p.y * h);
    g.rotate((p.r * Math.PI) / 180);
    g.scale(p.s, p.s);
    g.shadowColor = "rgba(0,0,0,0.25)";
    g.shadowBlur = size * 0.09;
    g.shadowOffsetY = size * 0.09;
    g.drawImage(img, -size / 2, -size / 2, size, size);
    g.restore();
  }
}

// ---------- ข้อความ ----------
// ฟอนต์ของกล่องข้อความ: ชื่อเดียวกับ FONT_CSS ใน CardView
const FONT_FAMILY: Record<FontKey, string> = {
  plex: '"IBM Plex Sans Thai", system-ui, sans-serif',
  mitr: '"Mitr", "IBM Plex Sans Thai", sans-serif',
  prompt: '"Prompt", "IBM Plex Sans Thai", sans-serif',
  kanit: '"Kanit", "IBM Plex Sans Thai", sans-serif',
  pattaya: '"Pattaya", "Mitr", sans-serif',
  sriracha: '"Sriracha", "Mitr", cursive',
  pacifico: '"Pacifico", "Mitr", cursive',
  xmas: '"Mountains of Christmas", "Mitr", cursive',
  itim: '"Itim", "Mitr", sans-serif',
  mali: '"Mali", "Mitr", cursive',
  charm: '"Charm", "Mitr", cursive',
  chonburi: '"Chonburi", "Mitr", serif',
  srisakdi: '"Srisakdi", "Mitr", serif',
  kodchasan: '"Kodchasan", "Mitr", sans-serif',
  niramit: '"Niramit", "IBM Plex Sans Thai", sans-serif',
  dancing: '"Dancing Script", "Mitr", cursive',
};

function fontOf(t: TextItem, size: number) {
  return `${t.italic ? "italic " : ""}${t.bold ? 700 : 400} ${size}px ${FONT_FAMILY[t.font]}`;
}

// ตัดบรรทัดให้ไม่เกินความกว้างสูงสุด (84% ของการ์ด) และเคารพการขึ้นบรรทัดเอง
function layout(g: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    if (g.measureText(para).width <= maxW) {
      out.push(para);
      continue;
    }
    let line = "";
    for (const ch of [...para]) {
      if (g.measureText(line + ch).width > maxW && line) {
        out.push(line);
        line = ch;
      } else line += ch;
    }
    if (line) out.push(line);
  }
  return out.length ? out : [""];
}

// พื้นหลังกล่องข้อความทั้ง 6 แบบ (none ไม่วาดอะไร)
function textBg(g: CanvasRenderingContext2D, t: TextItem, bw: number, bh: number, em: number) {
  const bg = t.bg;
  if (!bg || bg === "none") return;
  const fill = t.bgColor ?? "#fffaf0";
  const soft = () => {
    g.shadowColor = "rgba(0,0,0,0.5)";
    g.shadowBlur = em * 0.6;
    g.shadowOffsetY = em * 0.25;
  };
  g.save();
  if (bg === "pill") {
    soft();
    g.fillStyle = fill;
    roundRect(g, -bw / 2, -bh / 2, bw, bh, bh / 2);
    g.fill();
  } else if (bg === "banner") {
    g.fillStyle = fill;
    const notch = bw * 0.08;
    g.beginPath();
    g.moveTo(-bw / 2, -bh / 2);
    g.lineTo(bw / 2, -bh / 2);
    g.lineTo(bw / 2 - notch, 0);
    g.lineTo(bw / 2, bh / 2);
    g.lineTo(-bw / 2, bh / 2);
    g.lineTo(-bw / 2 + notch, 0);
    g.closePath();
    g.fill();
  } else if (bg === "tag") {
    soft();
    g.fillStyle = fill;
    roundRect(g, -bw / 2, -bh / 2, bw, bh, em * 0.3);
    g.fill();
    g.shadowColor = "transparent";
    g.lineWidth = em * 0.12;
    g.strokeStyle = "rgba(184,144,74,0.6)";
    roundRect(g, -bw / 2 + em * 0.06, -bh / 2 + em * 0.06, bw - em * 0.12, bh - em * 0.12, em * 0.28);
    g.stroke();
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.beginPath();
    g.arc(-bw / 2 + em * 0.62, 0, em * 0.175, 0, Math.PI * 2);
    g.fill();
  } else if (bg === "bubble") {
    soft();
    g.fillStyle = fill;
    roundRect(g, -bw / 2, -bh / 2, bw, bh, em * 0.9);
    g.fill();
    g.shadowColor = "transparent";
    const tx = -bw / 2 + bw * 0.18;
    g.beginPath();
    g.moveTo(tx - em * 0.34, bh / 2 - 1);
    g.lineTo(tx + em * 0.34, bh / 2 - 1);
    g.lineTo(tx, bh / 2 + em * 0.48);
    g.closePath();
    g.fill();
  } else if (bg === "note") {
    soft();
    g.fillStyle = fill;
    g.fillRect(-bw / 2, -bh / 2, bw, bh);
    g.shadowColor = "transparent";
    g.strokeStyle = "rgba(100,150,200,0.25)";
    g.lineWidth = Math.max(1, em * 0.05);
    for (let y = -bh / 2 + em * 1.2; y < bh / 2; y += em * 1.2) {
      g.beginPath();
      g.moveTo(-bw / 2, y);
      g.lineTo(bw / 2, y);
      g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,0.55)";
    g.save();
    g.translate(0, -bh / 2 - em * 0.0);
    g.rotate((3 * Math.PI) / 180);
    g.fillRect(-em * 1.1, -em * 0.35, em * 2.2, em * 0.7);
    g.restore();
  } else if (bg === "frame") {
    const [r, gg, b] = hex(fill);
    g.fillStyle = `rgba(${r},${gg},${b},0.6)`;
    g.fillRect(-bw / 2, -bh / 2, bw, bh);
    g.strokeStyle = t.color;
    g.lineWidth = em * 0.08;
    g.strokeRect(-bw / 2, -bh / 2, bw, bh);
    g.lineWidth = em * 0.05;
    g.strokeRect(-bw / 2 - em * 0.12, -bh / 2 - em * 0.12, bw + em * 0.24, bh + em * 0.24);
  }
  g.restore();
}

// เอฟเฟกต์ตัวอักษรทั้ง 7 แบบ วาดทีละบรรทัด
function drawLine(g: CanvasRenderingContext2D, t: TextItem, line: string, x: number, y: number, size: number) {
  const fx = t.effect;
  g.font = fontOf(t, size);
  if (fx === "outline") {
    g.strokeStyle = "#ffffff";
    g.lineWidth = size * 0.16;
    g.lineJoin = "round";
    g.strokeText(line, x, y);
  } else if (fx === "shadow") {
    g.save();
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fillText(line, x, y + size * 0.12);
    g.restore();
  } else if (fx === "glow") {
    g.save();
    g.shadowColor = t.color;
    g.shadowBlur = size * 0.5;
    g.fillStyle = t.color;
    g.fillText(line, x, y);
    g.fillText(line, x, y);
    g.restore();
  } else if (fx === "neon") {
    g.save();
    g.shadowColor = t.color;
    g.shadowBlur = size * 0.8;
    g.fillStyle = "#ffffff";
    for (let i = 0; i < 3; i++) g.fillText(line, x, y);
    g.restore();
    g.fillStyle = "#ffffff";
    g.fillText(line, x, y);
    return;
  } else if (fx === "gold") {
    const grad = g.createLinearGradient(0, y - size * 0.8, 0, y + size * 0.25);
    grad.addColorStop(0, "#fff3c4");
    grad.addColorStop(0.4, "#f2c25a");
    grad.addColorStop(0.6, "#a8761f");
    grad.addColorStop(1, "#f8dc8c");
    g.save();
    g.fillStyle = "rgba(90,50,0,0.5)";
    g.fillText(line, x, y + size * 0.04);
    g.restore();
    g.fillStyle = grad;
    g.fillText(line, x, y);
    return;
  } else if (fx === "double") {
    g.save();
    g.fillStyle = t.bgColor ?? "#fffaf0";
    g.fillText(line, x + size * 0.06, y + size * 0.06);
    g.fillStyle = t.color;
    g.fillText(line, x + size * 0.11, y + size * 0.11);
    g.restore();
  }
  g.fillStyle = t.color;
  g.globalAlpha = fx === "stamp" ? 0.88 : 1;
  g.fillText(line, x, y);
  g.globalAlpha = 1;
}

function drawTexts(g: CanvasRenderingContext2D, texts: TextItem[], w: number, h: number) {
  for (const t of texts) {
    if (!t.text) continue;
    const size = w * 0.085; // font-size: calc(100cqi * 0.085)
    const em = size;
    const lineH = size * 1.25;
    g.font = fontOf(t, size);
    const align = t.align ?? "center";

    // ระยะขอบในของกล่องตามแต่ละแบบ (หน่วย em เหมือนใน CSS)
    const padX = t.bg === "banner" ? 1.3 : t.bg === "tag" ? 1.05 : t.bg === "pill" ? 0.75 : t.bg === "bubble" || t.bg === "note" ? 0.8 : t.bg === "frame" ? 0.7 : 0;
    const padY = t.bg === "note" ? 0.45 : t.bg === "bubble" ? 0.3 : t.bg === "frame" ? 0.3 : t.bg === "tag" ? 0.25 : t.bg === "banner" ? 0.22 : t.bg === "pill" ? 0.18 : 0;
    // max-width: 84% ของการ์ด เป็นความกว้างของกล่องรวมขอบใน ข้อความจึงเหลือน้อยกว่านั้น
    const lines = layout(g, t.text, w * 0.84 - em * padX * 2);
    const textW = Math.max(...lines.map((l) => g.measureText(l).width));
    const boxW = textW + em * padX * 2;
    const boxH = lines.length * lineH + em * padY * 2;

    g.save();
    g.translate(t.x * w, t.y * h);
    g.rotate(((t.r + (t.bg === "note" ? -2 : 0)) * Math.PI) / 180);
    g.scale(t.s, t.s);
    textBg(g, t, boxW, boxH, em);

    g.textBaseline = "alphabetic";
    g.textAlign = align === "left" ? "left" : align === "right" ? "right" : "center";
    const x = align === "left" ? -textW / 2 : align === "right" ? textW / 2 : 0;
    const top = -(lines.length * lineH) / 2;
    lines.forEach((line, i) => {
      const y = top + i * lineH + lineH * 0.78;
      if (t.effect === "stamp") {
        // ตรายาง: กรอบรอบข้อความแต่ละบรรทัด
        g.save();
        g.strokeStyle = t.color;
        g.lineWidth = em * 0.09;
        const lw = g.measureText(line).width;
        const lx = align === "left" ? x : align === "right" ? x - lw : -lw / 2;
        roundRect(g, lx - em * 0.35, y - lineH * 0.78, lw + em * 0.7, lineH, em * 0.2);
        g.globalAlpha = 0.88;
        g.stroke();
        g.restore();
      }
      drawLine(g, t, line, x, y, size);
    });
    g.restore();
  }
}

// ---------- หน้าการ์ดทั้งใบ ----------
// รอให้ฟอนต์ที่การ์ดใช้โหลดเสร็จก่อนวัดความกว้างข้อความ
async function loadFonts(texts: TextItem[], size: number) {
  if (typeof document === "undefined" || !document.fonts) return;
  const want = new Set(texts.map((t) => FONT_FAMILY[t.font]));
  await Promise.all(
    [...want].flatMap((f) => [document.fonts.load(`400 ${size}px ${f}`).catch(() => {}), document.fonts.load(`700 ${size}px ${f}`).catch(() => {})]),
  );
}

// วาดหน้าการ์ดลงบริบทที่ให้มา ภายในกรอบ (x, y, w, h) โดย h ควรเท่ากับ w / CARD_RATIO
export async function drawCardFace(g: CanvasRenderingContext2D, spec: CardSpec, x: number, y: number, w: number, h: number) {
  const texts = textsOf(spec);
  await Promise.all([preloadStickers(spec.props), loadFonts(texts, w * 0.085)]);
  const k = w / REF;
  const base = spec.bgColor ?? THEME_BASE[spec.theme];
  const ink = THEME_INK[spec.theme];

  g.save();
  roundRect(g, x, y, w, h, 16 * k);
  g.clip();
  g.translate(x, y);

  paintTheme(g, spec.theme, base, w, h, k);
  if (spec.theme === "vintage") vintageBorder(g, w, h, base, k);

  // กรอบใน (.xc-card-frame)
  g.save();
  g.globalAlpha = 0.55;
  g.strokeStyle = FRAME_COLOR[spec.theme] ?? ink;
  g.lineWidth = 1.5 * k;
  roundRect(g, 9 * k, 9 * k, w - 18 * k, h - 18 * k, 10 * k);
  g.stroke();
  g.restore();

  drawProps(g, spec.props, w, h);
  drawTexts(g, texts, w, h);

  // ป้ายชื่อมุมขวาล่าง (.xc-card-sign)
  if (spec.name) {
    const label = `— ${spec.name}`;
    const fs = 11 * k;
    g.font = `700 ${fs}px ${FONT_FAMILY.plex}`;
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    const tw = g.measureText(label).width;
    const padX = 9 * k;
    const bh = fs * 1.35 + 4 * k;
    const bx = w - 12 * k - (tw + padX * 2);
    const by = h - 10 * k - bh;
    g.fillStyle = "rgba(255,255,255,0.72)";
    roundRect(g, bx, by, tw + padX * 2, bh, bh / 2);
    g.fill();
    g.fillStyle = "#1f2b22";
    g.fillText(label, bx + padX, by + bh * 0.71);
  }

  g.restore();
}

// วาดการ์ดเป็น canvas ของตัวเองตามความกว้างที่ขอ (ใช้ตอนทำรูปแชร์)
export async function renderCardCanvas(spec: CardSpec, width: number): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = Math.round(width);
  c.height = Math.round(width / CARD_RATIO);
  const g = c.getContext("2d");
  if (g) await drawCardFace(g, spec, 0, 0, c.width, c.height);
  return c;
}
