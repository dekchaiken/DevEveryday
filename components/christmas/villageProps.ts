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
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { PROPS } from "@/lib/christmas/villageWork";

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


// ---------- สีที่ผู้ใช้เลือก ----------
// buildProp ตั้งค่านี้ก่อนเรียกตัวสร้าง ชิ้นส่วนที่เปลี่ยนสีได้ใช้ tc(สีเดิม) แทนสีตายตัว
let TINT: number | null = null;
const tc = (fallback: number) => TINT ?? fallback;

// ---------- พื้นผิวผ้าจริง (Poly Haven CC0: knitted_fleece velour_velvet polar_fleece) ----------
// ใช้ลายนูนกับความหยาบของผ้าจริง สีมาจากสีที่ตั้ง จึงเปลี่ยนสีได้โดยยังเห็นลายถักหรือขนผ้า
type FabricKind = "knit" | "velvet" | "fleece" | "satin" | "felt";
const FABRIC_FILE: Record<FabricKind, string> = {
  knit: "knitted_fleece",
  velvet: "velour_velvet",
  fleece: "polar_fleece",
  satin: "crepe_satin",
  felt: "wool_boucle",
};
const texCache = new Map<string, THREE.Texture>();
// รอพื้นผิวผ้าโหลดเสร็จก่อนวาดรูปย่อ ไม่งั้นแผนที่ความหยาบยังว่าง (อ่านได้ 0) ผ้าจะมันวาวซีดเหมือนพลาสติก
const texWait: Promise<void>[] = [];
function fabricTex(kind: FabricKind, map: "nor" | "arm", repeat: number): THREE.Texture | null {
  return texFile(FABRIC_FILE[kind], map, repeat);
}
// พื้นผิวจริงจาก /village/textures (diff = สี, nor = ลายนูน, arm = เงา/ความหยาบ/โลหะ)
function texFile(file: string, map: "diff" | "nor" | "arm", repeat: number, repeatY = repeat): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const key = `${file}|${map}|${repeat}|${repeatY}`;
  let t = texCache.get(key);
  if (!t) {
    let done!: () => void;
    texWait.push(new Promise<void>((r) => (done = r)));
    t = new THREE.TextureLoader().load(`/village/textures/${file}_${map}.jpg`, () => done(), undefined, () => done());
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeatY);
    if (map === "diff") t.colorSpace = THREE.SRGBColorSpace;
    t.userData.shared = true;
    texCache.set(key, t);
  }
  return t;
}
export const fabric = (kind: FabricKind, color: number, repeat = 3) =>
  M(`fab|${kind}|${color}|${repeat}`, () => {
    // ขนผ้าสะท้อนแสงเป็นสีเดียวกับผ้าแต่สว่างกว่านิดหนึ่ง (มากไปผ้าจะดูซีดเป็นสีพาสเทล)
    const sheen = new THREE.Color(color).lerp(new THREE.Color(0xffffff), kind === "velvet" ? 0.12 : 0.2);
    return new THREE.MeshPhysicalMaterial({
      color,
      normalMap: fabricTex(kind, "nor", repeat),
      normalScale: new THREE.Vector2(kind === "knit" ? 1.6 : 1, kind === "knit" ? 1.6 : 1),
      roughnessMap: fabricTex(kind, "arm", repeat),
      // ซาตินเงาลื่น กำมะหยี่ขนนุ่มสะท้อนแสงตามขอบ ผ้าอื่นด้าน
      roughness: kind === "satin" ? 0.55 : 1,
      sheen: kind === "velvet" ? 0.8 : kind === "satin" ? 1 : 0.45,
      sheenColor: kind === "satin" ? new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45) : sheen,
      sheenRoughness: kind === "velvet" ? 0.35 : kind === "satin" ? 0.25 : 0.6,
      clearcoat: kind === "satin" ? 0.25 : 0,
      clearcoatRoughness: 0.4,
    });
  });

// ---------- วัสดุจริงอื่น ๆ ----------
// ถ่านหิน: หินสีดำด้านมีเหลี่ยมและรูพรุน (ลายนูนจากหินจริง) สะท้อนแสงเป็นจุด ๆ
const coalMat = () =>
  M("coal", () => new THREE.MeshStandardMaterial({ color: 0x1d1c20, roughness: 0.85, roughnessMap: texFile("dark_rock_02", "arm", 2), normalMap: texFile("dark_rock_02", "nor", 2), normalScale: new THREE.Vector2(1.4, 1.4) }));
// เปลือกไม้จริง (กิ่งไม้ ด้ามไม้กวาด) ลายตามยาวกิ่ง
const barkMat = (tint = 0xffffff) =>
  M(`bark|${tint}`, () => new THREE.MeshStandardMaterial({ color: tint, map: texFile("bark_brown_02", "diff", 1, 4), normalMap: texFile("bark_brown_02", "nor", 1, 4), roughnessMap: texFile("bark_brown_02", "arm", 1, 4), roughness: 1 }));
