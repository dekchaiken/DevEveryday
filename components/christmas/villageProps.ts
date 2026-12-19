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
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// รายชื่อและวิธีแปะของแต่ละชิ้นอยู่ใน lib/christmas/villageWork.ts (เซิร์ฟเวอร์ใช้ตรวจงานด้วย)
export { PROPS, PROP_GROUPS, propSpec, type PropSpec, type PropAlign } from "@/lib/christmas/villageWork";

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

// ---------- ของตกแต่งชุดเพิ่ม (หมวก หน้า ตัว ประดับ) ----------
// แกนเหมือนชุดแรก: "out" หันหน้า +Z จุดกำเนิดที่ผิว · "upright" จุดกำเนิดที่ฐาน · "axis" อยู่กลางตัว วงรอบรัศมีราว 0.24
const gold = () => M("gold", () => new THREE.MeshStandardMaterial({ color: 0xe0ad3c, roughness: 0.22, metalness: 1 }));
const glow = (c: number, i = 1.6) => M(`e|${c}|${i}`, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.4 }));
const lightsColored = (count: number, radius: number, turns: number, height: number) =>
  G(`lights|${count}|${radius}|${turns}|${height}`, () => {
    const cols = [0xff4d5e, 0xffd04a, 0x58d1ff, 0x74ff8a, 0xff9ad5];
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const a = t * turns * Math.PI * 2;
      const b = new THREE.SphereGeometry(0.022, 6, 4).toNonIndexed().translate(Math.sin(a) * radius, -t * height, Math.cos(a) * radius);
      const c = new THREE.Color(cols[i % cols.length]);
      const arr = new Float32Array((b.attributes.position as THREE.BufferAttribute).count * 3);
      for (let k = 0; k < arr.length; k += 3) arr.set([c.r * 1.8, c.g * 1.8, c.b * 1.8], k);
      b.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      b.deleteAttribute("uv");
      parts.push(b);
    }
    return mergeGeometries(parts)!;
  });
const signTexture = () =>
  M("signTex", () => {
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 128;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#6e4527";
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = "rgba(255,240,210,0.5)";
    g.lineWidth = 6;
    g.strokeRect(8, 8, 240, 112);
    g.fillStyle = "#fff6e4";
    g.textAlign = "center";
    g.font = "700 34px Georgia, serif";
    g.fillText("Merry", 128, 56);
    g.fillText("Christmas", 128, 96);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
  });

