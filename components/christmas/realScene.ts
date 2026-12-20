// ชุดเครื่องมือฉากหิมะแบบสมจริงของหมู่บ้านปั้นหิมะ (ใช้ทั้งลานปั้นและหมู่บ้าน)
//
// ของจริงจาก Poly Haven (CC0 ใช้เชิงพาณิชย์ได้ ไม่ต้องให้เครดิต) อยู่ใน public/village ย่อพื้นผิวเหลือ 512px ให้มือถือรับไหว
//   พื้นผิว  snow_02 (หิมะ) asphalt_snow (ถนน) weathered_plank_siding (ผนังไม้) roof_slates_02 (หลังคาหินชนวน)
//   ท้องฟ้า  snow_field_puresky (HDRI ใช้เป็นแสงสะท้อนรอบทิศ)
//   โมเดล   street_lamp_01 painted_wooden_bench Lantern_01 wooden_crate_01 stone_fire_pit
// ต้นไม้ของ Poly Haven เป็นโมเดลสแกนหลายร้อย MB ใช้บนเว็บไม่ได้ ต้นสนที่นี่จึงสร้างเองแบบที่เกมใช้:
// กิ่งเป็นแผ่นภาพใบสน (วาดลงผ้าใบ มีหิมะเกาะ) ซ้อนกันหลายชั้นรอบลำต้น วาดทีละหลายสิบต้นด้วย InstancedMesh
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { sculptSnowMaterial } from "./sculptSnow";

const BASE = "/village";

// ---------- พื้นผิว ----------
type PBR = { map: THREE.Texture; normalMap: THREE.Texture; arm: THREE.Texture };
function loadPBR(loader: THREE.TextureLoader, name: string, aniso: number): PBR {
  const t = (suffix: string, srgb: boolean) => {
    const tex = loader.load(`${BASE}/textures/${name}_${suffix}.jpg`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = aniso;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: t("diff", true), normalMap: t("nor", false), arm: t("arm", false) };
}
// ARM = AO (แดง) ความหยาบ (เขียว) โลหะ (น้ำเงิน) ใช้ไฟล์เดียวทั้งสามช่อง
const pbrMat = (p: PBR, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.normalMap, roughnessMap: p.arm, aoMap: p.arm, metalness: 0, ...extra });

