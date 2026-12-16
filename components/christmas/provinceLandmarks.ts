// แลนด์มาร์กประจำจังหวัดแบบสามมิติ: สิ่งก่อสร้างหรือสัญลักษณ์ที่คนจังหวัดนั้นจำได้ วาดด้วยรูปทรงเรียบง่ายสไตล์เดียวกับฉาก
// ทุกชิ้นของแลนด์มาร์กหนึ่งแห่งรวมเป็นก้อนเดียว (วาดครั้งเดียวต่อเฟรม) ใช้วัสดุแบบ Basic ไล่สีเหมือนต้องไฟส่องจากด้านล่างยามค่ำ
// ไม่มีเงา ไม่มีหมอก และไม่ใช้วัสดุโปร่งแสงแบบหักเหแสง จึงแทบไม่เพิ่มภาระเครื่อง
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SceneKind } from "@/lib/christmas/rooms";
import type { Signature } from "@/lib/christmas/provinceLandmarks";

export type Col = number | [number, number]; // สีเดียว หรือไล่จากล่างขึ้นบน
type Built = { group: THREE.Group; update: (t: number, reduced: boolean) => void; dispose: () => void };

// ---------- จานสี: ของที่ต้องไฟยามค่ำ ล่างสว่างกว่าบน ----------
export const GOLD: Col = [0xffe08a, 0xc8902e];
const PALEGOLD: Col = [0xfff0c2, 0xe0b250];
export const WHITE: Col = [0xfffaf0, 0xc8d6ea];
export const CREAM: Col = [0xfbe9c6, 0xc9a77c];
const STONE: Col = [0xe9b48a, 0x7a5848];
export const LATERITE: Col = [0xd2774a, 0x5a2a1e];
export const BRICK: Col = [0xc9663e, 0x4a2018];
export const WOOD: Col = [0xa86a3a, 0x3e2414];
export const DARKWOOD: Col = [0x7a4a2a, 0x2a160c];
export const ROOF: Col = [0xd6452c, 0x7a1e16];
const GREENROOF: Col = [0x3fa070, 0x1c5038];
export const CONCRETE: Col = [0xdfe5ea, 0x7f8c98];
export const ROCK: Col = [0x1e2a26, 0x3c5246];
const SANDROCK: Col = [0xc98a5a, 0x5e3e2c];
export const FOREST: Col = [0x0e1f18, 0x24412f];
const WATER = 0x15304a;
export const WARM = 0xffd27a;
const RED: Col = [0xe2453a, 0x8a1a18];

// โครงทรงหมุน
export const PRANG: [number, number][] = [
  [1.0, 0], [1.0, 0.12], [0.82, 0.14], [0.82, 0.26], [0.66, 0.28], [0.62, 0.42], [0.5, 0.44], [0.46, 0.6], [0.36, 0.62], [0.34, 0.76], [0.24, 0.78], [0.18, 0.9], [0.08, 0.95], [0.03, 1.08], [0, 1.12],
];
export const BELL: [number, number][] = [
  [1.0, 0], [1.0, 0.08], [0.86, 0.1], [0.86, 0.18], [0.72, 0.2], [0.72, 0.28], [0.64, 0.3], [0.7, 0.4], [0.68, 0.5], [0.56, 0.6], [0.36, 0.66], [0.2, 0.68], [0.18, 0.76], [0.1, 0.8], [0.08, 0.95], [0.03, 1.05], [0, 1.1],
];
export const SPIRE: [number, number][] = [
  [1, 0], [0.8, 0.15], [0.9, 0.25], [0.6, 0.35], [0.5, 0.55], [0.3, 0.7], [0.18, 0.85], [0.06, 1], [0, 1.08],
];
const JAR: [number, number][] = [
  [0.55, 0], [0.75, 0.08], [0.95, 0.3], [1, 0.48], [0.9, 0.7], [0.62, 0.86], [0.5, 0.92], [0.55, 0.98], [0.5, 1], [0, 1],
];
const LOTUSBUD: [number, number][] = [
  [1, 0], [1, 0.05], [0.8, 0.07], [0.8, 0.14], [0.66, 0.16], [0.66, 0.24], [0.56, 0.26], [0.62, 0.42], [0.58, 0.56], [0.44, 0.68], [0.3, 0.78], [0.18, 0.86], [0.08, 0.94], [0, 1],
];

export function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// ---------- ชุดประกอบ: เก็บชิ้นส่วนในพิกัดของแลนด์มาร์ก (z บวก = หันเข้าหาลาน) แล้วรวมเป็นก้อนเดียว ----------
export class Kit {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, c: Col) {
    const n = g.index ? g.toNonIndexed() : g;
    // ของพวกนี้วาดด้วยวัสดุแบบไม่คิดแสงเลย (MeshBasicMaterial) เพื่อให้รวมเป็นก้อนเดียวและถูกมาก
    // แต่ถ้าสีไล่ตามความสูงอย่างเดียว ทุกด้านของกล่องที่ระดับเดียวกันจะสีเท่ากันเป๊ะ
    // มุมและสันจึงหายไปหมด เห็นเป็นก้อนดินน้ำมันแบน ๆ
    // จึงอบแสงลงไปในสีของจุดยอดตั้งแต่ตอนสร้าง: ด้านที่หันเข้าหาไฟหลักสว่าง ด้านล่างเข้ม
    // ไฟในฉากไม่ขยับ ค่าที่อบไว้จึงตรงตลอด และยังไม่เสียแรงตอนวาดแม้แต่นิดเดียว
    const nrm = n.getAttribute("normal") as THREE.BufferAttribute | undefined;
    const shade = new Float32Array(n.getAttribute("position").count).fill(1);
    // หิมะจับด้านที่หงายขึ้น เช่นหลังคา ยอดต้นสน หัวเสา เหมือนทุกอย่างอื่นในฉาก
    const frost = new Float32Array(shade.length);
    if (nrm) {
      // ทิศไฟหลักกับไฟขอบในฉากจริง (TreeScene: key 4,9,6 / rim -7,4,-5)
      const kx = 0.33, ky = 0.75, kz = 0.5; // normalize(4,9,6)
      const rx = -0.72, ry = 0.41, rz = -0.51; // normalize(-7,4,-5)
      for (let i = 0; i < shade.length; i++) {
        const x = nrm.getX(i), y = nrm.getY(i), z = nrm.getZ(i);
        const kd = Math.max(0, x * kx + y * ky + z * kz);
        const rd = Math.max(0, x * rx + y * ry + z * rz);
        const sky = 0.5 + 0.5 * y; // ฟ้าสว่างด้านบน พื้นสะท้อนอ่อน ๆ ด้านล่าง
        shade[i] = 0.58 + 0.34 * kd + 0.1 * rd + 0.14 * sky;
        // เฉพาะด้านที่เกือบหงายขึ้นตรง ๆ ด้านข้างไม่เอา ไม่งั้นทั้งชิ้นจะซีดไปหมด
        frost[i] = y > 0.62 ? Math.min(1, (y - 0.62) / 0.3) * 0.42 : 0;
      }
    }
    const snow = new THREE.Color(0xeef5fb);
    for (const k of Object.keys(n.attributes)) if (k !== "position") n.deleteAttribute(k);
    n.computeBoundingBox();
    const bb = n.boundingBox!;
    const [a, b] = typeof c === "number" ? [c, c] : c;
    const ca = new THREE.Color(a);
    const cb = new THREE.Color(b);
    const p = n.getAttribute("position") as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const span = Math.max(0.001, bb.max.y - bb.min.y);
    const t = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      t.copy(ca).lerp(cb, (p.getY(i) - bb.min.y) / span);
      const sh = shade[i];
      t.setRGB(Math.min(1, t.r * sh), Math.min(1, t.g * sh), Math.min(1, t.b * sh));
      if (frost[i] > 0) t.lerp(snow, frost[i]);
      col[i * 3] = t.r;
      col[i * 3 + 1] = t.g;
      col[i * 3 + 2] = t.b;
    }
    n.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push(n);
    return n;
  }
  private put(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) {
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return g;
  }
  // y คือระดับฐานของชิ้น (ยกเว้นลูกบอลที่ y คือจุดกึ่งกลาง)
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: Col, ry = 0) {
    return this.add(this.put(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), x, y, z, ry), c);
  }
  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, c: Col, seg = 12, open = false) {
    return this.add(this.put(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open).translate(0, h / 2, 0), x, y, z), c);
  }
  cone(r: number, h: number, x: number, y: number, z: number, c: Col, seg = 8, ry = 0) {
    return this.add(this.put(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), x, y, z, ry), c);
  }
  ball(r: number, x: number, y: number, z: number, c: Col, sx = 1, sy = 1, sz = 1, seg = 12) {
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.66))).scale(sx, sy, sz).translate(x, y, z), c);
  }
  dome(r: number, x: number, y: number, z: number, c: Col, sy = 1, seg = 14) {
    return this.add(new THREE.SphereGeometry(r, seg, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, sy, 1).translate(x, y, z), c);
  }
  lathe(profile: [number, number][], r: number, h: number, x: number, y: number, z: number, c: Col, seg = 12, ry = 0) {
    const g = new THREE.LatheGeometry(profile.map(([px, py]) => new THREE.Vector2(Math.max(0.0001, px * r), py * h)), seg);
    return this.add(this.put(g, x, y, z, ry), c);
  }
  // หลังคาจั่ว สันหลังคาตามแกน x (หมุนด้วย ry), y คือชายคา
  gable(w: number, d: number, h: number, x: number, y: number, z: number, c: Col, ry = 0) {
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    return this.add(this.put(g, x, y, z, ry), c);
  }
  // หลังคาทรงไทยซ้อนชั้น หน้าจั่วหันเข้าหาลาน (สันตามแกน z) พร้อมช่อฟ้าสีทองที่ปลายจั่ว
  thaiRoof(w: number, d: number, x: number, y: number, z: number, c: Col, tiers = 3) {
    const tones: Col[] = [c, [0x2f9a62, 0x1a5a3a], c];
    for (let k = 0; k < tiers; k++) {
      const ww = w * (1 - k * 0.2);
      const dd = d * (1 - k * 0.14);
      const h = ww * 0.6;
      const yy = y + k * h * 0.5;
      const zz = z - k * 0.9;
      this.gable(dd, ww + 0.5, h + 0.3, x, yy - 0.15, zz, [0x3fae70, 0x2a7a4e], Math.PI / 2); // ขอบหลังคาสีเขียว
      this.gable(dd + 0.1, ww, h, x, yy, zz, tones[k % tones.length], Math.PI / 2);
      if (k === tiers - 1) {
        // หน้าบันสีทองกับช่อฟ้าปลายจั่ว
        const s = new THREE.Shape();
        s.moveTo(-ww * 0.32, 0);
        s.lineTo(ww * 0.32, 0);
        s.lineTo(0, h * 0.64);
        s.closePath();
        this.add(new THREE.ShapeGeometry(s).translate(x, yy + 0.2, zz + dd / 2 + 0.12), GOLD);
        for (const sz of [-1, 1]) {
          const tip = new THREE.ConeGeometry(0.15 + w * 0.025, w * 0.2, 5);
          tip.rotateX(-sz * 0.5);
          this.add(this.put(tip, x, yy + h + w * 0.06, zz + (sz * dd) / 2), GOLD);
        }
      }
    }
  }
  // ก้อนเขาหรือเกาะ (ครึ่งทรงกลมบิดขอบให้ไม่กลมเกินไป)
  mound(rx: number, h: number, rz: number, x: number, y: number, z: number, c: Col, seed = 1) {
    const g = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const n = 1 + 0.12 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 7 + seed * 2);
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * (0.85 + 0.15 * n), p.getZ(i) * n);
    }
    return this.add(g.scale(rx, h, rz).translate(x, y, z), c);
  }
  // แท่งหิน (ภูเขาหินปูน หน้าผา) ผิวขรุขระ
  rock(rTop: number, rBot: number, h: number, x: number, y: number, z: number, c: Col, seed = 1) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, 10, 6);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const n = 1 + 0.22 * Math.sin(p.getY(i) * 0.8 + seed) + 0.14 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 3 + seed);
      p.setX(i, p.getX(i) * n);
      p.setZ(i, p.getZ(i) * n);
    }
    return this.add(g.translate(x, y + h / 2, z), c);
  }
  water(w: number, d: number, x: number, z: number) {
    return this.box(w, 0.2, d, x, -0.95, z, WATER);
  }
  // หน้าต่างไฟบนผนังด้านหน้า (แผ่นบาง ๆ ยื่นออกมาเล็กน้อย)
  windows(cols: number, rows: number, w: number, h: number, x: number, y: number, z: number, cw = 0.6, ch = 0.9, c: Col = WARM) {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) this.box(cw, ch, 0.12, x - w / 2 + (w / cols) * (i + 0.5), y + (h / rows) * j + (h / rows - ch) / 2, z, c);
  }
  build() {
    return mergeGeometries(this.parts, false)!;
  }
}