const EXTRA_BUILDERS: Record<string, () => THREE.Group> = {
  // ----- หัว -----
  crown: () => {
    const g = new THREE.Group();
    g.add(mesh(CYL(0.17, 0.17, 0.09, 24), gold(), 0, 0.045, 0));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tip = mesh(CONE(0.035, 0.1, 6), gold(), Math.sin(a) * 0.16, 0.13, Math.cos(a) * 0.16);
      g.add(tip);
      g.add(mesh(SPHERE(0.018, 8, 6), glossy(i % 2 ? 0xc21a32 : 0x2b6fd6), Math.sin(a) * 0.172, 0.05, Math.cos(a) * 0.172));
    }
    return g;
  },
  antlers: () => {
    const g = new THREE.Group();
    const brown = std(0x6b4423, 0.85);
    for (const s of [-1, 1]) {
      const main = mesh(CYL(0.018, 0.025, 0.32, 8), brown, s * 0.12, 0.15, 0);
      main.rotation.z = -s * 0.45;
      g.add(main);
      for (const [h, l, a] of [[0.12, 0.12, 0.9], [0.22, 0.1, 0.7], [0.29, 0.08, -0.3]] as const) {
        const b = mesh(CYL(0.012, 0.016, l, 6), brown, s * (0.12 + Math.sin(0.45) * h) + s * Math.sin(a) * l * 0.4, 0.04 + h, Math.cos(a) * 0.03);
        b.rotation.z = -s * a;
        g.add(b);
      }
    }
    g.add(mesh(TORUS(0.18, 0.015, 6, 20, Math.PI), std(0x8b1d2c, 0.6), 0, 0.0, 0));
    return g;
  },
  halo: () => {
    const g = new THREE.Group();
    const h = mesh(TORUS(0.13, 0.018, 10, 32), glow(0xffd36a, 2.2), 0, 0.2, 0);
    h.rotation.x = Math.PI / 2;
    g.add(h);
    return g;
  },
  bowHead: () => {
    const g = new THREE.Group();
    const red = glossy(0xc21a32);
    g.add(mesh(TORUS(0.2, 0.02, 6, 22, Math.PI), red, 0, -0.02, 0));
    for (const s of [-1, 1]) {
      const loop = mesh(SPHERE(0.07, 12, 8), red, s * 0.08, 0.18, 0);
      loop.scale.set(1.4, 0.8, 0.5);
      g.add(loop);
    }
    g.add(mesh(SPHERE(0.035, 10, 8), red, 0, 0.18, 0));
    return g;
  },
  elfHat: () => {
    const g = new THREE.Group();
    const green = std(0x2f7a4a, 0.85);
    const cone = mesh(CONE(0.19, 0.42, 18), green, 0, 0.22, 0);
    cone.rotation.z = -0.25;
    g.add(cone);
    const band = mesh(TORUS(0.18, 0.04, 8, 24), std(0xc21a32, 0.7), 0, 0.03, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
    g.add(mesh(SPHERE(0.04, 10, 8), gold(), 0.12, 0.42, 0));
    return g;
  },
  // ----- หน้า -----
  glasses: () => {
    const g = new THREE.Group();
    const black = std(0x1b1b20, 0.4, 0.3);
    for (const s of [-1, 1]) g.add(mesh(TORUS(0.045, 0.008, 6, 20), black, s * 0.065, 0, 0.012));
    g.add(mesh(BOX(0.04, 0.008, 0.008), black, 0, 0.008, 0.012));
    return g;
  },
  shades: () => {
    const g = new THREE.Group();
    const lens = M("lens", () => new THREE.MeshPhysicalMaterial({ color: 0x15151c, roughness: 0.05, metalness: 0.3, clearcoat: 1 }));
    for (const s of [-1, 1]) {
      const l = mesh(CYL(0.05, 0.05, 0.012, 20), lens, s * 0.066, 0, 0.014);
      l.rotation.x = Math.PI / 2;
      l.scale.set(1.15, 1, 0.8);
      g.add(l);
    }
    g.add(mesh(BOX(0.2, 0.012, 0.01), std(0x15151c, 0.3, 0.5), 0, 0.035, 0.014));
    return g;
  },
  pipe: () => {
    const g = new THREE.Group();
    const wood = std(0x6b4423, 0.6);
    const stem = mesh(CYL(0.008, 0.01, 0.12, 8), std(0x2b2018, 0.5), 0.04, -0.01, 0.06);
    stem.rotation.set(Math.PI / 2, 0, 0.5);
    g.add(stem);
    g.add(mesh(CYL(0.025, 0.02, 0.05, 12), wood, 0.08, 0.01, 0.11));
    return g;
  },
  mustache: () => {
    const g = new THREE.Group();
    const black = std(0x241a14, 0.7);
    for (const s of [-1, 1]) {
      const m = mesh(SPHERE(0.035, 10, 8), black, s * 0.035, 0, 0.012);
      m.scale.set(1.5, 0.55, 0.6);
      m.rotation.z = s * 0.25;
      g.add(m);
      const curl = mesh(SPHERE(0.016, 8, 6), black, s * 0.085, 0.012, 0.012);
      g.add(curl);
    }
    return g;
  },
  // ----- ตัว -----
  bowtie: () => {
    const g = new THREE.Group();
    const red = glossy(0xc21a32);
    for (const s of [-1, 1]) {
      const w = mesh(CONE(0.05, 0.08, 4), red, s * 0.045, 0, 0.015);
      w.rotation.z = (s * Math.PI) / 2;
      w.scale.set(1, 1, 0.45);
      g.add(w);
    }
    g.add(mesh(SPHERE(0.022, 10, 8), red, 0, 0, 0.02));
    return g;
  },
  heart: () => {
    const g = new THREE.Group();
    const red = glossy(0xd1213c);
    for (const s of [-1, 1]) g.add(mesh(SPHERE(0.038, 12, 10), red, s * 0.026, 0.012, 0.015));
    const tip = mesh(CONE(0.055, 0.07, 4), red, 0, -0.03, 0.015);
    tip.rotation.z = Math.PI;
    tip.scale.set(1, 1, 0.55);
    g.add(tip);
    return g;
  },
  wings: () => {
    // ปีกนางฟ้า: ขนนกห้าเส้นต่อข้าง กางเป็นพัด สีขาวนวลเหลือบเงา มีแนวขอบทองด้านบน
    const g = new THREE.Group();
    // ขาวมุกอมฟ้า ตัดกับตัวตุ๊กตาที่เป็นหิมะขาว (ขาวล้วนจะกลืนจนมองไม่ออกว่าเป็นปีก)
    const feather = M("feather", () => new THREE.MeshPhysicalMaterial({ color: 0xd9e3f2, roughness: 0.5, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.4, clearcoat: 0.3 }));
    for (const s of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const a = 0.2 + k * 0.3; // องศาจากแนวนอนขึ้นไป
        const len = 0.52 - k * 0.05;
        const f = mesh(G(`fea|${k}`, () => new THREE.SphereGeometry(1, 14, 8)), feather, 0, 0, 0.02 + k * 0.004);
        f.scale.set(len / 2, 0.07, 0.03);
        f.position.set(s * (0.04 + Math.cos(a) * len * 0.5), 0.02 + Math.sin(a) * len * 0.5, 0.02 + k * 0.004);
        f.rotation.z = s * a;
        g.add(f);
      }
      const rim = mesh(TORUS(0.3, 0.014, 6, 24, Math.PI * 0.45), gold(), s * 0.02, -0.08, 0.035);
      rim.rotation.z = s > 0 ? 0.25 : Math.PI - 0.25 - Math.PI * 0.45;
      g.add(rim);
    }
    return g;
  },
  cape: () => {
    // ผ้าคลุมไหล่: วงรอบคอ แผ่นผ้าห้อยลงด้านหลัง (ฝั่ง -Z ตรงข้ามจุดที่แตะ)
    const g = new THREE.Group();
    const red = std(0xa3142e, 0.8);
    const collar = mesh(TORUS(0.24, 0.035, 8, 28), gold(), 0, 0, 0);
    collar.rotation.x = Math.PI / 2;
    g.add(collar);
    const cloth = mesh(G("capeCloth", () => new THREE.CylinderGeometry(0.26, 0.38, 0.55, 20, 1, true, Math.PI * 0.55, Math.PI * 0.9)), red, 0, -0.28, 0);
    cloth.material = M("capeD", () => new THREE.MeshStandardMaterial({ color: 0xa3142e, roughness: 0.8, side: THREE.DoubleSide }));
    g.add(cloth);
    return g;
  },
  lights: () => {
    // ไฟประดับพันรอบตัวเป็นเกลียว (วางกลางตัว ขยายตามความกว้าง)
    const g = new THREE.Group();
    g.add(mesh(lightsColored(28, 0.25, 1.6, 0.36), M("bulbs", () => new THREE.MeshBasicMaterial({ vertexColors: true })), 0, 0.18, 0));
    return g;
  },
  // ----- ประดับ -----
  ornament: () => {
    const g = new THREE.Group();
    for (const [x, y, c] of [[0, 0.1, 0xc21a32], [0.08, 0.07, 0xe0ad3c], [-0.07, 0.06, 0x2b6fd6]] as const) {
      g.add(mesh(SPHERE(0.055, 18, 14), M(`orn|${c}`, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, metalness: 0.6, clearcoat: 1 })), x, y, 0));
      g.add(mesh(CYL(0.014, 0.014, 0.02, 10), gold(), x, y + 0.06, 0));
    }
    return g;
  },
  miniTree: () => {
    const g = new THREE.Group();
    const green = std(0x1f5a35, 0.85);
    for (let k = 0; k < 3; k++) g.add(mesh(CONE(0.12 - k * 0.03, 0.14, 12), green, 0, 0.1 + k * 0.08, 0));
    g.add(mesh(CYL(0.02, 0.02, 0.06, 8), std(0x5a3a22, 0.9), 0, 0.03, 0));
    g.add(mesh(G("ministar", () => new THREE.OctahedronGeometry(0.03)), glow(0xffd36a, 1.8), 0, 0.33, 0));
    for (let i = 0; i < 7; i++) {
      const a = i * 2.3;
      const h = 0.1 + (i / 7) * 0.18;
      const r = 0.1 - (i / 7) * 0.06;
      g.add(mesh(SPHERE(0.012, 6, 4), glow([0xff4d5e, 0xffd04a, 0x58d1ff][i % 3], 1.5), Math.sin(a) * r, h, Math.cos(a) * r));
    }
    return g;
  },
  candle: () => {
    const g = new THREE.Group();
    g.add(mesh(CYL(0.03, 0.03, 0.14, 14), std(0xf6eee2, 0.5), 0, 0.07, 0));
    g.add(mesh(CYL(0.05, 0.05, 0.012, 16), gold(), 0, 0.006, 0));
    const flame = mesh(SPHERE(0.014, 8, 6), glow(0xffb347, 3), 0, 0.165, 0);
    flame.scale.set(1, 1.8, 1);
    g.add(flame);
    return g;
  },
  cocoa: () => {
    const g = new THREE.Group();
    g.add(mesh(CYL(0.045, 0.04, 0.09, 18), glossy(0xc21a32), 0, 0.045, 0));
    g.add(mesh(CYL(0.04, 0.04, 0.005, 18), std(0x5a3418, 0.4), 0, 0.085, 0));
    for (const [x, z] of [[0.012, 0], [-0.015, 0.012]] as const) g.add(mesh(BOX(0.018, 0.018, 0.018), std(0xffffff, 0.8), x, 0.092, z));
    const handle = mesh(TORUS(0.025, 0.008, 6, 14, Math.PI), glossy(0xc21a32), 0.045, 0.048, 0);
    handle.rotation.z = -Math.PI / 2;
    g.add(handle);
    return g;
  },
  teddy: () => {
    const g = new THREE.Group();
    const fur = std(0x9a6a3c, 0.95);
    g.add(mesh(SPHERE(0.07, 14, 10), fur, 0, 0.07, 0));
    g.add(mesh(SPHERE(0.055, 14, 10), fur, 0, 0.17, 0));
    for (const s of [-1, 1]) {
      g.add(mesh(SPHERE(0.02, 8, 6), fur, s * 0.04, 0.215, 0));
      g.add(mesh(SPHERE(0.025, 8, 6), fur, s * 0.07, 0.09, 0.02));
      g.add(mesh(SPHERE(0.008, 6, 4), std(0x15151c, 0.3), s * 0.018, 0.18, 0.05));
    }
    g.add(mesh(SPHERE(0.018, 8, 6), std(0xd9b38a, 0.9), 0, 0.16, 0.048));
    g.add(mesh(TORUS(0.035, 0.008, 6, 14), glossy(0xc21a32), 0, 0.12, 0));
    return g;
  },
  umbrella: () => {
    const g = new THREE.Group();
    g.add(mesh(CYL(0.006, 0.006, 0.4, 8), std(0x2b2018, 0.5), 0, 0.2, 0));
    const canopy = mesh(G("umb", () => new THREE.SphereGeometry(0.2, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2.6)), M("umbM", () => new THREE.MeshStandardMaterial({ color: 0xc21a32, roughness: 0.6, side: THREE.DoubleSide })), 0, 0.3, 0);
    g.add(canopy);
    const hook = mesh(TORUS(0.025, 0.006, 6, 12, Math.PI), std(0x2b2018, 0.5), 0.025, 0.0, 0);
    hook.rotation.z = Math.PI;
    g.add(hook);
    return g;
  },
  signboard: () => {
    const g = new THREE.Group();
    const wood = std(0x6e4527, 0.85);
    g.add(mesh(CYL(0.012, 0.012, 0.32, 8), wood, 0, 0.16, 0));
    const board = mesh(G("signB", () => new THREE.BoxGeometry(0.26, 0.13, 0.015)), signTexture(), 0, 0.3, 0.01);
    g.add(board);
    return g;
  },
  snowglobe: () => {
    const g = new THREE.Group();
    g.add(mesh(CYL(0.06, 0.07, 0.04, 18), std(0x6e4527, 0.6), 0, 0.02, 0));
    g.add(mesh(SPHERE(0.065, 18, 14), M("globe", () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transmission: 0.9, thickness: 0.05, transparent: true, opacity: 0.35 })), 0, 0.1, 0));
    g.add(mesh(CONE(0.025, 0.05, 8), std(0x1f5a35, 0.8), 0, 0.09, 0));
    g.add(mesh(SPHERE(0.045, 12, 6), std(0xffffff, 0.9), 0, 0.055, 0));
    return g;
  },
  broom: () => {
    const g = new THREE.Group();
    const stick = mesh(CYL(0.008, 0.008, 0.45, 8), std(0x7a5232, 0.7), 0, 0.26, 0);
    g.add(stick);
    g.add(mesh(CONE(0.05, 0.12, 10), std(0xc9a25a, 0.95), 0, 0.04, 0));
    g.add(mesh(TORUS(0.03, 0.006, 6, 12), std(0x8b1d2c, 0.6), 0, 0.1, 0));
    return g;
  },
};
Object.assign(BUILDERS, EXTRA_BUILDERS);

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