// ปรับพิกัดพื้นผิวของรูปทรงให้เป็น "เมตรต่อหนึ่งแผ่น" พื้นผิวจะได้ขนาดเท่ากันทุกชิ้น ไม่ยืดตามขนาดรูปทรง
export function worldUV(geo: THREE.BufferGeometry, metersPerTile: number) {
  geo.computeBoundingBox();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    // ฉายตามแกนที่ผิวหันไปมากที่สุด (box mapping)
    let u: number, v: number;
    if (ay >= ax && ay >= az) [u, v] = [x, z];
    else if (ax >= az) [u, v] = [z, y];
    else [u, v] = [x, y];
    uv[i * 2] = u / metersPerTile;
    uv[i * 2 + 1] = v / metersPerTile;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

// ---------- ต้นสน ----------
// แผ่นกิ่งสน: ก้านกลาง กิ่งย่อยแตกสองข้าง ใบสนเป็นเส้นสั้นสีเขียวเข้มไล่ถึงปลายอ่อน แล้วโรยหิมะเป็นก้อนนุ่ม ๆ ด้านบน
function branchCardTexture(): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineCap = "round";
  // กิ่งงอกจากล่างกลาง (ติดลำต้น) ขึ้นไปบน (ปลายกิ่ง)
  const twig = (x0: number, y0: number, x1: number, y1: number, len: number) => {
    g.strokeStyle = "#3a2a1c";
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    const n = Math.floor(len / 2.6);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const dir = Math.atan2(y1 - y0, x1 - x0);
      for (const side of [-1, 1]) {
        const a = dir + side * (0.9 + rnd() * 0.35);
        const l = (6 + rnd() * 7) * (1 - t * 0.45);
        const shade = 28 + Math.floor(rnd() * 22 + t * 26);
        g.strokeStyle = `rgb(${14 + shade * 0.25},${shade + 24},${18 + shade * 0.35})`;
        g.lineWidth = 1.4 + rnd() * 0.9;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    }
  };
  // ก้านหลักกับกิ่งย่อย
  twig(S / 2, S - 4, S / 2, 10, S - 14);
  for (let k = 0; k < 7; k++) {
    const y = S - 30 - k * 30;
    const reach = (88 - k * 9) * (0.8 + rnd() * 0.3);
    for (const side of [-1, 1]) twig(S / 2, y, S / 2 + side * reach, y - 26 - rnd() * 18, reach);
  }
  // หิมะเกาะเป็นหย่อม ๆ (ไม่เต็มแผ่น ให้เห็นสีเขียวลอดออกมา)
  for (let i = 0; i < 46; i++) {
    const x = S / 2 + (rnd() - 0.5) * S * 0.72;
    const y = 18 + rnd() * (S - 40);
    const r = 5 + rnd() * 11;
    const grd = g.createRadialGradient(x, y - r * 0.3, 0, x, y, r);
    grd.addColorStop(0, "rgba(255,255,255,0.97)");
    grd.addColorStop(0.65, "rgba(238,244,252,0.85)");
    grd.addColorStop(1, "rgba(220,232,246,0)");
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(x, y, r * 1.4, r * 0.75, 0, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- ต้นสน ----------
// ต้นสนสามมิติจริง: ชั้นกิ่งเป็นกระโปรงบานห้อยลง ปลายกิ่งเป็นแฉก ๆ รอบวง ด้านล่างปิดทึบ (มองจากล่างไม่โหว่)
// แต่ละชั้นมีหิมะทับเป็นแผ่นหนานุ่มเว้าตามกิ่ง ขอบหิมะไม่เรียบ ไม่ใช่จุดขาวบนแผ่นภาพ
// สามกลุ่มวัสดุ: ลำต้น / ใบสน / หิมะบนกิ่ง วาดทีละหลายสิบต้นด้วย InstancedMesh
function skirt(y0: number, y1: number, R: number, n: number, phase: number, droop: number, snow: boolean, rnd: () => number): THREE.BufferGeometry {
  const seg = 48, rings = 8;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  // ความไม่สม่ำเสมอของขอบแบบเรียบ (คลื่นยาว) ไม่ใช่สุ่มทีละจุดจนขอบหยัก
  const p2 = rnd() * 6.28, p3 = rnd() * 6.28;
  const jitter = Array.from({ length: seg + 1 }, (_, j) => {
    const a = (j / seg) * Math.PI * 2;
    return 0.5 + 0.5 * Math.sin(a * 3 + p2) * Math.sin(a * 2 + p3);
  });
  const rows = snow ? rings + 1 : rings * 2 + 2;
  for (let i = 0; i < rows; i++) {
    // ผิวบน t: 0 → 1 (ยอด → ปลายกิ่ง) แล้วผิวล่างย้อนกลับเข้าหาลำต้น (เฉพาะใบสน)
    const under = i > rings;
    const t = under ? 1 - (i - rings - 1) / rings : i / rings;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      // แฉกกิ่งมนนุ่ม (ยกกำลังให้ยอดแฉกกว้าง ร่องแคบ)
      const wave = Math.pow(0.5 + 0.5 * Math.cos(n * a + phase), 0.6);
      let r: number, y: number;
      if (snow) {
        // หิมะคลุมราวสามในสี่ของชั้น ขอบเป็นลอนตามแฉกกิ่ง หนาตรงกลางบางที่ขอบ
        const edge = 0.8 + 0.1 * wave + 0.06 * jitter[j];
        r = R * edge * t;
        // หนาฟูตรงกลางกิ่ง บางลงที่ขอบ มีลอนเล็ก ๆ ตามยาว
        const fluff = 0.09 * R * Math.pow(1 - t, 0.7) * (0.8 + 0.2 * Math.sin(a * 7 + phase * 2));
        y = y1 - (y1 - y0) * Math.pow(t * edge, 0.9) - droop * Math.pow(t * edge, 2.5) * (1 - wave) + fluff + 0.025 * R;
      } else {
        const reach = 0.88 + 0.12 * wave + 0.05 * jitter[j];
        r = R * reach * t;
        y = y1 - (y1 - y0) * Math.pow(t, 0.9) - droop * Math.pow(t, 2.5) * (1 - wave);
        if (under) y = y + (1 - t) * (y1 - y0) * 0.55 - 0.02;
      }
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uv.push((j / seg) * 3, t * 1.5);
    }
  }
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const out = g.toNonIndexed();
  g.dispose();
  return out;
}
// detail 1 = ต้นใกล้ (เห็นชัด รับและทอดเงา) · 0 = ต้นไกลในป่า (พุ่มเหลี่ยมกว่า แต่ไกลจนมองไม่ออก)
export function treeGeometry(height: number, seed: number, detail: 0 | 1 = 1): THREE.BufferGeometry {
  // พุ่มกิ่งกลมมน (ทรงรีแบนห้อยลง) เรียงรอบลำต้นเป็นชั้น ๆ แต่ละพุ่มมีกองหิมะนุ่มทับด้านบน
  // แกนกรวยสีเข้มข้างในปิดช่องว่างระหว่างพุ่ม ทรงรวมจึงฟูนุ่มไม่เหลี่ยม
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const trunkR = 0.05 + height * 0.018;
  const trunk = new THREE.CylinderGeometry(trunkR * 0.6, trunkR, height * 0.3, 8).translate(0, height * 0.15, 0);
  // พุ่มใบกับกองหิมะ: ต้นใกล้ 9×6 / 7×5 ต้นไกล 6×4 / 5×3
  // (เดิม 11×7 / 9×6 ราวหมื่นสามเหลี่ยมต่อต้น ป่าทั้งหมู่บ้านรวมเกินล้าน มือถือกระตุก)
  const lobe = detail ? new THREE.SphereGeometry(1, 9, 6) : new THREE.SphereGeometry(1, 6, 4);
  const lobeSnow = detail ? new THREE.SphereGeometry(1, 7, 5) : new THREE.SphereGeometry(1, 5, 3);
  const leaves: THREE.BufferGeometry[] = [new THREE.ConeGeometry(height * 0.2, height * 0.8, 10).translate(0, height * 0.56, 0)];
  const snow: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const tiers = Math.round(4 + height * 0.28);
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const R = height * 0.34 * Math.pow(1 - f * 0.9, 0.95) + 0.18;
    const y = height * (0.22 + f * 0.7);
    const n = Math.max(5, Math.round(9 - f * 4));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + t * 0.6 + rnd() * 0.3;
      const len = R * (0.55 + rnd() * 0.12);
      const thick = R * 0.17 + 0.05;
      const wide = R * 0.36;
      const tilt = 0.32 + rnd() * 0.12; // ห้อยปลายลง
      e.set(0, -a, -tilt, "YXZ");
      q.setFromEuler(e);
      // ศูนย์กลางพุ่มอยู่ครึ่งทางจากลำต้นถึงปลาย
      const cx = Math.cos(a) * len * 0.92, cz = Math.sin(a) * len * 0.92;
      const cy = y - Math.sin(tilt) * len * 0.5;
      m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(len, thick, wide));
      leaves.push(lobe.clone().applyMatrix4(m));
      // หิมะบนพุ่ม: ทรงรีบางกว่า วางเยื้องขึ้น ครอบด้านบนราวสองในสาม
      m.compose(new THREE.Vector3(cx * 0.97, cy + thick * 0.55, cz * 0.97), q, new THREE.Vector3(len * 0.88, thick * 0.55, wide * 0.86));
      snow.push(lobeSnow.clone().applyMatrix4(m));
    }
  }
  // ยอด
  leaves.push(new THREE.ConeGeometry(0.2, height * 0.14, 8).translate(0, height * 0.96, 0));
  snow.push(new THREE.SphereGeometry(0.13, 10, 7).scale(1, 0.7, 1).translate(0, height * 0.985, 0));
  const strip = (g: THREE.BufferGeometry) => {
    const ni = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(ni.attributes)) if (!["position", "normal", "uv"].includes(k)) ni.deleteAttribute(k);
    return ni;
  };
  const L = mergeGeometries(leaves.map(strip), false)!;
  const S = mergeGeometries(snow.map(strip), false)!;
  const merged = mergeGeometries([strip(trunk), L, S], true)!;
  [...leaves, ...snow, L, S, trunk, lobe, lobeSnow].forEach((g) => g.dispose());
  return merged;
}

