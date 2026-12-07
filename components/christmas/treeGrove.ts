// ต้นที่แขวนเต็มไปแล้ว ยืนเรียงอยู่ด้านหลังต้นที่กำลังแขวน
//
// พอต้นหนึ่งครบ 999 ลูก ห้องจะปลูกต้นใหม่แล้วแขวนต่อ ต้นเก่ายังอยู่เป็นอนุสรณ์
// คำอวยพรทุกใบยังเก็บไว้ครบในฐานข้อมูล (เปิดดูได้ในประวัติ) แต่ฉากไม่ได้วาดทีละลูก
//
// ต้นอนุสรณ์ใช้ "ต้นจริง" ต้นเดียวกับต้นที่กำลังแขวน ไม่ใช่กรวยแทน
// เพื่อให้ย้ายไปยืนข้างหลังแล้วยังเป็นต้นเดิมที่คนในห้องช่วยกันแขวนมา
//
// ทำยังไงให้ยังเบา: ต้นจริงหนึ่งต้นคือเมชกว่าหกสิบชิ้น ถ้าโคลนหกต้นก็ร่วมสี่ร้อยคำสั่งวาด
// จึงสร้างต้นจริงแบบรายละเอียดต่ำ (โหมด mini เดียวกับลูกแก้วหน้าเปิด) ขึ้นมาหนึ่งต้น
// แล้ว "อบ" (bake) ทั้งต้นให้เหลือรูปทรงเดียวต่อหนึ่งวัสดุ จากนั้นวาดทุกต้นด้วย instancing
// ผลคือหกต้นใช้คำสั่งวาดเท่ากับต้นเดียว และต้นต้นแบบถูกทิ้งทันทีหลังอบเสร็จ
//
// ต้นอนุสรณ์ยังเป็นฉากหลัง จึงไม่มีไฟจุด ไม่มีเงา และไม่มีอนิเมชันต่อเฟรม

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { radiusAt, TREE_BASE_Y, TREE_H } from "./geometry";
import { makeCanvasTexture } from "./giantSign";
import { buildTreeModel, type TreeVariant } from "./treeModel";

export type TreeGrove = {
  group: THREE.Group;
  setRounds: (n: number) => void;
  update: (t: number, reduced: boolean) => void;
  dispose: () => void;
};

// จุดยืนของต้นที่เต็มแล้ว
//
// เลือกจากการส่องผังลานจากมุมบน: ทางเดินอุโมงค์ไฟไปหมู่บ้านการ์ดพุ่งตรงไปด้านหลัง
// (ไปทางมุมประมาณ -120 องศา) ฝั่งซ้ายหลังต้นจึงติดทางเดินกับซุ้มไฟ วางไม่ได้
// ที่โล่งและสวยคือส่วนโค้งด้านหลังเยื้องขวา จึงวางเป็นสองแถวโค้งไล่ออกไป
const RING_A = 11.5;
const RING_B = 16.5;
const polar = (deg: number, r: number): [number, number] => [+(Math.cos((deg * Math.PI) / 180) * r).toFixed(2), +(Math.sin((deg * Math.PI) / 180) * r).toFixed(2)];
const SPOTS: [number, number][] = [
  polar(-100, RING_A),
  polar(-70, RING_A),
  polar(-40, RING_A),
  polar(-10, RING_A),
  polar(-85, RING_B),
  polar(-55, RING_B),
];
const MAX_SHOWN = SPOTS.length;
// จุดยืนของต้นอนุสรณ์ ให้ฉากเอาไปกันไม่ให้คนเดินทะลุต้น
export const GROVE_SPOTS = SPOTS.map(([x, z]) => ({ x, z }));
// ต้นอนุสรณ์ย่อลงให้เตี้ยกว่าต้นที่กำลังแขวนชัดเจน ต้นหลักจึงยังเป็นพระเอก
const TREE_SCALE = 0.56;
const BALLS = 54; // ลูกประดับที่โปรยเพิ่มให้ดูเต็ม (ไม่ใช่ 999 ลูกจริง)
const BALL_COLORS = [0xf5c542, 0xdc2643, 0x7dd3fc, 0x86efac, 0xf9a8d4, 0xffffff];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

