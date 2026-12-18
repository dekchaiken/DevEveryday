// ของตกแต่งที่ลากมาแปะบนตุ๊กตาได้ในหมู่บ้านปั้นหิมะ
//
// ต่างจาก snowmanModel.ts ตรงที่นั่นสร้างตุ๊กตาทั้งตัวรวดเดียวจากชุดชิ้นส่วนที่กำหนดไว้
// ส่วนที่นี่แต่ละชิ้นเป็นโมเดลเดี่ยว ๆ ที่หยิบไปวางตรงไหนบนตัวก็ได้
//
// แกนของทุกชิ้น: จุดกำเนิดคือจุดที่แตะผิวก้อนหิมะ และหันหน้าไปทาง +Z
// align บอกว่าเวลาแปะแล้วให้วางตัวยังไง
//   "out"     แนบผิว แกน +Z ของโมเดลชี้ออกตั้งฉากกับผิว และ +Y ชี้ขึ้นฟ้าให้มากที่สุด (จมูก กระดุม ตา)
//   "upright" ตั้งตรงเสมอ หันหน้าตามมุมที่แปะ (หมวก พวงหรีด ของห้อย)
//   "axis"    อยู่กลางแกนของก้อน ที่ความสูงตามมุมที่แปะ (ผ้าพันคอ แขน ที่ปิดหู)
//             ของพวกนี้สมมาตรรอบตัว ถ้าเอาไปแปะที่ผิวจะเบี้ยวไปข้างเดียว
import * as THREE from "three";

export type PropAlign = "out" | "upright" | "axis";
export type PropSpec = {
  k: string;
  label: string;
  group: "หัว" | "หน้า" | "ตัว" | "ประดับ";
  align: PropAlign;
  // ขนาดโดยประมาณ ใช้ตัดสินใจว่าชนกันไหมตอนวาง
  r: number;
  // ช่วงมุมจากยอดก้อนที่ของชิ้นนี้ควรอยู่ (0 = ยอดพอดี, PI/2 = เส้นศูนย์สูตร)
  // แตะนอกช่วงจะถูกดูดเข้ามาให้ เช่นหมวกยังไงก็ต้องอยู่บนหัว ไม่ใช่ข้างแก้ม
  band: [number, number];
  // ของชิ้นนี้ควรเกาะก้อนไหน แตะตรงไหนก็ย้ายไปก้อนนั้นให้
  //   top  ก้อนบนสุด (หัว)   body ก้อนลำตัว   any  ก้อนที่แตะโดน
  ball: "top" | "body" | "any";
};

const TOP: [number, number] = [0, 0.42]; // บนหัว
const FACE: [number, number] = [0.75, 1.35]; // หน้า
const NECK: [number, number] = [2.35, 2.75]; // ใต้หัว คือระดับคอพอดี
const BODY: [number, number] = [1.0, 1.9]; // ลำตัว
const FREE: [number, number] = [0.25, 2.1]; // วางได้เกือบทุกที่

// ---------- ที่เก็บรูปทรงและวัสดุใช้ซ้ำ ----------
// เหตุผลเดียวกับ snowmanModel: วัสดุใหม่ทุกชิ้นต้องคอมไพล์เชเดอร์ใหม่ ซึ่งแพงมาก
const geoCache = new Map<string, THREE.BufferGeometry>();
function G<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const hit = geoCache.get(key);
  if (hit) return hit as T;
  const g = make();
  g.userData.shared = true;
  geoCache.set(key, g);
  return g;
}
const matCache = new Map<string, THREE.Material>();
function M(key: string, make: () => THREE.Material): THREE.Material {
  const hit = matCache.get(key);
  if (hit) return hit;
  const m = make();
  m.userData.shared = true;
  matCache.set(key, m);
  return m;
}
const std = (color: number, rough = 0.6, metal = 0) => M(`s|${color}|${rough}|${metal}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
const glossy = (color: number) => M(`g|${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, clearcoat: 0.9 }));

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};