// ---------- ภูเขา ----------
// ภูเขาหิมะไกล: ทรงยอดหลายลูกต่อกันแบบสุ่ม (ไม่ใช่กรวยเหลี่ยม) ยอดและที่ลาดน้อยเป็นหิมะ หน้าผาชันเป็นหินสีเทาอมฟ้า
// สีจางเข้าหาฟ้าเหมือนมีหมอกระยะไกล
export function mountainGeometry(seed: number): THREE.BufferGeometry {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const W = 64, D = 18;
  const g = new THREE.PlaneGeometry(1, 1, W, D).rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const peaks = Array.from({ length: 3 + Math.floor(rnd() * 3) }, () => ({ x: rnd() - 0.5, h: 0.55 + rnd() * 0.45, w: 0.12 + rnd() * 0.16 }));
  const hAt = (x: number, z: number) => {
    let h = 0;
    for (const k of peaks) h = Math.max(h, k.h * Math.exp(-((x - k.x) ** 2) / (2 * k.w * k.w)));
    // สันเขาย่อย ๆ ให้ผิวไม่เรียบ
    h += 0.05 * Math.sin(x * 37 + seed) * Math.sin(x * 13) * h;
    return h * (1 - Math.abs(z) * 1.6);
  };
  const col = new Float32Array(p.count * 3);
  const rock = new THREE.Color(0x8794a8), snowC = new THREE.Color(0xf4f7fb), haze = new THREE.Color(0xdbe5f0);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const h = Math.max(0, hAt(x, z));
    p.setY(i, h);
    const slope = Math.abs(hAt(x + 0.01, z) - hAt(x - 0.01, z)) / 0.02;
    const c = slope > 2.4 - h * 1.2 && h < 0.85 ? rock.clone().lerp(snowC, 0.25) : snowC.clone();
    c.lerp(haze, 0.35);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.deleteAttribute("uv");
  g.computeVertexNormals();
  return g;
}