// ชื่อฟอนต์จริงของแอป (canvas ใช้ตัวแปร CSS ไม่ได้ ถ้าใส่ไปสตริงจะไม่ถูกต้องและขนาดจะเพี้ยน)
function thaiFont() {
  const css = typeof window !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue("--font-thai").trim() : "";
  return `${css || '"IBM Plex Sans Thai"'}, "Noto Sans Thai", system-ui, sans-serif`;
}

// ป้าย "ต้นที่ N ครบ 999 แล้ว" วาดเป็นพื้นผิวจาก canvas ไม่ใช้ไฟล์ภาพ
function plaqueTexture(n: number) {
  const F = thaiFont();
  return makeCanvasTexture(520, 184, (g, w, h) => {
    const r = 26;
    g.clearRect(0, 0, w, h);
    const path = () => {
      g.beginPath();
      g.moveTo(r, 4);
      g.arcTo(w - 4, 4, w - 4, h - 4, r);
      g.arcTo(w - 4, h - 4, 4, h - 4, r);
      g.arcTo(4, h - 4, 4, 4, r);
      g.arcTo(4, 4, w - 4, 4, r);
      g.closePath();
    };
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "rgba(22, 48, 36, 0.94)");
    bg.addColorStop(1, "rgba(8, 26, 18, 0.94)");
    path();
    g.fillStyle = bg;
    g.fill();
    const gold = g.createLinearGradient(0, 0, w, h);
    gold.addColorStop(0, "#ffe9ae");
    gold.addColorStop(0.5, "#c9962f");
    gold.addColorStop(1, "#ffe9ae");
    g.lineWidth = 5;
    g.strokeStyle = gold;
    path();
    g.stroke();
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#ffe9ae";
    g.font = `700 62px ${F}`;
    g.fillText(`ต้นที่ ${n}`, w / 2, 62);
    g.fillStyle = "rgba(247, 242, 230, 0.9)";
    g.font = `500 40px ${F}`;
    g.fillText("ครบ 999 แล้ว", w / 2, 128);
  });
}

// ---------- อบต้นจริงให้เหลือรูปทรงเดียวต่อหนึ่งวัสดุ ----------

// เพดานสามเหลี่ยมต่อหนึ่งวัสดุต่อหนึ่งต้น
// ต้นจริงแบบ mini เต็ม ๆ หนักราวหกหมื่นสามเหลี่ยมต่อต้น หกต้นก็เกือบครึ่งล้าน
// มากเกินไปสำหรับของที่เป็นฉากหลัง จึงสุ่มเก็บแบบเว้นระยะให้เหลือตามเพดาน
// (เว้นระยะสม่ำเสมอ ไม่ใช่ตัดท้าย ลายสายลูกปัดกับไฟจึงยังพันรอบต้นเหมือนเดิม แค่ห่างขึ้น)
const CAP_FOLIAGE = 5500; // กิ่งใบเป็นตัวกำหนดรูปร่างของต้น ให้โควตาเยอะหน่อย
const CAP_DECOR = 2200; // ลูกปัด ไฟ ลูกเบอร์รี่ ไม้เท้า กล่องของขวัญ ห่างขึ้นแล้วแทบไม่ต่าง

// ทุกชิ้นต้องมีชุดแอตทริบิวต์เหมือนกันเป๊ะถึงจะรวมกันได้
// จึงตัดให้เหลือ position/normal/uv/color แล้วถอดดัชนีออกให้เหมือนกันหมด
// (บางชิ้นมีดัชนี บางชิ้นไม่มี ถ้าไม่ถอดจะรวมไม่ผ่าน)
function normalized(src: THREE.BufferGeometry, tint: THREE.Color) {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== "position" && name !== "normal" && name !== "uv") g.deleteAttribute(name);
  }
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const n = g.getAttribute("position").count;
  if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  // สีของวัสดุและของแต่ละ instance ถูกอบลงไปเป็นสีรายจุดยอด
  // วัสดุที่เหลือจึงเป็นสีขาวล้วน และชิ้นที่ต่างกันแค่สีก็รวมเป็นคำสั่งวาดเดียวกันได้
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