// ---------- เอฟเฟกต์เล็ก ๆ ที่ใช้ร่วมกัน ----------
type Fx = {
  glow: (color: number, size: number, x: number, y: number, z: number, opacity?: number) => THREE.Sprite;
  points: (n: number, color: number, size: number, place: (i: number, r: () => number) => THREE.Vector3, move?: (o: THREE.Vector3, b: THREE.Vector3, t: number, i: number) => void) => THREE.Points;
  extra: (m: THREE.Object3D) => void;
  tick: (u: (t: number, reduced: boolean) => void) => void;
};

// ---------- ส่วนประกอบที่ใช้ซ้ำ ----------
function seatedBuddha(k: Kit, x: number, y: number, z: number, s: number, c: Col) {
  k.cyl(3.4 * s, 3.8 * s, 0.7 * s, x, y, z, c, 16); // ฐานบัว
  k.cyl(3.9 * s, 3.4 * s, 0.6 * s, x, y + 0.7 * s, z, c, 16);
  k.ball(1, x, y + 2.1 * s, z + 0.3 * s, c, 4.2 * s, 0.9 * s, 2.4 * s); // ตักขัดสมาธิ
  for (const d of [-1, 1]) k.ball(1, x + d * 3.3 * s, y + 2 * s, z + 0.9 * s, c, 1.2 * s, 0.75 * s, 1.2 * s); // เข่า
  // พระวรกาย: เอวคอด อกผาย บ่ากว้าง
  const torso: [number, number][] = [[0.78, 0], [0.86, 0.22], [1.05, 0.55], [1.18, 0.82], [0.95, 0.95], [0.4, 1], [0, 1.02]];
  k.add(new THREE.LatheGeometry(torso.map(([px, py]) => new THREE.Vector2(px * 1.7 * s, py * 4.4 * s)), 14).scale(1, 1, 0.72).translate(x, y + 2.5 * s, z), c);
  k.cyl(0.42 * s, 0.5 * s, 0.9 * s, x, y + 6.8 * s, z, c, 10); // พระศอ
  k.ball(1, x, y + 8.4 * s, z, c, 0.92 * s, 1.08 * s, 0.92 * s); // พระเศียร
  for (const d of [-1, 1]) k.ball(1, x + d * 0.95 * s, y + 8.1 * s, z, c, 0.22 * s, 0.75 * s, 0.3 * s); // ใบหูยาว
  k.ball(0.55 * s, x, y + 9.4 * s, z, c); // พระเกตุมาลา
  k.cone(0.28 * s, 1.6 * s, x, y + 9.8 * s, z, c, 8); // พระรัศมีเปลว
  k.ball(1, x, y + 3.1 * s, z + 1.5 * s, c, 1.1 * s, 0.3 * s, 0.6 * s); // พระหัตถ์วางบนตัก
}
function chediLanna(k: Kit, x: number, y: number, z: number, s: number, c: Col) {
  k.cyl(3.2 * s, 3.4 * s, 1.2 * s, x, y, z, c, 8);
  k.cyl(2.7 * s, 2.9 * s, 1.1 * s, x, y + 1.2 * s, z, c, 8);
  k.cyl(2.2 * s, 2.4 * s, 1.0 * s, x, y + 2.3 * s, z, c, 8);
  k.lathe(BELL, 2.3 * s, 8.5 * s, x, y + 3.3 * s, z, c, 12);
  k.cyl(0.9 * s, 0.9 * s, 0.12 * s, x, y + 11.6 * s, z, c, 10); // ฉัตร
}
function animalLegs(k: Kit, x: number, z: number, w: number, d: number, h: number, r: number, c: Col) {
  for (const [dx, dz] of [[-w, -d], [w, -d], [-w, d], [w, d]]) k.cyl(r, r * 1.1, h, x + dx, -1, z + dz, c, 8);
}
function santaHat(k: Kit, x: number, y: number, z: number, s: number, tilt = 0.3) {
  const cone = new THREE.ConeGeometry(0.9 * s, 2 * s, 10).translate(0, s, 0).rotateZ(-tilt).translate(x, y, z);
  k.add(cone, [0xe23a3a, 0xb81c24]);
  k.cyl(0.95 * s, 0.95 * s, 0.35 * s, x, y - 0.1 * s, z, 0xffffff, 12);
  k.ball(0.32 * s, x + Math.sin(tilt) * 2 * s, y + Math.cos(tilt) * 2 * s, z, 0xffffff);
}

// ---------- แลนด์มาร์กแต่ละแบบ (ฐานอยู่ที่ y = 0 ของตัวเอง) ----------
type Maker = (k: Kit, fx: Fx, small: boolean) => void;

