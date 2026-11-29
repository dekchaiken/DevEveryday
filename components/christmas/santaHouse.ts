// บ้านซานต้าและโรงงานของขวัญ (แทนที่คอกกวางเดิม อยู่ในพื้นที่สงวนรัศมี 3.8 เมตรเท่าเดิม ไม่กินช่องวางตุ๊กตา)
// บ้านไม้โครงเข้ม ผนังครีม หลังคาแดงหิมะหนา ปล่องไฟมีควัน หน้าต่างไฟอุ่น ประตูโค้งพวงหรีด
// ข้างบ้านเป็นโรงงานเล็ก มีสายพานกล่องของขวัญเลื่อนออกมา รถเลื่อนซานต้าจอดหน้าบ้าน ทางเดินโคมไฟ
// หน้าบ้านหัน +z (เข้าหาต้นคริสต์มาส)
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildSleighBody, makeMats } from "./sleighModel";

type V3 = [number, number, number];
const tm = new THREE.Matrix4();
const tq = new THREE.Quaternion();
const te = new THREE.Euler();
class Bake {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    tm.compose(new THREE.Vector3(...p), tq.setFromEuler(te.set(...r)), new THREE.Vector3(...s));
    g = g.applyMatrix4(tm);
    const l = this.parts.get(mat) ?? [];
    l.push(g);
    this.parts.set(mat, l);
  }
  build(shadow = true) {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const m = mergeGeometries(list, false);
      if (!m) continue;
      const mesh = new THREE.Mesh(m, mat);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      grp.add(mesh);
    }
    this.parts.clear();
    return grp;
  }
}

