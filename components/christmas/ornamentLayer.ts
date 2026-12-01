// ลูกบอลคำอวยพรบนต้น: รองรับได้ถึง 999 ลูกโดยวาดแบบ instancing แยกตามรูปทรง (คำสั่งวาดไม่กี่ครั้งต่อเฟรม)
// แต่ละลูกห้อยจากปลายกิ่งด้วยลวดเกี่ยว มีฝาโลหะด้านบน แกว่งเบา ๆ ตามลม และหล่นลงมาตอนแขวนใหม่
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ORNAMENT_FINISHES, ORNAMENT_SHAPES, type Ornament, type OrnamentShape } from "@/lib/christmas/types";
import { hexToNum, ornamentHex } from "@/lib/christmas/ornamentStyle";
import { ornamentPosition } from "./geometry";

const SHAPES: readonly OrnamentShape[] = ORNAMENT_SHAPES;
const NF = ORNAMENT_FINISHES.length;
// ระยะจากจุดกึ่งกลางชิ้นงานถึงขอบบน (ตำแหน่งฝา)
const TOP: Record<OrnamentShape, number> = {
  ball: 0.085,
  star: 0.1,
  bell: 0.075,
  gift: 0.07,
  heart: 0.08,
  snowflake: 0.1,
  cane: 0.1,
  drop: 0.075,
  tree: 0.105,
  crystal: 0.1,
  lantern: 0.095,
  comet: 0.09,
  wreath: 0.1,
};
// ย่อทุกชิ้นลงจากขนาดโมเดล ให้สมส่วนกับกิ่งสนจริงและแขวนได้แน่นถึง 999 ลูก
const SIZE = 1.0;

type Item = {
  o: Ornament;
  shape: number;
  slot: number; // ลำดับใน InstancedMesh ของรูปทรงนั้น
  giftSlot: number; // ลำดับของริบบิ้น (เฉพาะกล่องของขวัญ)
  anchor: THREE.Vector3; // จุดเกี่ยวบนกิ่ง
  len: number; // ความยาวลวดจากกิ่งถึงฝา
  yaw: number;
  color: number;
  born: number; // 0 = แขวนอยู่แล้ว
  sx: number;
  sz: number;
  vx: number;
  vz: number;
};

export type OrnamentLayer = {
  group: THREE.Group;
  set: (list: Ornament[], animateNew: boolean) => void;
  add: (o: Ornament, animate: boolean) => void; // แขวนเพิ่มทันที (ก่อนสถานะจากเซิร์ฟเวอร์มาถึง)
  update: (now: number, t: number, reduced: boolean, camDist?: number) => void;
  pick: (raycaster: THREE.Raycaster) => Ornament | null;
  worldPosition: (id: string) => THREE.Vector3 | null;
  get: (id: string) => Ornament | undefined;
  count: () => number;
  setDetail: (low: boolean) => void; // ใช้ตอนพัฒนาเพื่อเทียบรูปทรงสองระดับ
  dispose: () => void;
};

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? 0.1 : 0.045;
    const ang = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) s.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    else s.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  g.center();
  return g;
}

function bellGeometry() {
  const pts = [
    new THREE.Vector2(0.0, 0.075),
    new THREE.Vector2(0.03, 0.07),
    new THREE.Vector2(0.045, 0.04),
    new THREE.Vector2(0.052, -0.01),
    new THREE.Vector2(0.075, -0.055),
    new THREE.Vector2(0.08, -0.065),
    new THREE.Vector2(0.0, -0.065),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

// ---------- รูปทรงพิเศษ (แลกจากตลาดเท่านั้น) ----------
// โคมไทย: ทรงกระบอกคอดหัวท้ายแบบโคมกระดาษ
function lanternGeometry() {
  const pts = [
    new THREE.Vector2(0.0, 0.095),
    new THREE.Vector2(0.026, 0.088),
    new THREE.Vector2(0.03, 0.072),
    new THREE.Vector2(0.062, 0.05),
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.062, -0.05),
    new THREE.Vector2(0.03, -0.072),
    new THREE.Vector2(0.026, -0.09),
    new THREE.Vector2(0.0, -0.095),
  ];
  return new THREE.LatheGeometry(pts, 16);
}

// ดาวหาง: หัวกลมสว่างกับหางกรวยลู่ไปข้างหลัง
function cometGeometry() {
  const head = new THREE.SphereGeometry(0.052, 12, 9).translate(0, 0.038, 0);
  const tail = new THREE.ConeGeometry(0.046, 0.14, 12).rotateX(Math.PI).translate(0, -0.052, 0);
  const g = mergeGeometries([head.toNonIndexed(), tail.toNonIndexed()], false);
  head.dispose();
  tail.dispose();
  return g ?? new THREE.SphereGeometry(0.06, 10, 8);
}

// พวงมาลัย: วงกลมหนา ๆ กับโบว์เล็กด้านล่าง
function wreathGeometry() {
  const ring = new THREE.TorusGeometry(0.072, 0.026, 8, 20);
  const bow = new THREE.BoxGeometry(0.05, 0.028, 0.028).translate(0, -0.082, 0);
  const g = mergeGeometries([ring.toNonIndexed(), bow.toNonIndexed()], false);
  ring.dispose();
  bow.dispose();
  return g ?? new THREE.TorusGeometry(0.072, 0.026, 8, 20);
}

function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.085);
  s.bezierCurveTo(-0.02, -0.06, -0.095, -0.02, -0.09, 0.03);
  s.bezierCurveTo(-0.085, 0.075, -0.03, 0.09, 0, 0.055);
  s.bezierCurveTo(0.03, 0.09, 0.085, 0.075, 0.09, 0.03);
  s.bezierCurveTo(0.095, -0.02, 0.02, -0.06, 0, -0.085);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 14 });
  g.center();
  return g;
}