export type TreeKind = { geo: THREE.BufferGeometry; far: THREE.BufferGeometry; height: number };

// ---------- บ้าน ----------
export type HouseLook = { tint: number; width: number; depth: number; door: number; seed: number };

// ---------- ชุดเครื่องมือ ----------
export type RealKit = {
  mats: {
    snow: THREE.MeshStandardMaterial;
    road: THREE.MeshStandardMaterial;
    roof: THREE.MeshStandardMaterial;
    trunk: THREE.MeshStandardMaterial;
    leaves: THREE.MeshStandardMaterial;
    core: THREE.MeshStandardMaterial;
    frame: THREE.MeshStandardMaterial;
    glass: THREE.MeshStandardMaterial;
    stone: THREE.MeshStandardMaterial;
    metal: THREE.MeshStandardMaterial;
    bulbs: THREE.MeshBasicMaterial;
    glow: THREE.SpriteMaterial;
  };
  trees: TreeKind[];
  treeMaterials: THREE.Material[];
  house: (look: HouseLook) => THREE.Group;
  models: Promise<Record<"lamp" | "bench" | "lantern" | "crate" | "firepit", THREE.Group>>;
  env: Promise<THREE.Texture | null>;
  glowTexture: THREE.Texture;
  dispose: () => void;
};