const MAKERS: Record<Signature, Maker> = {
  // หอนาฬิกาทองทรงล้านนา หน้าปัดสว่างสี่ด้าน
  clocktower: (k, fx) => {
    k.box(7, 1.4, 7, 0, 0, 0, GOLD);
    k.box(5, 6.5, 5, 0, 1.4, 0, GOLD);
    for (const [x, z, ry] of [[0, 2.56, 0], [2.56, 0, Math.PI / 2], [-2.56, 0, Math.PI / 2]] as const) {
      const face = new THREE.CylinderGeometry(1.6, 1.6, 0.15, 20).rotateX(Math.PI / 2);
      if (ry) face.rotateY(ry);
      k.add(face.translate(x, 6, z), 0xfff7e0);
    }
    k.box(0.15, 1.2, 0.1, 0, 6, 2.7, 0x3a2a10);
    k.box(0.9, 0.15, 0.1, 0.4, 6, 2.7, 0x3a2a10);
    k.cone(4.4, 2.4, 0, 7.9, 0, GOLD, 4, Math.PI / 4);
    k.box(3.4, 3, 3.4, 0, 9.6, 0, GOLD);
    k.cone(3.2, 2, 0, 12.6, 0, GOLD, 4, Math.PI / 4);
    k.lathe(SPIRE, 1.3, 8, 0, 14.2, 0, PALEGOLD, 8);
    fx.glow(0xffd27a, 26, 0, 7, 0, 0.45);
  },
  // กำแพงอิฐกับประตูเมือง หลังคาไทยบนซุ้มประตู
  citygate: (k, fx) => {
    k.box(34, 6, 3, 0, 0, 0, BRICK);
    for (let i = -16; i <= 16; i += 2.4) if (Math.abs(i) > 4.5) k.box(1.2, 1.2, 3, i, 6, 0, BRICK);
    k.box(9, 9, 4, 0, 0, 0.2, BRICK);
    k.box(4, 5.2, 0.2, 0, 0, 2.3, 0x1a0e08); // ช่องประตู
    k.ball(1, 0, 5.2, 2.3, 0x1a0e08, 2, 1.2, 0.1);
    k.box(10, 0.6, 5, 0, 9, 0.2, DARKWOOD);
    k.thaiRoof(9, 5.4, 0, 9.6, 0.2, ROOF, 2);
    for (const x of [-12, -6, 6, 12]) fx.glow(0xffc46b, 5, x, 1.5, 2.2, 0.9);
    fx.glow(0xffb05c, 30, 0, 4, 3, 0.35);
  },
  lannaviharn: (k, fx) => {
    k.box(14, 1.2, 20, 0, 0, 0, WHITE);
    k.box(10, 4, 16, 0, 1.2, 0, CREAM);
    k.windows(1, 1, 3, 3, 0, 1.4, 8.06, 2.4, 3, WARM);
    k.thaiRoof(12, 18, 0, 5, 0, ROOF, 3);
    chediLanna(k, 12, 0, -10, 1.7, GOLD);
    fx.glow(0xffc46b, 34, 6, 8, -6, 0.4);
  },
  // วัดไทใหญ่: หลังคาซ้อนแบบปราสาทหลายชั้นสีขาวขลิบทอง ริมหนองน้ำ
  burmese: (k, fx) => {
    k.water(40, 14, 0, 12);
    for (const [x, tiers, s] of [[-7, 7, 1], [8, 5, 0.85]] as const) {
      k.box(12 * s, 3.6 * s, 10 * s, x, 0, 0, WHITE);
      k.windows(4, 1, 10 * s, 3 * s, x, 0.4, 5 * s + 0.05, 1, 1.6, WARM);
      for (let i = 0; i < tiers; i++) {
        const w = (9 - i * 1.1) * s;
        const g = new THREE.ConeGeometry(w * 0.75, 1.6 * s, 4, 1).rotateY(Math.PI / 4).scale(1.3, 1, 1).translate(x, (3.6 + 0.8 + i * 1.55) * s, 0);
        k.add(g, i % 2 ? PALEGOLD : WHITE);
      }
      k.lathe(SPIRE, 0.7 * s, 5 * s, x, (3.6 + tiers * 1.55 + 0.4) * s, 0, GOLD, 8);
    }
    fx.glow(0xfff1c2, 36, 0, 6, 2, 0.35);
  },
  // วิหารจัตุรมุข หลังคาไขว้สองแนว บันไดนาค
  phumin: (k, fx) => {
    k.box(18, 1.4, 18, 0, 0, 0, WHITE);
    k.box(14, 4.4, 7, 0, 1.4, 0, CREAM);
    k.box(7, 4.4, 14, 0, 1.4, 0, CREAM);
    k.thaiRoof(8, 16, 0, 5.8, 0, ROOF, 3);
    for (let i = 0; i < 3; i++) k.gable(16 * (1 - i * 0.14), 8 * (1 - i * 0.16), 4.4 * (1 - i * 0.16), 0, 5.8 + i * 1.6, 0, ROOF);
    k.lathe(PRANG, 1.3, 6, 0, 11, 0, GOLD, 8);
    for (const s of [-1, 1]) {
      const body = new THREE.CylinderGeometry(0.35, 0.45, 9, 8).rotateX(Math.PI / 2 - 0.15).translate(s * 2.4, 1.3, 11);
      k.add(body, [0x6bd08a, 0xe8c45a]);
      k.ball(0.8, s * 2.4, 2.3, 15.2, GOLD);
    }
    fx.glow(0xffc46b, 34, 0, 6, 0, 0.4);
  },
  // คุ้มไม้สักสองชั้น หน้าจั่วหลายมุข ลายฉลุสีขาว
  teakhouse: (k, fx) => {
    k.box(18, 5, 10, 0, 0, 0, WOOD);
    k.box(18.4, 0.4, 10.4, 0, 5, 0, 0xf4ecdc);
    k.box(16, 4.6, 9, 0, 5.4, 0, WOOD);
    k.windows(6, 1, 16, 3.4, 0, 0.8, 5.06, 1.2, 1.8);
    k.windows(5, 1, 14, 3, 0, 6.2, 4.56, 1.2, 1.8);
    k.gable(17, 10, 4.2, 0, 10, 0, DARKWOOD);
    for (const x of [-5.5, 5.5]) {
      k.gable(4.5, 7, 4.2, x, 10, 2.6, DARKWOOD, Math.PI / 2);
      k.box(4.5, 0.25, 0.3, x, 10, 6.2, 0xf4ecdc);
    }
    k.box(3, 5, 3, 0, 0, 6, DARKWOOD); // บันไดหน้าบ้าน
    fx.glow(0xffc46b, 30, 0, 5, 3, 0.4);
  },
  // เขื่อนโค้งคอนกรีต ไฟประตูระบายน้ำ อ่างเก็บน้ำด้านหลัง ภูเขาขนาบสองข้าง
  dam: (k, fx) => {
    // กำแพงเขื่อนโค้งนูนไปทางอ่างเก็บน้ำ ต่อจากบล็อกคอนกรีตตามแนวโค้ง
    const R = 44;
    for (let i = -7; i <= 7; i++) {
      const th = i * 0.052;
      const x = Math.sin(th) * R;
      const z = R - Math.cos(th) * R;
      k.box(2.4, 14 - Math.abs(i) * 0.35, 3.2, x, -1, z, CONCRETE, -th);
      k.box(2.4, 0.7, 4, x, 13 - Math.abs(i) * 0.35, z, 0xeef3f6, -th);
    }
    k.box(32, 0.3, 18, 0, 11.6, -10, WATER);
    for (const sx of [-1, 1]) k.mound(15, 19, 14, sx * 24, -1, -4, FOREST, sx * 3);
    for (let i = -3; i <= 3; i++) k.box(1.4, 4, 0.4, i * 2.6, 0.4, 1.9 + Math.abs(i) * 0.03, [0xe8f6ff, 0x9ad0f0]);
    fx.points(15, 0xfff1c2, 1.6, (i) => {
      const th = (i - 7) * 0.052;
      return new THREE.Vector3(Math.sin(th) * R, 14.2 - Math.abs(i - 7) * 0.35, R - Math.cos(th) * R + 1.4);
    });
    fx.glow(0xbfe0ff, 40, 0, 4, 3, 0.3);
  },
  buddha: (k, fx) => {
    k.box(12, 2, 10, 0, -1, 0, WHITE);
    seatedBuddha(k, 0, 1, 0, 2.4, GOLD);
    fx.glow(0xffd27a, 46, 0, 13, 0, 0.42);
  },
  whitebuddha: (k, fx) => {
    k.mound(16, 5, 12, 0, -1, 0, FOREST, 2);
    k.box(10, 1.4, 8, 0, 3.4, 0, CREAM);
    seatedBuddha(k, 0, 4.8, 0, 2.1, WHITE);
    fx.glow(0xdff0ff, 44, 0, 15, 0, 0.4);
  },
  // ภูทอก: เขาหินทรายตั้งโดด สะพานไม้วนรอบหน้าผาเป็นชั้น ๆ
  phutok: (k, fx) => {
    k.rock(8, 10, 26, 0, -1, 0, [0x6a4a3a, 0x3a302a], 4);
    k.rock(4, 6, 18, -9, -1, -3, [0x5e4234, 0x33291f], 9);
    for (const [x, y, z, sc] of [[0, 25.5, 0, 7], [-9, 17.5, -3, 4]] as const) k.ball(1, x, y, z, FOREST, sc, 2.2, sc);
    for (const [y, r] of [[7, 10.2], [14, 9.4], [20, 8.6]] as const) {
      const ring = new THREE.TorusGeometry(r, 0.3, 4, 36).rotateX(Math.PI / 2).translate(0, y, 0);
      k.add(ring, WOOD);
    }
    fx.points(54, 0xffd27a, 1.2, (i) => {
      const lvl = [7, 14, 20][i % 3];
      const r = [10.2, 9.4, 8.6][i % 3];
      const a = (i / 18) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * r, lvl + 0.5, Math.sin(a) * r);
    });
    fx.glow(0xffb26b, 40, 0, 10, 4, 0.3);
  },
  // ปราสาทหินขอม: ฐานยกพื้น ปรางค์ประธาน ระเบียงคด สะพานนาค
  khmer: (k, fx) => {
    k.box(30, 1.6, 26, 0, -1, 0, STONE);
    k.box(24, 1.4, 20, 0, 0.6, 0, STONE);
    k.box(12, 6, 12, 0, 2, 0, STONE);
    k.lathe(PRANG, 5, 16, 0, 8, 0, STONE, 8, Math.PI / 8);
    for (const [x, z] of [[-9, 6], [9, 6], [-9, -6], [9, -6]]) k.lathe(PRANG, 2.2, 8, x, 2, z, STONE, 8, Math.PI / 8);
    for (const s of [-1, 1]) {
      k.box(9, 3.2, 2.4, s * 10, 2, 9, STONE);
      k.gable(9, 2.6, 1.6, s * 10, 5.2, 9, STONE);
    }
    k.box(6, 0.8, 10, 0, -1, 17, STONE); // สะพานนาค
    for (const s of [-1, 1]) k.box(0.6, 1.4, 10, s * 3, -0.2, 17, [0xf2c08e, 0x9a6a4e]);
    fx.glow(0xffb05c, 46, 0, 8, 6, 0.4);
  },
  // สนามฟุตบอลทรงชาม เสาไฟสูงสี่มุม
  stadium: (k, fx) => {
    const bowl = new THREE.CylinderGeometry(17, 13, 7, 36, 1, true).scale(1, 1, 0.72).translate(0, 2.5, 0);
    k.add(bowl, [0x1c3a6a, 0x2a5aa8]);
    k.add(new THREE.TorusGeometry(17, 0.4, 4, 40).rotateX(Math.PI / 2).scale(1, 1, 0.72).translate(0, 6, 0), 0xf3f6ff);
    k.add(new THREE.CylinderGeometry(13, 13, 0.3, 36).scale(1, 1, 0.72).translate(0, -0.9, 0), [0x48b04a, 0x48b04a]);
    for (const [x, z] of [[-15, 9], [15, 9], [-15, -9], [15, -9]]) {
      k.cyl(0.35, 0.5, 16, x, -1, z, CONCRETE, 6);
      k.box(3, 1.6, 0.6, x, 15, z, 0xfff8e0);
      fx.glow(0xffffff, 12, x, 15.8, z, 0.85);
    }
    fx.glow(0xdff4ff, 46, 0, 4, 0, 0.3);
  },
  // มอหินขาว: เสาหินตั้งเรียงบนเนินหญ้า
  stonepillars: (k, fx) => {
    k.mound(20, 3, 14, 0, -1, 0, [0x2d4a2a, 0x48663c], 5);
    const r = rng(7);
    for (let i = 0; i < 7; i++) {
      const h = 8 + r() * 11;
      k.rock(1.4 + r() * 1.2, 2 + r() * 1.4, h, -13 + i * 4.2 + (r() - 0.5) * 2, 0.5, (r() - 0.5) * 6, [0xe6e2d6, 0x8c8a80], i);
    }
    fx.glow(0xe8eeff, 40, 0, 8, 2, 0.3);
  },
  // ไดโนเสาร์คอยาวใส่หมวกซานต้า
  dinosaur: (k, fx) => {
    const G: Col = [0x7cc77a, 0x2f6b40];
    k.ball(1, 0, 8, 0, G, 7.5, 4.2, 4);
    animalLegs(k, 0, 0, 4.4, 2.2, 6, 1.1, G);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      k.ball(1.5 - t * 0.6, 6 + t * 7, 10 + t * 10 - t * t * 2, 0, G);
    }
    k.ball(1, 13.8, 18.4, 0, G, 1.8, 1.1, 1.1);
    k.ball(0.25, 14.6, 18.9, 0.8, 0x1a1a1a);
    santaHat(k, 13.4, 19.2, 0, 1.1, 0.5);
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      k.ball(1.9 - t * 1.6, -7 - t * 9, 7.5 - t * 5.5, 0, G);
    }
    fx.glow(0xbff0b0, 40, 2, 9, 2, 0.25);
  },
  // ภูกระดึง: ภูเขายอดตัด ไฟลานกางเต็นท์บนยอด
  mesa: (k, fx) => {
    k.rock(13, 17, 14, 0, -1, 0, [0x1d3a36, 0x3d6150], 6);
    const r = rng(9);
    for (let i = 0; i < 14; i++) k.cone(0.8 + r(), 2.6 + r() * 2, (r() - 0.5) * 20, 12.6, (r() - 0.5) * 14, FOREST, 6);
    fx.points(12, 0xffc46b, 1.6, (_, rr) => new THREE.Vector3((rr() - 0.5) * 18, 13.6, 2 + rr() * 6));
    fx.glow(0xffb26b, 26, 0, 14, 4, 0.3);
  },
  // พระธาตุนาดูน: ฐานสี่เหลี่ยมซ้อน องค์ระฆังขาว ยอดทอง
  nadun: (k, fx) => {
    k.box(16, 1.6, 16, 0, -1, 0, WHITE);
    k.box(12, 2, 12, 0, 0.6, 0, WHITE);
    k.box(9, 2, 9, 0, 2.6, 0, WHITE);
    k.lathe(BELL, 4.4, 12, 0, 4.6, 0, WHITE, 14);
    k.lathe(SPIRE, 1.1, 8, 0, 15.6, 0, GOLD, 8);
    fx.glow(0xfff1c2, 44, 0, 10, 0, 0.4);
  },
  // หอชมเมืองสูง: เสาคอนกรีต ห้องชมวิวทรงจาน ไฟแดงบนยอด
  obstower: (k, fx) => {
    k.cyl(3.5, 4.5, 3, 0, -1, 0, CONCRETE, 10);
    k.cyl(1.1, 1.8, 34, 0, 2, 0, CONCRETE, 10);
    k.cyl(3.8, 2.8, 2.4, 0, 26, 0, CONCRETE, 16);
    k.cyl(3.85, 3.85, 0.9, 0, 26.8, 0, 0xffe0a0, 16);
    k.cyl(4.4, 3.8, 0.8, 0, 28.4, 0, CONCRETE, 16);
    k.cone(0.5, 8, 0, 36, 0, 0x8a96a2, 6);
    const tip = fx.glow(0xff3b3b, 4, 0, 44.2, 0, 0.9);
    fx.tick((t) => ((tip.material as THREE.SpriteMaterial).opacity = Math.sin(t * 2.4) > 0.2 ? 0.95 : 0.2));
    fx.glow(0xffe0a0, 22, 0, 27, 0, 0.45);
  },
  // สะพานข้ามแม่น้ำ: พื้นสะพานบนตอม่อ เสาไฟเรียงตลอดแนว
  bridge: (k, fx, small) => {
    k.water(70, 12, 0, 0);
    k.box(66, 1.2, 4, 0, 5.2, 0, CONCRETE);
    for (let x = -30; x <= 30; x += 10) k.box(2.2, 6.2, 3, x, -1, 0, CONCRETE);
    for (let x = -32; x <= 32; x += 2) k.box(0.2, 1, 0.2, x, 6.4, 1.9, 0xcfd6dc);
    k.box(66, 0.2, 0.2, 0, 7.3, 1.9, 0xcfd6dc);
    fx.points(small ? 12 : 17, 0xfff1c2, 1.7, (i) => new THREE.Vector3(-32 + i * 4, 8.4, 1.9));
    fx.points(20, 0xffd27a, 0.9, (i, r) => new THREE.Vector3(-34 + i * 3.5, -0.7, 2 + r() * 4), (o, b, t, i) => o.set(b.x, b.y, b.z + Math.sin(t * 1.5 + i) * 0.4));
  },
  // พระธาตุพนม: ทรงบัวเหลี่ยมสูงสีขาว ยอดฉัตรทอง
  thatphanom: (k, fx) => {
    k.box(14, 1.6, 14, 0, -1, 0, WHITE);
    k.box(10, 4, 10, 0, 0.6, 0, WHITE);
    k.box(10.6, 0.5, 10.6, 0, 4.6, 0, GOLD);
    k.lathe(LOTUSBUD, 5.2, 20, 0, 5.1, 0, WHITE, 4, Math.PI / 4);
    // ลายทองคาดองค์พระธาตุเป็นช่วง ๆ
    for (const f of [0.06, 0.16, 0.42, 0.62]) {
      let r = 1;
      for (let j = 1; j < LOTUSBUD.length; j++)
        if (LOTUSBUD[j][1] >= f) {
          const [x0, y0] = LOTUSBUD[j - 1];
          const [x1, y1] = LOTUSBUD[j];
          r = x0 + ((x1 - x0) * (f - y0)) / Math.max(0.001, y1 - y0);
          break;
        }
      k.add(new THREE.CylinderGeometry(r * 5.2 + 0.15, r * 5.2 + 0.15, 0.7, 4).rotateY(Math.PI / 4).translate(0, 5.1 + f * 20, 0), GOLD);
    }
    k.lathe(SPIRE, 0.9, 6, 0, 24, 0, GOLD, 8);
    k.cyl(1.1, 1.1, 0.15, 0, 27.5, 0, GOLD, 10);
    fx.glow(0xfff1c2, 44, 0, 12, 0, 0.42);
  },
  // พญานาคโผล่จากแม่น้ำเป็นโค้ง ลูกไฟพญานาคลอยขึ้นจากน้ำ
  naga: (k, fx) => {
    k.water(54, 16, 0, 0);
    const N: Col = [0x4fbf7a, 0xf0cf5a];
    // ลำตัวโผล่เป็นโค้งจากน้ำสองช่วง แล้วยกคอขึ้นสูง
    for (const [x, r] of [[-17, 3.6], [-7, 4.2]] as const) k.add(new THREE.TorusGeometry(r, 1.35, 8, 16, Math.PI).translate(x, -0.9, 0), N);
    for (const [x, r] of [[-17, 3.6], [-7, 4.2]] as const)
      for (let i = 1; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        k.cone(0.4, 1.2, x + Math.cos(a) * r, -0.9 + Math.sin(a) * (r + 1.2), 0, GOLD, 4);
      }
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      k.ball(1.5 - t * 0.25, 1 + Math.sin(t * 2.2) * 3.4, -0.4 + t * 11, -t * 1.2, N, 1, 1, 1, 10);
      if (i > 0 && i < 10) k.cone(0.35, 1.3, 1 + Math.sin(t * 2.2) * 3.4 - 1.2, t * 11, -t * 1.2, GOLD, 4);
    }
    const hx = 3.2;
    const hy = 11.8;
    const hz = -1.2;
    k.ball(1, hx + 1.4, hy, hz, N, 2.6, 1.6, 1.9); // หัว
    k.box(2.6, 0.5, 2.2, hx + 3, hy - 1.3, hz, [0xffe08a, 0xffe08a]); // ขากรรไกรล่างอ้า
    // แผงหงอนแผ่เป็นพัด
    for (let i = 0; i < 7; i++) {
      const a = -0.9 + (i / 6) * 1.8;
      const g = new THREE.ConeGeometry(0.55, 4.6 - Math.abs(i - 3) * 0.5, 5).translate(0, 2.3, 0).rotateX(a).translate(hx, hy + 1, hz);
      k.add(g, GOLD);
    }
    for (const s of [-1, 1]) {
      k.ball(0.45, hx + 2.6, hy + 0.5, hz + s * 1.3, [0xff5a4a, 0xff2a2a]);
      fx.glow(0xff5a4a, 3, hx + 2.7, hy + 0.5, hz + s * 1.4, 0.9);
    }
    k.cone(0.9, 4, -22.6, -1, 0, N, 6); // ปลายหาง
    // บั้งไฟพญานาค: ลูกไฟสีชมพูแดงลอยขึ้นจากน้ำ
    fx.points(10, 0xff6a8a, 2.4, (i) => new THREE.Vector3(-20 + i * 4.5, 0, (i % 3) * 2 - 2), (o, b, t, i) => {
      const life = (t * 0.12 + i * 0.37) % 1;
      o.set(b.x + Math.sin(i + t * 0.4) * 0.5, -0.5 + life * 46, b.z);
    });
    fx.glow(0xb0ffc8, 34, -4, 4, 2, 0.25);
  },
  // พระมหาเจดีย์ทรงระฆังสีขาว ปลียอดทอง
  bigchedi: (k, fx) => {
    k.cyl(10, 11, 1.6, 0, -1, 0, WHITE, 16);
    k.cyl(8.4, 9.2, 1.6, 0, 0.6, 0, WHITE, 16);
    k.lathe(BELL, 7.2, 15, 0, 2.2, 0, WHITE, 16);
    k.lathe(SPIRE, 1.4, 12, 0, 17.4, 0, GOLD, 10);
    for (const [x, z] of [[-9, 9], [9, 9], [-9, -9], [9, -9]]) k.lathe(BELL, 1.4, 5, x, -1, z, WHITE, 10);
    fx.glow(0xfff1c2, 52, 0, 13, 0, 0.42);
  },
  goldchedi: (k, fx) => {
    k.box(18, 1.4, 18, 0, -1, 0, WHITE);
    chediLanna(k, 0, 0.4, 0, 2.2, GOLD);
    for (const [x, z] of [[-7, 7], [7, 7], [-7, -7], [7, -7]]) chediLanna(k, x, 0.4, z, 0.45, GOLD);
    fx.glow(0xffd27a, 50, 0, 12, 0, 0.45);
  },
  // พระปฐมเจดีย์: ฐานทักษิณกลมสองชั้น องค์ระฆังใหญ่สีส้มทอง
  orangechedi: (k, fx) => {
    const O: Col = [0xffb45a, 0xd06a22];
    k.cyl(14, 15, 2, 0, -1, 0, WHITE, 24);
    k.cyl(11.5, 12.5, 2, 0, 1, 0, WHITE, 24);
    k.lathe(BELL, 10, 20, 0, 3, 0, O, 20);
    k.lathe(SPIRE, 1.6, 10, 0, 22.5, 0, GOLD, 10);
    fx.glow(0xffb05c, 60, 0, 14, 0, 0.42);
  },
  // เทียนพรรษาแกะสลักบนรถแห่ เปลวไฟไหวบนยอด
  candle: (k, fx) => {
    k.box(16, 2, 10, 0, -1, 0, GOLD);
    k.box(12, 2, 7, 0, 1, 0, GOLD);
    for (const [x, z] of [[-6, 4], [6, 4], [-6, -3], [6, -3]]) {
      k.ball(1, x, 4.6, z, PALEGOLD, 1.1, 1.6, 1.1);
      k.ball(0.8, x, 6.6, z, PALEGOLD);
    }
    k.cyl(2.6, 3, 16, 0, 3, 0, [0xffcf6a, 0xe8a63a], 16);
    for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(2.8 - i * 0.05, 0.3, 5, 18).rotateX(Math.PI / 2).translate(0, 5 + i * 2.4, 0), GOLD);
    k.cone(0.5, 2.4, 0, 19, 0, [0xfff3b0, 0xff9a3a], 8);
    const flame = fx.glow(0xffb84a, 9, 0, 20.4, 0, 0.95);
    fx.tick((t, rd) => {
      if (!rd) flame.scale.setScalar(8 + Math.sin(t * 9) * 0.8 + Math.sin(t * 13.7) * 0.5);
    });
    fx.glow(0xffc46b, 40, 0, 9, 2, 0.4);
  },
  // ทะเลบัวแดงบนผิวน้ำ
  lotus: (k, fx) => {
    k.water(56, 22, 0, 0);
    const r = rng(19);
    for (let i = 0; i < 34; i++) {
      const x = (r() - 0.5) * 52;
      const z = (r() - 0.5) * 18;
      k.cyl(1.8 + r(), 1.8 + r(), 0.12, x + 1.2, -0.85, z + 0.8, [0x3c9a4a, 0x3c9a4a], 10);
      const s = 0.9 + r() * 0.5;
      // ดอกบัวบาน: กลีบชั้นนอกแผ่ออก กลีบในตูมขึ้น
      for (let j = 0; j < 6; j++) {
        const g = new THREE.ConeGeometry(0.42 * s, 1.5 * s, 4).translate(0, 0.75 * s, 0).rotateZ(0.7).rotateY((j / 6) * Math.PI * 2).translate(x, -0.75, z);
        k.add(g, [0xffb4cc, 0xe8457e]);
      }
      k.cone(0.5 * s, 1.3 * s, x, -0.75, z, [0xffd0de, 0xf06a98], 6);
      k.ball(0.22 * s, x, -0.55 + 0.4 * s, z, 0xffe07a);
    }
    fx.points(24, 0xff9ac4, 1.2, (_, rr) => new THREE.Vector3((rr() - 0.5) * 50, 0.6, (rr() - 0.5) * 16));
    fx.glow(0xff8fb4, 40, 0, 2, 0, 0.25);
  },
  // ฐานยิงบั้งไฟ บั้งไฟพุ่งขึ้นฟ้าเป็นระยะ
  rockets: (k, fx) => {
    for (const s of [-1, 1]) {
      k.cyl(0.25, 0.3, 24, s * 2.6, -1, 0, WOOD, 5);
      k.cyl(0.25, 0.3, 24, s * 2.6, -1, -3, WOOD, 5);
    }
    for (let y = 2; y < 22; y += 4) k.box(5.8, 0.3, 0.3, 0, y, -1.5, WOOD);
    for (const x of [-1.2, 1.2]) {
      k.cyl(0.6, 0.6, 9, x, 13, -1.5, [0xe2453a, 0x3a7ae2], 8);
      k.cone(0.7, 2, x, 22, -1.5, GOLD, 8);
    }
    const n = 3;
    fx.points(n * 12, 0xffd27a, 1.6, (i) => new THREE.Vector3(0, -50, 0), (o, _b, t, i) => {
      const rk = Math.floor(i / 12);
      const seg = i % 12;
      const life = (t * 0.16 + rk / n) % 1;
      const y = 22 + life * 70 - seg * 1.6;
      const lean = rk - 1;
      o.set(lean * life * 10 - seg * 0.12 * lean, y < 22 ? -50 : y, -1.5);
    });
    fx.glow(0xffc46b, 30, 0, 10, 0, 0.3);
  },
  // คางคกยักษ์ (อาคารพิพิธภัณฑ์พญาคันคาก)
  toad: (k, fx) => {
    const G: Col = [0x8ccf5a, 0x3c7a2a];
    k.ball(1, 0, 5, 0, G, 9, 6, 8);
    for (const s of [-1, 1]) {
      k.ball(1.8, s * 4, 10.4, 4, G);
      k.ball(1, s * 4, 10.8, 5.4, 0xfff3b0, 0.9, 0.9, 0.6);
      k.ball(0.5, s * 4, 10.9, 5.9, 0x1a1a1a);
      k.ball(1, s * 7, 1, 6, G, 2.4, 1.6, 3);
    }
    k.ball(1, 0, 5.4, 7.6, 0xffe08a, 5, 0.4, 0.4);
    k.windows(5, 1, 10, 1.6, 0, 2, 7.2, 1, 1.2);
    santaHat(k, 0, 10.4, 0, 2.2, 0.2);
    fx.glow(0xbff0a0, 34, 0, 6, 4, 0.3);
  },
  // พระปรางค์สามยอด ศิลาแลง เชื่อมด้วยระเบียง
  threeprang: (k, fx) => {
    k.box(30, 1.6, 10, 0, -1, 0, LATERITE);
    for (const x of [-9, 0, 9]) {
      k.box(6.4, 5, 6.4, x, 0.6, 0, LATERITE);
      k.lathe(PRANG, 3.2, 12, x, 5.6, 0, LATERITE, 8, Math.PI / 8);
    }
    for (const x of [-4.5, 4.5]) k.box(3, 3.6, 3, x, 0.6, 0, LATERITE);
    fx.glow(0xffa560, 44, 0, 8, 3, 0.42);
  },
  // มังกรจีนบนเสา ลำตัวเป็นคลื่น เกล็ดทอง ไข่มุกเรืองแสงข้างหน้า
  dragon: (k, fx) => {
    const R: Col = [0xffc94a, 0xd82a20];
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      pts.push(new THREE.Vector3(-16 + t * 30, 9 + Math.sin(t * Math.PI * 2.4) * 3.4, Math.cos(t * Math.PI * 2) * 2));
    }
    pts.forEach((p, i) => {
      const r = 1.6 - (i < 4 ? (4 - i) * 0.3 : 0); // หางเรียวลง
      k.ball(r, p.x, p.y, p.z, R, 1, 1, 1, 8);
      if (i % 2 === 0 && i > 2) k.cone(0.4, 1.4, p.x, p.y + r * 0.8, p.z, GOLD, 4);
    });
    for (const i of [3, 9, 15, 20]) k.cyl(0.22, 0.22, pts[i].y + 1, pts[i].x, -1, pts[i].z, DARKWOOD, 5);
    const h = pts[22];
    k.ball(1, h.x + 1.6, h.y + 0.6, h.z, R, 2.4, 1.6, 1.7);
    k.box(2.6, 0.7, 2, h.x + 3, h.y - 0.4, h.z, [0xffe08a, 0xffe08a]);
    for (const s of [-1, 1]) {
      const horn = new THREE.ConeGeometry(0.3, 2.6, 5).rotateZ(0.7).translate(h.x + 0.6, h.y + 2.4, h.z + s * 0.8);
      k.add(horn, GOLD);
      k.ball(0.32, h.x + 2.4, h.y + 1.3, h.z + s * 1.1, 0xfff3b0);
    }
    const pearl = fx.glow(0xfff1c2, 6, h.x + 7, h.y + 1, h.z, 0.95);
    fx.tick((t, rd) => {
      if (!rd) pearl.position.y = h.y + 1 + Math.sin(t * 1.6) * 0.8;
    });
    fx.glow(0xff8a5c, 40, 0, 9, 0, 0.3);
  },
  // พระพุทธรูปขาวห้าองค์เรียงซ้อน บนเนินเขา
  fivebuddha: (k, fx) => {
    k.mound(22, 6, 14, 0, -1, 0, FOREST, 8);
    k.box(30, 1.2, 8, 0, 4.4, 0, [0xf0d0a0, 0x9a7a5a]);
    for (let i = 0; i < 5; i++) seatedBuddha(k, -11 + i * 5.5, 5.6, -i * 0.8, 0.75 + i * 0.12, WHITE);
    fx.glow(0xdff0ff, 44, 0, 10, 0, 0.38);
  },
  // ชาละวันอ้าปาก กลางบึง
  crocodile: (k, fx) => {
    k.water(40, 14, 0, 2);
    const C: Col = [0x6a9a4a, 0x2a4a22];
    k.ball(1, 0, 1.6, 0, C, 8, 2.6, 3.6);
    for (let i = 0; i < 7; i++) k.ball(2.2 - i * 0.28, -8 - i * 2, 1.2 - i * 0.12, 0, C, 1.2, 1, 1);
    k.box(7, 1, 3.2, 10.5, 1.6, 0, C);
    const jaw = new THREE.BoxGeometry(7, 0.8, 3).translate(3.5, 0, 0).rotateZ(0.42).translate(7.5, 2.4, 0);
    k.add(jaw, C);
    for (let i = 0; i < 6; i++) k.cone(0.2, 0.6, 9 + i * 0.9, 2.5, 1.3, 0xffffff, 4);
    for (const s of [-1, 1]) k.ball(0.55, 7, 3.4, s * 1.2, [0xfff07a, 0xffd23a]);
    for (const [x, s] of [[4, 1], [4, -1], [-4, 1], [-4, -1]] as const) k.ball(1, x, 0.6, s * 3.6, C, 1.4, 0.9, 1.4);
    for (let i = 0; i < 8; i++) k.cone(0.45, 1, -6 + i * 2, 3.8, 0, C, 4);
    fx.glow(0xfff07a, 10, 7, 3.4, 1.4, 0.6);
    fx.glow(0xc8ffb0, 32, 0, 3, 2, 0.22);
  },
  // พระอุโบสถทรงไทย หลังคาซ้อนสามชั้น ช่อฟ้าทอง ผนังขาว
  viharn: (k, fx) => {
    k.box(16, 1.6, 24, 0, -1, 0, WHITE);
    k.box(11, 5.4, 20, 0, 0.6, 0, WHITE);
    for (let x = -4.5; x <= 4.5; x += 3) k.cyl(0.4, 0.45, 5.4, x, 0.6, 10.6, WHITE, 8);
    k.windows(1, 1, 3, 4, 0, 0.8, 10.06, 2.4, 3.6, WARM);
    k.thaiRoof(14, 23, 0, 6, 0, [0xf06a30, 0x9a2a1a], 3);
    fx.glow(0xffd27a, 44, 0, 8, 4, 0.4);
  },
  // ช้างสามเศียรบนอาคารทรงโดม สีทองแดง
  erawan: (k, fx) => {
    const B: Col = [0xe7a16a, 0x7a4226];
    k.cyl(11, 12, 3, 0, -1, 0, B, 20);
    k.dome(10, 0, 2, 0, B, 0.55, 20);
    k.ball(1, 0, 13, 0, B, 6.4, 4, 4);
    animalLegs(k, 0, 0, 3.6, 2.2, 0, 1, B);
    for (const [x, z] of [[-3.6, -2.2], [3.6, -2.2], [-3.6, 2.2], [3.6, 2.2]]) k.cyl(1, 1.1, 6, x, 6.5, z, B, 8);
    for (const [x, z] of [[0, 3.8], [-3.8, 2.6], [3.8, 2.6]] as const) {
      k.ball(2.2, x, 16.6, z, B);
      k.add(new THREE.CylinderGeometry(0.35, 0.7, 6, 8).rotateX(0.25).translate(x, 13, z + 0.9), B);
      for (const s of [-1, 1]) k.ball(1, x + s * 2, 16.6, z - 0.4, B, 0.25, 2, 1.6);
      k.cone(0.8, 2.2, x, 18.4, z, GOLD, 8);
    }
    fx.glow(0xffb070, 46, 0, 10, 0, 0.38);
  },
  // นาเกลือเป็นแปลง กองเกลือขาว กังหันลมหมุนช้า ๆ
  saltfarm: (k, fx) => {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) k.box(9, 0.2, 5, -23 + i * 9.4, -0.95, -5 + j * 5.4, i % 2 ? [0xb8d8ea, 0xb8d8ea] : [0x9cc4dc, 0x9cc4dc]);
    const r = rng(29);
    for (let i = 0; i < 12; i++) k.cone(1 + r() * 0.8, 1.6 + r(), -24 + r() * 48, -0.9, 9 + r() * 3, WHITE, 8);
    for (const x of [-16, 0, 16]) {
      k.cyl(0.25, 0.5, 10, x, -1, -12, DARKWOOD, 6);
      const blades = new THREE.Group();
      const bk = new Kit();
      for (let b = 0; b < 4; b++) bk.add(new THREE.BoxGeometry(0.8, 5, 0.1).translate(0, 2.5, 0).rotateZ((b * Math.PI) / 2), [0xfffaf0, 0xe2453a]);
      const bm = new THREE.Mesh(bk.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
      blades.add(bm);
      blades.position.set(x, 9, -11.6);
      fx.extra(blades);
      fx.tick((t, rd) => {
        if (!rd) bm.rotation.z = t * 0.8 + x;
      });
    }
    fx.glow(0xdff4ff, 40, 0, 2, 0, 0.25);
  },
  // ตลาดน้ำ: เรือแม่ค้าใส่งอบ ตะเกียงริมเรือ ห้องแถวไม้ริมคลอง
  floatingmarket: (k, fx) => {
    k.water(48, 12, 0, 4);
    for (let i = 0; i < 6; i++) {
      const x = -22 + i * 9;
      k.box(7, 5, 6, x, -1, -6, WOOD);
      k.gable(7.4, 7, 3, x, 4, -6, DARKWOOD);
      k.windows(2, 1, 5, 3, x, 0, -2.94, 1.6, 2.2);
    }
    const r = rng(37);
    for (let i = 0; i < 7; i++) {
      const x = -20 + i * 6.4 + r() * 2;
      const z = 2 + r() * 5;
      const boat = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(3, 0.9, 0.9).translate(x, -0.4, z);
      k.add(boat, [0x2a160c, 0x6a3a1e]);
      k.cone(0.9, 0.6, x - 0.8, 0.6, z, [0xf2d8a0, 0xd8b070], 8);
      k.ball(0.5, x - 0.8, 0.3, z, [0x3a6ac8, 0x3a6ac8]);
      k.ball(0.6, x + 1.2, -0.1, z, [0xffa23a, 0x6ac83a]);
    }
    fx.points(22, 0xffc46b, 1.5, (i, rr) => new THREE.Vector3(-22 + i * 2.1, 3 + rr() * 2, -2.6), (o, b, t, i) => o.set(b.x, b.y + Math.sin(t * 1.2 + i) * 0.15, b.z));
    fx.points(30, 0xd9ff7a, 0.6, (_, rr) => new THREE.Vector3((rr() - 0.5) * 44, 1 + rr() * 6, 2 + rr() * 6), (o, b, t, i) => o.set(b.x + Math.sin(t * 0.6 + i) * 1, b.y + Math.sin(t * 0.9 + i) * 0.5, b.z));
    fx.glow(0xffc46b, 34, 0, 3, 0, 0.3);
  },
  // มณฑปพระพุทธบาท: ยอดซ้อนชั้นสีทองบนฐานขาว
  mondop: (k, fx) => {
    k.box(20, 1.6, 20, 0, -1, 0, WHITE);
    k.box(15, 1.6, 15, 0, 0.6, 0, WHITE);
    k.box(10, 6, 10, 0, 2.2, 0, [0xfaf2e0, 0xe8c070]);
    for (let i = 0; i < 7; i++) {
      const w = 11 - i * 1.4;
      k.box(w, 1.2, w, 0, 8.2 + i * 1.5, 0, i % 2 ? GOLD : [0x3fa070, 0x2a7050]);
    }
    k.lathe(SPIRE, 1.3, 9, 0, 18.7, 0, GOLD, 8, Math.PI / 4);
    fx.glow(0xffd27a, 46, 0, 12, 0, 0.42);
  },
  // พระนอนองค์ใหญ่สีทองบนแท่นยาว
  recline: (k, fx) => {
    k.box(40, 2, 11, 0, -1, 0, WHITE);
    k.box(40.6, 0.5, 11.6, 0, 1, 0, GOLD);
    // พระวรกายตะแคงขวา ยาวตามแนวนอน สูงพอเห็นจากลาน
    k.ball(1, 2, 4.8, 0, GOLD, 15, 3.4, 2.6);
    k.ball(1, -10.4, 6.4, 0, GOLD, 3.2, 3.6, 2.8); // ช่วงไหล่
    k.box(5, 3.6, 4.4, -16.2, 1.5, 0, [0xe2453a, 0xb81c24]); // หมอนอิง
    k.ball(2.4, -15.6, 8.8, 0.4, GOLD); // พระเศียร
    k.ball(0.9, -15.4, 11.2, 0.4, GOLD);
    k.cone(0.5, 2, -15.3, 11.6, 0.4, GOLD, 8);
    k.ball(1, 16.6, 3.4, 0.6, GOLD, 1.6, 1.8, 2.4); // พระบาทซ้อน
    fx.glow(0xffd27a, 50, 0, 6, 2, 0.42);
  },
  // เขาที่มีบันไดไฟขึ้นถึงวัดบนยอด
  hillstairs: (k, fx) => {
    k.mound(18, 16, 14, 0, -1, 0, FOREST, 11);
    k.box(6, 1, 5, 0, 14.4, 0, WHITE);
    k.box(4, 2.4, 3.6, 0, 15.4, 0, CREAM);
    k.thaiRoof(4.6, 4.6, 0, 17.6, 0, ROOF, 2);
    k.lathe(BELL, 1, 4, 3.6, 15.4, -1, WHITE, 10);
    const steps = 40;
    fx.points(steps, 0xffd27a, 1, (i) => {
      const t = i / (steps - 1);
      const x = Math.sin(t * Math.PI * 3) * 4 * (1 - t);
      const y = -0.4 + t * 15;
      const z = 13.4 * Math.sqrt(Math.max(0, 1 - Math.pow(y / 16, 2))) + 0.6;
      return new THREE.Vector3(x, y, z);
    });
    fx.glow(0xffd27a, 26, 0, 17, 0, 0.5);
  },
  // พระพิฆเนศปางนอนสีชมพู
  ganesha: (k, fx) => {
    const P: Col = [0xf8b2c2, 0xc0607a];
    k.box(30, 2, 12, 0, -1, 0, WHITE);
    k.ball(1, 2, 5, 0, P, 9, 4, 4.6);
    k.ball(1, 9, 3.6, 0, P, 5, 2.4, 3.6);
    k.ball(3.6, -8.4, 7.6, 0.6, P);
    for (const s of [-1, 1]) k.ball(1, -8.6, 7.6, 0.6 + s * 3.2, P, 2.2, 2.8, 0.4);
    for (let i = 0; i < 6; i++) k.ball(1 - i * 0.1, -10.8 - i * 0.6, 6 - i * 1.1, 1.4 + i * 0.4, P);
    k.cone(1.8, 4.4, -8.4, 10.6, 0.6, GOLD, 8);
    k.box(2.4, 0.4, 3, -3, 9.2, 0, GOLD);
    fx.glow(0xffb0c8, 44, 0, 6, 2, 0.35);
  },
  // อาสนวิหารแบบโกธิก ยอดแหลมคู่ หน้าต่างกุหลาบ
  cathedral: (k, fx) => {
    const W: Col = [0xf6efe0, 0xb8b0a8];
    k.box(10, 11, 22, 0, -1, -6, W);
    k.gable(22, 10.4, 5, 0, 10, -6, [0x5a6a8a, 0x3a4a6a], Math.PI / 2);
    k.box(13, 15, 3, 0, -1, 5, W);
    for (const s of [-1, 1]) {
      k.box(4, 20, 4, s * 5.4, -1, 5, W);
      k.cone(2.6, 12, s * 5.4, 19, 5, [0x6a7a9a, 0x2a3a5a], 4, Math.PI / 4);
      k.box(1, 4, 0.12, s * 5.4, 9, 7.06, WARM);
    }
    k.add(new THREE.CylinderGeometry(2, 2, 0.2, 18).rotateX(Math.PI / 2).translate(0, 9, 6.6), [0xffe0a0, 0xff9a5a]);
    k.box(2.6, 4.4, 0.12, 0, -1, 6.56, WARM);
    for (let z = -14; z <= 2; z += 4) k.box(0.12, 4, 1.2, 5.06, 2, z, WARM);
    fx.glow(0xffe0a0, 46, 0, 10, 4, 0.38);
  },
  // ตึกเจ้าพระยาอภัยภูเบศร: อาคารสองชั้นแบบยุโรป หอกลางยอดโดม
  mansion: (k, fx) => {
    const Y: Col = [0xfbe6b0, 0xc8a46a];
    k.box(26, 9, 9, 0, -1, 0, Y);
    k.windows(9, 2, 24, 8, 0, -0.4, 4.56, 1.1, 2.4);
    k.cone(15, 4, 0, 8, 0, [0x6a4a3a, 0x3a2a22], 4, Math.PI / 4).scale(1, 1, 0.42);
    k.box(6, 15, 6, 0, -1, 2, Y);
    k.windows(1, 2, 3, 10, 0, 1, 5.06, 1.6, 3);
    k.dome(3.4, 0, 14, 2, [0x9ac8b0, 0x5a8a7a], 1.1);
    k.cone(0.4, 3, 0, 17.6, 2, GOLD, 6);
    fx.glow(0xffe0a0, 40, 0, 6, 4, 0.38);
  },
  // ปราสาทสัจธรรม: อาคารไม้แกะสลัก ยอดปรางค์ไม้หลายยอด
  sanctuary: (k, fx) => {
    k.box(26, 2, 26, 0, -1, 0, DARKWOOD);
    k.box(18, 8, 18, 0, 1, 0, WOOD);
    k.thaiRoof(16, 16, 0, 9, 0, WOOD, 2);
    k.box(8, 8, 8, 0, 9, 0, WOOD);
    k.lathe(PRANG, 4, 16, 0, 17, 0, [0xb87a44, 0x5a3418], 8, Math.PI / 8);
    for (const [x, z] of [[-9, 9], [9, 9], [-9, -9], [9, -9]]) k.lathe(PRANG, 2.2, 11, x, 9, z, [0xb87a44, 0x5a3418], 8, Math.PI / 8);
    k.windows(5, 1, 16, 4, 0, 2.6, 9.06, 1.4, 3);
    fx.glow(0xffb05c, 52, 0, 12, 0, 0.38);
  },
  // สะพานข้ามแม่น้ำแคว: โครงเหล็กโค้งดำต่อกันหลายช่วง รถไฟไฟสว่างวิ่งข้าม
  kwaibridge: (k, fx, small) => {
    k.water(76, 14, 0, 0);
    const span = 12;
    for (let i = -3; i <= 3; i++) k.box(2, 6, 3, i * span, -1, 0, CONCRETE);
    for (let i = -3; i < 3; i++) {
      const x0 = i * span;
      for (const z of [-1.4, 1.4]) {
        k.box(span, 0.6, 0.4, x0 + span / 2, 5, z, [0x2a2e34, 0x1a1c20]);
        let px = x0;
        let py = 5.6;
        for (let s = 1; s <= 8; s++) {
          const x = x0 + (span * s) / 8;
          const y = 5.6 + Math.sin((Math.PI * s) / 8) * 4;
          const len = Math.hypot(x - px, y - py);
          const seg = new THREE.BoxGeometry(len, 0.35, 0.35).rotateZ(Math.atan2(y - py, x - px)).translate((x + px) / 2, (y + py) / 2, z);
          k.add(seg, [0x2a2e34, 0x2a2e34]);
          if (s < 8) k.box(0.25, y - 5.6, 0.25, x, 5.6, z, [0x2a2e34, 0x2a2e34]);
          px = x;
          py = y;
        }
      }
    }
    // รถไฟ: ขบวนเล็กวิ่งไปกลับ
    const tk = new Kit();
    for (let c = 0; c < (small ? 3 : 4); c++) {
      tk.box(4.4, 2.2, 2, c * 4.8, 0, 0, [0x7a2a1e, 0x4a1a12]);
      tk.windows(3, 1, 3.6, 1, c * 4.8, 0.7, 1.02, 0.7, 0.7);
    }
    const train = new THREE.Mesh(tk.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    train.position.set(-40, 5.6, 0);
    fx.extra(train);
    fx.tick((t, rd) => {
      const p = rd ? 0.3 : ((t * 0.035) % 1.4) - 0.2;
      train.position.x = -46 + p * 70;
      train.visible = p > -0.1 && p < 1.25;
    });
    fx.glow(0xffd27a, 30, 0, 6, 2, 0.25);
  },
  // พระนครคีรี: เขาสามยอด เจดีย์ขาว พระที่นั่ง และพระปรางค์
  hillpalace: (k, fx) => {
    for (const [x, h, s] of [[-16, 11, 1], [0, 14, 2], [16, 12, 3]] as const) k.mound(11, h, 10, x, -1, 0, FOREST, s);
    k.lathe(BELL, 2.2, 8, -16, 9.6, 0, WHITE, 12);
    k.box(8, 3.4, 5, 0, 12.6, 0, WHITE);
    k.windows(4, 1, 7, 2.6, 0, 13, 2.56, 0.9, 1.6);
    k.gable(8.4, 5.6, 2.6, 0, 16, 0, ROOF);
    k.lathe(PRANG, 1.8, 8, 16, 10.6, 0, WHITE, 8, Math.PI / 8);
    fx.points(30, 0xffd27a, 1.1, (i) => new THREE.Vector3(-26 + i * 1.8, 0.8 + Math.max(0, 9 - Math.abs(((i * 1.8) % 16) - 8)) * 0.9, 8));
    fx.glow(0xfff1c2, 50, 0, 10, 0, 0.32);
  },
  // โอ่งมังกรราชบุรี หลายใบหลายขนาด
  jars: (k, fx) => {
    const J: Col = [0x8a4a22, 0x3a1a0e];
    for (const [x, z, s] of [[0, 0, 1.4], [-9, 3, 1], [9, 3, 1.1], [-4.5, 7, 0.7], [5, 7.5, 0.65], [-15, -2, 0.8], [15, -2, 0.85]] as const) {
      k.lathe(JAR, 4.4 * s, 11 * s, x, -1, z, J, 16);
      k.add(new THREE.TorusGeometry(4.35 * s, 0.35 * s, 5, 24).rotateX(Math.PI / 2).translate(x, -1 + 5.3 * s, z), [0xffd23a, 0xe8a020]);
      for (let i = 0; i < 3; i++) k.ball(0.7 * s, x + Math.cos(i * 2.1) * 4.3 * s, -1 + 6.6 * s, z + Math.sin(i * 2.1) * 4.3 * s, GOLD, 1.6, 0.6, 1.6);
    }
    fx.glow(0xffb05c, 40, 0, 6, 3, 0.32);
  },
  // มัสยิดกลาง: โดมเขียวใหญ่ หอคอยสี่มุม สระน้ำสะท้อนด้านหน้า
  mosque: (k, fx) => {
    k.water(30, 8, 0, 14);
    k.box(24, 1.2, 20, 0, -1, 0, WHITE);
    k.box(18, 7, 14, 0, 0.2, 0, WHITE);
    for (let x = -6; x <= 6; x += 3) k.box(1.4, 3.6, 0.12, x, 1.2, 7.06, WARM);
    k.cyl(5.2, 5.2, 2.4, 0, 7.2, 0, WHITE, 18);
    k.dome(5.4, 0, 9.6, 0, [0x3fb87a, 0x1f7a4e], 1.15, 18);
    k.cone(0.4, 3, 0, 15.6, 0, GOLD, 6);
    for (const s of [-1, 1]) k.dome(2.4, s * 6.4, 7.2, 4, [0x3fb87a, 0x1f7a4e], 1.1);
    for (const [x, z] of [[-11, 9], [11, 9], [-11, -9], [11, -9]]) {
      k.cyl(0.8, 1, 17, x, -1, z, WHITE, 10);
      k.cyl(1.2, 1.2, 0.6, x, 12, z, WHITE, 10);
      k.dome(1, x, 16, z, [0x3fb87a, 0x1f7a4e], 1.3, 10);
      k.cone(0.15, 1.4, x, 17.2, z, GOLD, 4);
    }
    fx.glow(0xdff4e0, 48, 0, 8, 4, 0.36);
  },
  // เขาอกทะลุ: ยอดเขาที่มีช่องทะลุให้เห็นดาว
  holemountain: (k, fx) => {
    k.rock(4, 13, 26, 0, -1, 0, ROCK, 12);
    k.ball(1, 0, 19, 5.2, 0x5a86c0, 2.2, 2.6, 0.3);
    fx.glow(0xdff4ff, 5, 0, 19, 5.8, 0.95);
    fx.glow(0xbfe0ff, 18, 0, 19, 5.6, 0.45);
    k.mound(12, 4, 8, -14, -1, 4, FOREST, 3);
    k.mound(10, 3, 8, 14, -1, 4, FOREST, 6);
  },
  // นางเงือกทองบนโขดหิน ริมหาดสมิหลา
  mermaid: (k, fx) => {
    k.mound(12, 6, 9, 0, -1, 0, [0x2a3436, 0x6a7678], 4);
    const M: Col = [0xffe9a0, 0xd8a040];
    // หางโค้งพาดลงข้างโขดหิน ปลายหางแผ่เป็นครีบ
    const tail = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 8, 0), new THREE.Vector3(-3, 6.4, 1.2), new THREE.Vector3(-6.4, 5.4, 2), new THREE.Vector3(-9, 6.2, 2.4), new THREE.Vector3(-10.4, 8, 2.4)]);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const p = tail.getPoint(t);
      k.ball(1.7 - t * 1.2, p.x, p.y, p.z, M, 1, 1, 1, 10);
    }
    for (const r of [-0.7, 0.7]) k.add(new THREE.ConeGeometry(1.2, 3.6, 4).translate(0, 1.8, 0).rotateZ(r).scale(1, 1, 0.35).translate(-10.6, 8.6, 2.4), M);
    k.ball(1, 0.3, 10.6, 0, M, 1.35, 2.4, 1.05); // ลำตัว
    k.ball(1.25, 0.5, 13.9, 0.2, M); // ศีรษะ
    k.ball(1, -0.5, 12.2, -0.4, M, 1.2, 3, 0.9); // ผมยาวสยายด้านหลัง
    k.add(new THREE.CylinderGeometry(0.35, 0.4, 3.6, 6).translate(0, 1.8, 0).rotateZ(-0.5).translate(1.2, 11.6, 0.6), M); // แขนยกหวีผม
    k.add(new THREE.CylinderGeometry(0.35, 0.4, 3, 6).translate(0, -1.5, 0).rotateZ(0.6).translate(-0.8, 11.6, 0.6), M);
    fx.glow(0xffd27a, 34, 0, 10, 2, 0.45);
  },
  // ตู้ไปรษณีย์ยักษ์เบตง สีแดง
  mailbox: (k, fx) => {
    k.box(7, 1.6, 7, 0, -1, 0, CONCRETE);
    k.cyl(2.6, 2.8, 12, 0, 0.6, 0, RED, 20);
    k.cyl(3, 3, 0.8, 0, 12.6, 0, RED, 20);
    k.dome(2.8, 0, 13.4, 0, RED, 0.5, 20);
    k.box(2.4, 0.5, 0.3, 0, 9.4, 2.66, 0x1a0808);
    k.box(2, 1.4, 0.15, 0, 6.6, 2.75, 0xfff6e0);
    santaHat(k, 0, 14.6, 0, 1.6, 0.35);
    fx.glow(0xffb0a0, 30, 0, 7, 3, 0.4);
  },
  // พระบรมธาตุไชยา: อิฐแดงทรงศรีวิชัย ยอดเล็กรายรอบทุกชั้น ปลียอดทอง
  srivijaya: (k, fx) => {
    k.box(20, 1.6, 20, 0, -1, 0, BRICK);
    k.box(12, 7, 12, 0, 0.6, 0, BRICK);
    for (let lv = 0; lv < 3; lv++) {
      const w = 10 - lv * 2.6;
      const y = 7.6 + lv * 3;
      k.box(w, 3, w, 0, y, 0, BRICK);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [1, 0], [-1, 0], [0, -1]]) k.lathe(BELL, 0.6, 2.2, (x * w) / 2, y + 3, (z * w) / 2, BRICK, 8);
    }
    k.lathe(SPIRE, 1.2, 7, 0, 16.6, 0, GOLD, 8);
    fx.glow(0xffa560, 44, 0, 9, 2, 0.4);
  },
  // เจดีย์กลางน้ำบนเกาะเล็ก
  waterchedi: (k, fx) => {
    k.water(42, 22, 0, 0);
    k.cyl(8, 8.6, 1.4, 0, -1, 0, WHITE, 18);
    chediLanna(k, 0, 0.4, 0, 1.6, [0xfff0c2, 0xe8b850]);
    fx.points(36, 0xfff1c2, 0.9, (_, rr) => new THREE.Vector3((rr() - 0.5) * 38, -0.7, (rr() - 0.5) * 20), (o, b, t, i) => o.set(b.x, b.y + Math.sin(t * 2 + i) * 0.05, b.z));
    fx.glow(0xffd27a, 40, 0, 9, 0, 0.42);
  },
  // เขาตะปู: แท่งหินปูนตั้งโดดกลางอ่าว ฐานเล็กยอดใหญ่ และเขาพิงกันด้านหลัง
  nailrock: (k, fx) => {
    k.rock(4.4, 1.8, 20, 0, -1, 0, [0x1c2822, 0x3a5244], 3);
    k.ball(1, 0, 19, 0, FOREST, 4.6, 1.6, 4.6);
    const lean = new THREE.CylinderGeometry(4, 7, 20, 10, 4).rotateZ(0.35).translate(16, 8, -12);
    k.add(lean, ROCK);
    k.add(new THREE.CylinderGeometry(3.6, 6.5, 18, 10, 4).rotateZ(-0.2).translate(24, 7.5, -14), ROCK);
  },
  // วัดถ้ำเสือ: เขาหินปูนสูง บันไดไฟซิกแซก พระพุทธรูปทองบนยอด
  tigercave: (k, fx) => {
    k.rock(8, 12, 26, 0, -1, 0, [0x1e2c28, 0x3e5648], 7);
    k.box(6, 1, 6, 0, 24.6, 0, WHITE);
    seatedBuddha(k, -1, 25.6, 0, 0.6, GOLD);
    k.lathe(BELL, 1, 4, 2, 25.6, -1, GOLD, 10);
    fx.points(48, 0xffd27a, 1, (i) => {
      const t = i / 47;
      const y = t * 25;
      const r = 12 - (12 - 8) * (y / 26) + 0.8;
      const a = Math.PI / 2 + Math.sin(t * Math.PI * 5) * 0.32;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    });
    fx.glow(0xffd27a, 26, 0, 27, 0, 0.55);
  },
  // ช้างสุรินทร์สามเชือก ตัวหน้าชูงวงใส่หมวกซานต้า
  elephants: (k, fx) => {
    const E: Col = [0x9aa4b4, 0x4a5262];
    for (const [x, s, up] of [[0, 1.3, true], [-12, 1, false], [11, 0.9, false]] as const) {
      k.ball(1, x, 6 * s, 0, E, 5 * s, 3.6 * s, 3.2 * s);
      animalLegs(k, x, 0, 3 * s, 1.8 * s, 4.6 * s, 1 * s, E);
      k.ball(2.4 * s, x + 5 * s, 8 * s, 0, E);
      for (const z of [-1, 1]) k.ball(1, x + 4.4 * s, 8 * s, z * 2.4 * s, E, 0.3 * s, 2 * s, 1.6 * s);
      const trunk = new THREE.CylinderGeometry(0.4 * s, 0.8 * s, 6 * s, 8).translate(0, -3 * s, 0).rotateZ(up ? -2.4 : -0.25).translate(x + 7 * s, 7.4 * s, 0);
      k.add(trunk, E);
      k.box(4.4 * s, 0.3 * s, 6 * s, x, 9.4 * s, 0, [0xe2453a, 0xffd23a]);
      if (up) santaHat(k, x + 5 * s, 10 * s, 0, 1.4 * s, 0.4);
    }
    fx.glow(0xdfe8ff, 40, 0, 8, 2, 0.28);
  },
  // พระพุทธรูปขาวในถ้ำบนภูเขา
  cavebuddha: (k, fx) => {
    k.rock(10, 16, 22, 0, -1, -2, ROCK, 5);
    k.ball(1, 0, 12, 12, 0x0c0a0e, 6, 6.4, 0.6);
    seatedBuddha(k, 0, 6.6, 11.8, 0.9, WHITE);
    fx.glow(0xfff1c2, 22, 0, 11, 13, 0.55);
    fx.points(26, 0xffd27a, 1, (i) => new THREE.Vector3(-14 + i * 0.6, -0.6 + i * 0.27, 14 - i * 0.05));
  },
  // เรือหลวงประดับไฟจากหัวถึงท้าย
  warship: (k, fx) => {
    const S: Col = [0x8a96a6, 0x5a6676];
    k.box(30, 3.4, 6, 0, -1, 0, S);
    k.add(new THREE.ConeGeometry(3, 7, 4).rotateZ(-Math.PI / 2).rotateX(Math.PI / 4).scale(1, 0.8, 1.4).translate(18.4, 0.7, 0), S);
    k.box(10, 4, 4.4, -2, 2.4, 0, S);
    k.box(5, 3, 3.6, -3, 6.4, 0, S);
    k.windows(5, 1, 9, 1.2, -2, 3.6, 2.26, 0.9, 0.7);
    k.cyl(0.3, 0.4, 12, -3, 9.4, 0, S, 6);
    k.box(3, 1.4, 2.8, 8, 2.4, 0, S);
    k.box(4, 0.5, 0.5, 10.4, 3, 0, S);
    fx.points(26, 0xfff1c2, 1.3, (i) => {
      const t = i / 25;
      const x = -15 + t * 34;
      const y = x < -3 ? 2.4 + ((x + 15) / 12) * 18.4 : 20.8 - ((x + 3) / 22) * 18.4;
      return new THREE.Vector3(x, y, 0);
    });
    fx.glow(0xdfe8ff, 36, 0, 6, 2, 0.3);
  },
  // หมู่บ้านชาวประมงบนเสาเหนือน้ำ สะพานไม้ ไฟตะเกียง
  stiltvillage: (k, fx) => {
    k.water(50, 14, 0, 2);
    k.box(44, 0.4, 2, 0, 1.6, 6, WOOD);
    for (let i = 0; i < 6; i++) {
      const x = -20 + i * 8;
      const z = (i % 2) * -3;
      for (const [dx, dz] of [[-2.4, -2], [2.4, -2], [-2.4, 2], [2.4, 2]]) k.cyl(0.18, 0.18, 3.4, x + dx, -1, z + dz, DARKWOOD, 5);
      k.box(5.6, 3.6, 5, x, 2.4, z, WOOD);
      k.gable(6.2, 6, 2.4, x, 6, z, i % 2 ? [0x3a6a8a, 0x2a4a5a] : [0x8a3a2a, 0x5a2218]);
      k.box(1.4, 1.4, 0.12, x + 1.2, 3.6, z + 2.56, WARM);
    }
    fx.points(16, 0xffc46b, 1.6, (i) => new THREE.Vector3(-21 + i * 2.8, 3.4, 6.4), (o, b, t, i) => o.set(b.x, b.y + Math.sin(t * 1.4 + i) * 0.06, b.z));
    fx.glow(0xffc46b, 34, 0, 3, 4, 0.3);
  },
  // น้ำตกไหลลงจากหน้าผา ละอองน้ำเรืองแสง
  waterfall: (k, fx) => {
    // หน้าผาทรงโดมสูง สายน้ำไหลแนบไปตามหน้าผาลงแอ่งน้ำ
    k.mound(13, 19, 9, 0, -1, -4, [0x1a2622, 0x2e4038], 2);
    for (let y = 0; y < 17; y += 0.9) {
      const z = -4 + 9 * Math.sqrt(Math.max(0, 1 - Math.pow((y + 1.6) / 19, 2))) + 0.35;
      k.box(3.2 - y * 0.06, 1.6, 0.3, 0, y - 1, z, [0xdff4ff, 0xffffff]);
    }
    k.water(26, 10, 0, 9);
    fx.points(36, 0xdff4ff, 1, (i) => new THREE.Vector3((i % 5) * 0.7 - 1.4, 0, 0), (o, b, t, i) => {
      const life = (t * 0.45 + i * 0.137) % 1;
      const y = 16 - life * 16;
      o.set(b.x, y, -4 + 9 * Math.sqrt(Math.max(0, 1 - Math.pow((y + 1.6) / 19, 2))) + 0.8);
    });
    fx.glow(0xdff4ff, 22, 0, 0.5, 6, 0.5);
  },
};

