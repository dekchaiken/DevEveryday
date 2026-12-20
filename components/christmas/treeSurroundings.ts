// ฉากรอบลานต้นคริสต์มาส: เสาไฟโบราณรอบลานพร้อมสายไฟห้อยระหว่างเสา ม้านั่งหันหาต้น
// ลูกบอลประดับยักษ์วางบนหิมะ ป่าสนหิมะเกาะเป็นกลุ่ม และเนินหิมะ
// ตำแหน่งทั้งหมดสุ่มแบบคงที่ ทุกเครื่องจึงเห็นเหมือนกัน และหลบทางเดินกับโซนคำอวยพร
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DECOR_SPOTS } from "@/lib/christmas/layout";
import { glowPoints } from "./glowPoints";
import { treeGeometry } from "./realScene";
import { sculptSnowMaterial } from "./sculptSnow";

type Opts = {
  glowTex: THREE.Texture;
  small: boolean;
  gate: { x: number; z: number }; // ประตูโซนคำอวยพร (ทางเดินจากต้นไปทิศนี้)
  blocked: (x: number, z: number, pad: number) => boolean; // ทางเดินหรือโซน ห้ามวางของ
};

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// ต้นสนหิมะเกาะ: ใบเป็นชั้นกรวยปลายห้อยลง 7 ชั้น ขอบหยักไม่ซ้ำกันแต่ละชั้น
// สีไล่ในชั้นเดียวกัน (โคนชั้นมืดเพราะถูกชั้นบนบัง ปลายกิ่งสว่าง) จึงเห็นเป็นพุ่มไม่ใช่กรวยแบน
// ทุกอย่างเก็บไว้ที่สีของจุดยอด ป่าทั้งป่าจึงยังวาดครั้งเดียว
function pineGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tmp = new THREE.Color();
  // ไล่สีตามความสูงภายในชิ้นนั้น ๆ: y0 สีล่าง y1 สีบน
  const paint = (g: THREE.BufferGeometry, lo: number, hi: number, y0: number, y1: number) => {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const cLo = new THREE.Color(lo);
    const cHi = new THREE.Color(hi);
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = Math.max(0, Math.min(1, (p.getY(i) - y0) / Math.max(1e-4, y1 - y0)));
      tmp.copy(cLo).lerp(cHi, k * k * (3 - 2 * k));
      col.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    return g;
  };
  // ขอบชั้นใบหยักเป็นแฉก และปลายกิ่งห้อยลงเล็กน้อย (rMax = รัศมีขอบนอกของชั้นนั้น)
  const shape = (g: THREE.BufferGeometry, amp: number, k: number, phase: number, rMax: number, droop: number) => {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const f = 1 + amp * Math.sin(a * k + phase) + amp * 0.5 * Math.sin(a * k * 2.3 + phase * 1.7);
      const nx = x * f;
      const nz = z * f;
      p.setX(i, nx);
      p.setZ(i, nz);
      // ยิ่งใกล้ขอบนอกยิ่งห้อยลง โคนกิ่งไม่ขยับ
      const rr = Math.hypot(nx, nz) / rMax;
      p.setY(i, p.getY(i) - droop * rr * rr);
    }
    g.computeVertexNormals();
    return g;
  };
  // ลำต้น: โผล่ใต้ชั้นล่างสุดให้เห็นว่าเป็นต้นไม้ ไม่ใช่กรวยตั้งพื้น
  parts.push(paint(new THREE.CylinderGeometry(0.065, 0.125, 0.78, 8).translate(0, 0.39, 0).toNonIndexed(), 0x2a1a0e, 0x5a3a20, 0, 0.78));
  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    // รัศมีแคบลงแบบโค้ง ไม่ใช่เส้นตรง ทรงจึงเป็นพุ่มสนไม่ใช่กรวยเดียว
    const r = 1.02 - Math.pow(k, 0.82) * 0.76;
    const h = 0.82 - k * 0.24;
    const y = 0.45 + k * 1.92;
    const droop = 0.16 * (1 - k * 0.45);
    // โคนชั้นมืด (ถูกชั้นบนบัง) ไล่ขึ้นไปสว่างที่ยอดชั้น และทั้งต้นยิ่งสูงยิ่งสว่างเพราะรับแสงมากกว่า
    const lo = [0x0e3320, 0x113823, 0x133d26, 0x154229, 0x17472c, 0x194c2f, 0x1b5132][t];
    const hi = [0x1f6038, 0x22673c, 0x256e40, 0x287544, 0x2b7b47, 0x2e824b, 0x31884e][t];
    const leaf = new THREE.ConeGeometry(r, h, 18, 2, true).translate(0, y + h / 2, 0);
    parts.push(paint(shape(leaf, 0.13, 7, t * 1.9, r, droop), lo, hi, y - droop, y + h).toNonIndexed());
    // หิมะเกาะบนชั้นใบ: กรวยเตี้ยทับส่วนบน ชั้นบน ๆ โดนหิมะมากกว่าเพราะไม่มีอะไรบัง
    const sr = r * (0.58 + k * 0.16);
    const sh = h * (0.3 + k * 0.12);
    const cap = new THREE.ConeGeometry(sr, sh, 18, 1, true).translate(0, y + h * 0.84, 0);
    parts.push(paint(shape(cap, 0.19, 7, t * 1.9 + 0.5, sr, droop * 0.5), 0xd9e6f2, 0xfbfdff, y + h * 0.7, y + h * 0.84 + sh / 2).toNonIndexed());
  }
  const merged = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return merged;
}