const SPHERE = (r: number, w = 14, h = 10) => G(`sp|${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
const CYL = (a: number, b: number, h: number, s = 16) => G(`cy|${a}|${b}|${h}|${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const CONE = (r: number, h: number, s = 14) => G(`co|${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const TORUS = (r: number, t: number, a = 10, b = 22, arc = Math.PI * 2) => G(`to|${r}|${t}|${a}|${b}|${arc}`, () => new THREE.TorusGeometry(r, t, a, b, arc));
const BOX = (a: number, b: number, c: number) => G(`bx|${a}|${b}|${c}`, () => new THREE.BoxGeometry(a, b, c));

// ---------- ชิ้นส่วนแต่ละชนิด ----------
const BUILDERS: Record<string, () => THREE.Group> = {
  // ----- หัว -----
  hatTop: () => {
    const g = new THREE.Group();
    const black = std(0x15151c, 0.45);
    g.add(mesh(CYL(0.3, 0.3, 0.03, 24), black, 0, 0.015, 0));
    g.add(mesh(CYL(0.17, 0.18, 0.32, 20), black, 0, 0.18, 0));
    g.add(mesh(CYL(0.185, 0.185, 0.05, 20), std(0xc8323f, 0.5), 0, 0.09, 0));
    return g;
  },
  hatSanta: () => {
    const g = new THREE.Group();
    const red = std(0xc8323f, 0.62);
    const fur = std(0xfdfbf6, 0.9);
    const cone = mesh(CONE(0.2, 0.36, 18), red, 0, 0.2, 0);
    cone.rotation.z = 0.2;
    g.add(cone);
    // วงขนหมวกนอนราบรอบหัว (TorusGeometry ตั้งต้นตั้งตรง ต้องพลิกลงก่อน)
    const brim = mesh(TORUS(0.2, 0.05, 10, 26), fur, 0, 0.04, 0);
    brim.rotation.x = Math.PI / 2;
    g.add(brim);
    g.add(mesh(SPHERE(0.07), fur, 0.14, 0.36, 0));
    return g;
  },
  hatBeanie: () => {
    const g = new THREE.Group();
    const c = std(0x3f74b8, 0.92);
    const cap = mesh(G("beanie", () => new THREE.SphereGeometry(0.21, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)), c, 0, 0.02, 0);
    g.add(cap);
    const fold = mesh(TORUS(0.2, 0.045, 10, 26), std(0xfdfbf6, 0.95), 0, 0.03, 0);
    fold.rotation.x = Math.PI / 2;
    g.add(fold);
    g.add(mesh(SPHERE(0.075, 12, 10), std(0xfdfbf6, 0.95), 0, 0.24, 0));
    return g;
  },
  earmuff: () => {
    const g = new THREE.Group();
    const c = std(0xe0607e, 0.85);
    // ก้านคาดเป็นครึ่งวงโค้งข้ามหัวจากหูซ้ายไปหูขวา
    g.add(mesh(TORUS(0.21, 0.022, 8, 24, Math.PI), std(0x2a2a33, 0.5), 0, -0.02, 0));
    for (const s of [-1, 1]) g.add(mesh(SPHERE(0.085, 14, 10), c, s * 0.2, -0.04, 0));
    return g;
  },

  // ----- หน้า -----
  eyes: () => {
    const g = new THREE.Group();
    const coal = glossy(0x14141a);
    for (const s of [-1, 1]) g.add(mesh(SPHERE(0.035, 12, 10), coal, s * 0.075, 0, 0.01));
    return g;
  },
  nose: () => {
    const g = new THREE.Group();
    const c = mesh(CONE(0.04, 0.22, 14), std(0xe8732c, 0.55), 0, 0, 0);
    c.rotation.x = Math.PI / 2;
    c.position.z = 0.11;
    g.add(c);
    return g;
  },
  smile: () => {
    const g = new THREE.Group();
    const coal = glossy(0x14141a);
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 1.5;
      g.add(mesh(SPHERE(0.022, 10, 8), coal, Math.sin(a) * 0.085, -Math.cos(a) * 0.03, 0.01));
    }
    return g;
  },
  cheeks: () => {
    const g = new THREE.Group();
    const c = M("cheek", () => new THREE.MeshStandardMaterial({ color: 0xf6a5b4, roughness: 0.8, transparent: true, opacity: 0.75 }));
    for (const s of [-1, 1]) g.add(mesh(SPHERE(0.055, 12, 10), c, s * 0.13, -0.02, 0));
    return g;
  },

  // ----- ตัว -----
  scarf: () => {
    const g = new THREE.Group();
    const c = std(0xc8323f, 0.85);
    const wrap = mesh(TORUS(0.23, 0.055, 12, 28), c, 0, 0, 0);
    wrap.rotation.x = Math.PI / 2;
    g.add(wrap);
    const tail = mesh(BOX(0.1, 0.3, 0.05), c, 0.08, -0.17, 0.18);
    tail.rotation.z = 0.12;
    g.add(tail);
    return g;
  },
  buttons: () => {
    const g = new THREE.Group();
    const coal = glossy(0x14141a);
    for (let i = 0; i < 3; i++) g.add(mesh(SPHERE(0.035, 12, 10), coal, 0, 0.1 - i * 0.1, 0.01));
    return g;
  },
  arms: () => {
    // แขนกิ่งไม้สองข้าง ยื่นออกเกือบขนานพื้นแล้วเชิดขึ้นเล็กน้อย
    // สร้างแยกทีละข้างตรง ๆ ไม่ใช้การพลิกด้วยสเกลติดลบ เพราะจะทำให้เงาและการหมุนเพี้ยน
    const g = new THREE.Group();
    const bark = std(0x6b4a2c, 0.9);
    const LEN = 0.46;
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      const tilt = 1.28; // เกือบตั้งฉากกับแกนตั้ง = เกือบขนานพื้น
      const main = mesh(CYL(0.016, 0.022, LEN, 6), bark, 0, LEN / 2, 0);
      const pivot = new THREE.Group();
      pivot.add(main);
      pivot.rotation.z = -s * tilt;
      arm.add(pivot);
      // กิ่งแยกที่ปลาย
      const tipX = s * Math.sin(tilt) * LEN;
      const tipY = Math.cos(tilt) * LEN;
      for (const up of [1, -1]) {
        const twig = mesh(CYL(0.009, 0.012, 0.15, 5), bark, 0, 0.075, 0);
        const tp = new THREE.Group();
        tp.add(twig);
        tp.position.set(tipX, tipY, 0);
        tp.rotation.z = -s * (tilt - up * 0.55);
        arm.add(tp);
      }
      g.add(arm);
    }
    return g;
  },

  // ----- ประดับ -----
  wreath: () => {
    const g = new THREE.Group();
    const leaf = std(0x2f7a4a, 0.85);
    const ring = mesh(TORUS(0.13, 0.035, 10, 24), leaf, 0, 0, 0);
    g.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      g.add(mesh(SPHERE(0.028, 10, 8), glossy(0xc8323f), Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.03));
    }
    return g;
  },
  candycane: () => {
    const g = new THREE.Group();
    const stick = mesh(CYL(0.022, 0.022, 0.3, 10), std(0xfdfbf6, 0.4), 0, 0.15, 0);
    g.add(stick);
    const hook = mesh(TORUS(0.055, 0.022, 8, 14, Math.PI), std(0xc8323f, 0.4), 0, 0.3, 0);
    hook.rotation.y = Math.PI / 2;
    g.add(hook);
    return g;
  },
  gingerbread: () => {
    const g = new THREE.Group();
    const c = std(0xb06a33, 0.85);
    g.add(mesh(SPHERE(0.062, 12, 10), c, 0, 0.17, 0));
    g.add(mesh(BOX(0.11, 0.14, 0.05), c, 0, 0.06, 0));
    for (const s of [-1, 1]) {
      g.add(mesh(BOX(0.04, 0.1, 0.04), c, s * 0.085, 0.08, 0));
      g.add(mesh(BOX(0.04, 0.1, 0.04), c, s * 0.035, -0.04, 0));
    }
    return g;
  },
  star: () => {
    const g = new THREE.Group();
    const gold = M("starGold", () => new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb830, emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.3 }));
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const r = i % 2 === 0 ? 0.11 : 0.045;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    g.add(mesh(G("starExt", () => new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false })), gold, 0, 0.11, 0));
    return g;
  },
  bell: () => {
    const g = new THREE.Group();
    const gold = std(0xe8b84a, 0.3, 0.8);
    g.add(mesh(G("bellBody", () => new THREE.SphereGeometry(0.085, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)), gold, 0, 0.1, 0));
    g.add(mesh(SPHERE(0.028, 10, 8), std(0x8a6a2a, 0.4), 0, 0.05, 0));
    return g;
  },
  gift: () => {
    const g = new THREE.Group();
    const box = std(0x3f74b8, 0.6);
    const band = std(0xf5e6b8, 0.4, 0.2);
    g.add(mesh(BOX(0.17, 0.15, 0.17), box, 0, 0.075, 0));
    g.add(mesh(BOX(0.18, 0.04, 0.05), band, 0, 0.075, 0));
    g.add(mesh(BOX(0.05, 0.04, 0.18), band, 0, 0.075, 0));
    g.add(mesh(TORUS(0.04, 0.014, 8, 14), band, 0, 0.16, 0));
    return g;
  },
  mitten: () => {
    const g = new THREE.Group();
    const c = std(0xc8323f, 0.9);
    g.add(mesh(G("mittenBody", () => new THREE.CapsuleGeometry(0.05, 0.08, 4, 10)), c, 0, 0.09, 0));
    g.add(mesh(G("mittenThumb", () => new THREE.CapsuleGeometry(0.025, 0.04, 4, 8)), c, 0.055, 0.08, 0));
    const cuff = mesh(TORUS(0.052, 0.018, 8, 16), std(0xfdfbf6, 0.95), 0, 0.03, 0);
    cuff.rotation.x = Math.PI / 2;
    g.add(cuff);
    return g;
  },
  snowflake: () => {
    const g = new THREE.Group();
    const ice = M("ice", () => new THREE.MeshPhysicalMaterial({ color: 0xdaf0ff, roughness: 0.15, transmission: 0.3, thickness: 0.2, metalness: 0.1 }));
    for (let i = 0; i < 3; i++) {
      const arm = mesh(BOX(0.016, 0.22, 0.016), ice, 0, 0.11, 0);
      arm.rotation.z = (i / 3) * Math.PI;
      g.add(arm);
    }
    return g;
  },
};

export const PROPS: PropSpec[] = [
  { k: "hatTop", label: "หมวกทรงสูง", group: "หัว", align: "upright", r: 0.3, band: TOP, ball: "top" },
  { k: "hatSanta", label: "หมวกซานตา", group: "หัว", align: "upright", r: 0.22, band: TOP, ball: "top" },
  { k: "hatBeanie", label: "หมวกไหมพรม", group: "หัว", align: "upright", r: 0.22, band: TOP, ball: "top" },
  { k: "earmuff", label: "ที่ปิดหู", group: "หัว", align: "axis", r: 0.22, band: [0.75, 1.15], ball: "top" },
  { k: "eyes", label: "ดวงตา", group: "หน้า", align: "out", r: 0.11, band: FACE, ball: "top" },
  { k: "nose", label: "จมูกแครอท", group: "หน้า", align: "out", r: 0.06, band: FACE, ball: "top" },
  { k: "smile", label: "ปากยิ้ม", group: "หน้า", align: "out", r: 0.1, band: [1.0, 1.5], ball: "top" },
  { k: "cheeks", label: "แก้มแดง", group: "หน้า", align: "out", r: 0.14, band: FACE, ball: "top" },
  { k: "scarf", label: "ผ้าพันคอ", group: "ตัว", align: "axis", r: 0.24, band: NECK, ball: "top" },
  { k: "buttons", label: "กระดุมถ่าน", group: "ตัว", align: "out", r: 0.1, band: BODY, ball: "body" },
  { k: "arms", label: "แขนกิ่งไม้", group: "ตัว", align: "axis", r: 0.4, band: [1.3, 1.65], ball: "body" },
  { k: "wreath", label: "พวงหรีด", group: "ประดับ", align: "out", r: 0.14, band: BODY, ball: "any" },
  { k: "candycane", label: "ไม้เท้าลูกกวาด", group: "ประดับ", align: "upright", r: 0.12, band: FREE, ball: "any" },
  { k: "gingerbread", label: "คุกกี้ขนมปังขิง", group: "ประดับ", align: "upright", r: 0.12, band: FREE, ball: "any" },
  { k: "star", label: "ดาว", group: "ประดับ", align: "upright", r: 0.11, band: FREE, ball: "any" },
  { k: "bell", label: "กระดิ่ง", group: "ประดับ", align: "upright", r: 0.09, band: FREE, ball: "any" },
  { k: "gift", label: "กล่องของขวัญ", group: "ประดับ", align: "upright", r: 0.12, band: FREE, ball: "any" },
  { k: "mitten", label: "ถุงมือ", group: "ประดับ", align: "upright", r: 0.09, band: FREE, ball: "any" },
  { k: "snowflake", label: "เกล็ดหิมะ", group: "ประดับ", align: "out", r: 0.12, band: FREE, ball: "any" },
];

// ดูดมุมที่แตะเข้าช่วงที่ของชิ้นนั้นควรอยู่
export function snapPhi(k: string, ph: number): number {
  const b = BY_KIND.get(k)?.band;
  if (!b) return ph;
  return Math.min(b[1], Math.max(b[0], ph));
}

// ของชิ้นนี้ควรเกาะก้อนไหน แตะตรงไหนก็ย้ายไปให้ (หมวกขึ้นหัว กระดุมลงลำตัว)
export function snapBall(k: string, tapped: number, ballCount: number): number {
  const want = BY_KIND.get(k)?.ball ?? "any";
  const last = Math.max(0, ballCount - 1);
  if (want === "top") return last;
  if (want === "body") return ballCount >= 3 ? last - 1 : 0;
  return Math.min(last, Math.max(0, tapped));
}

export const PROP_GROUPS = ["หัว", "หน้า", "ตัว", "ประดับ"] as const;
const BY_KIND = new Map(PROPS.map((p) => [p.k, p]));

export function propSpec(k: string): PropSpec | undefined {
  return BY_KIND.get(k);
}
export function isProp(k: string): boolean {
  return BY_KIND.has(k);
}

// สร้างโมเดลของตกแต่งหนึ่งชิ้น (คนละชิ้นใช้รูปทรงและวัสดุร่วมกัน จึงสร้างซ้ำได้ถูก)
export function buildProp(k: string): THREE.Group {
  const make = BUILDERS[k];
  const g = make ? make() : new THREE.Group();
  g.name = `prop:${k}`;
  return g;
}

// ลบเฉพาะของที่ไม่ได้ใช้ร่วมกัน (รูปทรงและวัสดุในแคชต้องไม่ถูกคืน)
export function disposeProp(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    const drop = (x: THREE.Material) => {
      if (!x.userData?.shared) x.dispose();
    };
    if (Array.isArray(mat)) mat.forEach(drop);
    else if (mat) drop(mat);
  });
}