// ไม้ขัดเงา (ไปป์ ด้ามร่ม) ลายเสี้ยนไม้ใต้แล็กเกอร์
const polishedWood = (color: number) =>
  M(`pw|${color}`, () => new THREE.MeshPhysicalMaterial({ color, map: texFile("bark_brown_02", "diff", 0.3, 1), roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
// โลหะทองเหลืองขัด มีรอยขนแมวเล็กน้อย
const brass = () => M("brass2", () => new THREE.MeshStandardMaterial({ color: 0xe2b04f, metalness: 1, roughness: 0.26, roughnessMap: texFile("dark_rock_02", "arm", 3), normalMap: texFile("crepe_satin", "nor", 2), normalScale: new THREE.Vector2(0.08, 0.08) }));
// แก้วใส (เลนส์ ลูกแก้ว) กับแก้วเคลือบเงิน (ลูกบอลคริสต์มาส)
const glass = (color = 0xffffff, opacity = 0.25) =>
  // ไม่ใช้ transmission: วัสดุนั้นทำให้ต้องวาดทั้งฉากเพิ่มอีกรอบทุกเฟรม (หมู่บ้านหลายร้อยตัวจะช้าลงครึ่งหนึ่ง)
  // ใช้ความโปร่งใสธรรมดากับเงาสะท้อนแทน ดูเป็นแก้วใสเหมือนกัน
  M(`glass|${color}|${opacity}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.03, metalness: 0, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, depthWrite: false }));
const mirrorGlass = (color: number) => M(`mg|${color}`, () => new THREE.MeshPhysicalMaterial({ color, metalness: 0.85, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.25 }));
// เซรามิกเคลือบเงา (แก้วโกโก้)
const ceramic = (color: number) => M(`cer|${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }));
// ขี้ผึ้ง (เทียน): ด้านนวล แสงทะลุนิด ๆ
const wax = () => M("wax", () => new THREE.MeshPhysicalMaterial({ color: 0xf7efe0, roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color(0xfff3dc), emissive: 0x3a2a14, emissiveIntensity: 0.25 }));
// คุกกี้อบ: ผิวขรุขระร่วน ๆ (ใช้ลายนูนหินละเอียด)
const cookie = () => M("cookie", () => new THREE.MeshStandardMaterial({ color: 0xa8612c, roughness: 0.92, normalMap: texFile("dark_rock_02", "nor", 6), normalScale: new THREE.Vector2(0.7, 0.7) }));
// ใบสน: เขียวเข้มด้านมีเงาอ่อน ๆ
const pine = () => M("pine", () => new THREE.MeshStandardMaterial({ color: 0x1d4a2c, roughness: 0.7 }));
// ลูกกวาดลายขาวแดงเคลือบน้ำตาลเงา
const candyStripe = () =>
  M("candy", () => {
    const cv = document.createElement("canvas");
    cv.width = 64;
    cv.height = 256;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#fbf7ef";
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = "#c8162c";
    for (let i = -2; i < 12; i++) {
      g.beginPath();
      g.moveTo(0, i * 32);
      g.lineTo(64, i * 32 + 22);
      g.lineTo(64, i * 32 + 40);
      g.lineTo(0, i * 32 + 18);
      g.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    // ทั้งแท่งยาวราว 1.7 หน่วยพิกัด ซ้ำ 0.45 = ราวสิบแถบตลอดแท่ง (ถี่กว่านี้จะกลืนเป็นสีชมพูอมเทา)
    t.repeat.set(1, 0.45);
    // เคลือบเงาบาง ๆ พอ (เคลือบหนาจะสะท้อนฟ้าจนแดงซีดเป็นชมพูอมเทา)
    return new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.32, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.6 });
  });
// แก้มชมพู: ไล่สีจางนุ่มเหมือนแต้มแป้ง (ไม่ใช่ลูกบอล)
const blushMat = () =>
  M("blush", () => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, "rgba(242,120,140,0.85)");
    r.addColorStop(0.6, "rgba(242,130,150,0.35)");
    r.addColorStop(1, "rgba(242,140,160,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  });

// ---------- รูปทรงช่วยสร้าง ----------
// สุ่มแบบคงที่ตามเลข (ชิ้นเดิมหน้าตาเดิมทุกครั้ง)
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
// ก้อนถ่าน: ทรงกลมบุบเป็นเหลี่ยม ๆ แต่ละเม็ดไม่เหมือนกัน
const coalLump = (r: number, seed: number) =>
  G(`lump|${r}|${seed}`, () => {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    const rand = rnd(seed * 97 + 11);
    const bumps = Array.from({ length: 6 }, () => [new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), 0.12 + rand() * 0.18] as const);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = v.clone().normalize();
      let f = 1;
      for (const [d, k] of bumps) f -= Math.max(0, n.dot(d) - 0.55) * k * 2.2;
      v.multiplyScalar(f);
      v.z *= 0.8; // แบนลงนิดหนึ่งตามแนวที่ฝังในหิมะ
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
// ท่อเรียวตามเส้นโค้ง (กิ่งไม้ เขากวาง หนวด ไม้เท้าลูกกวาด) รัศมีเปลี่ยนจาก r0 ไป r1
function taperTube(pts: THREE.Vector3[], r0: number, r1: number, seg = 16, radial = 8, cap = true): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const fr = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const c = curve.getPointAt(t);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const n = fr.normals[i].clone().multiplyScalar(Math.cos(a)).add(fr.binormals[i].clone().multiplyScalar(Math.sin(a)));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
      nor.push(n.x, n.y, n.z);
      uv.push(j / radial, t * curve.getLength() * 4);
    }
  }
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  if (cap) {
    // ปิดปลายสองข้างด้วยจุดกลาง (ปลายกิ่งไม่กลวง)
    for (const [i, sign] of [[0, -1], [seg, 1]] as const) {
      const c = curve.getPointAt(i / seg);
      const tan = curve.getTangentAt(i / seg).multiplyScalar(sign);
      const ci = pos.length / 3;
      pos.push(c.x, c.y, c.z);
      nor.push(tan.x, tan.y, tan.z);
      uv.push(0.5, 0.5);
      for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j;
        if (sign > 0) idx.push(a, a + 1, ci);
        else idx.push(a + 1, a, ci);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// กิ่งไม้คด ๆ: จุดตามแนว dir มีส่ายสุ่ม
function crookedPath(from: THREE.Vector3, dir: THREE.Vector3, len: number, n: number, wobble: number, seed: number): THREE.Vector3[] {
  const rand = rnd(seed);
  const d = dir.clone().normalize();
  const side = new THREE.Vector3(0, 0, 1).cross(d).normalize();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = from.clone().addScaledVector(d, len * t);
    if (i > 0) p.addScaledVector(side, (rand() - 0.5) * wobble).add(new THREE.Vector3(0, 0, (rand() - 0.5) * wobble * 0.6));
    pts.push(p);
  }
  return pts;
}
// ใบสนเป็นเส้นเล็ก ๆ จำนวนมาก แตกออกจากแกนกลาง (ใช้ทำพวงหรีดกับต้นสนจิ๋ว)
// at(i) คืนตำแหน่งโคนกับทิศของใบที่ i
function needleCloud(key: string, count: number, at: (i: number, rand: () => number) => [THREE.Vector3, THREE.Vector3], len = 0.045): THREE.BufferGeometry {
  return G(`needles|${key}`, () => {
    const base = new THREE.CylinderGeometry(0.0022, 0.004, len, 3, 1).translate(0, len / 2, 0);
    base.deleteAttribute("uv");
    const rand = rnd(count * 31 + key.length);
    const parts: THREE.BufferGeometry[] = [];
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const [p, d] = at(i, rand);
      q.setFromUnitVectors(up, d.normalize());
      m.compose(p, q, new THREE.Vector3(1, 0.7 + rand() * 0.6, 1));
      parts.push(base.clone().applyMatrix4(m));
    }
    const g = mergeGeometries(parts)!;
    parts.forEach((x) => x.dispose());
    base.dispose();
    return g;
  });
}
const lathe = (key: string, pts: [number, number][], seg = 32) => G(`lathe|${key}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));
// โบว์ผ้าซาติน: ห่วงสองข้าง ปมกลาง หางสองเส้น (หันหน้า +Z)
function satinBow(color: number, size = 1): THREE.Group {
  const g = new THREE.Group();
  const m = fabric("satin", color, 2);
  for (const s of [-1, 1]) {
    const loop = mesh(G("bowLoop", () => new THREE.TorusGeometry(0.03, 0.012, 10, 20)), m, s * 0.032 * size, 0.004 * size, 0);
    loop.scale.set(1.25 * size, 0.85 * size, 0.6 * size);
    loop.rotation.z = s * 0.25;
    g.add(loop);
    const tail = mesh(G("bowTail", () => new THREE.BoxGeometry(0.018, 0.06, 0.004)), m, s * 0.014 * size, -0.035 * size, 0.004);
    tail.rotation.z = s * 0.35;
    tail.scale.setScalar(size);
    g.add(tail);
  }
  const knot = mesh(SPHERE(0.013, 12, 10), m, 0, 0.003 * size, 0.006);
  knot.scale.set(size, size, 0.8 * size);
  g.add(knot);
  return g;
}
// ใบฮอลลี่สองใบกับเบอร์รีแดงสามลูก (หันหน้า +Z)
function hollySprig(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    leafShape.lineTo(t * 0.07, Math.sin(t * Math.PI) * 0.022 + (i % 2 ? 0.006 : 0));
  }
  for (let i = 6; i >= 0; i--) {
    const t = i / 6;
    leafShape.lineTo(t * 0.07, -Math.sin(t * Math.PI) * 0.022 - (i % 2 ? 0.006 : 0));
  }
  const leafGeo = G("holly", () => new THREE.ExtrudeGeometry(leafShape, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.001, bevelSegments: 1 }));
  const leafM = M("hollyLeaf", () => new THREE.MeshPhysicalMaterial({ color: 0x1f5a33, roughness: 0.35, clearcoat: 0.6 }));
  for (const a of [0.5, 2.5]) {
    const l = mesh(leafGeo, leafM, 0, 0, 0);
    l.rotation.z = a;
    l.scale.setScalar(scale);
    g.add(l);
  }
  for (const [x, y] of [[0, 0.008], [0.012, -0.004], [-0.011, -0.005]] as const) g.add(mesh(SPHERE(0.0085, 10, 8), M("berry", () => new THREE.MeshPhysicalMaterial({ color: 0xb3101f, roughness: 0.2, clearcoat: 1 })), x * scale, y * scale, 0.008));
  return g;
}

// หมวกซานตาทรงจริง: กรวยผ้าที่งอพับลงด้านข้างตามน้ำหนักพู่ (ไม่ใช่กรวยตรง)
function floppyCone(base: number, height: number): THREE.BufferGeometry {
  const ringN = 22, segN = 24;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const p0 = new THREE.Vector3(0, 0, 0), p1 = new THREE.Vector3(0, height * 0.75, 0), p2 = new THREE.Vector3(height * 0.55, height * 0.62, 0);
  const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
  for (let i = 0; i <= segN; i++) {
    const t = i / segN;
    const c = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const n1 = new THREE.Vector3(0, 0, 1);
    const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
    const r = base * (1 - t) ** 0.9 + 0.012;
    for (let j = 0; j <= ringN; j++) {
      const a = (j / ringN) * Math.PI * 2;
      const v = n1.clone().multiplyScalar(Math.cos(a) * r).add(n2.clone().multiplyScalar(Math.sin(a) * r)).add(c);
      pos.push(v.x, v.y, v.z);
      uv.push(j / ringN, t);
    }
  }
  for (let i = 0; i < segN; i++)
    for (let j = 0; j < ringN; j++) {
      const a = i * (ringN + 1) + j, b = a + ringN + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- โมเดลจริง (โหลดครั้งเดียว ใช้ซ้ำทุกชิ้น) ----------
const modelCache = new Map<string, Promise<THREE.Group>>();
const modelReady = new Map<string, THREE.Group>(); // โหลดเสร็จแล้ว ใช้ได้ทันทีไม่ต้องรอ
function loadModel(name: string): Promise<THREE.Group> {
  let p = modelCache.get(name);
  if (!p) {
    p = import("three/examples/jsm/loaders/GLTFLoader.js").then(
      ({ GLTFLoader }) =>
        new Promise<THREE.Group>((resolve) => {
          new GLTFLoader().load(
            `/village/models/${name}/${name}.gltf`,
            (r) => {
              const src = r.scene;
              // จัดให้ฐานอยู่ที่ y = 0 และกึ่งกลางอยู่ที่แกน ตรงกับแบบแผนของของตกแต่ง
              const box = new THREE.Box3().setFromObject(src);
              const c = box.getCenter(new THREE.Vector3());
              src.position.set(-c.x, -box.min.y, -c.z);
              const wrap = new THREE.Group();
              wrap.add(src);
              wrap.traverse((o) => {
                const m = o as THREE.Mesh;
                if (!m.isMesh) return;
                m.castShadow = true;
                m.geometry.userData.shared = true;
                const mats = Array.isArray(m.material) ? m.material : [m.material];
                mats.forEach((x) => (x.userData.shared = true));
              });
              modelReady.set(name, wrap);
              resolve(wrap);
            },
            undefined,
            () => resolve(new THREE.Group()),
          );
        }),
    );
    modelCache.set(name, p);
  }
  return p;
}
// เรียกตอนเปิดลานปั้น ให้โมเดลจริงพร้อมก่อนเปิดถาด
export function preloadPropModels(): Promise<unknown> {
  // สร้างวัสดุผ้าทุกชนิดไว้ก่อน ให้เริ่มโหลดพื้นผิว แล้วรอทั้งโมเดลและพื้นผิว
  if (typeof document !== "undefined") for (const k of PROPS) disposeProp(buildProp(k.k));
  return Promise.all([...Object.values(MODEL_PROPS).map((m) => loadModel(m.file)), ...texWait]);
}
const MODEL_PROPS: Record<string, { file: string; scale: number; tint?: boolean }> = {
  knitHat: { file: "fishermans_hat", scale: 1.5, tint: true },
  gloves: { file: "garden_gloves_01", scale: 1.1 },
  boots: { file: "rubber_boots", scale: 1.0 },
  duck: { file: "rubber_duck_toy", scale: 0.9 },
  apple: { file: "food_apple_01", scale: 1.3 },
  basket: { file: "wicker_basket_01", scale: 0.95 },
  oilLamp: { file: "vintage_oil_lamp", scale: 0.45 },
};
function modelProp(k: string): THREE.Group {
  const spec = MODEL_PROPS[k];
  const g = new THREE.Group();
  const tint = spec.tint ? TINT : null;
  const attach = (src: THREE.Group) => {
    const c = src.clone();
    c.scale.setScalar(spec.scale);
    if (tint !== null) {
      // เปลี่ยนสี: ใช้ลายนูนและความหยาบของโมเดลเดิม แต่สีเป็นสีที่เลือก
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const base = m.material as THREE.MeshStandardMaterial;
        m.material = M(`mt|${spec.file}|${base.name}|${tint}`, () => {
          const x = base.clone();
          x.map = null;
          x.color = new THREE.Color(tint);
          return x;
        });
      });
    }
    // โมเดลมาถึงทีหลัง ต้องรับรหัสชิ้นจากกลุ่ม (ลานปั้นใช้ item หมู่บ้านใช้ slot) ไม่งั้นแตะเลือกไม่ได้
    c.traverse((o) => {
      o.userData.item = g.userData.item;
      o.userData.slot = g.userData.slot;
      o.castShadow = true;
    });
    g.add(c);
  };
  // โหลดไว้แล้ว = ใส่ทันที (รูปย่อวาดได้เลย) ยังไม่ได้โหลด = ใส่เมื่อโหลดเสร็จ
  const ready = modelReady.get(spec.file);
  if (ready) attach(ready);
  else void loadModel(spec.file).then(attach);
  return g;
}

// ---------- ชิ้นส่วนแต่ละชนิด ----------
const BUILDERS: Record<string, () => THREE.Group> = {
  // ----- หัว -----
  hatTop: () => {
    // หมวกทรงสูงผ้าสักหลาด: ทรงกระบอกบานนิด ๆ ปีกงอนขึ้น คาดริบบิ้นซาตินแดง ประดับใบฮอลลี่
    const g = new THREE.Group();
    const felt = fabric("felt", 0x1c1b22, 3);
    g.add(mesh(lathe("topBrim", [[0, 0.004], [0.17, 0.006], [0.25, 0.012], [0.292, 0.03], [0.305, 0.046], [0.298, 0.05], [0.285, 0.036], [0.24, 0.022], [0.17, 0.02], [0, 0.02]], 48), felt));
    g.add(mesh(lathe("topCrown", [[0.168, 0.015], [0.172, 0.12], [0.18, 0.3], [0.182, 0.33], [0.172, 0.343], [0.08, 0.346], [0, 0.346]], 40), felt));
    g.add(mesh(G("topBand", () => new THREE.CylinderGeometry(0.1735, 0.171, 0.05, 40, 1, true)), fabric("satin", 0xb01428, 3), 0, 0.048, 0));
    const holly = hollySprig(1.1);
    holly.position.set(0.12, 0.06, 0.125);
    holly.rotation.y = 0.75;
    g.add(holly);
    return g;
  },
  hatSanta: () => {
    // หมวกซานตา: กำมะหยี่แดงงอพับข้าง ขอบกับพู่เป็นขนนุ่มสีขาว
    const g = new THREE.Group();
    g.add(mesh(G("santaCone", () => floppyCone(0.2, 0.46)), fabric("velvet", tc(0xb3162f), 2), 0, 0.03, 0));
    const brim = mesh(TORUS(0.2, 0.058, 14, 36), fabric("fleece", 0xfbf8f2, 4), 0, 0.045, 0);
    brim.rotation.x = Math.PI / 2;
    g.add(brim);
    g.add(mesh(SPHERE(0.065, 18, 14), fabric("fleece", 0xfbf8f2, 2), 0.25, 0.31, 0));
    return g;
  },
  hatBeanie: () => {
    // หมวกไหมพรม: ผ้าถักลายจริง ขอบพับหนา พู่ไหมพรมบนยอด
    const g = new THREE.Group();
    const knit = fabric("knit", tc(0x2b5fae), 4);
    g.add(mesh(G("beanie", () => new THREE.SphereGeometry(0.21, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55)), knit, 0, 0.02, 0));
    g.add(mesh(G("beanieCuff", () => new THREE.CylinderGeometry(0.215, 0.215, 0.09, 32, 1, true)), M("knitCuffD", () => knit), 0, 0.05, 0));
    const roll = mesh(TORUS(0.213, 0.03, 10, 32), knit, 0, 0.095, 0);
    roll.rotation.x = Math.PI / 2;
    g.add(roll);
    g.add(mesh(SPHERE(0.075, 16, 12), fabric("knit", 0xf1ece2, 6), 0, 0.245, 0));
    return g;
  },
  earmuff: () => {
    const g = new THREE.Group();
    // ก้านคาดเป็นครึ่งวงโค้งข้ามหัวจากหูซ้ายไปหูขวา ที่ปิดหูเป็นขนนุ่ม
    g.add(mesh(TORUS(0.21, 0.02, 8, 28, Math.PI), std(0x2a2a33, 0.4, 0.3), 0, -0.02, 0));
    for (const s of [-1, 1]) {
      const puff = mesh(SPHERE(0.085, 18, 14), fabric("fleece", tc(0xe58fb0), 2), s * 0.2, -0.04, 0);
      puff.scale.set(0.75, 1, 1);
      g.add(puff);
    }
    return g;
  },

  // ----- หน้า -----
  eyes: () => {
    // ตาถ่านหินสองก้อน แต่ละก้อนเหลี่ยมไม่เหมือนกัน
    const g = new THREE.Group();
    g.add(mesh(coalLump(0.036, 1), coalMat(), -0.075, 0, 0.012));
    g.add(mesh(coalLump(0.036, 2), coalMat(), 0.075, 0, 0.012));
    return g;
  },
  nose: () => {
    // แครอทจริง: เรียวโค้งงอนิด ๆ มีร่องวงแหวนตามธรรมชาติ ปลายมน โคนเป็นรอยตัด
    const g = new THREE.Group();
    const geo = G("carrot", () => {
      const pts: [number, number][] = [[0, 0]];
      for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        const groove = 1 - 0.07 * Math.max(0, Math.sin(t * 41 + 0.6)) ** 6;
        pts.push([Math.max(0.0035, 0.043 * (1 - t) ** 0.85 * groove), t * 0.24]);
      }
      pts.push([0, 0.243]);
      const l = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 20);
      const p = l.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.45 * p.getY(i) ** 2);
      l.computeVertexNormals();
      return l;
    });
    const carrot = M("carrot", () => new THREE.MeshStandardMaterial({ color: 0xe8702a, roughness: 0.55, normalMap: texFile("bark_brown_02", "nor", 1, 2), normalScale: new THREE.Vector2(0.3, 0.3) }));
    const c = mesh(geo, carrot, 0, 0, -0.012);
    c.rotation.x = Math.PI / 2;
    g.add(c);
    return g;
  },
  smile: () => {
    // ยิ้มด้วยถ่านหินก้อนเล็กหกก้อนเรียงเป็นโค้ง
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const a = (i / 5 - 0.5) * 1.55;
      g.add(mesh(coalLump(0.019 + (i % 2) * 0.003, 10 + i), coalMat(), Math.sin(a) * 0.088, -Math.cos(a) * 0.032, 0.01));
    }
    return g;
  },
  cheeks: () => {
    // แก้มแต้มชมพูจาง ๆ
    const g = new THREE.Group();
    for (const s of [-1, 1]) g.add(mesh(G("blushPlane", () => new THREE.PlaneGeometry(0.12, 0.09)), blushMat(), s * 0.13, -0.02, 0.014));
    g.traverse((o) => (o.castShadow = false));
    return g;
  },

  // ----- ตัว -----
  scarf: () => {
    // ผ้าพันคอถักไหมพรม: พันรอบคอ ปลายสองข้างห้อยลงมีพู่
    const g = new THREE.Group();
    const knit = fabric("knit", tc(0xb3162f), 5);
    const wrap = mesh(TORUS(0.23, 0.058, 14, 40), knit, 0, 0, 0);
    wrap.rotation.x = Math.PI / 2;
    wrap.scale.set(1, 1, 0.85);
    g.add(wrap);
    // ชายผ้าสองเส้นห้อยจากปมด้านหน้า แนบไปตามลำตัวที่ป่องออก (เอียงออกด้านหน้า) ปลายมีพู่ไหมพรม
    for (const [x, rz, len, tx] of [[0.075, 0.1, 0.3, -0.55], [-0.025, -0.06, 0.24, -0.66]] as const) {
      const tail = new THREE.Group();
      tail.position.set(x, -0.01, x < 0 ? 0.255 : 0.245);
      tail.rotation.set(tx, 0, rz);
      tail.add(mesh(G(`scarfTail2|${len}`, () => new RoundedBoxGeometry(0.095, len, 0.03, 2, 0.01).translate(0, -len / 2, 0)), knit));
      for (let k = 0; k < 6; k++) tail.add(mesh(CYL(0.005, 0.004, 0.045, 5), knit, -0.04 + k * 0.016, -len - 0.02, 0));
      g.add(tail);
    }
    const knot = mesh(SPHERE(0.05, 16, 12), knit, 0.03, -0.005, 0.24);
    knot.scale.set(1, 0.85, 0.7);
    g.add(knot);
    return g;
  },
  buttons: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) g.add(mesh(coalLump(0.034, 20 + i), coalMat(), (i - 1) * 0.004, 0.1 - i * 0.1, 0.012));
    return g;
  },
  arms: () => {
    // แขนกิ่งไม้จริง: กิ่งคดเรียวลงปลาย มีกิ่งแขนงแตกที่ปลายกับกลางกิ่ง เปลือกไม้ลายจริง
    const g = new THREE.Group();
    const LEN = 0.46, tilt = 1.28;
    for (const s of [-1, 1]) {
      const geo = G(`armBranch|${s}`, () => {
        const dir = new THREE.Vector3(s * Math.sin(tilt), Math.cos(tilt), 0);
        const main = crookedPath(new THREE.Vector3(), dir, LEN, 6, 0.035, 7 + s);
        const parts = [taperTube(main, 0.022, 0.009, 24, 8)];
        const curve = new THREE.CatmullRomCurve3(main);
        for (const [at, ang, len, seed] of [[0.93, 0.6, 0.15, 1], [0.9, -0.5, 0.13, 2], [0.55, 0.75, 0.1, 3]] as const) {
          const from = curve.getPointAt(at);
          const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), s * ang);
          parts.push(taperTube(crookedPath(from, d, len, 3, 0.018, seed * 13 + s), 0.0105, 0.0035, 10, 6));
        }
        const m = mergeGeometries(parts)!;
        parts.forEach((x) => x.dispose());
        return m;
      });
      g.add(mesh(geo, barkMat()));
    }
    return g;
  },

  // ----- ประดับ -----
  wreath: () => {
    // พวงหรีดใบสนจริง: ใบสนเส้นเล็กหลายร้อยเส้นพันรอบวง ลูกสน เบอร์รีแดง โบว์ซาตินด้านล่าง
    const g = new THREE.Group();
    const R = 0.13;
    g.add(mesh(TORUS(R, 0.026, 10, 32), M("pineCore", () => new THREE.MeshStandardMaterial({ color: 0x163a22, roughness: 0.9 }))));
    g.add(
      mesh(
        needleCloud("wreath", 900, (i, rand) => {
          const a = rand() * Math.PI * 2, u = rand() * Math.PI * 2;
          const v = new THREE.Vector3(Math.cos(u) * Math.cos(a), Math.cos(u) * Math.sin(a), Math.sin(u));
          if (v.z < -0.3) v.z = -v.z * 0.5;
          const p = new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0).addScaledVector(v, 0.018);
          return [p, v.add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.9))];
        }, 0.04),
        pine(),
      ),
    );
    const cone = M("pinecone", () => new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8, normalMap: texFile("bark_brown_02", "nor", 2), normalScale: new THREE.Vector2(1.5, 1.5) }));
    for (const [a, sd] of [[0.6, 31], [2.4, 32]] as const) {
      const pc = mesh(coalLump(0.024, sd), cone, Math.cos(a) * R, Math.sin(a) * R, 0.03);
      pc.scale.set(0.8, 1.25, 0.9);
      pc.rotation.z = a;
      g.add(pc);
    }
    const berry = M("berry", () => new THREE.MeshPhysicalMaterial({ color: 0xb3101f, roughness: 0.2, clearcoat: 1 }));
    for (const a of [1.3, 3.4, 4.3, 5.6])
      for (let k = 0; k < 3; k++) g.add(mesh(SPHERE(0.011, 10, 8), berry, Math.cos(a + k * 0.09) * (R + (k - 1) * 0.008), Math.sin(a + k * 0.09) * R, 0.035));
    const bow = satinBow(0xb01428, 1.5);
    bow.position.set(0, -R - 0.005, 0.04);
    g.add(bow);
    return g;
  },
  candycane: () => {
    // ไม้เท้าลูกกวาด: แท่งน้ำตาลเคลือบเงา ลายเกลียวขาวแดง ตะขอโค้งด้านบน
    const g = new THREE.Group();
    const geo = G("caneTube", () =>
      taperTube(
        [[0, 0], [0, 0.1], [0, 0.2], [0, 0.27], [0.012, 0.318], [0.045, 0.343], [0.08, 0.335], [0.1, 0.305], [0.104, 0.275]].map(([x, y]) => new THREE.Vector3(x, y, 0)),
        0.019,
        0.019,
        48,
        14,
      ),
    );
    g.add(mesh(geo, candyStripe()));
    return g;
  },
  gingerbread: () => {
    // คุกกี้ขนมปังขิงอบกรอบ: ขอบมน ผิวร่วน ไอซิ่งขาวเป็นเส้นหยัก กระดุมลูกอม
    const g = new THREE.Group();
    const geo = G("gingerBody", () => {
      const sh = new THREE.Shape();
      sh.moveTo(0.03, 0.12);
      sh.absarc(0, 0.17, 0.058, -1.03, Math.PI + 1.03, false);
      sh.splineThru([-0.06, 0.118, -0.105, 0.112, -0.118, 0.088, -0.1, 0.072, -0.048, 0.07, -0.05, 0.02, -0.072, -0.045, -0.05, -0.066, -0.022, -0.052, 0, 0.004, 0.022, -0.052, 0.05, -0.066, 0.072, -0.045, 0.05, 0.02, 0.048, 0.07, 0.1, 0.072, 0.118, 0.088, 0.105, 0.112, 0.06, 0.118, 0.03, 0.12].reduce<THREE.Vector2[]>((a, v, i, arr) => (i % 2 ? a : [...a, new THREE.Vector2(v, arr[i + 1])]), []));
      const e = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 3, curveSegments: 10 });
      e.translate(0, 0.074, 0);
      return e;
    });
    g.add(mesh(geo, cookie()));
    const icing = M("icing", () => new THREE.MeshPhysicalMaterial({ color: 0xfffaf2, roughness: 0.35, clearcoat: 0.6 }));
    const z = 0.031;
    const wave = (x0: number, y0: number, x1: number, y1: number, n: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= n * 2; i++) {
        const t = i / (n * 2);
        const nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny);
        const o = (i % 2 ? 1 : -1) * 0.006;
        pts.push(new THREE.Vector3(x0 + (x1 - x0) * t + (nx / L) * o, y0 + (y1 - y0) * t + (ny / L) * o, z));
      }
      return taperTube(pts, 0.0035, 0.0035, n * 6, 5);
    };
    g.add(
      mesh(
        G("gingerIcing", () => {
          const parts = [wave(-0.1, 0.152, -0.075, 0.172, 2), wave(0.075, 0.172, 0.1, 0.152, 2), wave(-0.06, 0.004, -0.035, 0.022, 2), wave(0.035, 0.022, 0.06, 0.004, 2)];
          const smile: THREE.Vector3[] = [];
          for (let i = 0; i <= 8; i++) {
            const a = (i / 8 - 0.5) * 1.6;
            smile.push(new THREE.Vector3(Math.sin(a) * 0.026, 0.236 - Math.cos(a) * 0.012, z));
          }
          parts.push(taperTube(smile, 0.003, 0.003, 12, 5));
          const m = mergeGeometries(parts)!;
          parts.forEach((x) => x.dispose());
          return m;
        }),
        icing,
      ),
    );
    for (const s of [-1, 1]) g.add(mesh(SPHERE(0.008, 8, 6), M("choc", () => new THREE.MeshPhysicalMaterial({ color: 0x2a1408, roughness: 0.3, clearcoat: 0.8 })), s * 0.02, 0.257, z));
    for (const [y, c] of [[0.175, 0xc8162c], [0.14, 0x1f7a3f], [0.105, 0xc8162c]] as const) {
      const b = mesh(SPHERE(0.011, 12, 8), glossy(c), 0, y, z);
      b.scale.z = 0.6;
      g.add(b);
    }
    return g;
  },
  star: () => {
    // ดาวทองสามมิติ: ขอบลบมุมนูนเป็นสัน สะท้อนแสงแวววาว
    const g = new THREE.Group();
    const geo = G("star3d", () => {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const r = i % 2 === 0 ? 0.1 : 0.043;
        if (i === 0) shape.moveTo(Math.cos(a) * r, -Math.sin(a) * r);
        else shape.lineTo(Math.cos(a) * r, -Math.sin(a) * r);
      }
      shape.closePath();
      const e = new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.012, bevelSegments: 1 });
      e.translate(0, 0, -0.004);
      e.computeVertexNormals();
      return e;
    });
    g.add(mesh(geo, M("star3dM", () => new THREE.MeshStandardMaterial({ color: 0xf4c34e, metalness: 1, roughness: 0.18, emissive: 0x7a4c00, emissiveIntensity: 0.35 })), 0, 0.11, 0));
    return g;
  },
  bell: () => {
    // กระดิ่งทองเหลือง: ทรงระฆังจริง ขอบบาน มีลูกตุ้มข้างใน ห่วงด้านบนผูกโบว์ซาติน
    const g = new THREE.Group();
    const out: [number, number][] = [[0.004, 0.17], [0.025, 0.168], [0.04, 0.156], [0.048, 0.13], [0.052, 0.095], [0.06, 0.055], [0.078, 0.024], [0.092, 0.008], [0.094, 0.0]];
    const inner: [number, number][] = out.slice().reverse().map(([x, y]) => [Math.max(0.002, x - 0.007), y + 0.005]);
    g.add(mesh(lathe("bellShell", [...out, ...inner], 40), brass(), 0, 0.012, 0));
    g.add(mesh(SPHERE(0.022, 14, 10), brass(), 0, 0.03, 0));
    const loop = mesh(TORUS(0.018, 0.004, 8, 20), brass(), 0, 0.19, 0);
    g.add(loop);
    const bow = satinBow(0xb01428, 1.3);
    bow.position.set(0, 0.17, 0.04);
    g.add(bow);
    return g;
  },
  gift: () => {
    // กล่องของขวัญห่อกระดาษมันเงา ขอบมน ริบบิ้นซาตินทองไขว้ โบว์ใหญ่ด้านบน
    const g = new THREE.Group();
    const color = tc(0x2b5fae);
    const paper = M(`giftPaper|${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2, normalMap: texFile("crepe_satin", "nor", 2), normalScale: new THREE.Vector2(0.15, 0.15) }));
    g.add(mesh(G("giftBox", () => new RoundedBoxGeometry(0.17, 0.15, 0.17, 3, 0.008)), paper, 0, 0.075, 0));
    const rib = fabric("satin", 0xdcae3e, 2);
    g.add(mesh(BOX(0.174, 0.153, 0.032), rib, 0, 0.075, 0));
    g.add(mesh(BOX(0.032, 0.153, 0.174), rib, 0, 0.075, 0));
    const bow = satinBow(0xdcae3e, 1.9);
    bow.position.set(0, 0.158, 0);
    bow.rotation.x = -1.1;
    g.add(bow);
    return g;
  },
  mitten: () => {
    const g = new THREE.Group();
    const knit = fabric("knit", tc(0xb3162f), 3);
    g.add(mesh(G("mittenBody", () => new THREE.CapsuleGeometry(0.05, 0.08, 6, 14)), knit, 0, 0.09, 0));
    g.add(mesh(G("mittenThumb", () => new THREE.CapsuleGeometry(0.025, 0.04, 4, 10)), knit, 0.055, 0.08, 0));
    g.add(mesh(G("mittenCuff", () => new THREE.CylinderGeometry(0.056, 0.056, 0.05, 20)), fabric("fleece", 0xfbf8f2, 2), 0, 0.03, 0));
    return g;
  },
  snowflake: () => {
    // เกล็ดหิมะผลึกน้ำแข็ง: หกแฉก แต่ละแฉกมีกิ่งย่อยสองคู่ ใสเหลือบรุ้ง
    const g = new THREE.Group();
    const geo = G("flake6", () => {
      const parts: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const arm = new THREE.BoxGeometry(0.012, 0.105, 0.008).translate(0, 0.0525, 0);
        const branches: THREE.BufferGeometry[] = [arm];
        for (const [h, l] of [[0.045, 0.034], [0.075, 0.024]] as const)
          for (const s of [-1, 1]) branches.push(new THREE.BoxGeometry(0.007, l, 0.006).translate(0, l / 2, 0).rotateZ(s * 1.0).translate(0, h, 0));
        const m = mergeGeometries(branches.map((b) => b.toNonIndexed()))!;
        m.rotateZ(a);
        parts.push(m);
        branches.forEach((b) => b.dispose());
      }
      parts.push(new THREE.CylinderGeometry(0.018, 0.018, 0.009, 6).rotateX(Math.PI / 2).toNonIndexed());
      const m = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
      m.computeVertexNormals();
      return m;
    });
    const ice = M("ice2", () => new THREE.MeshPhysicalMaterial({ color: 0xe4f4ff, roughness: 0.06, transparent: true, opacity: 0.82, iridescence: 0.6, clearcoat: 1, emissive: 0x9fd2ff, emissiveIntensity: 0.18 }));
    g.add(mesh(geo, ice, 0, 0.11, 0));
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
    // ตัวหนังสือสีครีมเหมือนทาสีบนแผ่นไม้ (พื้นหลังใส ให้เห็นลายไม้จริงด้านหลัง)
    g.shadowColor = "rgba(40,20,6,0.6)";
    g.shadowOffsetY = 2;
    g.shadowBlur = 2;
    g.fillStyle = "#fff3dc";
    g.textAlign = "center";
    g.font = "700 34px Georgia, serif";
    g.fillText("Merry", 128, 56);
    g.fillText("Christmas", 128, 96);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, transparent: true, depthWrite: false });
  });