export function buildSurroundings(opts: Opts): { group: THREE.Group; update: (t: number, reduced: boolean) => void; dispose: () => void } {
  const { glowTex, small, gate, blocked } = opts;
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const G = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const M = <T extends THREE.Material>(m: T) => (mats.push(m), m);
  const r = rng(424242);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const gateA = Math.atan2(gate.z, gate.x);
  const angDiff = (a: number, b: number) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  };

  // ---------- เสาไฟโบราณรอบลาน และสายไฟห้อยโค้งระหว่างเสา ----------
  // ตำแหน่งทั้งหมดมาจาก DECOR_SPOTS ในผัง (ช่องใต้ของตกแต่งถูกสงวนไว้ ไม่ทับตุ๊กตา)
  const LAMP_H = 2.9;
  const lampSpots = DECOR_SPOTS.filter((d) => d.kind === "lamp").sort((a, b) => a.a - b.a);
  const lampAngles = lampSpots.map((d) => d.a);
  const N_LAMP = lampSpots.length;
  const lampPts = lampSpots.map((d) => new THREE.Vector2(d.x, d.z));
  const ironParts: THREE.BufferGeometry[] = [];
  const goldParts: THREE.BufferGeometry[] = [];
  const glassPos: THREE.Vector3[] = [];
  for (const p of lampPts) {
    ironParts.push(new THREE.CylinderGeometry(0.2, 0.26, 0.34, 10).translate(p.x, 0.17, p.y).toNonIndexed());
    ironParts.push(new THREE.CylinderGeometry(0.05, 0.075, LAMP_H, 8).translate(p.x, LAMP_H / 2, p.y).toNonIndexed());
    ironParts.push(new THREE.TorusGeometry(0.1, 0.02, 6, 14).rotateX(Math.PI / 2).translate(p.x, LAMP_H * 0.62, p.y).toNonIndexed());
    // แขนโคมสองข้างแบบเสาไฟถนนยุโรป
    for (const s of [-1, 1]) {
      const dir = new THREE.Vector2(-p.y, p.x).normalize().multiplyScalar(s);
      ironParts.push(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 6).rotateZ(Math.PI / 2).rotateY(-Math.atan2(dir.y, dir.x)).translate(p.x + dir.x * 0.25, LAMP_H - 0.05, p.y + dir.y * 0.25).toNonIndexed());
      const lx = p.x + dir.x * 0.5;
      const lz = p.y + dir.y * 0.5;
      ironParts.push(new THREE.ConeGeometry(0.17, 0.18, 6).translate(lx, LAMP_H + 0.27, lz).toNonIndexed());
      ironParts.push(new THREE.CylinderGeometry(0.1, 0.07, 0.05, 6).translate(lx, LAMP_H - 0.12, lz).toNonIndexed());
      goldParts.push(new THREE.SphereGeometry(0.035, 8, 6).translate(lx, LAMP_H + 0.4, lz).toNonIndexed());
      glassPos.push(new THREE.Vector3(lx, LAMP_H + 0.06, lz));
    }
    goldParts.push(new THREE.SphereGeometry(0.06, 10, 8).translate(p.x, LAMP_H + 0.1, p.y).toNonIndexed());
    // พวงหรีดเล็กที่เสา
    goldParts.push(new THREE.TorusGeometry(0.14, 0.03, 6, 16).translate(p.x, LAMP_H * 0.45, p.y).toNonIndexed());
  }
  const ironMesh = new THREE.Mesh(G(mergeGeometries(ironParts)!), M(new THREE.MeshStandardMaterial({ color: 0x1d2420, roughness: 0.45, metalness: 0.65 })));
  ironMesh.castShadow = true;
  const goldMesh = new THREE.Mesh(G(mergeGeometries(goldParts)!), M(new THREE.MeshStandardMaterial({ color: 0xd4a94a, roughness: 0.3, metalness: 0.85 })));
  ironParts.forEach((g) => g.dispose());
  goldParts.forEach((g) => g.dispose());
  group.add(ironMesh, goldMesh);
  const glass = new THREE.InstancedMesh(G(new THREE.BoxGeometry(0.16, 0.24, 0.16)), M(new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false })), glassPos.length);
  glassPos.forEach((p, i) => glass.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
  glass.frustumCulled = false;
  group.add(glass);
  const glowGeo = G(new THREE.BufferGeometry());
  glowGeo.setAttribute("position", new THREE.Float32BufferAttribute(glassPos.flatMap((p) => [p.x, p.y, p.z]), 3));
  const warm = new THREE.Color(0xffc46b);
  const lampGlow = glowPoints({ positions: glassPos.flatMap((p) => [p.x, p.y, p.z]), colors: glassPos.flatMap(() => [warm.r, warm.g, warm.b]), size: 1.6, map: glowTex, opacity: 0.7, twinkle: 0.12 });
  group.add(lampGlow.points);
  void glowGeo;

  // สายไฟห้อยระหว่างเสา (เว้นช่วงที่ทางเดินไปโซนลอดผ่าน)
  const bulbPos: THREE.Vector3[] = [];
  const bulbCol: THREE.Color[] = [];
  const COLS = [0xffd76a, 0xff5a6e, 0xfff1d0, 0x86efac, 0x7dd3fc];
  const wire: THREE.Vector3[][] = [];
  for (let i = 0; i < N_LAMP; i++) {
    const a = lampPts[i];
    const b = lampPts[(i + 1) % N_LAMP];
    const midA = Math.atan2(Math.sin(lampAngles[i]) + Math.sin(lampAngles[(i + 1) % N_LAMP]), Math.cos(lampAngles[i]) + Math.cos(lampAngles[(i + 1) % N_LAMP]));
    // เว้นช่วงทางเดินไปโซน และช่วงหน้ากล้องหลัก (ทิศ +z) ไม่ให้สายไฟพาดบังโคนต้น
    if (angDiff(midA, gateA) < 0.2 || angDiff(midA, Math.PI / 2) < 0.2) continue;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, LAMP_H - 0.25 - Math.sin(t * Math.PI) * 0.75, a.y + (b.y - a.y) * t));
    }
    wire.push(pts);
    for (let k = 1; k < 16; k++) {
      const p = pts[k].clone();
      p.y -= 0.05;
      bulbPos.push(p);
      bulbCol.push(new THREE.Color(COLS[(i * 3 + k) % COLS.length]));
    }
  }
  if (wire.length) {
    const wireGeo = mergeGeometries(wire.map((pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.008, 4, false)));
    if (wireGeo) group.add(new THREE.Mesh(G(wireGeo), M(new THREE.MeshBasicMaterial({ color: 0x1b2a22 }))));
  }
  const bulbs = new THREE.InstancedMesh(G(new THREE.SphereGeometry(0.045, 8, 6)), M(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), Math.max(1, bulbPos.length));
  bulbPos.forEach((p, i) => {
    bulbs.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z));
    bulbs.setColorAt(i, bulbCol[i]);
  });
  bulbs.frustumCulled = false;
  group.add(bulbs);
  const halos = glowPoints({ positions: bulbPos.flatMap((p) => [p.x, p.y, p.z]), colors: bulbCol.flatMap((c) => [c.r, c.g, c.b]), size: 0.5, map: glowTex });
  group.add(halos.points);

  // ---------- ม้านั่งไม้ขาเหล็กหันหาต้น วางระหว่างเสาไฟ ----------
  const benchWood: THREE.BufferGeometry[] = [];
  const benchIron: THREE.BufferGeometry[] = [];
  const benchSnow: THREE.BufferGeometry[] = [];
  for (const spot of DECOR_SPOTS.filter((d) => d.kind === "bench")) {
    const a = spot.a;
    const mtx = new THREE.Matrix4().compose(new THREE.Vector3(spot.x, 0, spot.z), q.setFromAxisAngle(up, Math.PI / 2 - a), new THREE.Vector3(1, 1, 1));
    for (let s = 0; s < 3; s++) benchWood.push(new THREE.BoxGeometry(1.5, 0.05, 0.12).translate(0, 0.44, -0.14 + s * 0.14).applyMatrix4(mtx).toNonIndexed());
    for (let s = 0; s < 2; s++) benchWood.push(new THREE.BoxGeometry(1.5, 0.11, 0.04).translate(0, 0.62 + s * 0.16, 0.24).applyMatrix4(mtx).toNonIndexed());
    for (const x of [-0.65, 0.65]) {
      benchIron.push(new THREE.BoxGeometry(0.05, 0.44, 0.44).translate(x, 0.22, 0).applyMatrix4(mtx).toNonIndexed());
      benchIron.push(new THREE.BoxGeometry(0.05, 0.42, 0.05).translate(x, 0.65, 0.26).applyMatrix4(mtx).toNonIndexed());
    }
    benchSnow.push(new THREE.BoxGeometry(1.4, 0.04, 0.36).translate(0.02, 0.485, 0).applyMatrix4(mtx).toNonIndexed());
  }
  const addMerged = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (!list.length) return;
    const m = new THREE.Mesh(G(mergeGeometries(list)!), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    list.forEach((g) => g.dispose());
  };
  addMerged(benchWood, M(new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.8 })));
  addMerged(benchIron, M(new THREE.MeshStandardMaterial({ color: 0x1d2420, roughness: 0.45, metalness: 0.6 })));
  addMerged(benchSnow, M(new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.55 })));

  // ---------- ลูกบอลประดับยักษ์วางบนหิมะเป็นกลุ่ม ----------
  const baubleCols = [0xc8102e, 0xd4a94a, 0x1f7a4d, 0x2f6fd6, 0xf2f2f2];
  const baubleMats = baubleCols.map((c) => M(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.06 })));
  const capMat = M(new THREE.MeshStandardMaterial({ color: 0xd4a94a, roughness: 0.3, metalness: 0.85 }));
  const ballGeo = G(new THREE.SphereGeometry(1, 32, 22));
  const capGeo = G(new THREE.CylinderGeometry(0.22, 0.28, 0.2, 14));
  const loopGeo = G(new THREE.TorusGeometry(0.14, 0.035, 8, 16));
  DECOR_SPOTS.filter((d) => d.kind === "baubles").forEach((spot, ci) => {
    const cx = spot.x;
    const cz = spot.z;
    [
      [0, 0, 0.62],
      [0.95, 0.35, 0.44],
      [-0.7, 0.55, 0.36],
    ].forEach(([dx, dz, s], k) => {
      const ball = new THREE.Group();
      const body = new THREE.Mesh(ballGeo, baubleMats[(ci * 2 + k) % baubleMats.length]);
      body.scale.setScalar(s);
      body.position.y = s * 0.92;
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.scale.setScalar(s);
      // ลูกบอลเอียงเล็กน้อยเหมือนวางทิ้งไว้บนหิมะ หัวโลหะจึงชี้ไปด้านข้าง
      cap.position.set(0, s * 1.88, 0);
      const loop = new THREE.Mesh(loopGeo, capMat);
      loop.scale.setScalar(s);
      loop.position.set(0, s * 2.02, 0);
      ball.add(body, cap, loop);
      ball.rotation.z = 0.25 + k * 0.2;
      ball.rotation.y = r() * Math.PI * 2;
      ball.position.set(cx + dx, -s * 0.12, cz + dz);
      ball.traverse((o) => {
        o.castShadow = true;
      });
      group.add(ball);
    });
  });

  // ---------- ป่าสนหิมะเกาะ: กลุ่มใหญ่รอบลาน และต้นเดี่ยวกระจายไกลออกไป ----------
  // ต้นสนพุ่มนุ่มมีกองหิมะปุยทับ แบบเดียวกับหมู่บ้านปั้นหิมะ (สามวัสดุ: ลำต้น ใบ หิมะ)
  const pineGeo = G(treeGeometry(2.9, 777));
  const snowOnPine = sculptSnowMaterial();
  snowOnPine.vertexColors = false;
  const pineMat = [
    M(new THREE.MeshStandardMaterial({ color: 0x4a3526, roughness: 0.95 })),
    M(new THREE.MeshPhysicalMaterial({ color: 0x24503a, roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color(0x5f8f72), sheenRoughness: 0.6 })),
    M(snowOnPine),
  ];
  const pineMtx: THREE.Matrix4[] = [];
  // ป่าสนเป็นกลุ่มตามจุดที่ผังสงวนไว้ที่ขอบลาน
  for (const g of DECOR_SPOTS.filter((d) => d.kind === "grove")) {
    const n = small ? 4 : 6;
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * (g.r - 0.8);
      const s = 1.2 + r() * 1.4;
      pineMtx.push(new THREE.Matrix4().compose(new THREE.Vector3(g.x + Math.cos(a) * d, 0, g.z + Math.sin(a) * d), q.setFromAxisAngle(up, r() * Math.PI * 2), new THREE.Vector3(s, s * (0.9 + r() * 0.3), s)));
    }
  }
  const pines = new THREE.InstancedMesh(pineGeo, pineMat, Math.max(1, pineMtx.length));
  pineMtx.forEach((mm, i) => pines.setMatrixAt(i, mm));
  pines.count = pineMtx.length;
  // แต่ละต้นเขียวเข้มอ่อนไม่เท่ากัน บางต้นอมฟ้า บางต้นอมเหลือง ป่าจึงไม่ใช่ต้นเดียวซ้ำกัน
  {
    const tint = new THREE.Color();
    for (let i = 0; i < pineMtx.length; i++) {
      const v = 0.82 + r() * 0.34;
      tint.setRGB(v * (0.94 + r() * 0.1), v, v * (0.92 + r() * 0.16));
      pines.setColorAt(i, tint);
    }
    if (pines.instanceColor) pines.instanceColor.needsUpdate = true;
  }
  pines.castShadow = true;
  pines.receiveShadow = true;
  group.add(pines);

  // ---------- เนินหิมะนุ่ม ๆ ใกล้ต้นสนและริมลาน ----------
  const moundGeo = G(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  const moundMtx: THREE.Matrix4[] = [];
  for (let k = 0; k < (small ? 24 : 40); k++) {
    const groves = DECOR_SPOTS.filter((d) => d.kind === "grove");
    const g = groves[k % groves.length];
    const a = r() * Math.PI * 2;
    const x = g.x + Math.cos(a) * g.r * 0.7;
    const z = g.z + Math.sin(a) * g.r * 0.7;
    const s = 0.6 + r() * 1.2;
    moundMtx.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -0.05, z), q.setFromAxisAngle(up, r() * 3), new THREE.Vector3(s * (1.2 + r()), s * 0.32, s)));
  }
  const moundSnow = sculptSnowMaterial();
  moundSnow.vertexColors = false;
  const mounds = new THREE.InstancedMesh(moundGeo, M(moundSnow), Math.max(1, moundMtx.length));
  moundMtx.forEach((mm, i) => mounds.setMatrixAt(i, mm));
  mounds.count = moundMtx.length;
  mounds.receiveShadow = true;
  group.add(mounds);

  function update(t: number, reduced: boolean) {
    halos.setTime(t, reduced);
    lampGlow.setTime(t, reduced);
  }
  function dispose() {
    halos.dispose();
    lampGlow.dispose();
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }
  return { group, update, dispose };
}