// เกล็ดหิมะ 6 แฉก แต่ละแฉกมีกิ่งเล็กสองข้าง
function snowflakeGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const arm = new THREE.BoxGeometry(0.1, 0.018, 0.018).translate(0.05, 0, 0);
    arm.rotateZ(a);
    parts.push(arm);
    for (const side of [-1, 1]) {
      const twig = new THREE.BoxGeometry(0.04, 0.013, 0.014).translate(0.02, 0, 0);
      twig.rotateZ(side * 0.75);
      twig.translate(0.058, 0, 0);
      twig.rotateZ(a);
      parts.push(twig);
    }
  }
  parts.push(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 6).rotateX(Math.PI / 2));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  parts.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}

// ไม้เท้าลูกกวาด: ตะขอด้านบน ก้านยาวลงล่าง
function caneGeometry() {
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(new THREE.Vector3(0.03, -0.1, 0), new THREE.Vector3(0.03, 0.05, 0)));
  const arc = new THREE.EllipseCurve(0, 0.05, 0.03, 0.03, 0, Math.PI, false, 0);
  const pts = arc.getPoints(12).map((p) => new THREE.Vector3(p.x, p.y, 0));
  path.add(new THREE.CatmullRomCurve3(pts));
  const g = new THREE.TubeGeometry(path, 40, 0.012, 8, false);
  g.center();
  return g;
}

function dropGeometry() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = 0.075 - t * 0.16;
    const r = Math.sin(Math.PI * Math.pow(t, 0.75)) * 0.055 * (1 - t * 0.35);
    pts.push(new THREE.Vector2(Math.max(r, 0.0005), y));
  }
  return new THREE.LatheGeometry(pts, 16);
}

function miniTreeGeometry() {
  const pts = [
    [0.0, 0.105],
    [0.035, 0.05],
    [0.022, 0.05],
    [0.06, -0.01],
    [0.04, -0.01],
    [0.08, -0.075],
    [0.016, -0.075],
    [0.016, -0.1],
    [0.0, -0.1],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 12);
}

function crystalGeometry() {
  const g = new THREE.OctahedronGeometry(0.07, 0);
  g.scale(0.85, 1.45, 0.85);
  return g;
}

// ลายกากเพชร: ผิวขรุขระละเอียดแบบสุ่ม แสงไฟสะท้อนเป็นจุดระยิบ
function glitterNormalMap() {
  const S = 64;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  const img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const nx = Math.random() * 2 - 1;
    const ny = Math.random() * 2 - 1;
    img.data[i * 4] = 128 + nx * 110;
    img.data[i * 4 + 1] = 128 + ny * 110;
    img.data[i * 4 + 2] = 200;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.magFilter = THREE.NearestFilter;
  return t;
}

const easeOutBounce = (t: number) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};

