// ลายกระดาษห่อของขวัญ วาดด้วย canvas (ใช้ทั้งในโรงงานห่อของขวัญและกองของขวัญใต้ต้น)
import * as THREE from "three";
import { GIFT_PAPERS } from "@/lib/christmas/giftSpec";

const cache = new Map<string, THREE.CanvasTexture>();

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}
function flake(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.lineWidth = r * 0.16;
  g.lineCap = "round";
  for (let k = 0; k < 6; k++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    g.moveTo(0, -r * 0.55);
    g.lineTo(r * 0.25, -r * 0.8);
    g.moveTo(0, -r * 0.55);
    g.lineTo(-r * 0.25, -r * 0.8);
    g.stroke();
  }
  g.restore();
}

// size = ความละเอียดของภาพ (กองใต้ต้นใช้เล็ก โรงงานใช้ใหญ่)
export function paperTexture(index: number, size = 256): THREE.CanvasTexture {
  const k = `${index}:${size}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const p = GIFT_PAPERS[index] ?? GIFT_PAPERS[0];
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const S = size / 256;
  g.fillStyle = p.base;
  g.fillRect(0, 0, size, size);
  g.fillStyle = p.ink;
  g.strokeStyle = p.ink;
  switch (p.pattern) {
    case "stripes":
      g.save();
      g.translate(size / 2, size / 2);
      g.rotate(-Math.PI / 4);
      for (let x = -size; x < size; x += 36 * S) g.fillRect(x, -size, 12 * S, size * 2);
      g.restore();
      break;
    case "dots":
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        g.beginPath();
        g.arc((x + (y % 2) * 0.5) * 32 * S + 8 * S, y * 32 * S + 16 * S, 6 * S, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case "stars":
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) star(g, (x + (y % 2) * 0.5) * 52 * S + 14 * S, y * 52 * S + 26 * S, 11 * S);
      break;
    case "flakes":
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) flake(g, (x + (y % 2) * 0.5) * 64 * S + 20 * S, y * 64 * S + 32 * S, 16 * S);
      break;
    case "plaid":
      g.globalAlpha = 0.55;
      for (let x = 0; x < size; x += 64 * S) {
        g.fillRect(x, 0, 22 * S, size);
        g.fillRect(0, x, size, 22 * S);
      }
      g.globalAlpha = 0.5;
      g.fillStyle = "#f2d27a";
      for (let x = 30 * S; x < size; x += 64 * S) {
        g.fillRect(x, 0, 3 * S, size);
        g.fillRect(0, x, size, 3 * S);
      }
      g.globalAlpha = 1;
      break;
    case "candy":
      g.save();
      g.translate(size / 2, size / 2);
      g.rotate(Math.PI / 5);
      for (let x = -size; x < size; x += 48 * S) {
        g.fillRect(x, -size, 18 * S, size * 2);
        g.fillStyle = "#2f8a5a";
        g.fillRect(x + 22 * S, -size, 5 * S, size * 2);
        g.fillStyle = p.ink;
      }
      g.restore();
      break;
    case "foil": {
      const grd = g.createLinearGradient(0, 0, size, size);
      grd.addColorStop(0, "#a8761f");
      grd.addColorStop(0.35, "#f8e2a0");
      grd.addColorStop(0.55, "#c9962f");
      grd.addColorStop(0.8, "#fbe8b4");
      grd.addColorStop(1, "#9c6c1a");
      g.fillStyle = grd;
      g.fillRect(0, 0, size, size);
      g.fillStyle = "rgba(255,250,230,0.8)";
      for (let i = 0; i < 40; i++) star(g, ((i * 97) % 256) * S, ((i * 61) % 256) * S, (2 + (i % 3)) * S);
      break;
    }
    case "kraft":
      g.globalAlpha = 0.12;
      for (let i = 0; i < 260; i++) {
        g.fillRect(((i * 53) % 256) * S, ((i * 89) % 256) * S, 2 * S, 1 * S);
      }
      g.globalAlpha = 0.9;
      g.lineWidth = 3 * S;
      g.setLineDash([9 * S, 6 * S]);
      for (let y = 40 * S; y < size; y += 80 * S) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(size, y);
        g.stroke();
      }
      g.setLineDash([]);
      g.fillStyle = "#c8323f";
      for (let i = 0; i < 6; i++) star(g, (30 + i * 41) * S, (80 + (i % 2) * 80) * S, 7 * S);
      g.globalAlpha = 1;
      break;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(k, tex);
  return tex;
}

// สีโทนหลักของกระดาษ (ใช้ทำตัวอย่างในปุ่มเลือก)
export const paperCss = (index: number) => {
  const p = GIFT_PAPERS[index] ?? GIFT_PAPERS[0];
  return p.pattern === "foil" ? "linear-gradient(135deg,#a8761f,#f8e2a0 40%,#c9962f 60%,#fbe8b4)" : p.base;
};