function signTexture(lines: [string, string]) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d")!;
  const wood = g.createLinearGradient(0, 0, 0, 160);
  wood.addColorStop(0, "#7a4a2a");
  wood.addColorStop(1, "#4a2c18");
  g.fillStyle = wood;
  g.beginPath();
  g.roundRect(4, 4, 504, 152, 26);
  g.fill();
  g.strokeStyle = "rgba(255,220,150,0.35)";
  g.lineWidth = 4;
  for (let y = 30; y < 160; y += 30) {
    g.beginPath();
    g.moveTo(16, y + Math.sin(y) * 2);
    g.bezierCurveTo(170, y - 6, 340, y + 6, 496, y);
    g.globalAlpha = 0.25;
    g.stroke();
  }
  g.globalAlpha = 1;
  g.strokeStyle = "#f2c25a";
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(14, 14, 484, 132, 20);
  g.stroke();
  g.fillStyle = "#fbe7b0";
  g.textAlign = "center";
  g.font = "700 62px 'Noto Serif Thai', 'Sarabun', serif";
  g.shadowColor = "rgba(0,0,0,0.5)";
  g.shadowBlur = 6;
  g.fillText(lines[0], 256, 84);
  g.font = "600 30px 'Noto Sans Thai', 'Sarabun', sans-serif";
  g.fillStyle = "#f2c25a";
  g.fillText(lines[1], 256, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function candyTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f7f1e6";
  g.fillRect(0, 0, 64, 256);
  g.fillStyle = "#c8243b";
  for (let y = -64; y < 256; y += 40) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(64, y + 26);
    g.lineTo(64, y + 44);
    g.lineTo(0, y + 18);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function brickTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#6b2b22";
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 4; x++) {
      const off = y % 2 ? 16 : 0;
      g.fillStyle = ["#9a3b2c", "#8a3326", "#a8483a"][(x + y) % 3];
      g.fillRect(x * 32 + off + 1, y * 16 + 1, 30, 14);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export type SantaHouse = { group: THREE.Group; update: (t: number, reduced: boolean) => void; glow: { p: THREE.Vector3; color: number }[]; dispose: () => void };

export function buildSantaHouse(opts: { small: boolean; glowTex: THREE.Texture }): SantaHouse {
  const group = new THREE.Group();
  group.name = "santa-house";
  const tex: THREE.Texture[] = [];
  const keepT = <T extends THREE.Texture>(t: T) => (tex.push(t), t);
  const brick = keepT(brickTexture());
  brick.repeat.set(1.2, 2.2);
  const candy = keepT(candyTexture());
  const M = {
    plaster: new THREE.MeshStandardMaterial({ color: 0xf3e6cc, roughness: 0.92 }),
    timber: new THREE.MeshStandardMaterial({ color: 0x3e2414, roughness: 0.85 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x8c8f96, roughness: 0.95, flatShading: true }),
    roof: new THREE.MeshPhysicalMaterial({ color: 0x9e1b2f, roughness: 0.45, clearcoat: 0.5 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    // น้ำแข็งย้อย: ห้ามใช้ transmission เพราะ three.js จะวาดทั้งฉากซ้ำอีกรอบทุกเฟรมที่บ้านอยู่ในจอ (ซูมออกแล้วกระตุก)
    ice: new THREE.MeshStandardMaterial({ color: 0xdff4ff, roughness: 0.12, metalness: 0.1, emissive: 0x3a5a70, emissiveIntensity: 0.25, transparent: true, opacity: 0.85 }),
    brick: new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 }),
    door: new THREE.MeshPhysicalMaterial({ color: 0xb3162f, roughness: 0.35, clearcoat: 0.6 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xf2c25a, roughness: 0.25, metalness: 0.9 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x1f6b3f, roughness: 0.75 }),
    berry: new THREE.MeshStandardMaterial({ color: 0xd1283b, roughness: 0.3 }),
    warm: new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb347, emissiveIntensity: 1.8 }),
    green: new THREE.MeshPhysicalMaterial({ color: 0x1b5a3a, roughness: 0.55, clearcoat: 0.3 }),
    candy: new THREE.MeshStandardMaterial({ map: candy, roughness: 0.35 }),
    sack: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.95 }),
    belt: new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.6 }),
    sign: new THREE.MeshStandardMaterial({ map: keepT(signTexture(["บ้านซานต้า", "โรงงานห่อของขวัญ"])), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.12 }),
    bulbs: [0xff5a6e, 0x9dffbd, 0xfff0b0, 0x9fd8ff].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6 })),
  };
  const glow: { p: THREE.Vector3; color: number }[] = [];
  const b = new Bake();
  const BX = 0; // กลางบ้าน
  const BZ = -1.05;
  const W = 3.0;
  const D = 2.2;
  const WALL = 1.65;
  const BASE = 0.34;
  const TOP = BASE + WALL;
  const front = BZ + D / 2;

  // ---------- ตัวบ้าน ----------
  b.add(new THREE.BoxGeometry(W + 0.14, BASE, D + 0.14), M.stone, [BX, BASE / 2, BZ]);
  b.add(new THREE.BoxGeometry(W, WALL, D), M.plaster, [BX, BASE + WALL / 2, BZ]);
  // โครงไม้เข้มด้านหน้าและหลัง
  for (const zf of [front + 0.012, BZ - D / 2 - 0.012]) {
    for (const x of [-1.5, -0.62, 0.62, 1.5]) b.add(new THREE.BoxGeometry(0.11, WALL, 0.04), M.timber, [x, BASE + WALL / 2, zf]);
    for (const y of [BASE + 0.05, TOP - 0.05]) b.add(new THREE.BoxGeometry(W + 0.02, 0.1, 0.04), M.timber, [0, y, zf]);
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(0.08, 1.15, 0.035), M.timber, [s * 1.06, BASE + 0.5, zf], [0, 0, s * 0.62]);
    }
  }
  for (const xs of [-1, 1]) {
    for (const z of [BZ - D / 2, BZ, BZ + D / 2]) b.add(new THREE.BoxGeometry(0.04, WALL, 0.11), M.timber, [xs * (W / 2 + 0.012), BASE + WALL / 2, z]);
  }
  // จั่วด้านข้าง (หลังคาวิ่งตามแกน x)
  const PITCH = 0.74;
  const OVER = 0.28;
  const halfD = D / 2 + OVER;
  const rise = (D / 2) * Math.tan(PITCH);
  for (const xs of [-1, 1]) {
    const tri = new THREE.Shape();
    tri.moveTo(-D / 2, 0);
    tri.lineTo(D / 2, 0);
    tri.lineTo(0, rise);
    tri.closePath();
    b.add(new THREE.ExtrudeGeometry(tri, { depth: 0.06, bevelEnabled: false }), M.plaster, [xs * (W / 2) - (xs > 0 ? 0 : 0.06), TOP, BZ], [0, Math.PI / 2, 0]);
    b.add(new THREE.BoxGeometry(0.05, 0.08, D * 0.9), M.timber, [xs * (W / 2 + 0.03), TOP + 0.04, BZ]);
    b.add(new THREE.BoxGeometry(0.05, rise * 0.9, 0.08), M.timber, [xs * (W / 2 + 0.03), TOP + rise * 0.45, BZ]);
    // หน้าต่างกลมใต้จั่ว
    b.add(new THREE.CircleGeometry(0.2, 24), M.warm, [xs * (W / 2 + 0.035), TOP + rise * 0.42, BZ], [0, xs * Math.PI / 2, 0]);
    b.add(new THREE.TorusGeometry(0.2, 0.035, 8, 24), M.timber, [xs * (W / 2 + 0.04), TOP + rise * 0.42, BZ], [0, xs * Math.PI / 2, 0]);
    glow.push({ p: new THREE.Vector3(xs * (W / 2 + 0.2), TOP + rise * 0.42, BZ), color: 0xffc46b });
  }
  // หลังคาแดง + หิมะหนาเป็นคลื่น + น้ำแข็งย้อย
  const slope = halfD / Math.cos(PITCH);
  for (const s of [-1, 1]) {
    const cz = BZ + s * (halfD / 2);
    const cy = TOP + rise - (halfD / 2) * Math.tan(PITCH) + 0.06;
    b.add(new THREE.BoxGeometry(W + 0.5, 0.11, slope), M.roof, [BX, cy, cz], [s * PITCH, 0, 0]);
    // หิมะคลุมเฉพาะครึ่งบนของหลังคา เห็นขอบแดงตรงชายคา
    const up = slope * 0.2;
    b.add(new THREE.BoxGeometry(W + 0.3, 0.12, slope * 0.62), M.snow, [BX, cy + 0.09 * Math.cos(PITCH) + up * Math.sin(PITCH), cz - s * (0.09 * Math.sin(PITCH) + up * Math.cos(PITCH))], [s * PITCH, 0, 0]);
    // ก้อนหิมะห้อยตามชายคา
    const eaveZ = BZ + s * halfD;
    const eaveY = TOP + rise - halfD * Math.tan(PITCH) + 0.12;
    for (let k = 0; k <= 12; k++) {
      const x = -W / 2 - 0.2 + (k / 12) * (W + 0.4);
      const r = 0.07 + ((k * 37) % 5) * 0.012;
      b.add(new THREE.SphereGeometry(r, 8, 6), M.snow, [x, eaveY - 0.02, eaveZ], [0, 0, 0], [1.3, 0.9, 1]);
      if (s > 0 && k % 2 === 0) b.add(new THREE.ConeGeometry(0.025, 0.16 + ((k * 13) % 4) * 0.05, 6), M.ice, [x + 0.05, eaveY - 0.14, eaveZ], [Math.PI, 0, 0]);
    }
  }
  // สันหลังคา
  b.add(new THREE.CylinderGeometry(0.1, 0.1, W + 0.5, 10), M.snow, [BX, TOP + rise + 0.12, BZ], [0, 0, Math.PI / 2]);
  // ปล่องไฟอิฐ หมวกหิมะ
  const CH: V3 = [0.95, TOP + rise * 0.55, BZ - 0.45];
  b.add(new THREE.BoxGeometry(0.46, 1.25, 0.46), M.brick, CH);
  b.add(new THREE.BoxGeometry(0.58, 0.1, 0.58), M.stone, [CH[0], CH[1] + 0.66, CH[2]]);
  b.add(new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.snow, [CH[0] - 0.08, CH[1] + 0.7, CH[2] + 0.1], [0, 0, 0], [1, 0.45, 0.9]);

  // ---------- ประตูโค้ง พวงหรีด หน้าต่าง ----------
  const DZ = front + 0.03;
  b.add(new THREE.BoxGeometry(0.82, 1.05, 0.06), M.door, [0, BASE + 0.52, DZ]);
  b.add(new THREE.CylinderGeometry(0.41, 0.41, 0.06, 20, 1, false, 0, Math.PI), M.door, [0, BASE + 1.05, DZ], [Math.PI / 2, 0, Math.PI / 2]);
  b.add(new THREE.TorusGeometry(0.41, 0.045, 6, 20, Math.PI), M.timber, [0, BASE + 1.05, DZ + 0.01]);
  for (const x of [-0.43, 0.43]) b.add(new THREE.BoxGeometry(0.08, 1.05, 0.08), M.timber, [x, BASE + 0.52, DZ + 0.01]);
  for (const y of [0.35, 0.75]) b.add(new THREE.BoxGeometry(0.7, 0.03, 0.02), M.timber, [0, BASE + y, DZ + 0.035]);
  b.add(new THREE.SphereGeometry(0.035, 8, 6), M.gold, [0.28, BASE + 0.55, DZ + 0.05]);
  // พวงหรีดเหนือประตู + โบว์แดง + เบอร์รี่
  b.add(new THREE.TorusGeometry(0.2, 0.07, 8, 20), M.leaf, [0, BASE + 1.18, DZ + 0.07]);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    b.add(new THREE.SphereGeometry(0.028, 6, 4), M.berry, [Math.cos(a) * 0.2, BASE + 1.18 + Math.sin(a) * 0.2, DZ + 0.13]);
  }
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.06, 0.02, 6, 12), M.berry, [s * 0.06, BASE + 0.98, DZ + 0.12], [0, 0, s * 0.5], [1.2, 0.8, 1]);
  // หน้าต่างโค้งสองบาน ไฟอุ่น กรอบไม้ กระบะดอกฮอลลี่
  for (const x of [-1.06, 1.06]) {
    b.add(new THREE.BoxGeometry(0.62, 0.56, 0.02), M.warm, [x, BASE + 0.98, front + 0.02]);
    b.add(new THREE.CylinderGeometry(0.31, 0.31, 0.02, 18, 1, false, 0, Math.PI), M.warm, [x, BASE + 1.26, front + 0.02], [Math.PI / 2, 0, Math.PI / 2]);
    for (const dx of [-0.31, 0.31]) b.add(new THREE.BoxGeometry(0.06, 0.6, 0.05), M.timber, [x + dx, BASE + 0.98, front + 0.04]);
    b.add(new THREE.BoxGeometry(0.035, 0.84, 0.04), M.timber, [x, BASE + 1.06, front + 0.045]);
    b.add(new THREE.BoxGeometry(0.62, 0.035, 0.04), M.timber, [x, BASE + 1.06, front + 0.045]);
    b.add(new THREE.TorusGeometry(0.31, 0.03, 6, 18, Math.PI), M.timber, [x, BASE + 1.26, front + 0.04]);
    b.add(new THREE.BoxGeometry(0.72, 0.14, 0.18), M.green, [x, BASE + 0.66, front + 0.1]);
    for (let k = 0; k < 6; k++) b.add(new THREE.SphereGeometry(0.055, 6, 5), k % 3 === 2 ? M.berry : M.leaf, [x - 0.28 + k * 0.11, BASE + 0.76, front + 0.12]);
    b.add(new THREE.BoxGeometry(0.74, 0.05, 0.2), M.snow, [x, BASE + 0.75, front + 0.1]);
    glow.push({ p: new THREE.Vector3(x, BASE + 1.05, front + 0.3), color: 0xffc46b });
  }
  // ไฟประดับตามชายคาหน้า
  const eaveFrontY = TOP + rise - halfD * Math.tan(PITCH) + 0.02;
  for (let k = 0; k <= 16; k++) {
    const x = -W / 2 - 0.15 + (k / 16) * (W + 0.3);
    const y = eaveFrontY - 0.08 - Math.sin((k / 16) * Math.PI * 4) ** 2 * 0.08;
    b.add(new THREE.SphereGeometry(0.045, 6, 4), M.bulbs[k % 4], [x, y, BZ + halfD + 0.02]);
  }
  // ซุ้มเสาลูกกวาดหน้าประตู + หลังคาเล็ก
  for (const x of [-0.68, 0.68]) {
    b.add(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 10), M.candy, [x, 0.85, front + 0.55]);
    b.add(new THREE.SphereGeometry(0.09, 8, 6), M.gold, [x, 1.75, front + 0.55]);
  }
  b.add(new THREE.BoxGeometry(1.6, 0.08, 0.7), M.roof, [0, 1.82, front + 0.3], [0.25, 0, 0]);
  b.add(new THREE.BoxGeometry(1.62, 0.1, 0.66), M.snow, [0, 1.89, front + 0.3], [0.25, 0, 0]);
  // พรมหน้าประตูและบันไดหิน
  b.add(new THREE.BoxGeometry(1.0, 0.12, 0.42), M.stone, [0, 0.06, front + 0.24]);
  b.add(new THREE.BoxGeometry(0.7, 0.02, 0.3), M.door, [0, 0.13, front + 0.24]);

  // ---------- โรงงานของขวัญข้างบ้าน ----------
  const FX = 2.18;
  const FZ = -0.85;
  b.add(new THREE.BoxGeometry(1.25, 1.35, 1.6), M.green, [FX, 0.675, FZ]);
  for (let k = 0; k < 6; k++) b.add(new THREE.BoxGeometry(1.27, 0.025, 1.62), M.timber, [FX, 0.12 + k * 0.23, FZ]);
  b.add(new THREE.BoxGeometry(1.5, 0.1, 1.9), M.roof, [FX + 0.05, 1.5, FZ], [0, 0, -0.32]);
  b.add(new THREE.BoxGeometry(1.48, 0.13, 1.82), M.snow, [FX + 0.04, 1.58, FZ], [0, 0, -0.32]);
  // หน้าต่างกลมใหญ่ + เฟืองทองเป็นตราโรงงาน
  b.add(new THREE.CircleGeometry(0.28, 24), M.warm, [FX, 0.78, FZ + 0.81]);
  b.add(new THREE.TorusGeometry(0.28, 0.045, 8, 24), M.gold, [FX, 0.78, FZ + 0.82]);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.07, 0.07, 0.04), M.gold, [FX + Math.cos(a) * 0.33, 0.78 + Math.sin(a) * 0.33, FZ + 0.82], [0, 0, a]);
  }
  glow.push({ p: new THREE.Vector3(FX, 0.78, FZ + 1.0), color: 0xffd27a });
  // สายพานกล่องของขวัญยื่นออกมาด้านหน้า
  b.add(new THREE.BoxGeometry(0.5, 0.06, 1.3), M.belt, [FX, 0.62, FZ + 1.4], [0.18, 0, 0]);
  for (const x of [-0.27, 0.27]) b.add(new THREE.BoxGeometry(0.04, 0.12, 1.3), M.gold, [FX + x, 0.66, FZ + 1.4], [0.18, 0, 0]);
  for (const z of [0.9, 1.9]) for (const x of [-0.22, 0.22]) b.add(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), M.timber, [FX + x, 0.3, FZ + z]);
  // ป้ายไม้หน้าบ้าน
  b.add(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 8), M.timber, [-2.74, 0.62, 1.73]);
  b.add(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 8), M.timber, [-1.33, 0.62, 2.2]);
  // ทางเดินโคมไฟ
  for (const [x, z] of [
    [-0.75, 1.2],
    [0.75, 1.2],
    [-0.85, 2.3],
    [0.85, 2.3],
  ] as [number, number][]) {
    b.add(new THREE.CylinderGeometry(0.035, 0.05, 0.75, 8), M.timber, [x, 0.375, z]);
    b.add(new THREE.BoxGeometry(0.16, 0.2, 0.16), M.warm, [x, 0.84, z]);
    b.add(new THREE.ConeGeometry(0.14, 0.12, 4), M.timber, [x, 1.0, z], [0, Math.PI / 4, 0]);
    glow.push({ p: new THREE.Vector3(x, 0.84, z), color: 0xffc46b });
  }
  // กองหิมะนุ่ม ๆ รอบฐานบ้าน
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    const rx = Math.cos(a) * 2.2;
    const rz = BZ + Math.sin(a) * 1.55;
    if (rz > front - 0.1 && Math.abs(rx) < 1.0) continue;
    b.add(new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.snow, [rx, -0.05, rz], [0, a, 0], [1.4, 0.45, 1]);
  }
  const baked = b.build(!opts.small);
  group.add(baked);

  // ป้ายชื่อ (แยกชิ้นเพราะใช้ภาพ)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), M.sign);
  sign.position.set(-2.05, 1.12, 1.95);
  sign.rotation.y = 0.32;
  group.add(sign);
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 0.05), M.timber);
  signBack.position.copy(sign.position).add(new THREE.Vector3(-0.012, 0, -0.03));
  signBack.rotation.copy(sign.rotation);
  group.add(signBack);

  // ---------- รถเลื่อนซานต้าจอดหน้าบ้าน พร้อมถุงของขวัญ ----------
  const sm = makeMats();
  const sleigh = buildSleighBody(sm);
  const sleighRoot = new THREE.Group();
  sleighRoot.add(sleigh.group);
  sleighRoot.scale.setScalar(0.62);
  sleighRoot.position.set(2.15, 0.02, 1.35);
  sleighRoot.rotation.y = -0.6;
  group.add(sleighRoot);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), M.sack);
  sack.scale.set(1, 1.15, 0.9);
  sack.position.set(2.05, 0.75, 1.3);
  group.add(sack);
  for (let k = 0; k < 3; k++) {
    const gift = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), [M.door, M.green, M.gold][k]);
    gift.position.set(2.0 + k * 0.12, 1.05 + (k % 2) * 0.05, 1.28 - k * 0.05);
    gift.rotation.set(0.2 * k, 0.5 * k, 0.1);
    group.add(gift);
  }

  // ---------- ของที่ขยับได้: ควันปล่องไฟ และกล่องบนสายพาน ----------
  const smokeMat = new THREE.SpriteMaterial({ map: opts.glowTex, color: 0xd8dde6, transparent: true, opacity: 0.0, depthWrite: false });
  const smoke: THREE.Sprite[] = [];
  for (let k = 0; k < (opts.small ? 4 : 7); k++) {
    const sp = new THREE.Sprite(smokeMat.clone());
    group.add(sp);
    smoke.push(sp);
  }
  const beltGifts: THREE.Mesh[] = [];
  const gm = [M.door, M.gold, M.green, M.berry];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), gm[k]);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.19, 0.04), M.gold);
    g.add(rib);
    group.add(g);
    beltGifts.push(g);
  }
  const CHTOP = new THREE.Vector3(CH[0], CH[1] + 0.75, CH[2]);
  glow.push({ p: CHTOP.clone().setY(CHTOP.y - 0.1), color: 0xff9a4a });

  return {
    group,
    glow,
    update: (t, reduced) => {
      smoke.forEach((sp, k) => {
        const life = ((t * 0.35 + k / smoke.length) % 1 + 1) % 1;
        const m = sp.material as THREE.SpriteMaterial;
        if (reduced) {
          m.opacity = 0;
          return;
        }
        sp.position.set(CHTOP.x + Math.sin(life * 5 + k) * 0.18 + life * 0.5, CHTOP.y + life * 2.4, CHTOP.z - life * 0.3);
        sp.scale.setScalar(0.35 + life * 1.3);
        m.opacity = Math.sin(life * Math.PI) * 0.45;
      });
      beltGifts.forEach((g, k) => {
        const u = reduced ? k / 3 : ((t * 0.18 + k / 3) % 1 + 1) % 1;
        // เลื่อนจากหน้าต่างโรงงานลงมาตามสายพาน แล้วหดหายตรงปลาย
        const z = FZ + 0.85 + u * 1.15;
        g.position.set(FX, 0.78 - (z - FZ - 0.85) * 0.18 + 0.02, z);
        g.rotation.set(0.18, 0, 0);
        g.scale.setScalar(u < 0.08 ? u / 0.08 : u > 0.9 ? Math.max(0.001, (1 - u) / 0.1) : 1);
      });
    },
    dispose: () => {
      tex.forEach((x) => x.dispose());
    },
  };
}