type Baked = { geo: THREE.BufferGeometry; mat: THREE.Material };
type BakeResult = { parts: Baked[]; sources: THREE.Material[] };

// วัสดุที่อบไว้ใช้พื้นผิวร่วมกับวัสดุต้นแบบ จึงต้องทิ้งพร้อมกันทีเดียวตอนเลิกใช้
function disposeMaterial(m: THREE.Material) {
  for (const v of Object.values(m)) {
    if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
  }
  m.dispose();
}

// วัสดุสองตัวที่ต่างกันแค่สีถือว่าเป็นตัวเดียวกันได้ (สีถูกอบลงจุดยอดไปแล้ว)
// เช่น กล่องของขวัญสิบกว่าใบที่แต่ละใบมีวัสดุของตัวเอง รวมแล้วเหลือคำสั่งวาดเดียว
function signature(m: THREE.Material) {
  const s = m as THREE.MeshStandardMaterial;
  return [
    m.type,
    s.map?.uuid ?? "-",
    m.alphaTest,
    m.side,
    m.transparent,
    m.opacity,
    m.depthWrite,
    s.roughness ?? "-",
    s.metalness ?? "-",
    s.emissive?.getHexString() ?? "-",
    s.emissiveIntensity ?? "-",
    s.flatShading ?? "-",
    (m as THREE.MeshBasicMaterial).toneMapped,
  ].join("|");
}

// เดินทั้งต้น เก็บทุกเมช (รวมทั้งที่เป็น instanced) แปลงเข้าพิกัดของต้น แล้วรวมตามวัสดุ
function bakeTree(src: THREE.Object3D): BakeResult {
  src.updateMatrixWorld(true);
  const toLocal = new THREE.Matrix4().copy(src.matrixWorld).invert();
  type Bucket = { mat: THREE.Material; parts: THREE.BufferGeometry[]; tris: number[]; foliage: boolean };
  const buckets = new Map<string, Bucket>();
  const sources: THREE.Material[] = [];
  const seenMat = new Set<THREE.Material>();
  const rel = new THREE.Matrix4();
  const one = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const col = new THREE.Color();
  const tint = new THREE.Color();

  src.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat) return;
    // ตัวรับคลิกของต้น (โปร่งใสและไม่เขียนสี) ไม่ต้องอบไปด้วย
    if (mat.colorWrite === false) return;
    if (!seenMat.has(mat)) {
      seenMat.add(mat);
      sources.push(mat);
    }
    const key = signature(mat);
    let bucket = buckets.get(key);
    if (!bucket) {
      // กิ่งใบกับหิมะวาดด้วยการ์ดเจาะโปร่งสองหน้า ใช้เป็นตัวแยกว่าชิ้นไหนคือพุ่มของต้น
      bucket = { mat, parts: [], tris: [], foliage: mat.alphaTest > 0 && mat.side === THREE.DoubleSide };
      buckets.set(key, bucket);
    }
    const base = (mat as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff);
    const geo = mesh.geometry;
    const triPer = (geo.index ? geo.index.count : geo.getAttribute("position").count) / 3;
    rel.multiplyMatrices(toLocal, mesh.matrixWorld);
    const im = mesh as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, tmp);
        one.multiplyMatrices(rel, tmp);
        tint.copy(base);
        if (im.instanceColor) {
          im.getColorAt(i, col);
          tint.multiply(col);
        }
        const g = normalized(geo, tint);
        g.applyMatrix4(one);
        bucket.parts.push(g);
        bucket.tris.push(triPer);
      }
    } else {
      const g = normalized(geo, tint.copy(base));
      g.applyMatrix4(rel);
      bucket.parts.push(g);
      bucket.tris.push(triPer);
    }
  });

  const out: Baked[] = [];
  for (const b of buckets.values()) {
    const total = b.tris.reduce((a, c) => a + c, 0);
    const cap = b.foliage ? CAP_FOLIAGE : CAP_DECOR;
    // เกินเพดานก็เก็บแบบเว้นระยะ ชิ้นที่ไม่ได้เก็บทิ้งทันที
    const stride = total > cap ? Math.ceil(total / cap) : 1;
    const keep: THREE.BufferGeometry[] = [];
    b.parts.forEach((g, i) => (i % stride === 0 ? keep.push(g) : g.dispose()));
    if (!keep.length) continue;
    const merged = keep.length === 1 ? keep[0] : mergeGeometries(keep, false);
    if (keep.length > 1) for (const g of keep) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    // วัสดุที่อบแล้วเป็นสีขาวล้วน เพราะสีจริงอยู่ในจุดยอดหมดแล้ว
    const m = b.mat.clone() as THREE.MeshStandardMaterial;
    m.vertexColors = true;
    m.color?.setHex(0xffffff);
    out.push({ geo: merged, mat: m });
  }
  return { parts: out, sources };
}

