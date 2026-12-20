// ลานเทศกาลคริสต์มาส: ถนนไฟสี่สายจากลานต้นไม้ถึงทางรถไฟ และจุดเด่นรอบลาน
// ชิงช้าสวรรค์ ม้าหมุน ลานสเก็ตน้ำแข็ง ตลาดคริสต์มาส กองของขวัญยักษ์ ลูกแก้วหิมะยักษ์ คอกกวางเรนเดียร์ สวนไฟ
// ตำแหน่งมาจาก lib/christmas/layout.ts (สงวนช่องไว้แล้ว ไม่ทับตุ๊กตาหรือบ้านหิมะ)
// ความลื่น: แต่ละจุดรวมชิ้นตามวัสดุ เสาไฟ/ซุ้ม/แสงพื้นใช้ InstancedMesh และ Points
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AVENUE_ANGLES, AVENUE_FROM, AVENUE_TO, PLAZA_FEATURES, PLAZA_R, type PlazaFeature } from "@/lib/christmas/layout";
import { buildReindeer, makeMats } from "./sleighModel";
import { buildSantaHouse } from "./santaHouse";
import { buildSkaterModel } from "./skateRink";
import { ICE_R, RINK_R, iceY } from "./rinkShape";
import { buildHouse } from "./exclusiveHouse";
import { buildItemModel } from "./decorItems";
import { realBrass, realHay, realIron, realPaint, realWood } from "./realMats";
import { snowSurface } from "./zoneScenery";

type Upd = (t: number, reduced: boolean) => void;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const tm = new THREE.Matrix4();
const tq = new THREE.Quaternion();
const te = new THREE.Euler();
class Bake {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    tm.compose(V(...p), tq.setFromEuler(te.set(...r)), V(...s));
    g = g.applyMatrix4(tm);
    const l = this.parts.get(mat) ?? [];
    l.push(g);
    this.parts.set(mat, l);
  }
  build(shadow = false) {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const m = mergeGeometries(list, false);
      if (!m) continue;
      const mesh = new THREE.Mesh(m, mat);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      grp.add(mesh);
    }
    this.parts.clear();
    return grp;
  }
}
// ท่อเชื่อมจุด a ไป b
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, radial = 6) {
  const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), radial);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}