// ตำแหน่งบนขอบฟ้า: ช่องแรกเยื้องขวาของต้นไม้ (เห็นได้ทั้งจอแนวตั้งและแนวนอน) ช่องสองอยู่ฝั่งซ้าย
const BACK = -Math.PI / 2;
// ช่อง 2–4 อยู่ด้านข้างและด้านหลังลาน เห็นเมื่อหมุนกล้องรอบต้นไม้
const SLOTS = [
  { a: BACK + 0.2, r: 88 },
  { a: BACK - 0.52, r: 92 },
  { a: BACK + 1.55, r: 84 },
  { a: BACK - 1.7, r: 84 },
  { a: BACK + Math.PI, r: 88 },
];
export type LandmarkItem = { sig: Signature; slot: number; scale: number };
// จุดที่แลนด์มาร์กตั้งอยู่ (ไว้ให้ของประกอบฉากหลบ)
export function landmarkSpots(items: LandmarkItem[]) {
  return items.map((it) => {
    const s = SLOTS[it.slot];
    return { x: Math.cos(s.a) * s.r, z: Math.sin(s.a) * s.r, r: 24 * it.scale };
  });
}
// แลนด์มาร์กที่อยู่บนน้ำเองแล้ว ไม่ต้องมีเกาะรองในฉากทะเล
const ON_WATER = new Set<Signature>(["bridge", "naga", "lotus", "floatingmarket", "waterchedi", "stiltvillage", "kwaibridge", "warship", "burmese", "crocodile", "saltfarm"]);