export function createRealKit(renderer: THREE.WebGLRenderer, opts: { small: boolean }): RealKit {
  const aniso = Math.min(opts.small ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const tl = new THREE.TextureLoader();
  const snowT = loadPBR(tl, "snow_02", aniso);
  const roadT = loadPBR(tl, "asphalt_snow", aniso);
  const plankT = loadPBR(tl, "weathered_plank_siding", aniso);
  const roofT = loadPBR(tl, "roof_slates_02", aniso);
  const owned: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x);
  for (const p of [snowT, roadT, plankT, roofT]) owned.push(p.map, p.normalMap, p.arm);

  // ไฟอุ่นเรืองรอบหลอดไฟ หน้าต่าง และกองไฟ (สไปรต์บวกแสง ไม่ต้องใช้แสงจริงที่แพงบนมือถือ)
  const glowTexture = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.25, "rgba(255,240,210,0.55)");
    grd.addColorStop(1, "rgba(255,220,170,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return keep(t);
  })();

  const mats = {
    // หิมะสดเป็นสีขาว ใช้แค่ลายนูนกับความหยาบจากพื้นผิวจริง (ภาพสีของพื้นผิวมีลายเทา ใส่แล้วดูเหมือนทรายสกปรก)
    snow: keep(new THREE.MeshStandardMaterial({ color: 0xf7faff, normalMap: snowT.normalMap, normalScale: new THREE.Vector2(0.85, 0.85), roughnessMap: snowT.arm, roughness: 1, aoMap: snowT.arm, metalness: 0 })),
    road: keep(pbrMat(roadT, { color: 0xe6ebf1 })),
    roof: keep(pbrMat(roofT, { color: 0x8d939c })),
    trunk: keep(new THREE.MeshStandardMaterial({ color: 0x4a3526, roughness: 0.95 })),
    // ใบสนเขียวเข้มอมฟ้าแบบสนหิมะ (ไม่มีภาพพื้นผิว: ทรงกิ่งทำให้เห็นมิติแล้ว)
    leaves: keep(new THREE.MeshPhysicalMaterial({ color: 0x24503a, roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color(0x5f8f72), sheenRoughness: 0.6 }) as unknown as THREE.MeshStandardMaterial),
    // core = หิมะที่ทับบนกิ่ง (ชื่อเดิมไว้ให้ส่วนอื่นใช้ต่อได้)
    core: (() => {
      // หิมะบนกิ่งใช้เนื้อหิมะปุยเดียวกับตัวตุ๊กตา (ก้อนนูนนุ่ม ร่องฟ้าอ่อน ประกาย)
      const m = keep(sculptSnowMaterial());
      m.vertexColors = false;
      m.side = THREE.DoubleSide;
      return m as unknown as THREE.MeshStandardMaterial;
    })(),
    frame: keep(new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: 0.7 })),
    glass: keep(new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb24a, emissiveIntensity: 1.25, roughness: 0.35 })),
    stone: keep(new THREE.MeshStandardMaterial({ color: 0x6f6a66, roughness: 0.95 })),
    metal: keep(new THREE.MeshStandardMaterial({ color: 0x2b2b30, roughness: 0.45, metalness: 0.7 })),
    // หลอดไฟประดับไม่รับแสง สว่างเท่ากันทุกมุม สีมาจากสีต่อจุดยอด
    bulbs: keep(new THREE.MeshBasicMaterial({ vertexColors: true })),
    glow: keep(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffcf8a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })),
  };
  const trees: TreeKind[] = [
    { height: 5.5, geo: keep(treeGeometry(5.5, 11)), far: keep(treeGeometry(5.5, 11, 0)) },
    { height: 7.5, geo: keep(treeGeometry(7.5, 23)), far: keep(treeGeometry(7.5, 23, 0)) },
    { height: 9.5, geo: keep(treeGeometry(9.5, 37)), far: keep(treeGeometry(9.5, 37, 0)) },
  ];
  const treeMaterials: THREE.Material[] = [mats.trunk, mats.leaves, mats.core];

  // ---------- บ้านไม้ ----------
  const plankMats = new Map<number, THREE.MeshStandardMaterial>();
  // บ้านไม้ทาสีแบบสแกนดิเนเวีย: สีมาจากสีที่ทา เห็นร่องไม้และเสี้ยนจากลายนูนกับความหยาบของพื้นผิวไม้จริง
  // (ใช้ภาพสีของไม้ด้วยแล้วสีทาถูกคูณจนทึบดำ)
  const plankMat = (tint: number) => {
    let m = plankMats.get(tint);
    if (!m) {
      m = keep(new THREE.MeshStandardMaterial({ color: tint, normalMap: plankT.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughnessMap: plankT.arm, roughness: 1, aoMap: plankT.arm, metalness: 0 }));
      plankMats.set(tint, m);
    }
    return m;
  };
  const doorMats = new Map<number, THREE.MeshStandardMaterial>();
  const doorMat = (c: number) => {
    let m = doorMats.get(c);
    if (!m) {
      m = keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
      doorMats.set(c, m);
    }
    return m;
  };
  const geoCache = new Map<string, THREE.BufferGeometry>();
  const G = (key: string, make: () => THREE.BufferGeometry) => {
    let g = geoCache.get(key);
    if (!g) {
      g = keep(make());
      geoCache.set(key, g);
    }
    return g;
  };
  const BULB_COLS = [0xff5a5a, 0xffd04a, 0x6ad1ff, 0x8cff8a, 0xff9ad5];

  // บ้านหนึ่งหลัง หน้าบ้านหันไปทาง +z จุดกำเนิดอยู่กลางฐาน
  const house = (look: HouseLook): THREE.Group => {
    const { width: W, depth: D } = look;
    const H = 3.0; // ผนังสูง
    const R = 2.1; // หลังคาสูงจากชายคาถึงสันหลังคา
    const OV = 0.45; // ชายคายื่น
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, ry = 0, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = shadow;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    // ฐานหิน กับตัวบ้านผนังไม้
    add(G(`base|${W}|${D}`, () => new THREE.BoxGeometry(W + 0.16, 0.5, D + 0.16).translate(0, 0.25, 0)), mats.stone);
    add(G(`wall|${W}|${D}`, () => worldUV(new THREE.BoxGeometry(W, H, D).translate(0, 0.5 + H / 2, 0), 1.6)), plankMat(look.tint));
    // หน้าจั่วสามเหลี่ยมหน้าหลัง
    const gable = G(`gable|${W}`, () => {
      const sh = new THREE.Shape();
      sh.moveTo(-W / 2, 0);
      sh.lineTo(W / 2, 0);
      sh.lineTo(0, R);
      sh.closePath();
      return worldUV(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06), 1.6);
    });
    for (const z of [D / 2 - 0.06, -D / 2 + 0.06]) add(gable, plankMat(look.tint), 0, 0.5 + H, z);
    // หลังคาสองด้าน แผ่นหินชนวน แล้วหิมะหนาทับข้างบน ปลายหิมะยื่นเลยขอบนิดหนึ่งเหมือนหิมะจริง
    const half = W / 2 + OV;
    const slope = Math.atan2(R, W / 2);
    const len = half / Math.cos(slope);
    const roof = G(`roof|${len}|${D}`, () => worldUV(new THREE.BoxGeometry(len, 0.14, D + OV * 2), 1.4));
    const snowRoof = G(`sroof|${len}|${D}`, () => worldUV(new THREE.BoxGeometry(len + 0.08, 0.22, D + OV * 2 + 0.1), 2.2));
    for (const side of [-1, 1]) {
      const cx = side * (len / 2) * Math.cos(slope);
      const cy = 0.5 + H + R - (len / 2) * Math.sin(slope);
      const r = add(roof, mats.roof, cx, cy, 0);
      r.rotation.z = -side * slope;
      const s = add(snowRoof, mats.snow, cx - side * Math.sin(slope) * 0.16, cy + Math.cos(slope) * 0.16, 0);
      s.rotation.z = -side * slope;
    }
    // ปล่องไฟหินมีหิมะบนยอด
    const chX = W * 0.22;
    add(G("chim", () => new THREE.BoxGeometry(0.6, 1.8, 0.6)), mats.stone, chX, 0.5 + H + R * 0.55 + 0.6, -D * 0.15);
    add(G("chimsnow", () => new THREE.BoxGeometry(0.7, 0.16, 0.7)), mats.snow, chX, 0.5 + H + R * 0.55 + 1.55, -D * 0.15);
    // หน้าต่างไฟอุ่น: กรอบไม้ขาว ช่องกระจกเรืองแสง ไม้ขวางรูปกากบาท ขอบล่างมีหิมะเกาะ
    const win = (x: number, y: number, z: number, ry: number) => {
      const w = 0.95, h = 1.15;
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = ry;
      const glass = new THREE.Mesh(G("glass", () => new THREE.PlaneGeometry(w, h)), mats.glass);
      glass.position.z = 0.01;
      grp.add(glass);
      const bars = G("winbars", () =>
        mergeGeometries([
          new THREE.BoxGeometry(w + 0.16, 0.09, 0.08).translate(0, h / 2 + 0.04, 0.04),
          new THREE.BoxGeometry(w + 0.16, 0.09, 0.08).translate(0, -h / 2 - 0.04, 0.04),
          new THREE.BoxGeometry(0.09, h, 0.08).translate(w / 2 + 0.04, 0, 0.04),
          new THREE.BoxGeometry(0.09, h, 0.08).translate(-w / 2 - 0.04, 0, 0.04),
          new THREE.BoxGeometry(0.045, h, 0.05).translate(0, 0, 0.035),
          new THREE.BoxGeometry(w, 0.045, 0.05).translate(0, 0, 0.035),
          new THREE.BoxGeometry(w + 0.3, 0.06, 0.2).translate(0, -h / 2 - 0.11, 0.1),
        ])!,
      );
      const fr = new THREE.Mesh(bars, mats.frame);
      fr.castShadow = true;
      grp.add(fr);
      grp.add(new THREE.Mesh(G("sill", () => new THREE.BoxGeometry(w + 0.32, 0.07, 0.22).translate(0, -h / 2 - 0.05, 0.1)), mats.snow));
      const glow = new THREE.Sprite(mats.glow);
      glow.position.set(0, 0, 0.35);
      glow.scale.set(2.2, 2.2, 1);
      grp.add(glow);
      g.add(grp);
    };
    const wy = 0.5 + 1.7;
    win(-W * 0.28, wy, D / 2 + 0.005, 0);
    win(W * 0.28, wy, D / 2 + 0.005, 0);
    win(W / 2 + 0.005, wy, 0, Math.PI / 2);
    win(-W / 2 - 0.005, wy, 0, -Math.PI / 2);
    // ประตูกลางหน้าบ้าน มีพวงหรีดกับไฟดวงเล็กเหนือประตู
    add(G("door", () => new THREE.BoxGeometry(1.0, 2.1, 0.08).translate(0, 1.05, 0)), doorMat(look.door), 0, 0.5, D / 2 + 0.04);
    add(G("doorframe", () =>
      mergeGeometries([
        new THREE.BoxGeometry(1.22, 0.1, 0.12).translate(0, 2.16, 0),
        new THREE.BoxGeometry(0.1, 2.16, 0.12).translate(0.56, 1.08, 0),
        new THREE.BoxGeometry(0.1, 2.16, 0.12).translate(-0.56, 1.08, 0),
      ])!,
    ), mats.frame, 0, 0.5, D / 2 + 0.06);
    add(G("wreath", () => new THREE.TorusGeometry(0.22, 0.07, 8, 20)), doorMat(0x1f5a35), 0, 0.5 + 1.55, D / 2 + 0.12, 0, false);
    add(G("bow", () => new THREE.SphereGeometry(0.06, 8, 6)), doorMat(0xb3162f), 0, 0.5 + 1.36, D / 2 + 0.16, 0, false);
    const dl = new THREE.Sprite(mats.glow);
    dl.position.set(0, 0.5 + 2.45, D / 2 + 0.25);
    dl.scale.set(1.3, 1.3, 1);
    g.add(dl);
    // บันไดหน้าบ้านมีหิมะ
    add(G("step", () => new THREE.BoxGeometry(1.6, 0.25, 0.7).translate(0, 0.125, 0)), mats.stone, 0, 0, D / 2 + 0.35);
    add(G("stepsnow", () => new THREE.BoxGeometry(1.62, 0.06, 0.72)), mats.snow, 0, 0.28, D / 2 + 0.35, 0, false);
    // ไฟประดับเรียงตามชายคาหน้าบ้าน ห้อยเป็นโค้งเล็ก ๆ รวมเป็นชิ้นเดียว (วาดครั้งเดียว)
    const bulbs = G(`bulbs|${W}|${look.seed % 3}`, () => {
      const parts: THREE.BufferGeometry[] = [];
      const n = Math.round(W * 4);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = -W / 2 - OV * 0.6 + t * (W + OV * 1.2);
        const sag = Math.sin((t * 6) % 1 * Math.PI) * 0.14;
        const b = new THREE.SphereGeometry(0.045, 6, 4).translate(x, -sag, 0);
        const c = new THREE.Color(BULB_COLS[(i + look.seed) % BULB_COLS.length]);
        const col = new Float32Array((b.attributes.position as THREE.BufferAttribute).count * 3);
        for (let k = 0; k < col.length; k += 3) col.set([c.r * 1.6, c.g * 1.6, c.b * 1.6], k);
        b.setAttribute("color", new THREE.BufferAttribute(col, 3));
        parts.push(b.toNonIndexed());
        b.dispose();
      }
      return mergeGeometries(parts)!;
    });
    add(bulbs, mats.bulbs, 0, 0.5 + H - 0.05, D / 2 + OV * 0.85, 0, false);
    return g;
  };

  // ---------- โมเดลจริง ----------
  const gltf = new GLTFLoader();
  const loadModel = (name: string) =>
    new Promise<THREE.Group>((resolve) => {
      gltf.load(
        `${BASE}/models/${name}/${name}.gltf`,
        (r) => {
          r.scene.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            m.castShadow = true;
            m.receiveShadow = true;
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const x of mats as THREE.MeshStandardMaterial[]) {
              // หลอดไฟกับกระจกโคมให้เรืองแสงอุ่น
              if (/bulb|glass/i.test(x.name)) {
                x.emissive = new THREE.Color(0xffc46b);
                x.emissiveIntensity = /bulb/i.test(x.name) ? 3 : 1.1;
                x.transparent = /glass/i.test(x.name);
                x.opacity = /glass/i.test(x.name) ? 0.55 : 1;
              }
              owned.push(x);
              if (x.map) owned.push(x.map);
              if (x.normalMap) owned.push(x.normalMap);
              if (x.roughnessMap) owned.push(x.roughnessMap);
            }
            owned.push(m.geometry);
          });
          resolve(r.scene);
        },
        undefined,
        // โหลดไม่ได้ (เน็ตหลุด) ฉากยังใช้ได้ แค่ไม่มีของชิ้นนั้น
        () => resolve(new THREE.Group()),
      );
    });
  const models = Promise.all(["street_lamp_01", "painted_wooden_bench", "Lantern_01", "wooden_crate_01", "stone_fire_pit"].map(loadModel)).then(
    ([lamp, bench, lantern, crate, firepit]) => ({ lamp, bench, lantern, crate, firepit }),
  );

  // ---------- แสงสะท้อนรอบทิศจาก HDRI ฟ้าหิมะจริง ----------
  const env = new Promise<THREE.Texture | null>((resolve) => {
    new HDRLoader().load(
      `${BASE}/hdri/snow_field_puresky_1k.hdr`,
      (tex) => {
        const pm = new THREE.PMREMGenerator(renderer);
        const out = pm.fromEquirectangular(tex).texture;
        pm.dispose();
        tex.dispose();
        owned.push(out);
        resolve(out);
      },
      undefined,
      () => resolve(null),
    );
  });

  return {
    mats,
    trees,
    treeMaterials,
    house,
    models,
    env,
    glowTexture,
    dispose: () => {
      for (const o of owned) o.dispose();
    },
  };
}