// ทิ้งเฉพาะรูปทรงของต้นต้นแบบ (รูปทรงที่อบไว้เป็นสำเนาแล้ว) ส่วนวัสดุกับพื้นผิวยังใช้อยู่
function disposeGeometries(src: THREE.Object3D) {
  const seen = new Set<THREE.BufferGeometry>();
  src.traverse((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (!g || seen.has(g)) return;
    seen.add(g);
    g.dispose();
  });
}

export function createTreeGrove(opts: { variant: TreeVariant; glowTex: THREE.Texture; small: boolean }): TreeGrove {
  const group = new THREE.Group();
  group.name = "grove";
  // เครื่องเล็กโชว์น้อยต้นกว่า (ต้นจริงหนักกว่ากรวยพอสมควร)
  const shownCap = opts.small ? 4 : MAX_SHOWN;

  // ลูกประดับที่โปรยเพิ่ม: หนึ่ง instanced mesh ครอบคลุมทุกต้น
  const ballGeo = new THREE.SphereGeometry(0.1, 6, 4);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.3 });
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, MAX_SHOWN * BALLS);
  balls.count = 0;
  balls.castShadow = false;
  balls.receiveShadow = false;
  group.add(balls);

  // ท่าวางของแต่ละต้น คิดครั้งเดียว ใช้ทั้งกับตัวต้นและลูกประดับ
  const mat = new THREE.Matrix4();
  const col = new THREE.Color();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const placements = SPOTS.map(([x, z], i) => {
    // หันเยื้อง ๆ กันเล็กน้อยและสูงไม่เท่ากันนิดหน่อย ให้ดูเป็นหมู่ไม่ใช่แถวตรง
    const r = rng(500 + i * 31);
    const yaw = Math.atan2(-x, -z) * 0.4 + (r() - 0.5) * 0.5;
    const s = TREE_SCALE * (0.94 + r() * 0.16);
    const m = new THREE.Matrix4().compose(pos.set(x, 0, z), q.setFromAxisAngle(up, yaw), scl.setScalar(s));
    return { x, z, yaw, s, m, r };
  });

  // ลูกประดับเกาะตามผิวพุ่มของต้นจริง (ใช้สูตรรัศมีเดียวกับต้นหลัก)
  placements.forEach((p, i) => {
    for (let b = 0; b < BALLS; b++) {
      const h = 0.06 + p.r() * 0.86;
      const ang = p.r() * Math.PI * 2;
      const rad = radiusAt(h) + 0.06;
      pos.set(p.x + Math.cos(ang) * rad * p.s, (TREE_BASE_Y + h * TREE_H) * p.s, p.z + Math.sin(ang) * rad * p.s);
      scl.setScalar(p.s);
      mat.compose(pos, q.setFromAxisAngle(up, p.yaw), scl);
      balls.setMatrixAt(i * BALLS + b, mat);
      balls.setColorAt(i * BALLS + b, col.setHex(BALL_COLORS[Math.floor(p.r() * BALL_COLORS.length)]));
    }
  });
  balls.instanceMatrix.needsUpdate = true;
  if (balls.instanceColor) balls.instanceColor.needsUpdate = true;

  // ---------- ตัวต้น: อบครั้งแรกที่มีต้นอนุสรณ์จริง ----------
  // ห้องส่วนใหญ่ยังอยู่ต้นแรก จึงไม่ควรเสียเวลาสร้างต้นต้นแบบทิ้งไว้เปล่า ๆ
  let parts: THREE.InstancedMesh[] | null = null;
  let srcMats: THREE.Material[] = [];
  function ensureTrees() {
    if (parts) return parts;
    const src = buildTreeModel({ variant: opts.variant, small: true, mini: true, glowTex: opts.glowTex, starLight: false });
    const baked = bakeTree(src.group);
    // ต้นต้นแบบไม่ต้องอยู่ในฉาก ทิ้งรูปทรงได้ทันที (วัสดุกับพื้นผิวยังถูกต้นที่อบไว้ใช้อยู่)
    disposeGeometries(src.group);
    src.group.clear();
    srcMats = baked.sources;
    parts = baked.parts.map(({ geo, mat: m }) => {
      const im = new THREE.InstancedMesh(geo, m, MAX_SHOWN);
      im.count = 0;
      im.castShadow = false;
      im.receiveShadow = false;
      for (let i = 0; i < MAX_SHOWN; i++) im.setMatrixAt(i, placements[i].m);
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
      return im;
    });
    return parts;
  }

  // ป้ายหน้าต้น สร้างเมื่อถึงคิวใช้จริง (หนึ่งต้นหนึ่งพื้นผิว)
  const plaques: THREE.Mesh[] = [];
  function plaqueFor(i: number) {
    if (plaques[i]) return plaques[i];
    const [x, z] = SPOTS[i];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.81), new THREE.MeshBasicMaterial({ map: plaqueTexture(i + 1), transparent: true, depthWrite: false }));
    const toCenter = Math.atan2(-x, -z);
    m.position.set(x + Math.sin(toCenter) * 1.45, 1.28, z + Math.cos(toCenter) * 1.45);
    m.rotation.y = toCenter;
    m.renderOrder = 2;
    group.add(m);
    plaques[i] = m;
    return m;
  }

  function setRounds(n: number) {
    const want = Math.max(0, Math.min(shownCap, n));
    if (want > 0) for (const m of ensureTrees()) m.count = want;
    else if (parts) for (const m of parts) m.count = 0;
    balls.count = want * BALLS;
    for (let i = 0; i < want; i++) plaqueFor(i).visible = true;
    for (let i = want; i < plaques.length; i++) if (plaques[i]) plaques[i].visible = false;
  }

  // ต้นเหล่านี้เป็นฉากหลังนิ่ง ๆ ไม่มีอะไรต้องขยับต่อเฟรม
  function update() {}

  function dispose() {
    ballGeo.dispose();
    ballMat.dispose();
    for (const m of parts ?? []) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    parts = null;
    // พื้นผิวร่วมของต้นต้นแบบ ทิ้งทีหลังสุดเพราะวัสดุที่อบไว้ใช้อยู่จนถึงบรรทัดบน
    for (const m of srcMats) disposeMaterial(m);
    srcMats = [];
    for (const p of plaques) {
      if (!p) continue;
      p.geometry.dispose();
      const pm = p.material as THREE.MeshBasicMaterial;
      pm.map?.dispose();
      pm.dispose();
    }
    group.clear();
  }

  return { group, setRounds, update, dispose };
}