const EXTRA_BUILDERS: Record<string, () => THREE.Group> = {
  // ----- หัว -----
  crown: () => {
    // มงกุฎทองเหลือง: วงฐานคาดลวดลาย ยอดแหลมแปดยอดมีไข่มุก อัญมณีแก้วรอบวง ข้างในบุกำมะหยี่แดง
    const g = new THREE.Group();
    g.add(mesh(lathe("crownBand", [[0.168, 0], [0.175, 0.004], [0.175, 0.016], [0.17, 0.02], [0.17, 0.07], [0.176, 0.076], [0.176, 0.088], [0.168, 0.092], [0.162, 0.088], [0.162, 0.004]], 48), brass()));
    g.add(mesh(G("crownCap", () => new THREE.SphereGeometry(0.16, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45)), fabric("velvet", 0x8e0f24, 2), 0, 0.03, 0));
    const pearl = M("pearl", () => new THREE.MeshPhysicalMaterial({ color: 0xfaf5ec, roughness: 0.18, clearcoat: 1, iridescence: 0.5, sheen: 0.5 }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tip = mesh(G("crownSpike", () => new THREE.ConeGeometry(0.032, 0.11, 4).translate(0, 0.055, 0)), brass(), Math.sin(a) * 0.168, 0.085, Math.cos(a) * 0.168);
      tip.rotation.y = a;
      tip.scale.z = 0.35;
      g.add(tip);
      g.add(mesh(SPHERE(0.012, 12, 8), pearl, Math.sin(a) * 0.168, 0.2, Math.cos(a) * 0.168));
      const gem = mesh(G("gem", () => new THREE.OctahedronGeometry(0.016, 0)), M(`gem|${i % 3}`, () => new THREE.MeshPhysicalMaterial({ color: [0xc2102e, 0x1f5fd6, 0x1f8a4a][i % 3], roughness: 0.05, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.02, emissive: [0x4a0612, 0x0a2050, 0x0a3018][i % 3], emissiveIntensity: 0.5 })), Math.sin(a + 0.39) * 0.177, 0.046, Math.cos(a + 0.39) * 0.177);
      gem.rotation.y = a + 0.39;
      gem.scale.set(1, 1.2, 0.5);
      g.add(gem);
    }
    return g;
  },
  antlers: () => {
    // เขากวางเรนเดียร์: กิ่งเขาคดแตกแขนง ผิวเขาสีน้ำตาลอ่อนลายเปลือก ติดที่คาดผมกำมะหยี่
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const geo = G(`antler|${s}`, () => {
        const base = new THREE.Vector3(s * 0.12, 0.02, 0);
        const beam = [base, new THREE.Vector3(s * 0.16, 0.12, -0.01), new THREE.Vector3(s * 0.22, 0.22, 0.0), new THREE.Vector3(s * 0.21, 0.33, 0.02)];
        const parts = [taperTube(beam, 0.02, 0.008, 20, 8)];
        const c = new THREE.CatmullRomCurve3(beam);
        for (const [at, dx, dy, len] of [[0.3, -0.6, 1, 0.1], [0.55, 1, 0.8, 0.09], [0.75, -0.5, 1, 0.08]] as const) {
          const p = c.getPointAt(at);
          parts.push(taperTube(crookedPath(p, new THREE.Vector3(s * dx, dy, 0.1), len, 3, 0.012, Math.round(at * 100) + s), 0.011, 0.004, 10, 6));
        }
        const m = mergeGeometries(parts)!;
        parts.forEach((x) => x.dispose());
        return m;
      });
      g.add(mesh(geo, barkMat(0xd9b48a)));
    }
    g.add(mesh(TORUS(0.18, 0.014, 8, 28, Math.PI), fabric("velvet", 0x6b1424, 2), 0, 0.0, 0));
    return g;
  },
  halo: () => {
    // วงแหวนนางฟ้า: ทองเรืองแสง มีวงในสว่างกว่า
    const g = new THREE.Group();
    const h = mesh(TORUS(0.13, 0.016, 12, 48), glow(0xffd36a, 2.2), 0, 0.2, 0);
    h.rotation.x = Math.PI / 2;
    g.add(h);
    const h2 = mesh(TORUS(0.13, 0.03, 12, 48), M("haloSoft", () => new THREE.MeshBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: 0.22, depthWrite: false })), 0, 0.2, 0);
    h2.rotation.x = Math.PI / 2;
    h2.castShadow = false;
    g.add(h2);
    return g;
  },
  bowHead: () => {
    // ที่คาดผมกำมะหยี่กับโบว์ซาตินใบใหญ่บนยอด
    const g = new THREE.Group();
    const color = tc(0xc21a32);
    g.add(mesh(TORUS(0.2, 0.016, 8, 28, Math.PI), fabric("velvet", color, 2), 0, -0.02, 0));
    const bow = satinBow(color, 1.55);
    bow.position.set(0, 0.185, 0.01);
    g.add(bow);
    return g;
  },
  elfHat: () => {
    // หมวกเอลฟ์: กำมะหยี่ปลายแหลมงอ ขอบสักหลาดแดง กระดิ่งทองที่ปลาย
    const g = new THREE.Group();
    g.add(mesh(G("elfCone", () => floppyCone(0.19, 0.44)), fabric("velvet", tc(0x1f6b3f), 2), 0, 0.03, 0));
    const band = mesh(TORUS(0.19, 0.035, 12, 36), fabric("felt", 0xb01428, 4), 0, 0.04, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
    g.add(mesh(SPHERE(0.032, 14, 10), brass(), 0.44 * 0.55, 0.44 * 0.62 + 0.01, 0));
    return g;
  },
  // ----- หน้า -----
  glasses: () => {
    // แว่นกรอบกลมทองเหลือง เลนส์แก้วใส
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      g.add(mesh(TORUS(0.045, 0.0055, 8, 32), brass(), s * 0.065, 0, 0.014));
      const lens = mesh(G("lensDisc", () => new THREE.CircleGeometry(0.044, 32)), glass(0xeef6ff, 0.18), s * 0.065, 0, 0.014);
      lens.castShadow = false;
      g.add(lens);
    }
    const bridge = mesh(TORUS(0.02, 0.004, 6, 16, Math.PI), brass(), 0, 0.002, 0.014);
    g.add(bridge);
    return g;
  },
  shades: () => {
    // แว่นกันแดด: กรอบดำเงา เลนส์ไล่สีเงาเหลือบรุ้ง
    const g = new THREE.Group();
    const lens = M("lens2", () => new THREE.MeshPhysicalMaterial({ color: 0x1a1c24, roughness: 0.04, metalness: 0.6, clearcoat: 1, iridescence: 0.7 }));
    const frame = M("frame2", () => new THREE.MeshPhysicalMaterial({ color: 0x111114, roughness: 0.25, clearcoat: 1 }));
    for (const s of [-1, 1]) {
      const l = mesh(G("shadeLens", () => new THREE.CylinderGeometry(0.05, 0.05, 0.008, 28).rotateX(Math.PI / 2)), lens, s * 0.066, 0, 0.016);
      l.scale.set(1.15, 0.9, 1);
      g.add(l);
      const r = mesh(TORUS(0.05, 0.006, 8, 28), frame, s * 0.066, 0, 0.016);
      r.scale.set(1.15, 0.9, 1);
      g.add(r);
    }
    g.add(mesh(BOX(0.05, 0.008, 0.008), frame, 0, 0.03, 0.016));
    return g;
  },
  pipe: () => {
    // ไปป์ไม้ขัดเงา: ปากกล้องโค้ง ด้ามดำ
    const g = new THREE.Group();
    g.add(mesh(G("pipeStem", () => taperTube([new THREE.Vector3(0.01, -0.005, 0.01), new THREE.Vector3(0.04, -0.02, 0.05), new THREE.Vector3(0.07, -0.02, 0.09), new THREE.Vector3(0.085, -0.005, 0.11)], 0.006, 0.009, 16, 8)), M("pipeBlack", () => new THREE.MeshPhysicalMaterial({ color: 0x15120f, roughness: 0.3, clearcoat: 1 }))));
    const bowl = mesh(lathe("pipeBowl", [[0, 0], [0.018, 0.002], [0.026, 0.015], [0.027, 0.045], [0.022, 0.05], [0.02, 0.046], [0.02, 0.01], [0, 0.01]], 24), polishedWood(0x6a3b1f), 0.088, -0.012, 0.112);
    g.add(bowl);
    return g;
  },
  mustache: () => {
    // หนวดขนนุ่มม้วนปลายสองข้าง
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const geo = G(`stache|${s}`, () =>
        taperTube([new THREE.Vector3(0, -0.004, 0.014), new THREE.Vector3(s * 0.035, -0.012, 0.018), new THREE.Vector3(s * 0.07, -0.006, 0.016), new THREE.Vector3(s * 0.092, 0.012, 0.012), new THREE.Vector3(s * 0.082, 0.025, 0.012)], 0.019, 0.004, 24, 10),
      );
      g.add(mesh(geo, fabric("fleece", 0x3a2a1e, 3)));
    }
    return g;
  },
  // ----- ตัว -----
  bowtie: () => {
    const g = new THREE.Group();
    const bow = satinBow(tc(0xc21a32), 1.8);
    bow.position.z = 0.012;
    g.add(bow);
    return g;
  },
  heart: () => {
    // หัวใจผ้ากำมะหยี่นุ่มฟู ขอบมน
    const g = new THREE.Group();
    const geo = G("heart3d", () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, -0.05);
      sh.bezierCurveTo(-0.07, -0.005, -0.06, 0.05, -0.028, 0.05);
      sh.bezierCurveTo(-0.01, 0.05, 0, 0.035, 0, 0.026);
      sh.bezierCurveTo(0, 0.035, 0.01, 0.05, 0.028, 0.05);
      sh.bezierCurveTo(0.06, 0.05, 0.07, -0.005, 0, -0.05);
      return new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.01, bevelSegments: 4, curveSegments: 16 });
    });
    g.add(mesh(geo, fabric("velvet", tc(0xd1213c), 6), 0, 0, 0.016));
    return g;
  },
  wings: () => {
    // ปีกนางฟ้าขนนกจริง: ขนแต่ละเส้นมีแกนกลางกับปลายมน เรียงสามชั้น (ขนคลุมสั้น ขนรอง ขนปีกยาว)
    // กางออกเป็นพัดสองข้าง สีขาวมุกอมฟ้าให้ตัดกับตัวหิมะ ขอบขนเรืองแสงอ่อน ๆ
    const g = new THREE.Group();
    const feather = M("feather2", () => new THREE.MeshPhysicalMaterial({ color: 0xe4ecf7, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.3, side: THREE.DoubleSide, normalMap: texFile("crepe_satin", "nor", 1, 3), normalScale: new THREE.Vector2(0.5, 0.5) }));
    const featherGeo = (len: number, wid: number) =>
      G(`feather|${len}|${wid}`, () => {
        const sh = new THREE.Shape();
        sh.moveTo(0, 0);
        sh.bezierCurveTo(wid * 0.5, len * 0.08, wid * 0.62, len * 0.55, wid * 0.32, len * 0.92);
        sh.quadraticCurveTo(0.002, len * 1.02, -wid * 0.18, len * 0.9);
        sh.bezierCurveTo(-wid * 0.42, len * 0.6, -wid * 0.36, len * 0.1, 0, 0);
        const e = new THREE.ShapeGeometry(sh, 10);
        // โค้งตามยาวนิด ๆ เหมือนขนนกจริง (ไม่แบนเป็นแผ่นกระดาษ)
        const p = e.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i) / len, x = p.getX(i) / wid;
          p.setZ(i, Math.sin(y * Math.PI) * len * 0.06 - x * x * wid * 0.25);
        }
        e.computeVertexNormals();
        return e;
      });
    const shaft = M("featherShaft", () => new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.4 }));
    const rows = [
      { n: 7, len: 0.44, wid: 0.07, a0: 0.05, a1: 1.45, r: 0.02, z: 0.0 },
      { n: 6, len: 0.3, wid: 0.065, a0: 0.15, a1: 1.35, r: 0.03, z: 0.012 },
      { n: 5, len: 0.17, wid: 0.06, a0: 0.3, a1: 1.25, r: 0.04, z: 0.024 },
    ];
    for (const s of [-1, 1]) {
      const wing = new THREE.Group();
      for (const row of rows) {
        for (let k = 0; k < row.n; k++) {
          const t = k / (row.n - 1);
          const a = row.a0 + (row.a1 - row.a0) * t; // มุมจากแนวนอน
          const len = row.len * (1 - 0.25 * t);
          const f = mesh(featherGeo(len, row.wid), feather, 0, 0, row.z + k * 0.002);
          f.rotation.z = s * (a - Math.PI / 2);
          f.position.set(s * Math.cos(a) * row.r, Math.sin(a) * row.r, 0);
          wing.add(f);
          const sh = mesh(G(`fshaft|${len}`, () => new THREE.CylinderGeometry(0.0015, 0.003, len * 0.9, 4).translate(0, len * 0.45, 0)), shaft, f.position.x, f.position.y, f.position.z + 0.003);
          sh.rotation.z = f.rotation.z;
          wing.add(sh);
        }
      }
      wing.position.set(s * 0.04, 0.0, 0.02);
      wing.rotation.y = s * -0.35;
      g.add(wing);
    }
    return g;
  },
  cape: () => {
    // ผ้าคลุมไหล่กำมะหยี่ ปกขนนุ่มสีขาว
    const g = new THREE.Group();
    const collar = mesh(TORUS(0.24, 0.04, 12, 36), fabric("fleece", 0xfbf8f2, 4), 0, 0, 0);
    collar.rotation.x = Math.PI / 2;
    g.add(collar);
    const capeColor = tc(0xa3142e);
    const cloth = mesh(
      G("capeCloth", () => new THREE.CylinderGeometry(0.26, 0.38, 0.55, 24, 4, true, Math.PI * 0.55, Math.PI * 0.9)),
      M(`capeD|${capeColor}`, () => {
        const m = (fabric("velvet", capeColor, 3) as THREE.MeshPhysicalMaterial).clone();
        m.side = THREE.DoubleSide;
        return m;
      }),
      0,
      -0.28,
      0,
    );
    g.add(cloth);
    return g;
  },
  lights: () => {
    // ไฟประดับพันรอบตัว: สายไฟเขียวเข้ม หลอดแก้วเรืองแสงหลากสี
    const g = new THREE.Group();
    g.add(mesh(lightsColored(28, 0.25, 1.6, 0.36), M("bulbs", () => new THREE.MeshBasicMaterial({ vertexColors: true })), 0, 0.18, 0));
    g.add(
      mesh(
        G("lightWire", () => {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 60; i++) {
            const t = i / 60, a = t * 1.6 * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.sin(a) * 0.245, -t * 0.36, Math.cos(a) * 0.245));
          }
          return taperTube(pts, 0.003, 0.003, 120, 5);
        }),
        M("wire", () => new THREE.MeshStandardMaterial({ color: 0x14301c, roughness: 0.5 })),
        0,
        0.18,
        0,
      ),
    );
    return g;
  },
  // ----- ประดับ -----
  ornament: () => {
    // ลูกบอลคริสต์มาสแก้วเคลือบเงา ฝาทองเหลือง ห่วงแขวน
    const g = new THREE.Group();
    for (const [x, y, c] of [[0, 0.1, 0xb8102c], [0.08, 0.07, 0xd8a637], [-0.07, 0.06, 0x1f5fc8]] as const) {
      g.add(mesh(SPHERE(0.055, 32, 24), mirrorGlass(c), x, y, 0));
      g.add(mesh(CYL(0.014, 0.016, 0.018, 16), brass(), x, y + 0.058, 0));
      g.add(mesh(TORUS(0.008, 0.002, 6, 12), brass(), x, y + 0.072, 0));
    }
    return g;
  },
  miniTree: () => {
    // ต้นสนจิ๋ว: ใบสนเส้นเล็กพันชั้นเป็นทรงกรวย ลำต้นเปลือกไม้ ดาวทองบนยอด ไฟดวงเล็กกระพริบ
    const g = new THREE.Group();
    g.add(mesh(G("treeCore", () => new THREE.ConeGeometry(0.1, 0.27, 14).translate(0, 0.185, 0)), M("treeCoreM", () => new THREE.MeshStandardMaterial({ color: 0x12301c, roughness: 0.9 }))));
    g.add(
      mesh(
        needleCloud("miniTree", 1800, (i, rand) => {
          const h = rand();
          const y = 0.06 + h * 0.27;
          const r = 0.11 * (1 - h) + 0.004;
          const a = rand() * Math.PI * 2;
          const p = new THREE.Vector3(Math.cos(a) * r * 0.75, y, Math.sin(a) * r * 0.75);
          const d = new THREE.Vector3(Math.cos(a), -0.35 + rand() * 0.5, Math.sin(a)).add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.6));
          return [p, d];
        }, 0.038),
        pine(),
      ),
    );
    g.add(mesh(G("treeTrunk", () => new THREE.CylinderGeometry(0.016, 0.02, 0.07, 8).translate(0, 0.035, 0)), barkMat()));
    const st = mesh(G("treeStar", () => new THREE.OctahedronGeometry(0.026)), M("treeStarM", () => new THREE.MeshStandardMaterial({ color: 0xf4c34e, metalness: 1, roughness: 0.2, emissive: 0xffb02e, emissiveIntensity: 1 })), 0, 0.345, 0);
    st.scale.set(1, 1.3, 0.5);
    g.add(st);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const h = 0.08 + (i / 14) * 0.22;
      const r = 0.105 * (1 - (h - 0.06) / 0.27) + 0.01;
      g.add(mesh(SPHERE(0.008, 8, 6), glow([0xff4d5e, 0xffd04a, 0x58d1ff, 0xffffff][i % 4], 2), Math.sin(a) * r, h, Math.cos(a) * r));
    }
    return g;
  },
  candle: () => {
    // เทียนขี้ผึ้งมีน้ำตาเทียนไหลย้อย ไส้ดำ เปลวไฟสองชั้น บนจานทองเหลืองกับใบฮอลลี่
    const g = new THREE.Group();
    g.add(mesh(lathe("candleDish", [[0, 0], [0.06, 0.002], [0.068, 0.012], [0.062, 0.014], [0.05, 0.008], [0, 0.008]], 32), brass()));
    g.add(mesh(CYL(0.03, 0.031, 0.14, 24), wax(), 0, 0.078, 0));
    for (const [a, len] of [[0.4, 0.04], [2.2, 0.06], [4.1, 0.03]] as const) {
      const d = mesh(G(`drip|${len}`, () => new THREE.CapsuleGeometry(0.006, len, 4, 8)), wax(), Math.cos(a) * 0.03, 0.148 - len / 2, Math.sin(a) * 0.03);
      g.add(d);
    }
    g.add(mesh(CYL(0.002, 0.002, 0.016, 6), std(0x111111, 0.8), 0, 0.156, 0));
    const outer = mesh(SPHERE(0.014, 12, 10), M("flameOut", () => new THREE.MeshBasicMaterial({ color: 0xffa640, transparent: true, opacity: 0.75, depthWrite: false })), 0, 0.172, 0);
    outer.scale.set(1, 2.1, 1);
    outer.castShadow = false;
    const core = mesh(SPHERE(0.007, 10, 8), glow(0xfff2c0, 3), 0, 0.168, 0);
    core.scale.set(1, 1.8, 1);
    core.castShadow = false;
    g.add(outer, core);
    const holly = hollySprig(0.9);
    holly.position.set(0.045, 0.016, 0.03);
    holly.rotation.x = -1.2;
    g.add(holly);
    return g;
  },
  cocoa: () => {
    // แก้วโกโก้เซรามิกเคลือบเงา โกโก้ร้อน มาร์ชเมลโลว์นุ่มลอยหน้า
    const g = new THREE.Group();
    const cer = ceramic(0xb3162f);
    g.add(mesh(lathe("mug", [[0, 0], [0.038, 0], [0.042, 0.004], [0.046, 0.088], [0.047, 0.092], [0.042, 0.092], [0.041, 0.006], [0, 0.006]], 36), cer));
    g.add(mesh(CYL(0.041, 0.041, 0.004, 32), M("cocoaTop", () => new THREE.MeshPhysicalMaterial({ color: 0x4a2612, roughness: 0.25, clearcoat: 0.6 })), 0, 0.078, 0));
    const mm = M("marsh", () => new THREE.MeshStandardMaterial({ color: 0xfdf8f0, roughness: 0.85 }));
    for (const [x, z, r] of [[0.012, 0.004, 0.3], [-0.016, 0.012, 1.2], [0.004, -0.018, 2.1]] as const) {
      const m = mesh(G("marshGeo", () => new RoundedBoxGeometry(0.02, 0.016, 0.02, 2, 0.006)), mm, x, 0.084, z);
      m.rotation.set(0.2, r, 0.15);
      g.add(m);
    }
    const handle = mesh(TORUS(0.025, 0.0075, 10, 20, Math.PI), cer, 0.046, 0.048, 0);
    handle.rotation.z = -Math.PI / 2;
    g.add(handle);
    return g;
  },
  teddy: () => {
    // ตุ๊กตาหมีขนนุ่ม ปากกระบอกสีครีม ตาลูกปัดดำ ผูกโบว์ซาตินแดงที่คอ
    const g = new THREE.Group();
    const fur = fabric("fleece", 0x9a6a3c, 3);
    const cream = fabric("fleece", 0xe2c49c, 2);
    g.add(mesh(SPHERE(0.07, 24, 18), fur, 0, 0.07, 0));
    g.add(mesh(SPHERE(0.056, 24, 18), fur, 0, 0.172, 0));
    for (const s of [-1, 1]) {
      g.add(mesh(SPHERE(0.021, 14, 10), fur, s * 0.042, 0.217, -0.004));
      g.add(mesh(SPHERE(0.012, 10, 8), cream, s * 0.042, 0.217, 0.01));
      const armM = mesh(G("teddyLimb", () => new THREE.CapsuleGeometry(0.022, 0.04, 6, 12)), fur, s * 0.068, 0.088, 0.018);
      armM.rotation.z = s * 0.7;
      g.add(armM);
      const leg = mesh(G("teddyLimb", () => new THREE.CapsuleGeometry(0.022, 0.04, 6, 12)), fur, s * 0.04, 0.02, 0.04);
      leg.rotation.x = Math.PI / 2;
      g.add(leg);
      g.add(mesh(SPHERE(0.0075, 10, 8), glossy(0x0e0e10), s * 0.019, 0.183, 0.05));
    }
    const muzzle = mesh(SPHERE(0.024, 14, 10), cream, 0, 0.161, 0.045);
    muzzle.scale.set(1.1, 0.85, 0.8);
    g.add(muzzle);
    g.add(mesh(SPHERE(0.008, 10, 8), glossy(0x1a0f0a), 0, 0.168, 0.064));
    const bow = satinBow(0xb01428, 0.55);
    bow.position.set(0, 0.128, 0.052);
    g.add(bow);
    return g;
  },
  umbrella: () => {
    // ร่มผ้าซาติน แปดก้านโครง ด้ามไม้ขัดเงาโค้งเป็นตะขอ
    const g = new THREE.Group();
    const umbC = tc(0xc21a32);
    const canopy = mesh(
      G("umb2", () => {
        const geo = new THREE.SphereGeometry(0.2, 48, 10, 0, Math.PI * 2, 0, Math.PI / 2.6);
        const p = geo.attributes.position as THREE.BufferAttribute;
        // ผ้าตึงระหว่างก้าน: ขอบหยักเป็นลอนแปดลอน
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
          const a = Math.atan2(z, x);
          const k = 1 - 0.035 * (1 - Math.abs(Math.cos(a * 4))) * (1 - y / 0.2);
          p.setXYZ(i, x * k, y, z * k);
        }
        geo.computeVertexNormals();
        return geo;
      }),
      M(`umbM2|${umbC}`, () => {
        const m = (fabric("satin", umbC, 3) as THREE.MeshPhysicalMaterial).clone();
        m.side = THREE.DoubleSide;
        return m;
      }),
      0,
      0.3,
      0,
    );
    g.add(canopy);
    g.add(mesh(CYL(0.005, 0.005, 0.42, 8), polishedWood(0x4a2a16), 0, 0.21, 0));
    g.add(mesh(SPHERE(0.009, 10, 8), brass(), 0, 0.505, 0));
    g.add(mesh(G("umbHook", () => taperTube([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, -0.01, 0), new THREE.Vector3(0.012, -0.035, 0), new THREE.Vector3(0.035, -0.04, 0), new THREE.Vector3(0.05, -0.02, 0)], 0.007, 0.007, 16, 8)), polishedWood(0x4a2a16)));
    return g;
  },
  signboard: () => {
    // ป้ายไม้แผ่นจริง เขียนตัวหนังสือสีครีม ปักบนเสากิ่งไม้ มีหิมะทับบนขอบ
    const g = new THREE.Group();
    g.add(mesh(G("signPost", () => taperTube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.004, 0.15, 0), new THREE.Vector3(0, 0.32, 0)], 0.013, 0.011, 8, 8)), barkMat()));
    const wood = M("signWood", () => new THREE.MeshStandardMaterial({ map: texFile("weathered_plank_siding", "diff", 0.5), normalMap: texFile("weathered_plank_siding", "nor", 0.5), roughness: 0.85 }));
    g.add(mesh(G("signB2", () => new RoundedBoxGeometry(0.27, 0.14, 0.018, 2, 0.004)), wood, 0, 0.3, 0.012));
    const text = mesh(G("signText", () => new THREE.PlaneGeometry(0.25, 0.125)), signTexture(), 0, 0.3, 0.0225);
    text.castShadow = false;
    g.add(text);
    const cap = mesh(G("signSnow", () => new THREE.CapsuleGeometry(0.012, 0.24, 4, 10).rotateZ(Math.PI / 2)), M("signSnowM", () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })), 0, 0.372, 0.012);
    cap.scale.set(1, 0.8, 1.1);
    g.add(cap);
    return g;
  },
  snowglobe: () => {
    // ลูกแก้วหิมะ: แก้วใส ข้างในมีต้นสนจิ๋วกับเนินหิมะ ฐานไม้ขัดเงาคาดทองเหลือง
    const g = new THREE.Group();
    g.add(mesh(lathe("globeBase", [[0, 0], [0.072, 0], [0.074, 0.006], [0.066, 0.036], [0.058, 0.042], [0, 0.042]], 36), polishedWood(0x5a2f18)));
    g.add(mesh(CYL(0.06, 0.06, 0.006, 32), brass(), 0, 0.04, 0));
    g.add(mesh(G("globeMound", () => new THREE.SphereGeometry(0.056, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.3)), M("globeSnow", () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 })), 0, 0.028, 0));
    const tree = mesh(
      needleCloud("globeTree", 420, (i, rand) => {
        const h = rand();
        const a = rand() * Math.PI * 2;
        const r = 0.025 * (1 - h);
        return [new THREE.Vector3(Math.cos(a) * r * 0.6, 0.05 + h * 0.06, Math.sin(a) * r * 0.6), new THREE.Vector3(Math.cos(a), -0.3, Math.sin(a))];
      }, 0.014),
      pine(),
    );
    g.add(tree);
    const ball = mesh(SPHERE(0.066, 32, 24), glass(0xf4faff, 0.22), 0, 0.1, 0);
    ball.castShadow = false;
    g.add(ball);
    return g;
  },
  broom: () => {
    // ไม้กวาดฟาง: ด้ามกิ่งไม้ ฟางเส้นเล็กบานออกเป็นพุ่ม มัดด้วยเชือกแดง
    const g = new THREE.Group();
    g.add(mesh(G("broomStick", () => taperTube(crookedPath(new THREE.Vector3(0, 0.08, 0), new THREE.Vector3(0, 1, 0), 0.42, 4, 0.012, 77), 0.0095, 0.008, 12, 8)), barkMat()));
    g.add(
      mesh(
        G("bristles", () => {
          const base = new THREE.CylinderGeometry(0.0018, 0.0018, 0.13, 3).translate(0, -0.065, 0);
          base.deleteAttribute("uv");
          const rand = rnd(55);
          const parts: THREE.BufferGeometry[] = [];
          const m = new THREE.Matrix4();
          for (let i = 0; i < 160; i++) {
            const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.012;
            const tilt = 0.08 + rand() * 0.3;
            m.makeRotationAxis(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), tilt).setPosition(Math.cos(a) * r, 0.125, Math.sin(a) * r);
            parts.push(base.clone().applyMatrix4(m));
          }
          const out = mergeGeometries(parts)!;
          parts.forEach((x) => x.dispose());
          base.dispose();
          return out;
        }),
        M("straw", () => new THREE.MeshStandardMaterial({ color: 0xc9a35a, roughness: 0.8 })),
      ),
    );
    for (const y of [0.1, 0.085]) {
      const t = mesh(TORUS(0.016, 0.0035, 6, 16), fabric("satin", 0xa3142e, 2), 0, y, 0);
      t.rotation.x = Math.PI / 2;
      g.add(t);
    }
    return g;
  },
};
Object.assign(BUILDERS, EXTRA_BUILDERS);
for (const k of Object.keys(MODEL_PROPS)) BUILDERS[k] = () => modelProp(k);

// สร้างโมเดลของตกแต่งหนึ่งชิ้น color = สีที่ผู้ใช้เลือก (เฉพาะของที่เปลี่ยนสีได้ ชิ้นอื่นไม่สนใจ)
export function buildProp(k: string, color?: number): THREE.Group {
  const make = BUILDERS[k];
  TINT = color ?? null;
  const g = make ? make() : new THREE.Group();
  TINT = null;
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