export function createOrnamentLayer(opts: { capacity: number; onLanded?: (pos: THREE.Vector3, color: number) => void }): OrnamentLayer {
  const cap = opts.capacity;
  const group = new THREE.Group();
  const GEO: Record<OrnamentShape, () => THREE.BufferGeometry> = {
    ball: () => new THREE.SphereGeometry(TOP.ball, 16, 12), // ลูกบอลเล็กบนจอ ลดจำนวนสามเหลี่ยมได้โดยยังกลมเนียน
    star: starGeometry,
    bell: bellGeometry,
    gift: () => new RoundedBoxGeometry(0.13, 0.13, 0.13, 1, 0.016),
    heart: heartGeometry,
    snowflake: snowflakeGeometry,
    cane: caneGeometry,
    drop: dropGeometry,
    tree: miniTreeGeometry,
    crystal: crystalGeometry,
    lantern: lanternGeometry,
    comet: cometGeometry,
    wreath: wreathGeometry,
  };
  const geos: THREE.BufferGeometry[] = SHAPES.map((sh) => GEO[sh]());
  // ชุดรูปทรงแบบหยาบ ใช้ตอนกล้องอยู่ไกลหรือลูกบอลเยอะ
  // ลูกบอลกลมเป็นรูปทรงที่คนใช้มากที่สุดและกินสามเหลี่ยมมากที่สุด จึงลดเฉพาะอันนี้
  // รูปทรงอื่นเป็นแผ่นรีดหรือชิ้นเล็ก ลดแล้วได้ไม่คุ้มกับความเสี่ยงที่รูปจะเพี้ยน
  const ballLow = new THREE.SphereGeometry(TOP.ball, 10, 7);
  const geosLow: THREE.BufferGeometry[] = SHAPES.map((sh, i) => (sh === "ball" ? ballLow : geos[i]));
  // ใช้รูปทรงหยาบตลอด: ลูกบอลกว้างไม่กี่สิบพิกเซลบนจอ ตาแยกไม่ออกอยู่แล้ว
  // แต่ลดสามเหลี่ยมลงราวครึ่งหนึ่งตอนต้นเต็ม จึงลื่นกว่าชัดเจน
  let lowDetail = false;
  let farMode = false; // ไกลจนฝากับลวดแขวนมองไม่เห็น
  // ผิว 3 แบบ สีมาจาก instanceColor: เงาเคลือบแก้ว / ด้านกำมะหยี่ / กากเพชร
  const glitterTex = glitterNormalMap();
  const finishMats: THREE.Material[] = [
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.45, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.15 }),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.05, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.32, normalMap: glitterTex, normalScale: new THREE.Vector2(1.4, 1.4) }),
  ];
  // หนึ่ง InstancedMesh ต่อ (รูปทรง × ผิว) ซ่อนอันที่ยังไม่มีลูก จึงไม่เสียคำสั่งวาด
  const bodies = SHAPES.flatMap((_, si) => ORNAMENT_FINISHES.map((__, fi) => {
    const m = new THREE.InstancedMesh(geos[si], finishMats[fi], cap);
    m.count = 0;
    m.visible = false;
    m.castShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.ids = [] as string[];
    group.add(m);
    return m;
  }));
  // ฝาโลหะทองพร้อมห่วง ลวดเกี่ยวบาง ๆ และริบบิ้นของกล่องของขวัญ
  const capGeo = new THREE.CylinderGeometry(0.019, 0.022, 0.028, 8);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 0.95, roughness: 0.25 });
  const caps = new THREE.InstancedMesh(capGeo, capMat, cap);
  const wireGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5);
  wireGeo.translate(0, -0.5, 0); // ยอดลวดอยู่ที่จุดเกี่ยว ยืดลงตามความยาว
  const wireMat = new THREE.MeshStandardMaterial({ color: 0xc9c3b4, metalness: 0.8, roughness: 0.35 });
  const wires = new THREE.InstancedMesh(wireGeo, wireMat, cap);
  const ribbonGeo = new THREE.BoxGeometry(0.134, 0.134, 0.03);
  const ribbonGeo2 = new THREE.BoxGeometry(0.03, 0.134, 0.134);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xfdf6e3, metalness: 0.3, roughness: 0.4 });
  const ribA = new THREE.InstancedMesh(ribbonGeo, ribMat, cap);
  const ribB = new THREE.InstancedMesh(ribbonGeo2, ribMat, cap);
  for (const m of [caps, wires, ribA, ribB]) {
    m.count = 0;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
  }

  // สลับระหว่างรูปทรงละเอียดกับหยาบ และซ่อนฝากับลวดตอนอยู่ไกล
  // ฝาและลวดเป็นชิ้นจิ๋ว พอกล้องถอยออกมาก็มองไม่เห็นอยู่แล้ว แต่รวมกัน 999 ลูกคือหลายหมื่นสามเหลี่ยม
  function setDetail(low: boolean) {
    if (low === lowDetail) return;
    lowDetail = low;
    const src = low ? geosLow : geos;
    SHAPES.forEach((_, si) => {
      for (let fi = 0; fi < NF; fi++) bodies[si * NF + fi].geometry = src[si];
    });
  }
  // ฝาทองกับลวดแขวนเป็นชิ้นจิ๋ว พอกล้องถอยออกก็มองไม่เห็น แต่รวม 999 ลูกคือหลายหมื่นสามเหลี่ยม
  function setFar(far: boolean) {
    if (far === farMode) return;
    farMode = far;
    caps.visible = !far;
    wires.visible = !far;
  }
  setDetail(true);

  const items = new Map<string, Item>();
  const order: Item[] = []; // ลำดับเดียวกับ caps/wires
  const perShape: Item[][] = bodies.map(() => []);
  const gifts: Item[] = [];

  const col = new THREE.Color();
  const pivot = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const tmpV = new THREE.Vector3();
  const tmpS = new THREE.Vector3();

  function rebuildIndices() {
    perShape.forEach((list, si) => {
      list.forEach((it, i) => {
        it.slot = i;
        bodies[si].setColorAt(i, col.setHex(it.color));
        (bodies[si].userData.ids as string[])[i] = it.o.id;
      });
      bodies[si].count = list.length;
      bodies[si].visible = list.length > 0;
      (bodies[si].userData.ids as string[]).length = list.length;
      if (bodies[si].instanceColor) bodies[si].instanceColor.needsUpdate = true;
    });
    gifts.forEach((it, i) => (it.giftSlot = i));
    caps.count = order.length;
    wires.count = order.length;
    ribA.count = gifts.length;
    ribB.count = gifts.length;
  }

  function add(o: Ornament, animate: boolean) {
    const shapeIdx = Math.max(0, SHAPES.indexOf(o.shape));
    const finishIdx = Math.max(0, ORNAMENT_FINISHES.indexOf(o.finish ?? "gloss"));
    const shape = shapeIdx * NF + finishIdx; // ดัชนีของ InstancedMesh
    const center = ornamentPosition(o.height, o.angle);
    const seed = Math.abs(Math.sin(o.height * 91.7 + o.angle * 37.3));
    const len = 0.06 + seed * 0.05;
    const top = TOP[SHAPES[shapeIdx]] * SIZE;
    const it: Item = {
      o,
      shape,
      slot: 0,
      giftSlot: -1,
      anchor: new THREE.Vector3(center.x, center.y + len + top + 0.014, center.z),
      len,
      yaw: -o.angle + Math.PI / 2,
      color: hexToNum(ornamentHex(o)),
      born: animate ? performance.now() : 0,
      sx: 0,
      sz: 0,
      vx: 0,
      vz: 0,
    };
    items.set(o.id, it);
    order.push(it);
    perShape[shape].push(it);
    if (SHAPES[shapeIdx] === "gift") gifts.push(it);
  }

  function removeFrom<T>(list: T[], v: T) {
    const i = list.indexOf(v);
    if (i >= 0) list.splice(i, 1);
  }

  function set(list: Ornament[], animateNew: boolean) {
    const ids = new Set(list.map((o) => o.id));
    let changed = false;
    for (const [id, it] of items) {
      if (ids.has(id)) continue;
      items.delete(id);
      removeFrom(order, it);
      removeFrom(perShape[it.shape], it);
      removeFrom(gifts, it);
      changed = true;
    }
    for (const o of list) {
      if (items.has(o.id) || order.length >= cap) continue;
      add(o, animateNew);
      changed = true;
    }
    if (changed) {
      rebuildIndices();
      writeAll(performance.now(), 0, true);
    }
  }

  // เขียนเมทริกซ์ของลูกหนึ่งลูกจากสถานะการแกว่งและการหล่น
  function writeItem(it: Item, i: number, now: number) {
    let drop = 1;
    let scale = 1;
    if (it.born) {
      const k = Math.min((now - it.born) / 1100, 1);
      drop = easeOutBounce(k);
      scale = 0.35 + 0.65 * Math.min(k * 2, 1);
      if (k >= 1) {
        it.born = 0;
        // แรงกระแทกตอนถึงจุดแขวน ทำให้แกว่งออกแล้วค่อย ๆ หยุด
        it.vx = 0.9 * (Math.random() > 0.5 ? 1 : -1);
        it.vz = (Math.random() - 0.5) * 0.9;
        const p = worldOf(it);
        if (p) opts.onLanded?.(p, it.color);
      }
    }
    const L = it.len * drop;
    e.set(it.sx, 0, it.sz);
    q.setFromEuler(e);
    pivot.compose(it.anchor, q, one);
    // ลวด: ยอดอยู่ที่จุดเกี่ยว ยืดยาว L
    local.makeScale(1, Math.max(L, 0.001), 1);
    wires.setMatrixAt(i, out.multiplyMatrices(pivot, local));
    // ฝา: อยู่ปลายลวด
    local.makeTranslation(0, -L - 0.008, 0);
    caps.setMatrixAt(i, out.multiplyMatrices(pivot, local));
    // ตัวชิ้นงาน: ใต้ฝา หมุนหน้าออกจากต้น
    const top = TOP[SHAPES[Math.floor(it.shape / NF)]] * SIZE;
    e.set(0, it.yaw, 0);
    q.setFromEuler(e);
    const k = scale * SIZE;
    local.compose(tmpV.set(0, -L - 0.014 - top, 0), q, tmpS.set(k, k, k));
    out.multiplyMatrices(pivot, local);
    bodies[it.shape].setMatrixAt(it.slot, out);
    if (it.giftSlot >= 0) {
      ribA.setMatrixAt(it.giftSlot, out);
      ribB.setMatrixAt(it.giftSlot, out);
    }
  }

  function writeAll(now: number, t: number, force: boolean) {
    void t;
    void force;
    order.forEach((it, i) => writeItem(it, i, now));
    for (const m of [...bodies, caps, wires, ribA, ribB]) m.instanceMatrix.needsUpdate = true;
  }

  function update(now: number, t: number, reduced: boolean, camDist = 0) {
    // เผื่อช่วงกันสลับไปมา: ซ่อนฝากับลวดที่ระยะ 18 กลับมาแสดงที่ 15
    if (camDist > 0) setFar(farMode ? camDist > 15 : camDist > 18);
    if (!order.length) return;
    let animating = false;
    for (const it of order) {
      if (it.born) {
        animating = true;
        continue;
      }
      if (reduced) continue;
      // สปริง-แดมเปอร์: ดึงกลับสู่แนวดิ่ง มีแรงลมเบา ๆ แต่ละลูกต่างจังหวะกัน
      const wind = Math.sin(t * 0.9 + it.anchor.x * 1.7) * 0.6 + Math.sin(t * 2.3 + it.anchor.z) * 0.25;
      const dt = 1 / 60;
      it.vx += (-18 * it.sx - 1.7 * it.vx + wind * 1.4) * dt;
      it.vz += (-18 * it.sz - 1.7 * it.vz + wind * 0.6) * dt;
      it.sx = Math.max(-0.6, Math.min(0.6, it.sx + it.vx * dt));
      it.sz = Math.max(-0.6, Math.min(0.6, it.sz + it.vz * dt));
    }
    if (reduced && !animating) return;
    writeAll(now, t, false);
  }

  function worldOf(it: Item): THREE.Vector3 | null {
    const m = new THREE.Matrix4();
    bodies[it.shape].getMatrixAt(it.slot, m);
    return new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(group.matrixWorld);
  }

  function pick(raycaster: THREE.Raycaster): Ornament | null {
    const hit = raycaster.intersectObjects(bodies.filter((b) => b.visible), false)[0];
    if (!hit || hit.instanceId === undefined) return null;
    const id = ((hit.object as THREE.InstancedMesh).userData.ids as string[])[hit.instanceId];
    return id ? (items.get(id)?.o ?? null) : null;
  }

  function worldPosition(id: string) {
    const it = items.get(id);
    return it ? worldOf(it) : null;
  }

  function dispose() {
    ballLow.dispose();
    geos.forEach((g) => g.dispose());
    [capGeo, wireGeo, ribbonGeo, ribbonGeo2].forEach((g) => g.dispose());
    [...finishMats, capMat, wireMat, ribMat].forEach((m) => m.dispose());
    glitterTex.dispose();
    for (const m of [...bodies, caps, wires, ribA, ribB]) m.dispose();
  }

  function addOne(o: Ornament, animate: boolean) {
    if (items.has(o.id) || order.length >= cap) return;
    add(o, animate);
    rebuildIndices();
    writeAll(performance.now(), 0, true);
  }

  return { group, set, add: addOne, update, pick, worldPosition, get: (id) => items.get(id)?.o, count: () => order.length, setDetail, dispose };
}