function stripeTex(a: string, b: string, n = 8, vertical = true) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? b : a;
    if (vertical) g.fillRect((i * 128) / n, 0, 128 / n + 1, 128);
    else g.fillRect(0, (i * 128) / n, 128, 128 / n + 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function cobbleTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b7aa96";
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const ox = (y % 2) * 8;
      g.fillStyle = ["#c9bda8", "#a99b85", "#bfb19b", "#d3c8b4"][(x * 7 + y * 3) % 4];
      g.beginPath();
      g.roundRect(x * 16 + ox - 8 + 1.5, y * 16 + 1.5, 13, 13, 4);
      g.fill();
    }
  // หิมะโรยบาง ๆ
  g.fillStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 60; i++) g.fillRect((i * 53) % 128, (i * 97) % 128, 3, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// สร้างแบบแบ่งช่วง: ส่ง yieldTo เข้ามาแล้วจะพักให้เบราว์เซอร์วาดเฟรมหลังสร้างเสร็จทีละจุด
// (ของเดิมสร้างรวดเดียวกินเวลา ~250ms ทำให้ลูกแก้วหน้าเปิดกระตุกให้เห็นชัด)
export async function buildPlazaFeatures(opts: { small: boolean; glowTex: THREE.Texture; yieldTo?: () => Promise<void> }) {
  const group = new THREE.Group();
  group.name = "plaza-features";
  const updates: Upd[] = [];
  const rinkNpc: THREE.Object3D[] = []; // คนเล่นสเก็ตประจำลาน (ซ่อนตอนผู้เล่นเข้าไปไถลเอง)
  // ชิงช้าสวรรค์: ส่งกระเช้ากับจังหวะจอดรับคนออกไปให้ฉากใช้ตอนผู้เล่นขึ้นไปนั่ง
  let ferris: {
    cabins: THREE.Object3D[];
    hub: THREE.Vector3;
    radius: number;
    seatOffset: THREE.Vector3; // จุดนั่งในกระเช้า เทียบกับจุดแขวน
    dockedCabin: () => THREE.Object3D | null;
    dock: (onDocked: () => void) => void; // ชะลอจนกระเช้ามาจอดตรงชานชาลา
    startRide: () => void;
    endRide: (onDocked: () => void) => void;
    idle: () => void;
  } | null = null;
  // ม้าหมุน: ที่นั่ง จังหวะหมุน และเกมคว้าห่วงทอง
  let carousel: {
    mounts: THREE.Object3D[];
    center: THREE.Vector3;
    laps: () => number; // หมุนไปกี่รอบแล้วในการเล่นรอบนี้ (ยิ่งมากยิ่งเร็ว)
    aim: () => number; // 0 = ยังไกลจากห่วง, 1 = ตรงจังหวะพอดี
    ready: () => boolean; // กดคว้าได้แล้ว
    grab: () => "perfect" | "good" | null;
    setRiding: (on: boolean) => void;
    seat: (out: THREE.Vector3) => THREE.Vector3;
    facing: () => number; // ทิศที่ที่นั่งกำลังมุ่งไป (เรเดียน)
  } | null = null;
  const glowTex = opts.glowTex;
  const M = {
    // วัสดุจริง (realMats.ts): ไม้ลายจริง สีเคลือบเงา ทองเหลืองขัด เหล็กดัด หิมะปุย
    wood: realWood(0xc08a5c) as THREE.MeshStandardMaterial,
    darkWood: realWood(0x8a5a3a) as THREE.MeshStandardMaterial,
    red: realPaint(0xb3162f),
    green: realPaint(0x1b6b42),
    gold: realBrass(),
    white: new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.5 }),
    snow: snowSurface() as unknown as THREE.MeshStandardMaterial,
    black: realIron(),
    leaf: new THREE.MeshPhysicalMaterial({ color: 0x1f5e3a, roughness: 0.85, sheen: 0.6, sheenColor: new THREE.Color(0x6fa07f), sheenRoughness: 0.6 }),
    warm: new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb347, emissiveIntensity: 1.6 }),
    bulbR: new THREE.MeshStandardMaterial({ color: 0xff5a6e, emissive: 0xff3b50, emissiveIntensity: 1.6 }),
    bulbG: new THREE.MeshStandardMaterial({ color: 0x9dffbd, emissive: 0x38d97a, emissiveIntensity: 1.6 }),
    bulbB: new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x4aa8ff, emissiveIntensity: 1.6 }),
    bulbY: new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffd34d, emissiveIntensity: 1.6 }),
    ice: new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, roughness: 0.05, clearcoat: 1, metalness: 0.1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdff3ff, roughness: 0.05, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf2c9a8, roughness: 0.6 }),
    hay: realHay(),
  };
  const bulbs = [M.bulbR, M.bulbG, M.bulbY, M.bulbB];
  // แสงฟุ้งรอบดวงไฟ แยกเป็นสองขนาด
  // ของเดิมใช้ขนาดเดียว 1.5 ทั้งหมด ซึ่งใหญ่กว่าหัวโคม (รัศมี 0.2) ถึงเจ็ดเท่า
  // จึงเห็นเป็นลูกกลมสีส้มลอยอยู่ข้าง ๆ เสา ไม่ใช่แสงที่ออกมาจากโคม
  // หัวโคมกับหลอดไฟเล็ก ๆ ใช้ขนาดเล็ก ส่วนยอดเด่นอย่างดุมชิงช้าหรือดาวม้าหมุนยังใช้ขนาดใหญ่
  const glowPts: number[] = [];
  const glowCol: number[] = [];
  const bigPts: number[] = [];
  const bigCol: number[] = [];
  const addGlow = (p: THREE.Vector3, color: number, big = false) => {
    const c = new THREE.Color(color);
    (big ? bigPts : glowPts).push(p.x, p.y, p.z);
    (big ? bigCol : glowCol).push(c.r, c.g, c.b);
  };

  // ---------- ถนนไฟสี่สาย: ทางหินปูหิมะ เสาไฟสองฝั่ง ซุ้มมาลัยไฟเป็นระยะ และแสงไฟตกกระทบพื้น ----------
  const cob = cobbleTex();
  const len = AVENUE_TO - AVENUE_FROM;
  // ทางหินเริ่มจากขอบลานกลาง (ต่อเนื่องเข้าลาน ไม่มีช่วงหิมะคั่น) เสาไฟและซุ้มเริ่มที่ต้นถนนเดิม
  const roadFrom = PLAZA_R - 0.5;
  const roadLen = AVENUE_TO - roadFrom;
  cob.repeat.set(roadLen / 2.4, 1);
  const pathMat = new THREE.MeshStandardMaterial({ map: cob, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  const lampPos: THREE.Vector3[] = [];
  const arch = new Bake();
  for (const a of AVENUE_ANGLES) {
    const dir = V(Math.cos(a), 0, Math.sin(a));
    const side = V(-Math.sin(a), 0, Math.cos(a));
    const mid = dir.clone().multiplyScalar(roadFrom + roadLen / 2);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 2.2), pathMat);
    strip.rotation.set(-Math.PI / 2, 0, -a);
    strip.position.set(mid.x, 0.03, mid.z);
    strip.receiveShadow = true;
    group.add(strip);
    for (let t = AVENUE_FROM + 2; t < AVENUE_TO - 0.5; t += 5.5) {
      for (const s of [-1, 1]) lampPos.push(dir.clone().multiplyScalar(t).addScaledVector(side, s * 1.2));
    }
    // ซุ้มมาลัยไฟข้ามถนน
    for (let t = AVENUE_FROM + 4.75; t < AVENUE_TO - 2; t += 11) {
      const c = dir.clone().multiplyScalar(t);
      const ry = -a + Math.PI / 2;
      const ring = new THREE.TorusGeometry(1.25, 0.1, 6, 24, Math.PI);
      arch.add(ring, M.leaf, [c.x, 2.3, c.z], [0, ry, 0]);
      for (const s of [-1, 1]) arch.add(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 6), M.leaf, [c.x + side.x * s * 1.25, 1.15, c.z + side.z * s * 1.25]);
      for (let k = 0; k <= 10; k++) {
        const th = (k / 10) * Math.PI;
        const p = c.clone().addScaledVector(side, Math.cos(th) * 1.25).setY(2.3 + Math.sin(th) * 1.25);
        arch.add(new THREE.SphereGeometry(0.07, 6, 4), bulbs[k % 4], [p.x, p.y, p.z]);
      }
      arch.add(new THREE.SphereGeometry(0.16, 8, 6), M.red, [c.x, 3.6, c.z]);
      addGlow(c.clone().setY(3.5), 0xffd38a);
    }
  }
  group.add(arch.build());
  const nL = lampPos.length;
  const lPost = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.08, 2.3, 6), M.black, nL);
  const lHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), M.warm, nL);
  const pool = new THREE.InstancedMesh(new THREE.CircleGeometry(1.5, 20), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb35c, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), nL);
  const dummy = new THREE.Object3D();
  lampPos.forEach((p, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(p.x, 1.15, p.z);
    dummy.updateMatrix();
    lPost.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 2.4, p.z);
    dummy.updateMatrix();
    lHead.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 0.06, p.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    pool.setMatrixAt(i, dummy.matrix);
    addGlow(p.clone().setY(2.4), 0xffc46b);
  });
  group.add(lPost, lHead, pool);

  // ---------- จุดเด่นแต่ละจุด (หน้าหันเข้าหาต้นไม้กลางลาน) ----------
  const place = (f: PlazaFeature, obj: THREE.Object3D) => {
    obj.position.set(f.x, 0, f.z);
    obj.rotation.y = Math.atan2(-f.x, -f.z);
    group.add(obj);
    return obj;
  };
  const world = (f: PlazaFeature, local: THREE.Vector3) => local.clone().applyAxisAngle(V(0, 1, 0), Math.atan2(-f.x, -f.z)).add(V(f.x, 0, f.z));

  await opts.yieldTo?.();
  for (const f of PLAZA_FEATURES) {
    await opts.yieldTo?.();
    const featAt = performance.now();
    const root = new THREE.Group();
    if (f.kind === "ferris") {
      // ชิงช้าสวรรค์ธีมคริสต์มาส
      //
      // โครง: ขาทรงตัว A คู่หน้า-หลังยึดด้วยคานไขว้ ล้อสองวงประกบ มีค้ำไขว้ระหว่างวง
      // กระเช้า: ตู้ทรงมนมีหลังคาโดม หน้าต่างรอบตัว ม้านั่งข้างใน และคานแขวนทอง
      //          ใหญ่พอให้กล้องเข้าไปนั่งข้างในได้จริง (ของเดิมเล็กจนกล้องต้องไปลอยอยู่ข้างนอก)
      // ของตกแต่ง: ดาวบนยอด มาลัยพันขา พวงหรีดที่ดุม และไฟวิ่งรอบวง
      const R = 6.6;
      const HUB_Y = 9.9; // แกนกระเช้าล่างสุดอยู่ที่ 3.3 ก้นตู้จึงอยู่เหนือพื้นราวหนึ่งหน่วย
      const N_CAB = 12;
      const DOCK_TH = -Math.PI / 2; // กระเช้าที่จอดรับคนอยู่ล่างสุดของวง
      const hub = V(0, HUB_Y, 0);

      const b = new Bake();
      // ฐานหินกลมกับขอบหิมะ
      b.add(new THREE.CylinderGeometry(4.3, 4.7, 0.38, 32), M.darkWood, [0, 0.19, 0]);
      b.add(new THREE.CylinderGeometry(4.36, 4.36, 0.1, 32), M.snow, [0, 0.4, 0]);
      // ขาทรงตัว A สองคู่ (หน้า-หลัง) พร้อมคานไขว้กันโยก
      for (const z of [-2.0, 2.0]) {
        for (const x of [-3.6, 3.6]) {
          b.add(rod(V(x, 0.34, z), hub.clone().setZ(z * 0.42), 0.19, 8), M.gold);
          b.add(new THREE.SphereGeometry(0.26, 10, 8), M.gold, [x, 0.38, z]);
        }
        // คานไขว้ในระนาบของขาแต่ละคู่
        for (const k of [0.26, 0.5, 0.72]) {
          const y = 0.34 + (HUB_Y - 0.34) * k;
          const w = 3.6 * (1 - k);
          b.add(rod(V(-w, y, z), V(w, y, z), 0.085, 5), M.gold);
        }
        for (const [a, b2] of [[0.26, 0.5], [0.5, 0.72]] as [number, number][]) {
          const ya = 0.34 + (HUB_Y - 0.34) * a;
          const yb = 0.34 + (HUB_Y - 0.34) * b2;
          b.add(rod(V(-3.6 * (1 - a), ya, z), V(3.6 * (1 - b2), yb, z), 0.055, 4), M.gold);
          b.add(rod(V(3.6 * (1 - a), ya, z), V(-3.6 * (1 - b2), yb, z), 0.055, 4), M.gold);
        }
      }
      // คานเชื่อมขาหน้า-หลัง และเพลากลาง
      for (const x of [-3.6, 3.6]) b.add(rod(V(x, 1.7, -2.0), V(x, 1.7, 2.0), 0.075, 5), M.gold);
      b.add(new THREE.CylinderGeometry(0.32, 0.32, 2.8, 14), M.gold, [0, HUB_Y, 0], [Math.PI / 2, 0, 0]);
      // มาลัยเขียวพันขาหน้าสองข้าง ให้เข้าธีม
      for (const x of [-3.6, 3.6]) {
        for (let k = 0; k < 18; k++) {
          const p = k / 17;
          const y = 0.45 + p * (HUB_Y - 1.4);
          const px = x * (1 - p * 0.92);
          b.add(new THREE.SphereGeometry(0.19 - p * 0.055, 7, 5), M.leaf, [px, y, 2.0 - p * 0.84], [0, 0, 0], [1, 0.72, 1]);
          if (k % 3 === 0) b.add(new THREE.SphereGeometry(0.085, 6, 5), k % 6 === 0 ? M.red : M.bulbY, [px + 0.14, y - 0.08, 2.14 - p * 0.84]);
        }
      }
      // ดาวทองประดับฝาดุมสองข้าง (เอาไว้ตรงนี้เพราะถ้าตั้งเสาเหนือดุม วงล้อจะบังมิด)
      for (const z of [-1.46, 1.46]) {
        b.add(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 16), M.white, [0, HUB_Y, z], [Math.PI / 2, 0, 0]);
        b.add(new THREE.OctahedronGeometry(0.54, 0), M.gold, [0, HUB_Y, z + Math.sign(z) * 0.14], [Math.PI / 2, 0, 0], [1, 1.2, 0.3]);
      }
      root.add(b.build(true));

      const wheel = new THREE.Group();
      wheel.position.copy(hub);
      const wb = new Bake();
      const wheelBulbs = bulbs.map((m) => (m as THREE.MeshStandardMaterial).clone());
      const SPOKES = 24;
      for (const z of [-0.82, 0.82]) {
        wb.add(new THREE.TorusGeometry(R, 0.1, 7, 72), M.white, [0, 0, z]);
        wb.add(new THREE.TorusGeometry(R * 0.93, 0.05, 6, 64), M.gold, [0, 0, z]);
        wb.add(new THREE.TorusGeometry(R * 0.26, 0.09, 6, 32), M.white, [0, 0, z]);
        // ซี่ล้อกับสายโยงไขว้ (ทำให้ดูเป็นโครงจริง ไม่ใช่วงกลมโล่ง ๆ)
        for (let k = 0; k < SPOKES; k++) {
          const th = (k / SPOKES) * Math.PI * 2;
          const th2 = ((k + 3) / SPOKES) * Math.PI * 2;
          wb.add(rod(V(Math.cos(th) * R * 0.26, Math.sin(th) * R * 0.26, z), V(Math.cos(th) * R, Math.sin(th) * R, z), 0.045, 4), M.white);
          wb.add(rod(V(Math.cos(th) * R * 0.3, Math.sin(th) * R * 0.3, z), V(Math.cos(th2) * R * 0.93, Math.sin(th2) * R * 0.93, z), 0.025, 4), M.gold);
        }
        // ไฟรอบวง
        for (let k = 0; k < 72; k++) {
          const th = (k / 72) * Math.PI * 2;
          wb.add(new THREE.SphereGeometry(0.105, 6, 5), wheelBulbs[k % 4], [Math.cos(th) * R, Math.sin(th) * R, z + Math.sign(z) * 0.12]);
        }
      }
      // ค้ำไขว้ระหว่างวงซ้าย-ขวา
      for (let k = 0; k < SPOKES; k++) {
        const th = (k / SPOKES) * Math.PI * 2;
        const th2 = ((k + 1) / SPOKES) * Math.PI * 2;
        wb.add(rod(V(Math.cos(th) * R, Math.sin(th) * R, -0.82), V(Math.cos(th2) * R, Math.sin(th2) * R, 0.82), 0.03, 4), M.gold);
      }
      wheel.add(wb.build());
      root.add(wheel);

      // ชานชาลาขึ้นลง: พื้นไม้ ขั้นบันได เสาไม้เท้าลูกกวาด ผ้าใบลายแดงขาว และป้ายไฟ
      const pb = new Bake();
      const awning = new THREE.MeshStandardMaterial({ map: stripeTex("#c8102e", "#fff6ea", 10, false), roughness: 0.6, side: THREE.DoubleSide });
      // พื้นชานชาลายกสูง 1.5 เท่าความสูงที่นั่งตอนกระเช้าจอด แล้วมีบันไดหกขั้นลงมาที่พื้น
      pb.add(new THREE.BoxGeometry(4.6, 0.3, 2.8), M.darkWood, [0, 1.42, 4.0]);
      pb.add(new THREE.BoxGeometry(4.64, 0.08, 2.84), M.snow, [0, 1.6, 4.0]);
      for (const x of [-2.3, 2.3]) pb.add(new THREE.BoxGeometry(0.26, 1.42, 2.8), M.darkWood, [x, 0.71, 4.0]);
      for (let k = 0; k < 6; k++) pb.add(new THREE.BoxGeometry(3.0, 0.24, 0.46), M.wood, [0, 0.24 + k * 0.24, 7.1 - k * 0.46]);
      // ราวกันตกสองข้างบันได
      for (const x of [-1.6, 1.6]) {
        for (let k = 0; k < 5; k++) pb.add(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), M.gold, [x, 0.6 + k * 0.24, 6.9 - k * 0.46]);
        pb.add(rod(V(x, 2.08, 5.3), V(x, 1.16, 7.1), 0.06, 6), M.gold);
      }
      for (const x of [-2.1, 2.1]) {
        // เสาไม้เท้าลูกกวาด
        pb.add(new THREE.CylinderGeometry(0.085, 0.085, 2.4, 8), new THREE.MeshStandardMaterial({ map: stripeTex("#c8102e", "#fff6ea", 10), roughness: 0.4 }), [x, 2.78, 4.0]);
        pb.add(new THREE.SphereGeometry(0.15, 9, 7), M.bulbY, [x, 4.08, 4.0]);
        pb.add(new THREE.TorusGeometry(0.34, 0.08, 6, 18), M.leaf, [x, 3.56, 4.0], [Math.PI / 2, 0, 0]);
      }
      pb.add(new THREE.BoxGeometry(4.6, 0.1, 2.6), awning, [0, 3.98, 4.0], [-0.14, 0, 0]);
      pb.add(new THREE.BoxGeometry(3.6, 0.58, 0.12), M.green, [0, 4.4, 3.1]);
      pb.add(new THREE.TorusGeometry(0.5, 0.11, 7, 20), M.leaf, [0, 4.4, 3.0]);
      // ธงราวสามเหลี่ยมพาดจากยอดโครงลงมาสองข้าง และต้นสนกระถางขนาบชานชาลา
      for (const side of [-1, 1]) {
        const tip = V(0, HUB_Y + 0.2, side * 0.84);
        const peg = V(side * 6.0, 2.0, 4.4);
        for (let k = 1; k < 13; k++) {
          const p = k / 13;
          const sag = Math.sin(p * Math.PI) * 0.75;
          const x = tip.x + (peg.x - tip.x) * p;
          const y = tip.y + (peg.y - tip.y) * p - sag;
          const z = tip.z + (peg.z - tip.z) * p;
          pb.add(new THREE.ConeGeometry(0.15, 0.34, 3), [M.red, M.white, M.green][k % 3], [x, y - 0.2, z], [Math.PI, 0, 0]);
        }
        pb.add(new THREE.CylinderGeometry(0.08, 0.08, 2.0, 6), M.darkWood, [side * 6.0, 1.0, 4.4]);
        // ต้นสนกระถางข้างทางขึ้น
        pb.add(new THREE.CylinderGeometry(0.38, 0.31, 0.5, 10), M.red, [side * 2.9, 0.25, 7.1]);
        pb.add(new THREE.ConeGeometry(0.58, 1.7, 10), M.leaf, [side * 2.9, 1.34, 7.1]);
        pb.add(new THREE.ConeGeometry(0.4, 1.0, 10), M.leaf, [side * 2.9, 2.04, 7.1]);
        pb.add(new THREE.SphereGeometry(0.12, 7, 6), M.bulbY, [side * 2.9, 2.62, 7.1]);
      }
      root.add(pb.build(true));

      // ---------- กระเช้า ----------
      // ตู้โดยสารทรงมน กว้างพอให้นั่งได้จริง จุดหมุนอยู่ที่คานแขวนด้านบน
      const CAB_W = 1.32;
      const CAB_H = 1.3;
      const CAB_D = 1.4;
      const SEAT_Y = -1.16; // ความสูงสายตาคนนั่งในกระเช้า เทียบกับจุดแขวน
      const cabins: THREE.Group[] = [];
      const cabBody = [M.red, M.green, M.white, M.gold, M.red];
      for (let k = 0; k < N_CAB; k++) {
        const cb = new Bake();
        const body = cabBody[k % cabBody.length];
        // คานแขวนรูปตัว U จากจุดหมุนลงมาจับตู้สองข้าง
        cb.add(new THREE.TorusGeometry(0.16, 0.045, 6, 14), M.gold, [0, 0.02, 0]);
        // คานแขวนเรียวลงและกางออกข้าง ๆ ให้พ้นแนวสายตาคนนั่ง
        for (const x of [-CAB_W / 2 - 0.16, CAB_W / 2 + 0.16]) cb.add(rod(V(0, -0.02, 0), V(x, -0.92, 0), 0.036, 5), M.gold);
        // ตัวตู้: กล่องมุมมน + ท้องโค้ง
        cb.add(new THREE.CylinderGeometry(CAB_W * 0.52, CAB_W * 0.52, CAB_H, 14), body, [0, -1.3, 0], [0, 0, 0], [1, 1, CAB_D / CAB_W]);
        cb.add(new THREE.SphereGeometry(CAB_W * 0.52, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), body, [0, -2.0, 0], [0, 0, 0], [1, 0.52, CAB_D / CAB_W]);
        // แถบหน้าต่างเรืองแสงรอบตู้ (เห็นจากข้างนอกว่ามีไฟข้างใน)
        cb.add(new THREE.CylinderGeometry(CAB_W * 0.53, CAB_W * 0.53, 0.52, 14, 1, true), M.warm, [0, -1.18, 0], [0, 0, 0], [1, 1, CAB_D / CAB_W]);
        // หลังคาโดมกับหิมะเกาะ
        cb.add(new THREE.SphereGeometry(CAB_W * 0.56, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.white, [0, -0.62, 0], [0, 0, 0], [1, 0.62, CAB_D / CAB_W]);
        cb.add(new THREE.SphereGeometry(CAB_W * 0.575, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.32), M.snow, [0, -0.6, 0], [0, 0, 0], [1, 0.6, CAB_D / CAB_W]);
        cb.add(new THREE.SphereGeometry(0.11, 8, 6), M.gold, [0, -0.2, 0]);
        // ม้านั่งข้างใน (เห็นได้ตอนกล้องเข้าไปนั่ง)
        cb.add(new THREE.BoxGeometry(CAB_W * 0.86, 0.12, 0.42), M.darkWood, [0, -1.62, -0.34]);
        cb.add(new THREE.BoxGeometry(CAB_W * 0.86, 0.12, 0.42), M.darkWood, [0, -1.62, 0.34]);
        // พวงหรีดเล็กติดหน้าตู้ ต้องอยู่ต่ำกว่าแนวสายตาคนนั่ง ไม่งั้นบังวิวเต็มจอ
        cb.add(new THREE.TorusGeometry(0.17, 0.048, 6, 14), M.leaf, [0, -1.72, CAB_D * 0.5]);
        cb.add(new THREE.SphereGeometry(0.05, 6, 5), M.red, [0.085, -1.78, CAB_D * 0.53]);
        const cab = cb.build();
        root.add(cab);
        cabins.push(cab);
      }
      addGlow(world(f, hub), 0xffe7a3, true);
      addGlow(world(f, V(0, 3.0, 2.5)), 0xffd36a);

      // ---------- จังหวะหมุนและการจอดรับคน ----------
      // โหมดเดิน: idle หมุนเรื่อย ๆ · docking ชะลอจนกระเช้ามาจอดตรงชานชาลา
      // docked จอดนิ่งให้ขึ้น · riding หมุนรอบเล่น · stopping ชะลอกลับมาจอด
      let angle = 0;
      let mode: "idle" | "docking" | "docked" | "riding" | "stopping" = "idle";
      let dockFrom = 0;
      let dockTo = 0;
      let dockT = 0;
      let dockDur = 1;
      let dockCab = 0;
      let onDock: (() => void) | null = null;
      const IDLE_SPEED = 0.11;
      const RIDE_SPEED = 0.2;
      let speed = IDLE_SPEED;
      const TWO_PI = Math.PI * 2;
      // เลือกกระเช้าที่กำลังจะผ่านชานชาลาเป็นคันถัดไป แล้วตั้งมุมปลายทางไว้ข้างหน้าเสมอ
      const planDock = (dur: number, cb: (() => void) | null) => {
        let bestK = 0;
        let bestD = Infinity;
        for (let k = 0; k < N_CAB; k++) {
          // ต้องเดินหน้าไปอีกเท่าไรมุมของกระเช้า k ถึงจะถึงจุดจอด
          let d = DOCK_TH - (angle + (k / N_CAB) * TWO_PI);
          d = ((d % TWO_PI) + TWO_PI) % TWO_PI;
          if (d < 0.55) d += TWO_PI; // ใกล้เกินกว่าจะชะลอทัน ข้ามไปคันถัดไป
          if (d < bestD) {
            bestD = d;
            bestK = k;
          }
        }
        dockCab = bestK;
        dockFrom = angle;
        dockTo = angle + bestD;
        dockT = 0;
        dockDur = Math.max(1.2, dur);
        onDock = cb;
      };
      ferris = {
        cabins,
        hub: world(f, hub),
        radius: R,
        // เยื้องไปข้างหน้าเล็กน้อย โครงตู้กับคานแขวนจะได้อยู่ข้างหลังกล้อง ไม่พาดกลางจอ
        seatOffset: V(0, SEAT_Y, 0.22),
        dockedCabin: () => (mode === "docked" || mode === "riding" ? cabins[dockCab] : null),
        dock: (cb) => {
          mode = "docking";
          planDock(2.4, cb);
        },
        startRide: () => {
          mode = "riding";
        },
        endRide: (cb) => {
          mode = "stopping";
          planDock(2.6, cb);
        },
        idle: () => {
          mode = "idle";
          onDock = null;
        },
      };
      const chase = wheelBulbs.map((m) => m as THREE.MeshStandardMaterial);
      let prevT = 0;
      if (process.env.NODE_ENV !== "production") {
        (window as unknown as { __ferrisState?: unknown }).__ferrisState = () => ({ mode, angle: +angle.toFixed(3), speed: +speed.toFixed(3), dockT: +dockT.toFixed(2), dockDur, dockTo: +dockTo.toFixed(3), dockCab, hasCb: !!onDock });
      }
      updates.push((t, r) => {
        const dt = Math.min(0.1, Math.max(0, t - prevT));
        prevT = t;
        if (r) {
          // โหมดลดการเคลื่อนไหว: ค้างไว้เฉย ๆ แต่ยังให้ขึ้นนั่งได้ (ตำแหน่งกระเช้าคงที่)
          if (mode === "docking" || mode === "stopping") {
            angle = dockTo;
            mode = mode === "docking" ? "docked" : "idle";
            const cb = onDock;
            onDock = null;
            cb?.();
          }
        } else if (mode === "docking" || mode === "stopping") {
          dockT = Math.min(dockDur, dockT + dt);
          const p = dockT / dockDur;
          const e = 1 - Math.pow(1 - p, 3); // ชะลอแบบค่อย ๆ นิ่ง
          angle = dockFrom + (dockTo - dockFrom) * e;
          if (dockT >= dockDur) {
            angle = dockTo;
            mode = mode === "docking" ? "docked" : "idle";
            speed = IDLE_SPEED;
            const cb = onDock;
            onDock = null;
            cb?.();
          }
        } else if (mode === "docked") {
          // จอดนิ่ง ไม่ขยับ
        } else {
          const want = mode === "riding" ? RIDE_SPEED : IDLE_SPEED;
          speed += (want - speed) * Math.min(1, dt * 1.6); // ออกตัวและผ่อนความเร็วแบบนุ่ม ๆ
          angle += speed * dt;
        }
        wheel.rotation.z = angle;
        cabins.forEach((c, k) => {
          const th = angle + (k / N_CAB) * TWO_PI;
          c.position.set(Math.cos(th) * R, hub.y + Math.sin(th) * R, 0);
          // กระเช้าตั้งตรงเสมอ แกว่งตามแรงหมุน (ยิ่งหมุนเร็วยิ่งแกว่ง) บวกลมพัดเบา ๆ
          const sway = mode === "docked" ? 0 : Math.sin(t * 1.3 + k * 1.7) * 0.045 + speed * 0.42 * Math.cos(th);
          c.rotation.z = sway;
        });
        // ไฟรอบวงเล่นสลับสามแบบวนไป: วิ่งไล่ -> กะพริบพร้อมกัน -> ไล่ทีละสี
        // (ไฟทั้งวงใช้วัสดุแค่สี่ตัว เปลี่ยนความสว่างต่อเฟรมจึงแทบไม่มีต้นทุน)
        const phase = Math.floor(t / 7) % 3;
        for (let i = 0; i < chase.length; i++) {
          chase[i].emissiveIntensity =
            phase === 0
              ? 1.1 + Math.max(0, Math.sin(t * 2.4 - i * 1.4)) * 1.9
              : phase === 1
                ? 0.5 + Math.max(0, Math.sin(t * 3.1)) * 2.6
                : i === Math.floor(t * 1.6) % chase.length
                  ? 3.2
                  : 0.5;
        }
      });
    } else if (f.kind === "carousel") {
      // ม้าหมุนคริสต์มาส + เกมคว้าห่วงทองแบบจับจังหวะ
      //
      // เกม: มีแขนจ่ายห่วงสี่ต้นรอบวง พอหมุนเข้าใกล้ต้นไหนปุ่มคว้าจะสว่างขึ้น
      //      กดตรงกลางพอดี = เป๊ะ (ได้คอมโบ) · กดเฉียด = ได้ห่วงแต่คอมโบไม่ขึ้น · กดพลาด = คอมโบหลุด
      //      ยิ่งเล่นนานวงยิ่งหมุนเร็ว จังหวะยิ่งแคบ
      // ที่ต้องมีแขนหลายต้น เพราะต้นเดียวต้องรอเกือบสิบวินาทีต่อครั้ง เล่นแล้วเหมือนไม่ได้ทำอะไร
      const DECK_R = 8.2;
      const MOUNT_R = 5.8;
      const N_MOUNT = 12;
      const N_ARM = 4;
      const ARM_TH = Array.from({ length: N_ARM }, (_, i) => (i / N_ARM) * Math.PI * 2 + Math.PI * 0.25);
      const WINDOW = 0.4; // ครึ่งความกว้างของจังหวะที่กดได้ (เรเดียน)
      const PERFECT = 0.13; // กดในช่วงนี้ถือว่าเป๊ะ

      const b = new Bake();
      // ฐานหินแปดเหลี่ยมกับขอบหิมะ
      b.add(new THREE.CylinderGeometry(DECK_R + 0.4, DECK_R + 0.62, 0.52, 8), M.darkWood, [0, 0.26, 0], [0, Math.PI / 8, 0]);
      b.add(new THREE.CylinderGeometry(DECK_R + 0.48, DECK_R + 0.48, 0.11, 8), M.snow, [0, 0.54, 0], [0, Math.PI / 8, 0]);
      for (let k = 0; k < 3; k++) b.add(new THREE.BoxGeometry(3.6, 0.18, 0.56), M.wood, [0, 0.14 + k * 0.18, DECK_R + 1.6 - k * 0.56]);
      // รั้วเตี้ยรอบฐาน เว้นช่องทางขึ้น
      for (let k = 0; k < 26; k++) {
        const th = (k / 26) * Math.PI * 2;
        if (Math.abs(((th - Math.PI / 2 + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.34) continue;
        b.add(new THREE.CylinderGeometry(0.065, 0.065, 0.96, 6), M.gold, [Math.cos(th) * (DECK_R + 0.92), 0.48, Math.sin(th) * (DECK_R + 0.92)]);
        b.add(new THREE.SphereGeometry(0.11, 7, 6), M.red, [Math.cos(th) * (DECK_R + 0.92), 1.02, Math.sin(th) * (DECK_R + 0.92)]);
      }
      root.add(b.build(true));

      const spin = new THREE.Group();
      root.add(spin);
      const sb = new Bake();
      // พื้นหมุน: ไม้ขัดเงากับลายดาวทองตรงกลาง
      sb.add(new THREE.CylinderGeometry(DECK_R, DECK_R, 0.22, 48), M.wood, [0, 0.62, 0]);
      sb.add(new THREE.TorusGeometry(DECK_R, 0.11, 7, 60), M.gold, [0, 0.69, 0], [Math.PI / 2, 0, 0]);
      sb.add(new THREE.TorusGeometry(DECK_R * 0.62, 0.06, 6, 48), M.gold, [0, 0.74, 0], [Math.PI / 2, 0, 0]);
      // เสากลางเป็นแผงกระจกเงาสลับแดง มีวงแหวนทองคั่น (เหมือนม้าหมุนจริงที่แกนกลางเป็นกระจก)
      for (let k = 0; k < 10; k++) {
        const th = (k / 10) * Math.PI * 2;
        sb.add(new THREE.BoxGeometry(0.48, 6.4, 0.1), k % 2 ? M.red : M.white, [Math.cos(th) * 0.74, 3.95, Math.sin(th) * 0.74], [0, -th, 0]);
      }
      for (let k = 0; k < 10; k++) sb.add(new THREE.TorusGeometry(0.82, 0.07, 6, 22), M.gold, [0, 1.05 + k * 0.72, 0], [Math.PI / 2, 0, 0]);
      // หลังคาสองชั้นลายแดงขาว ชายระบายหยัก และดาวทองบนยอด
      const roofMat = new THREE.MeshStandardMaterial({ map: stripeTex("#c8102e", "#fff6ea", 20), roughness: 0.45, side: THREE.DoubleSide });
      sb.add(new THREE.ConeGeometry(DECK_R + 0.6, 2.5, 44, 1, true), roofMat, [0, 8.1, 0]);
      sb.add(new THREE.ConeGeometry(4.0, 1.7, 32, 1, true), roofMat, [0, 9.7, 0]);
      sb.add(new THREE.CylinderGeometry(DECK_R + 0.6, DECK_R + 0.6, 0.78, 44, 1, true), roofMat, [0, 6.44, 0]);
      sb.add(new THREE.TorusGeometry(DECK_R + 0.6, 0.11, 7, 56), M.gold, [0, 6.84, 0], [Math.PI / 2, 0, 0]);
      sb.add(new THREE.SphereGeometry(0.46, 12, 9), M.gold, [0, 10.6, 0]);
      sb.add(new THREE.OctahedronGeometry(0.72, 0), M.gold, [0, 11.45, 0], [0, 0, 0], [1, 1.25, 0.4]);
      // ชายระบายหยักโค้งรอบหลังคา พร้อมลูกบอลห้อย
      for (let k = 0; k < 40; k++) {
        const th = (k / 40) * Math.PI * 2;
        const x = Math.cos(th) * (DECK_R + 0.58);
        const z = Math.sin(th) * (DECK_R + 0.58);
        sb.add(new THREE.SphereGeometry(0.25, 9, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.white, [x, 6.22, z], [0, 0, 0], [1, 0.85, 1]);
        sb.add(new THREE.SphereGeometry(0.1, 7, 6), k % 3 === 0 ? M.red : k % 3 === 1 ? M.gold : M.green, [x, 5.96, z]);
      }
      const carBulbs = bulbs.map((m) => (m as THREE.MeshStandardMaterial).clone());
      for (let k = 0; k < 56; k++) {
        const th = (k / 56) * Math.PI * 2;
        sb.add(new THREE.SphereGeometry(0.1, 6, 5), carBulbs[k % 4], [Math.cos(th) * (DECK_R + 0.62), 6.56, Math.sin(th) * (DECK_R + 0.62)]);
      }
      // มาลัยเขียวพาดระหว่างเสาที่นั่ง
      for (let k = 0; k < N_MOUNT; k++) {
        const th = (k / N_MOUNT) * Math.PI * 2;
        const th2 = ((k + 1) / N_MOUNT) * Math.PI * 2;
        for (let j = 0; j <= 7; j++) {
          const p = j / 7;
          const a = th + (th2 - th) * p;
          const sag = Math.sin(p * Math.PI) * 0.36;
          sb.add(new THREE.SphereGeometry(0.18, 6, 5), M.leaf, [Math.cos(a) * (DECK_R - 0.22), 5.15 - sag, Math.sin(a) * (DECK_R - 0.22)]);
          if (j % 3 === 1) sb.add(new THREE.SphereGeometry(0.09, 6, 5), j % 2 ? M.red : M.bulbY, [Math.cos(a) * (DECK_R - 0.22), 4.97 - sag, Math.sin(a) * (DECK_R - 0.22)]);
        }
      }
      spin.add(sb.build(true));

      // ---------- ที่นั่ง: กวางเรนเดียร์สลับเลื่อนซานต้า ----------
      const mounts: THREE.Group[] = [];
      for (let k = 0; k < N_MOUNT; k++) {
        const th = (k / N_MOUNT) * Math.PI * 2;
        const hb = new Bake();
        const isDeer = k % 2 === 0;
        if (isDeer) {
          // กวาง: ลำตัวยาวมน อก คอ หัวมีปาก เขา หาง ขาสี่ขางอ อานแดงขอบทอง กระดิ่งที่คอ
          hb.add(new THREE.SphereGeometry(0.44, 14, 10), M.wood, [0, 0, 0], [0, 0, 0], [1.62, 0.86, 0.8]);
          hb.add(new THREE.SphereGeometry(0.3, 10, 8), M.wood, [0.34, 0.08, 0], [0, 0, 0], [1, 0.95, 0.95]);
          hb.add(rod(V(0.46, 0.16, 0), V(0.78, 0.7, 0), 0.155), M.wood);
          hb.add(new THREE.SphereGeometry(0.2, 10, 8), M.wood, [0.9, 0.78, 0], [0, 0, 0.45], [1.3, 0.85, 0.85]);
          hb.add(new THREE.SphereGeometry(0.1, 8, 6), M.darkWood, [1.08, 0.72, 0], [0, 0, 0], [1.1, 0.8, 0.8]);
          hb.add(new THREE.SphereGeometry(0.062, 8, 6), M.red, [1.16, 0.73, 0]);
          for (const z of [-0.09, 0.09]) {
            hb.add(new THREE.SphereGeometry(0.035, 6, 5), M.black, [1.0, 0.86, z]);
            hb.add(new THREE.SphereGeometry(0.07, 7, 6), M.wood, [0.84, 0.94, z * 1.7], [0, 0, 0], [0.7, 1.3, 0.5]);
          }
          // เขากวางแตกกิ่ง
          for (const z of [-0.11, 0.11]) {
            hb.add(rod(V(0.82, 0.96, z), V(0.72, 1.36, z * 2.2), 0.036, 5), M.darkWood);
            hb.add(rod(V(0.78, 1.16, z * 1.6), V(1.02, 1.34, z * 2.4), 0.028, 4), M.darkWood);
            hb.add(rod(V(0.74, 1.3, z * 2.0), V(0.9, 1.6, z * 2.8), 0.026, 4), M.darkWood);
            hb.add(rod(V(0.74, 1.3, z * 2.0), V(0.52, 1.52, z * 2.4), 0.024, 4), M.darkWood);
          }
          // ขางอเหมือนกำลังวิ่ง
          for (const [x, z, f1, f2] of [[0.4, 0.21, 0.26, 0.1], [0.4, -0.21, 0.1, 0.26], [-0.42, 0.21, -0.1, -0.26], [-0.42, -0.21, -0.26, -0.1]] as [number, number, number, number][]) {
            hb.add(rod(V(x, -0.14, z), V(x + f1, -0.5, z), 0.062), M.wood);
            hb.add(rod(V(x + f1, -0.5, z), V(x + f1 + f2 * 0.5, -0.86, z), 0.05), M.darkWood);
            hb.add(new THREE.SphereGeometry(0.07, 7, 6), M.black, [x + f1 + f2 * 0.5, -0.88, z]);
          }
          hb.add(new THREE.SphereGeometry(0.12, 8, 6), M.wood, [-0.66, 0.18, 0], [0, 0, 0], [0.8, 1.5, 0.8]);
          // อานกับกระดิ่ง
          hb.add(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.red, [0, 0.3, 0], [0, 0, 0], [1.1, 0.75, 1.05]);
          hb.add(new THREE.TorusGeometry(0.33, 0.05, 6, 18), M.gold, [0, 0.3, 0], [Math.PI / 2, 0, 0]);
          hb.add(new THREE.TorusGeometry(0.24, 0.045, 6, 16), M.green, [0.54, 0.4, 0], [0, Math.PI / 2, 0]);
          for (const z of [-0.14, 0.14]) hb.add(new THREE.SphereGeometry(0.075, 8, 6), M.gold, [0.6, 0.26, z]);
        } else {
          // เลื่อนซานต้า: ตัวเลื่อนโค้ง รางทอง เบาะเขียว กองของขวัญท้ายเลื่อน
          hb.add(new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), M.red, [0, -0.06, 0], [0, 0, 0], [1.15, 0.9, 0.78]);
          hb.add(new THREE.BoxGeometry(1.3, 0.16, 0.8), M.red, [0, 0.14, 0]);
          hb.add(new THREE.BoxGeometry(1.18, 0.1, 0.66), M.green, [0, 0.23, 0]);
          hb.add(new THREE.BoxGeometry(0.16, 0.72, 0.78), M.red, [-0.6, 0.42, 0]);
          hb.add(new THREE.TorusGeometry(0.3, 0.05, 6, 16, Math.PI), M.gold, [0.6, 0.2, 0], [Math.PI / 2, 0, 0]);
          hb.add(new THREE.BoxGeometry(1.34, 0.07, 0.07), M.gold, [0, 0.3, 0.4]);
          hb.add(new THREE.BoxGeometry(1.34, 0.07, 0.07), M.gold, [0, 0.3, -0.4]);
          for (const z of [-0.42, 0.42]) {
            hb.add(rod(V(-0.74, -0.52, z), V(0.66, -0.52, z), 0.058, 6), M.gold);
            hb.add(new THREE.TorusGeometry(0.2, 0.055, 6, 10, Math.PI / 2), M.gold, [0.66, -0.32, z], [0, 0, -Math.PI / 2]);
            hb.add(rod(V(-0.48, -0.48, z), V(-0.48, -0.1, z), 0.048, 5), M.gold);
            hb.add(rod(V(0.36, -0.48, z), V(0.36, -0.1, z), 0.048, 5), M.gold);
          }
          // กองของขวัญท้ายเลื่อน
          hb.add(new THREE.BoxGeometry(0.34, 0.3, 0.34), M.green, [-0.34, 0.44, 0.05], [0, 0.3, 0]);
          hb.add(new THREE.BoxGeometry(0.36, 0.06, 0.36), M.gold, [-0.34, 0.47, 0.05], [0, 0.3, 0]);
          hb.add(new THREE.BoxGeometry(0.26, 0.24, 0.26), M.white, [-0.28, 0.46, -0.24], [0, -0.4, 0]);
          hb.add(new THREE.BoxGeometry(0.28, 0.05, 0.28), M.red, [-0.28, 0.5, -0.24], [0, -0.4, 0]);
          hb.add(new THREE.SphereGeometry(0.1, 8, 6), M.gold, [-0.34, 0.62, 0.05]);
        }
        // เสาเกลียวทองร้อยจากพื้นถึงหลังคา พร้อมริบบิ้นแดงพัน
        hb.add(new THREE.CylinderGeometry(0.07, 0.07, 5.3, 8), M.gold, [0, 1.5, 0]);
        for (let j = 0; j < 18; j++) {
          const yy = -0.9 + j * 0.28;
          const a = j * 0.9;
          hb.add(new THREE.SphereGeometry(0.052, 6, 5), j % 2 ? M.red : M.white, [Math.cos(a) * 0.075, yy, Math.sin(a) * 0.075]);
        }
        hb.add(new THREE.SphereGeometry(0.13, 8, 6), M.gold, [0, 4.1, 0]);
        const h = hb.build(true);
        h.rotation.y = -th + Math.PI;
        h.scale.setScalar(1.24); // ขยายตามพื้นหมุนที่กว้างขึ้น ไม่งั้นที่นั่งจะดูจิ๋ว
        h.userData.th = th;
        spin.add(h);
        mounts.push(h);
      }

      // ---------- แขนจ่ายห่วงสี่ต้น ----------
      const ringMeshes: THREE.Mesh[] = [];
      const ringGlow: THREE.Mesh[] = [];
      const ringGeo = new THREE.TorusGeometry(0.34, 0.07, 8, 24);
      const ringMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, roughness: 0.2, metalness: 0.9, emissive: 0x6a4a00, emissiveIntensity: 0.6 });
      const haloGeo = new THREE.TorusGeometry(0.52, 0.042, 6, 24);
      const haloMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, depthWrite: false });
      const ab = new Bake();
      for (const th of ARM_TH) {
        const ax = Math.cos(th) * (DECK_R + 2.0);
        const az = Math.sin(th) * (DECK_R + 2.0);
        const ix = Math.cos(th) * (DECK_R + 0.62);
        const iz = Math.sin(th) * (DECK_R + 0.62);
        ab.add(new THREE.CylinderGeometry(0.15, 0.22, 4.0, 10), M.darkWood, [ax, 2.0, az]);
        ab.add(rod(V(ax, 3.78, az), V(ix, 3.66, iz), 0.085, 6), M.gold);
        ab.add(rod(V(ix, 3.66, iz), V(ix, 3.44, iz), 0.04, 5), M.gold);
        ab.add(new THREE.SphereGeometry(0.18, 9, 7), M.bulbY, [ax, 4.08, az]);
        ab.add(new THREE.TorusGeometry(0.4, 0.09, 6, 16), M.leaf, [ax, 2.8, az], [Math.PI / 2, 0, 0]);
        ab.add(new THREE.SphereGeometry(0.095, 6, 5), M.red, [ax + 0.25, 2.66, az]);
        const rm = new THREE.Mesh(ringGeo, ringMat);
        rm.position.set(ix, 3.3, iz);
        rm.rotation.y = -th;
        rm.castShadow = true;
        root.add(rm);
        ringMeshes.push(rm);
        const gm = new THREE.Mesh(haloGeo, haloMat.clone());
        gm.position.copy(rm.position);
        gm.rotation.y = -th;
        gm.renderOrder = 3;
        root.add(gm);
        ringGlow.push(gm);
        addGlow(world(f, V(ax, 4.08, az)), 0xffd36a);
      }
      root.add(ab.build(true));
      addGlow(world(f, V(0, 5.8, 0)), 0xffd38a, true);
      addGlow(world(f, V(0, 11.45, 0)), 0xffd36a, true);

      const cCenter = world(f, V(0, 0, 0));
      const tmpSeat = V(0, 0, 0);
      let cAngle = 0;
      let cMode: "idle" | "riding" = "idle";
      let cSpeed = 0.3;
      let cPrev = 0;
      let laps = 0;
      let lapMark = 0;
      const gone = ARM_TH.map(() => 0); // เวลาที่เหลือก่อนห่วงต้นนั้นจะงอกใหม่
      const IDLE_SPIN = 0.3;
      // ยิ่งเล่นหลายรอบยิ่งเร็วขึ้น จังหวะกดยิ่งแคบลง (แต่มีเพดาน)
      const rideSpin = () => Math.min(1.25, 0.6 + laps * 0.08);
      // ระยะเชิงมุมจากที่นั่งไปยังแขนต้นหนึ่ง (ติดลบ = ยังไม่ถึง)
      const offsetTo = (th: number) => {
        let d = th + cAngle;
        d = ((d % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        return d;
      };
      // แขนที่ใกล้ที่สุดซึ่งยังมีห่วงอยู่
      const nearest = () => {
        let bi = -1;
        let bd = Infinity;
        for (let i = 0; i < N_ARM; i++) {
          if (gone[i] > 0) continue;
          const d = Math.abs(offsetTo(ARM_TH[i]));
          if (d < bd) {
            bd = d;
            bi = i;
          }
        }
        return { i: bi, d: bd };
      };
      carousel = {
        mounts,
        center: cCenter,
        laps: () => laps,
        // 0 = ยังไกล, 1 = ตรงจังหวะพอดี (เอาไปทำวงแหวนย่อบนปุ่ม)
        aim: () => {
          const n = nearest();
          if (n.i < 0 || n.d > WINDOW * 2.6) return 0;
          return Math.max(0, 1 - n.d / (WINDOW * 2.6));
        },
        ready: () => {
          const n = nearest();
          return n.i >= 0 && n.d <= WINDOW;
        },
        grab: () => {
          const n = nearest();
          if (n.i < 0 || n.d > WINDOW) return null;
          gone[n.i] = 4.2;
          ringMeshes[n.i].visible = false;
          (ringGlow[n.i].material as THREE.MeshBasicMaterial).opacity = 0;
          return n.d <= PERFECT ? "perfect" : "good";
        },
        setRiding: (on: boolean) => {
          cMode = on ? "riding" : "idle";
          if (on) {
            laps = 0;
            lapMark = cAngle;
            for (let i = 0; i < N_ARM; i++) {
              gone[i] = 0;
              ringMeshes[i].visible = true;
            }
          }
        },
        seat: (out: THREE.Vector3) => {
          mounts[0].getWorldPosition(out);
          // เยื้องออกไปด้านนอกวง ไม่งั้นที่นั่งคันข้าง ๆ กับเสากลางจะบังวิวไปครึ่งจอ
          const rx = out.x - cCenter.x;
          const rz = out.z - cCenter.z;
          const rl = Math.hypot(rx, rz) || 1;
          out.x += (rx / rl) * 0.8;
          out.z += (rz / rl) * 0.8;
          out.y += 1.26; // ความสูงสายตาคนที่นั่งอยู่บนหลังกวางหรือในเลื่อน
          return out;
        },
        // หันหน้าไปตามทิศที่กำลังเคลื่อนที่ (ตั้งฉากกับรัศมี) คิดจากพิกัดโลกจริง
        facing: () => {
          mounts[0].getWorldPosition(tmpSeat);
          return Math.atan2(tmpSeat.z - cCenter.z, -(tmpSeat.x - cCenter.x));
        },
      };
      updates.push((t, r) => {
        const dt = Math.min(0.1, Math.max(0, t - cPrev));
        cPrev = t;
        const want = r ? 0 : cMode === "riding" ? rideSpin() : IDLE_SPIN;
        cSpeed += (want - cSpeed) * Math.min(1, dt * 1.3);
        cAngle += cSpeed * dt;
        spin.rotation.y = cAngle;
        if (cMode === "riding" && cAngle - lapMark >= Math.PI * 2) {
          lapMark += Math.PI * 2;
          laps += 1;
        }
        mounts.forEach((h, k) => {
          const th = h.userData.th as number;
          h.position.set(Math.cos(th) * MOUNT_R, 1.95 + (r ? 0 : Math.sin(t * 2.1 + k * (Math.PI / 2)) * 0.46), Math.sin(th) * MOUNT_R);
          // ที่นั่งเอนตามแรงเหวี่ยงนิดหน่อย ดูมีน้ำหนัก
          h.rotation.z = r ? 0 : -cSpeed * 0.16;
        });
        for (let i = 0; i < N_ARM; i++) {
          if (gone[i] > 0) {
            gone[i] -= dt;
            if (gone[i] <= 0) {
              gone[i] = 0;
              ringMeshes[i].visible = true;
            }
          }
          const rm = ringMeshes[i];
          rm.rotation.z = r ? 0 : t * 1.6 + i;
          rm.position.y = 3.3 + (r ? 0 : Math.sin(t * 2 + i) * 0.055);
          // วงเรืองรอบห่วงสว่างขึ้นตอนที่นั่งเข้าใกล้ บอกจังหวะให้ดูจากในฉากได้ด้วย
          const gm = ringGlow[i];
          gm.position.copy(rm.position);
          const near = cMode === "riding" && gone[i] <= 0 ? Math.max(0, 1 - Math.abs(offsetTo(ARM_TH[i])) / (WINDOW * 2.2)) : 0;
          (gm.material as THREE.MeshBasicMaterial).opacity = near * 0.9;
          gm.scale.setScalar(1 + (1 - near) * 0.5);
          gm.visible = near > 0.02;
        }
      });
    } else if (f.kind === "rink") {
      // ลานสเก็ตน้ำแข็ง: ใหญ่ขึ้นเกือบสองเท่า ผิวน้ำแข็งไม่เรียบ (ขอบยกเป็นชาม เนินเตี้ยกลางลาน)
      // ความสูงมาจาก iceY ตัวเดียวกับที่นักสเก็ตใช้ ภาพกับการไถลจึงตรงกัน
      const b = new Bake();
      {
        // ผิวน้ำแข็งเงามาก แสงจึงแทบไม่บอกว่าตรงไหนสูงต่ำ วาดภาพแสงเงาของพื้นผิวลงเป็นลายแทน
        // (คิดจาก iceY ตัวเดียวกับรูปทรงจริง) จะได้เห็นเนินกับขอบชามชัดตั้งแต่มองจากไกล
        const relief = (() => {
          // ลายนี้คิดทีละพิกเซลด้วย JS ขนาด 768 คือห้าแสนเก้าหมื่นรอบ กินไป ~170ms
          // ซึ่งเป็นก้อนที่ทำให้หน้าลูกแก้วกระตุกที่สุด ลดลงมาครึ่งหนึ่ง
          // (เป็นลายแสงเงานุ่ม ๆ บนพื้นน้ำแข็ง ไม่ใช่ลายคม ย่อแล้วแทบไม่ต่าง)
          const S = opts.small ? 256 : 384;
          const c = document.createElement("canvas");
          c.width = c.height = S;
          const g = c.getContext("2d")!;
          const img = g.createImageData(S, S);
          const d = img.data;
          const span = ICE_R * 2; // RingGeometry กาง uv ตามกรอบสี่เหลี่ยมของรัศมีนอก ลายจึงต้องกว้างเท่ากัน
          for (let py = 0; py < S; py++) {
            for (let px = 0; px < S; px++) {
              const x = (px / S - 0.5) * span;
              const z = (py / S - 0.5) * span;
              const i = (py * S + px) * 4;
              const r = Math.hypot(x, z);
              if (r > ICE_R) {
                d[i] = 240;
                d[i + 1] = 245;
                d[i + 2] = 250;
                d[i + 3] = 255;
                continue;
              }
              const e = span / S;
              const gx = (iceY(x + e, z) - iceY(x - e, z)) / (2 * e);
              const gz = (iceY(x, z + e) - iceY(x, z - e)) / (2 * e);
              // แสงเฉียงมาจากมุมหนึ่ง ด้านรับแสงสว่าง ด้านหลังเนินมืดลง
              const lit = Math.max(0, Math.min(1, 0.5 - gx * 1.45 - gz * 1.15));
              const h = iceY(x, z);
              // แถบระดับกว้าง ๆ สลับเข้มอ่อน (เส้นบางเกินไปจะหายตอนมองไกลเพราะ mipmap)
              const band = Math.abs(((h * 2.1) % 1) - 0.5) > 0.3 ? 1 : 0;
              // ไล่จากฟ้าเข้มในหลุมไปขาวบนสันเนิน
              const k = Math.max(0, Math.min(1, lit * 0.78 + Math.min(1, h / 1.3) * 0.22));
              const r0 = 104 + k * 142 - band * 30;
              const g0 = 158 + k * 92 - band * 24;
              const b0 = 200 + k * 54 - band * 8;
              d[i] = Math.max(0, Math.min(255, r0));
              d[i + 1] = Math.max(0, Math.min(255, g0));
              d[i + 2] = Math.max(0, Math.min(255, b0));
              d[i + 3] = 255;
            }
          }
          g.putImageData(img, 0, 0);
          const tex = new THREE.CanvasTexture(c);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;
          return tex;
        })();
        const iceMat = new THREE.MeshPhysicalMaterial({ map: relief, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.14, metalness: 0 });
        // แผ่นน้ำแข็งเป็นวงแหวนซ้อนหลายชั้น จะได้มีจุดพอให้ดันขึ้นลงตามความสูงจริง
        const ice = new THREE.RingGeometry(0, ICE_R, 96, 26).rotateX(-Math.PI / 2);
        const pos = ice.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) pos.setY(i, 0.08 + iceY(pos.getX(i), pos.getZ(i)));
        ice.computeVertexNormals();
        b.add(ice, iceMat);
        // ขอบลาดจากริมน้ำแข็งไปถึงรั้ว กันเห็นขอบลอย
        const lip = new THREE.RingGeometry(ICE_R, RINK_R, 72, 1).rotateX(-Math.PI / 2);
        const lp = lip.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < lp.count; i++) {
          const r = Math.hypot(lp.getX(i), lp.getZ(i));
          lp.setY(i, 0.08 + iceY(lp.getX(i), lp.getZ(i)) + (r > ICE_R + 0.01 ? 0.06 : 0));
        }
        lip.computeVertexNormals();
        b.add(lip, M.white);
      }
      const rimY = 0.08 + iceY(RINK_R, 0); // ความสูงขอบชามที่ริม ใช้วางรั้วให้พอดี
      b.add(new THREE.CylinderGeometry(RINK_R, RINK_R, 0.5, 64, 1, true), M.white, [0, rimY + 0.25, 0]);
      b.add(new THREE.TorusGeometry(RINK_R, 0.08, 6, 80), M.red, [0, rimY + 0.5, 0], [Math.PI / 2, 0, 0]);
      const POSTS = 18;
      const posts: THREE.Vector3[] = [];
      for (let k = 0; k < POSTS; k++) {
        const th = (k / POSTS) * Math.PI * 2;
        const p = V(Math.cos(th) * (RINK_R + 0.2), 0, Math.sin(th) * (RINK_R + 0.2));
        posts.push(p.clone().setY(rimY + 2.3));
        b.add(new THREE.CylinderGeometry(0.05, 0.07, rimY + 2.3, 6), M.black, [p.x, (rimY + 2.3) / 2, p.z]);
      }
      for (let k = 0; k < POSTS; k++) {
        const a0 = posts[k];
        const a1 = posts[(k + 1) % POSTS];
        for (let j = 0; j < 6; j++) {
          const u = j / 6;
          const p = a0.clone().lerp(a1, u);
          p.y -= Math.sin(u * Math.PI) * 0.35;
          b.add(new THREE.SphereGeometry(0.07, 6, 4), bulbs[(k + j) % 4], [p.x, p.y, p.z]);
        }
      }
      root.add(b.build());
      // นักสเก็ตประจำลาน: ตัวเดียวกับที่ผู้เล่นใช้ ต่างกันที่ชุด ไถลวนเป็นวงพร้อมท่าออกแรงสลับขา
      const looks = [
        { coat: 0x1f6b3f, scarf: 0xc8243b, hat: 0xc8243b, hair: 0x231a15 },
        { coat: 0xf3ead8, scarf: 0x3f74b8, hat: 0x3f74b8, hair: 0x7a5a3a },
        { coat: 0x2f3e57, scarf: 0xe0b04f, hat: 0xe0b04f, hair: 0x1b1b1f },
        { coat: 0x9b2244, scarf: 0xf6f1e6, hat: 0xf6f1e6, hair: 0x5a3c26 },
        { coat: 0xd9a93a, scarf: 0x2f8a5a, hat: 0x2f8a5a, hair: 0x3a2a20 },
        { coat: 0x4a3b8c, scarf: 0xffd36a, hat: 0xffd36a, hair: 0x2a1f18 },
        { coat: 0xe5ecf5, scarf: 0xb3162f, hat: 0xb3162f, hair: 0x4b3521 },
      ];
      const skaters = looks.map((lk, k) => {
        const m = buildSkaterModel({ ...lk, skin: [0xf0c9a8, 0xc99a78, 0xe0b796, 0xa87656, 0xf0c9a8, 0xd9a882, 0xc08a62][k] });
        m.root.scale.setScalar(k === 4 ? 0.78 : 0.95);
        root.add(m.root);
        rinkNpc.push(m.root);
        return m;
      });
      updates.push((t, r) => {
        skaters.forEach((s, k) => {
          const rad = 2.4 + (k % 4) * 1.7;
          const dir = k % 2 ? -1 : 1;
          const w = (0.3 + k * 0.035) * dir;
          const th = (r ? 0 : t * w) + k * 1.3;
          const x = Math.cos(th) * rad;
          const z = Math.sin(th) * rad;
          s.root.position.set(x, 0.08 + iceY(x, z), z);
          // หันไปทางที่ไถล (สัมผัสวงกลม) เอียงเข้าหาจุดกลาง
          s.root.rotation.set(0, -th + (dir > 0 ? 0 : Math.PI), 0);
          s.pose(r ? 0 : t * 4 + k, r ? 0 : 0.6 + 0.4 * Math.sin(t * 0.7 + k), -0.25 * dir, Math.abs(w) * rad);
        });
      });
    } else if (f.kind === "market") {
      // ตลาดคริสต์มาส: ร้านไม้หลังคาผ้าลาย ป้ายไฟ โคมเรียง และต้นสนประดับกลางตลาด
      const b = new Bake();
      const awnings = [stripeTex("#c8102e", "#fff6ea", 10), stripeTex("#1b6b42", "#fff6ea", 10)];
      const awnMats = awnings.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide }));
      for (let k = 0; k < 5; k++) {
        const th = -Math.PI / 2 - 1.3 + (k / 4) * 2.6; // โค้งด้านหลัง หน้าร้านหันออกหาลานต้นไม้
        const cx = Math.cos(th) * 3.3;
        const cz = Math.sin(th) * 3.3;
        const ry = -th - Math.PI / 2;
        const loc = (x: number, y: number, z: number): [number, number, number] => {
          const v = V(x, y, z).applyAxisAngle(V(0, 1, 0), ry);
          return [cx + v.x, v.y, cz + v.z];
        };
        b.add(new THREE.BoxGeometry(1.7, 0.9, 0.8), M.wood, loc(0, 0.45, 0), [0, ry, 0]);
        b.add(new THREE.BoxGeometry(1.8, 0.08, 0.9), M.darkWood, loc(0, 0.93, 0), [0, ry, 0]);
        b.add(new THREE.BoxGeometry(1.7, 1.6, 0.1), M.darkWood, loc(0, 1.3, -0.45), [0, ry, 0]);
        for (const x of [-0.82, 0.82]) b.add(new THREE.BoxGeometry(0.08, 2.1, 0.08), M.darkWood, loc(x, 1.05, 0.38), [0, ry, 0]);
        b.add(new THREE.BoxGeometry(2.0, 0.05, 1.2), awnMats[k % 2], loc(0, 2.2, 0.05), [0.25, ry, 0]);
        b.add(new THREE.BoxGeometry(1.1, 0.3, 0.05), M.warm, loc(0, 2.45, -0.42), [0, ry, 0]);
        for (let j = 0; j < 4; j++) b.add(new THREE.BoxGeometry(0.22, 0.22, 0.22), [M.red, M.green, M.gold, M.white][(j + k) % 4], loc(-0.55 + j * 0.37, 1.08, 0.05), [0, ry, 0]);
        for (let j = 0; j < 5; j++) b.add(new THREE.SphereGeometry(0.08, 6, 4), bulbs[(j + k) % 4], loc(-0.8 + j * 0.4, 1.98, 0.6));
        addGlow(V(...loc(0, 2.0, 0.4)), 0xffc46b);
      }
      // ต้นสนกลางตลาด: ชั้นใบซ้อนกันห้าชั้น ไม่ใช่กรวยเกลี้ยงสองอันซ้อน
      for (let k = 0; k < 5; k++) {
        const u = k / 4;
        b.add(new THREE.ConeGeometry(1.05 - u * 0.72, 1.0 - u * 0.26, 14, 1, true), M.leaf, [0, 0.72 + u * 2.3, 0]);
      }
      b.add(new THREE.OctahedronGeometry(0.22), M.bulbY, [0, 3.6, 0]);
      for (let j = 0; j < 14; j++) {
        const th = j * 1.9;
        const y = 0.6 + (j / 14) * 2.6;
        const rr = 0.95 * (1 - (y - 0.4) / 3.3);
        b.add(new THREE.SphereGeometry(0.08, 6, 4), bulbs[j % 4], [Math.cos(th) * rr, y, Math.sin(th) * rr]);
      }
      root.add(b.build(true));
      addGlow(world(f, V(0, 3.6, 0)), 0xffe08a, true);
    } else if (f.kind === "gifts") {
      // กองของขวัญยักษ์กับไม้เท้าขนมคู่
      const b = new Bake();
      const box = (w: number, h: number, x: number, y: number, z: number, mat: THREE.Material, rib: THREE.Material, ry = 0) => {
        b.add(new THREE.BoxGeometry(w, h, w), mat, [x, y + h / 2, z], [0, ry, 0]);
        b.add(new THREE.BoxGeometry(w * 1.02, h * 1.02, w * 0.16), rib, [x, y + h / 2, z], [0, ry, 0]);
        b.add(new THREE.BoxGeometry(w * 0.16, h * 1.02, w * 1.02), rib, [x, y + h / 2, z], [0, ry, 0]);
        for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(w * 0.17, w * 0.05, 6, 14), rib, [x + s * w * 0.12, y + h + w * 0.1, z], [0, ry + Math.PI / 2, s * 0.6]);
      };
      box(1.6, 1.3, -0.6, 0, 0.2, M.red, M.gold, 0.2);
      box(1.2, 1.0, 1.0, 0, -0.3, M.green, M.white, -0.3);
      box(1.0, 0.9, -0.4, 1.3, 0.1, M.gold, M.red, 0.5);
      box(0.8, 0.7, 0.9, 1.0, -0.2, M.white, M.green, 0.1);
      const candy = new THREE.MeshStandardMaterial({ map: stripeTex("#c8102e", "#ffffff", 12, false), roughness: 0.35 });
      for (const s of [-1, 1]) {
        const c = new THREE.CatmullRomCurve3([V(s * 2.2, 0, 0.6), V(s * 2.2, 2.4, 0.6), V(s * 1.9, 3.1, 0.6), V(s * 1.4, 3.0, 0.6), V(s * 1.3, 2.6, 0.6)]);
        const g = new THREE.TubeGeometry(c, 30, 0.16, 10, false);
        const uv = g.getAttribute("uv") as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i));
        b.add(g, candy);
      }
      root.add(b.build(true));
      addGlow(world(f, V(0, 1.2, 0)), 0xffd38a);
    } else if (f.kind === "globe") {
      // ลูกแก้วหิมะยักษ์: ฐานทอง บ้านหิมะจิ๋วกับต้นสนข้างใน หิมะลอยวน
      const b = new Bake();
      b.add(new THREE.CylinderGeometry(1.5, 1.8, 0.7, 32), M.darkWood, [0, 0.35, 0]);
      b.add(new THREE.TorusGeometry(1.52, 0.08, 8, 40), M.gold, [0, 0.7, 0], [Math.PI / 2, 0, 0]);
      b.add(new THREE.CylinderGeometry(1.45, 1.45, 0.08, 32), M.snow, [0, 0.74, 0]);
      root.add(b.build(true));
      const house = buildHouse("cottage", "cream", "red");
      if (house) {
        house.group.scale.setScalar(1.15);
        house.group.position.set(-0.2, 0.76, -0.2);
        root.add(house.group);
        updates.push(house.update);
      }
      const tree = buildItemModel("pine", { leaf: "forest", ball: "red", top: "gold" });
      tree.scale.setScalar(1.2);
      tree.position.set(0.85, 0.76, 0.5);
      root.add(tree);
      const glass = new THREE.Mesh(new THREE.SphereGeometry(1.9, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.78), M.glass);
      glass.position.y = 1.95;
      glass.renderOrder = 2;
      root.add(glass);
      const flakes = new THREE.BufferGeometry();
      const fp = new Float32Array(40 * 3);
      flakes.setAttribute("position", new THREE.BufferAttribute(fp, 3));
      const pts = new THREE.Points(flakes, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, map: glowTex, transparent: true, depthWrite: false }));
      root.add(pts);
      updates.push((t, r) => {
        for (let i = 0; i < 40; i++) {
          const th = i * 2.4 + (r ? 0 : t * 0.4);
          const rr = 0.3 + ((i * 37) % 10) / 10 * 1.2;
          const y = 0.9 + ((i * 0.37 + (r ? 0 : t * 0.08)) % 1) * 2.4;
          fp.set([Math.cos(th) * rr, y, Math.sin(th) * rr], i * 3);
        }
        flakes.attributes.position.needsUpdate = true;
      });
    } else if (f.kind === "stable") {
      // บ้านซานต้าและโรงงานของขวัญ (แทนคอกกวางเดิม) กวางเรนเดียร์สองตัวยืนรออยู่หน้าบ้านเหมือนเดิม
      const house = buildSantaHouse({ small: opts.small, glowTex });
      root.add(house.group);
      updates.push(house.update);
      for (const g of house.glow) addGlow(world(f, g.p), g.color);
      const mats = makeMats();
      for (const [x, z, ry, lead] of [
        [2.95, 2.05, -0.9, true],
        [-2.55, 0.25, 0.7, false],
      ] as [number, number, number, boolean][]) {
        const d = buildReindeer(mats, lead);
        d.group.scale.setScalar(1.75);
        d.group.position.set(x, 0.88, z);
        d.group.rotation.y = ry;
        root.add(d.group);
        updates.push((t, r) => (d.head.rotation.z = r ? 0 : Math.sin(t * 0.9 + x) * 0.12 - 0.1));
      }
      root.userData.zoneRoot = "santa";
    } else if (f.kind === "garden") {
      // สวนไฟ: ต้นสนไฟหลากสี ดาวยอดเรืองแสง และทางเดินไฟวงกลม
      const b = new Bake();
      const cols = [M.bulbY, M.bulbB, M.bulbR, M.bulbG, M.bulbY, M.bulbB, M.bulbY];
      const gardenCone = new THREE.MeshStandardMaterial({ color: 0x173d29, emissive: 0x0b2a1a, emissiveIntensity: 0.6, roughness: 0.9, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
      for (let k = 0; k < 7; k++) {
        const th = (k / 7) * Math.PI * 2;
        const rr = k === 0 ? 0 : 3;
        const cx = k === 0 ? 0 : Math.cos(th) * rr;
        const cz = k === 0 ? 0 : Math.sin(th) * rr;
        const h = k === 0 ? 4 : 2.4;
        const w = k === 0 ? 1.4 : 0.9;
        b.add(new THREE.ConeGeometry(w, h, 10, 1, true), gardenCone, [cx, h / 2, cz]);
        const n = k === 0 ? 70 : 40;
        for (let j = 0; j < n; j++) {
          const u = j / n;
          const r2 = w * (1 - u) + 0.04;
          const a2 = u * Math.PI * 11;
          b.add(new THREE.SphereGeometry(k === 0 ? 0.09 : 0.075, 6, 4), cols[k], [cx + Math.cos(a2) * r2, 0.1 + u * h * 0.95, cz + Math.sin(a2) * r2]);
        }
        b.add(new THREE.OctahedronGeometry(k === 0 ? 0.3 : 0.16), M.bulbY, [cx, h + 0.15, cz]);
        addGlow(world(f, V(cx, h * 0.5, cz)), [0xffe08a, 0x9fdcff, 0xff8fa3, 0x9dffbd][k % 4]);
      }
      for (let j = 0; j < 36; j++) {
        const th = (j / 36) * Math.PI * 2;
        b.add(new THREE.SphereGeometry(0.07, 6, 4), bulbs[j % 4], [Math.cos(th) * 4.4, 0.12, Math.sin(th) * 4.4]);
      }
      root.add(b.build());
    }
    place(f, root);
    if (process.env.NODE_ENV !== "production") {
      const ms = Math.round(performance.now() - featAt);
      if (ms > 16) console.info(`[plaza] ${f.kind} ใช้ ${ms}ms`);
    }
  }

  // แสงเรืองรอบจุดไฟทั้งหมด (ก้อนเดียว)
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute("position", new THREE.Float32BufferAttribute(glowPts, 3));
  gGeo.setAttribute("color", new THREE.Float32BufferAttribute(glowCol, 3));
  const glowMat = (size: number) =>
    new THREE.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const glow = new THREE.Points(gGeo, glowMat(opts.small ? 0.72 : 0.6));
  glow.frustumCulled = false;
  group.add(glow);

  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute("position", new THREE.Float32BufferAttribute(bigPts, 3));
  bGeo.setAttribute("color", new THREE.Float32BufferAttribute(bigCol, 3));
  const bigGlow = new THREE.Points(bGeo, glowMat(opts.small ? 1.8 : 1.5));
  bigGlow.frustumCulled = false;
  group.add(bigGlow);

  // ไฟประดับกะพริบสลับสีเบา ๆ (ปรับความสว่างของวัสดุหลอดไฟสี่สี ไม่แตะเรขาคณิต)
  updates.push((t, r) => {
    bulbs.forEach((m, i) => (m.emissiveIntensity = r ? 1.5 : 1.1 + 0.7 * Math.max(0, Math.sin(t * 2.2 + i * 1.6))));
  });

  return { group, update: (t: number, r: boolean) => updates.forEach((u) => u(t, r)), rinkNpc, ferris: () => ferris, carousel: () => carousel };
}