export function buildProvinceLandmarks(items: LandmarkItem[], kind: SceneKind, small: boolean): Built {
  const group = new THREE.Group();
  group.name = "province-landmarks";
  const updates: ((t: number, r: boolean) => void)[] = [];
  const glowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.25, "rgba(255,255,255,0.65)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });

  items.forEach(({ sig, slot: si, scale }, i) => {
    const make = MAKERS[sig];
    const slot = SLOTS[si];
    if (!make || !slot) return;
    const holder = new THREE.Group();
    holder.scale.setScalar(scale);
    const px = Math.cos(slot.a) * slot.r;
    const pz = Math.sin(slot.a) * slot.r;
    holder.position.set(px, 0, pz);
    holder.rotation.y = Math.atan2(-px, -pz);
    const k = new Kit();
    // ฉากดอย: ตั้งบนเนินเขาให้พ้นแนวเขาใกล้ลาน ฉากทะเล: มีเกาะหินรองถ้าแลนด์มาร์กไม่ได้อยู่บนน้ำ
    let lift = 0;
    if (kind === "hills") {
      k.mound(26, 8, 20, 0, -3, 0, FOREST, i + 3);
      lift = 4;
    } else if (kind === "sea" && !ON_WATER.has(sig)) {
      k.mound(22, 4, 18, 0, -1.2, 0, [0x1a2a28, 0x3a5040], i + 5);
      lift = 1.6;
    }
    const inner = new Kit();
    const fx: Fx = {
      glow: (color, size, x, y, z, opacity = 0.8) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        s.scale.setScalar(size);
        s.position.set(x, y + lift, z);
        holder.add(s);
        return s;
      },
      points: (n, color, size, place, move) => {
        const r = rng(n * 13 + color);
        const base: THREE.Vector3[] = [];
        const pos = new Float32Array(n * 3);
        for (let j = 0; j < n; j++) {
          const v = place(j, r);
          base.push(v);
          pos.set([v.x, v.y + lift, v.z], j * 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        pts.frustumCulled = false;
        holder.add(pts);
        if (move) {
          const tmp = new THREE.Vector3();
          updates.push((t, rd) => {
            if (rd) return;
            for (let j = 0; j < n; j++) {
              move(tmp, base[j], t, j);
              pos[j * 3] = tmp.x;
              pos[j * 3 + 1] = tmp.y + lift;
              pos[j * 3 + 2] = tmp.z;
            }
            geo.attributes.position.needsUpdate = true;
          });
        }
        return pts;
      },
      extra: (m) => {
        m.position.y += lift;
        holder.add(m);
      },
      tick: (u) => updates.push(u),
    };
    make(inner, fx, small);
    for (const g of inner.parts) g.translate(0, lift, 0);
    k.parts.push(...inner.parts);
    holder.add(new THREE.Mesh(k.build(), mat));
    group.add(holder);
  });

  return {
    group,
    update: (t, r) => updates.forEach((u) => u(t, r)),
    dispose: () =>
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mt = m.material as THREE.Material | undefined;
        mt?.dispose();
      }),
  };
}