// ---------- หิมะตก ----------
// เกล็ดหิมะรอบกล้อง ตกช้า ๆ เอียงตามลม เกล็ดที่ตกถึงพื้นวนกลับขึ้นไปข้างบน (ไม่สร้างใหม่)
export function createSnowfall(count: number, glow: THREE.Texture) {
  const pos = new Float32Array(count * 3);
  const spd = new Float32Array(count);
  const BOX = { x: 40, y: 14, z: 26 };
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * BOX.x;
    pos[i * 3 + 1] = Math.random() * BOX.y;
    pos[i * 3 + 2] = (Math.random() - 0.5) * BOX.z;
    spd[i] = 0.5 + Math.random() * 0.7;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: glow, color: 0xffffff, size: 0.09, transparent: true, depthWrite: false, opacity: 0.9, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const update = (dt: number, t: number, cx: number, cz: number) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    const wind = Math.sin(t * 0.3) * 0.35;
    for (let i = 0; i < count; i++) {
      let x = p.getX(i) + (wind + Math.sin(t + i) * 0.15) * dt;
      let y = p.getY(i) - spd[i] * dt;
      let z = p.getZ(i);
      if (y < 0) y += BOX.y;
      // อยู่รอบกล้องเสมอ: เกล็ดที่หลุดกรอบวนไปอีกฝั่ง
      if (x < cx - BOX.x / 2) x += BOX.x;
      else if (x > cx + BOX.x / 2) x -= BOX.x;
      if (z < cz - BOX.z / 2) z += BOX.z;
      else if (z > cz + BOX.z / 2) z -= BOX.z;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  };
  return { points, update, dispose: () => (geo.dispose(), mat.dispose()) };
}
