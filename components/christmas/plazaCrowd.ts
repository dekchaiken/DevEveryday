// ผู้คนเดินเล่นในลานคริสต์มาส: หุ่นเงาโทนเข้มมีผ้าพันคอและหมวกสีสด เดินตามทางเดินจริงของลาน
// แวะยืนดูต้นไม้ อ่านการ์ดในโซนคำอวยพร นั่งม้านั่ง ถ่ายรูปกับตุ๊กตาหิมะ ดูเครื่องเล่น รอรถไฟ
// และเมื่อเดินสวนกันจะหยุดทักทายคุยกัน มีฟองคำพูด (บางครั้งเป็นคำอวยพรจริงของคนในห้อง)
//
// ประสิทธิภาพ: ทุกส่วนของร่างกายเป็น InstancedMesh (คนทั้งลานวาดรวมไม่กี่ครั้งต่อเฟรม)
// ทางเดินเป็นกราฟจุดเล็ก ๆ (คิดเส้นทางครั้งเดียวตอนเลือกจุดหมาย) จำนวนคนมีเพดานตามเครื่อง
import * as THREE from "three";
import { AVENUE_ANGLES, AVENUE_TO, DECOR_SPOTS, PLAZA_FEATURES, ZONE, ZONE_GATE, ZONE_GATE_ANGLE, ZONE_STOPS, ZONE_WALKWAYS } from "@/lib/christmas/layout";

export type CrowdObstacle = { x: number; z: number; r: number };
export type PlazaCrowd = {
  group: THREE.Group;
  setOnline: (online: number) => void;
  setObstacles: (snowmen: { x: number; z: number }[], houses: { x: number; z: number }[]) => void;
  setWishes: (wishes: string[]) => void;
  update: (dt: number, t: number, reduced: boolean) => void;
  count: () => number;
  list: () => { x: number; z: number; act: string; poi: string | null }[]; // ใช้ตรวจงานตอนพัฒนา
  dispose: () => void;
};

// ---------- ประโยคที่ใช้คุยกัน ----------
const GREET = ["สุขสันต์วันคริสต์มาส!", "สวัสดีปีใหม่นะ", "ไม่เจอกันนานเลย!", "หวัดดี สบายดีไหม", "Merry Christmas!", "มาเที่ยวลานด้วยเหรอ"];
const REPLY = ["สบายดี ขอบคุณนะ", "ขอให้ปีนี้มีแต่เรื่องดี ๆ", "แขวนลูกบอลหรือยัง?", "ไปดูการ์ดที่โซนกัน", "ต้นปีนี้สวยมากเลย", "หนาวแต่ใจฟูมาก"];
const CLOSE = ["ขอให้มีความสุขมาก ๆ นะ", "ปีใหม่เจอกันอีกนะ", "รักษาสุขภาพด้วยนะ", "ขอให้สมหวังทุกอย่าง", "ไปถ่ายรูปกับต้นกัน"];
const MUSE: Record<string, string[]> = {
  tree: ["ต้นใหญ่มากเลย", "ไฟสวยจัง", "อยากแขวนอีกลูก"],
  card: ["การ์ดน่ารักมาก", "อ่านแล้วอบอุ่นจัง"],
  bench: ["นั่งพักแป๊บนึง", "บรรยากาศดีจัง"],
  photo: ["ยิ้มหน่อย!", "แชะ!"],
  feature: ["ไปเล่นกันมั้ย", "สนุกจัง"],
  rail: ["รถไฟจะมาแล้ว", "นั่งรถไฟรอบลานกัน"],
};
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

// ---------- สีของผู้คน: เสื้อโค้ทโทนเข้มแบบเงา ผ้าพันคอและหมวกสีสด ----------
const COATS = [0x2a313c, 0x3a2e38, 0x2c3a31, 0x45392d, 0x232d3c, 0x3d2a2e, 0x2f2f36, 0x34404a];
const ACCENTS = [0xc8323f, 0xe0b04f, 0xf1e8d6, 0x2f8a5a, 0x8c1d3f, 0x3f74b8, 0xe98fb0, 0xf97316];
const SKIN = [0x4a3a33, 0x3f322c, 0x56443a, 0x372c27];
const LEGS = 0x1c2027;

// ---------- โครงร่างกาย (หน่วยเมตร สูงราว 1.7) ----------
const HIP_Y = 0.86;
const THIGH = 0.43;
const SHIN = 0.43;
const SHOULDER_Y = 1.36;
const SHOULDER_X = 0.235;
const SEAT_Y = 0.47;

type Activity = "walk" | "idle" | "look" | "card" | "sit" | "photo" | "chat" | "wave" | "leave";
type Poi = { kind: "tree" | "card" | "bench" | "photo" | "feature" | "rail" | "wander" | "house"; x: number; z: number; face: number; node: number; seat?: Seat; dur: [number, number] };
type Seat = { x: number; z: number; face: number; taken: boolean };
type Npc = {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  lane: number;
  scale: number;
  coat: number;
  accent: number;
  skin: number;
  hat: 0 | 1 | 2;
  act: Activity;
  t: number;
  dur: number;
  path: { x: number; z: number }[];
  poi: Poi | null;
  phase: number;
  fade: number;
  leaving: boolean;
  partner: Npc | null;
  chatCool: number;
  lastX: number;
  lastZ: number;
  stuckT: number;
  sitK: number; // 0 = ยืน 1 = นั่ง (ค่อย ๆ เปลี่ยน)
  faceTo: number | null; // มุมที่กำลังค่อย ๆ หันไป (ตอนเริ่มคุย)
  stuckN: number;
};
type Bubble = { npc: Npc; text: string; t: number; dur: number; el: HTMLDivElement };

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- กราฟทางเดิน ----------
type NavNode = { x: number; z: number; links: number[] };
function buildNav() {
  const nodes: NavNode[] = [];
  const add = (x: number, z: number) => (nodes.push({ x, z, links: [] }), nodes.length - 1);
  const link = (a: number, b: number) => {
    if (a === b || nodes[a].links.includes(b)) return;
    nodes[a].links.push(b);
    nodes[b].links.push(a);
  };
  const nearestOf = (list: number[], x: number, z: number) => list.reduce((best, i) => (Math.hypot(nodes[i].x - x, nodes[i].z - z) < Math.hypot(nodes[best].x - x, nodes[best].z - z) ? i : best), list[0]);
  // วงทางเดินรอบต้น (ระหว่างรั้วไม้เท้ากับเสาไฟ)
  const RING_IN = 5.4;
  const inner: number[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    inner.push(add(Math.cos(a) * RING_IN, Math.sin(a) * RING_IN));
  }
  inner.forEach((n, i) => link(n, inner[(i + 1) % inner.length]));
  // วงนอกริมทางรถไฟ
  const RING_OUT = 53;
  const outer: number[] = [];
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    outer.push(add(Math.cos(a) * RING_OUT, Math.sin(a) * RING_OUT));
  }
  outer.forEach((n, i) => link(n, outer[(i + 1) % outer.length]));
  // ถนนไฟสี่สาย: จากวงในออกไปถึงวงนอก
  const spoke = (a: number, from: number, to: number, step: number) => {
    const ids: number[] = [];
    for (let r = from; r <= to + 0.01; r += step) ids.push(add(Math.cos(a) * r, Math.sin(a) * r));
    ids.forEach((id, i) => i && link(ids[i - 1], id));
    return ids;
  };
  const avenueEnds: number[] = [];
  for (const a of AVENUE_ANGLES) {
    const ids = spoke(a, 8.4, AVENUE_TO - 1, 3.2);
    link(nearestOf(inner, nodes[ids[0]].x, nodes[ids[0]].z), ids[0]);
    link(ids[ids.length - 1], nearestOf(outer, nodes[ids[ids.length - 1]].x, nodes[ids[ids.length - 1]].z));
    avenueEnds.push(ids[ids.length - 1]);
  }
  // ทางเดินไปประตูโซนคำอวยพร แล้วเข้าทางเดินวงแหวนในหมู่บ้าน
  const gateA = Math.atan2(ZONE_GATE.z, ZONE_GATE.x);
  const gateDist = Math.hypot(ZONE_GATE.x, ZONE_GATE.z);
  const toGate = spoke(gateA, 8.4, gateDist - 0.5, 3);
  link(nearestOf(inner, nodes[toGate[0]].x, nodes[toGate[0]].z), toGate[0]);
  const walkRings: number[][] = ZONE_WALKWAYS.map((w, wi) => {
    const n = wi === 0 ? 14 : 22;
    const ids: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = ZONE_GATE_ANGLE + (i / n) * Math.PI * 2;
      ids.push(add(ZONE.x + Math.cos(a) * w.r, ZONE.z + Math.sin(a) * w.r));
    }
    ids.forEach((id, i) => link(id, ids[(i + 1) % ids.length]));
    return ids;
  });
  // ประตู → วงนอก (โหนดแรกอยู่แนวประตูพอดี) → วงใน ผ่านช่องที่เว้นไว้ในกำแพง
  link(toGate[toGate.length - 1], walkRings[1][0]);
  link(walkRings[1][0], walkRings[0][0]);
  return { nodes, inner, outer, walkRings, avenueEnds, nearest: (x: number, z: number) => nodes.reduce((b, n, i) => (Math.hypot(n.x - x, n.z - z) < Math.hypot(nodes[b].x - x, nodes[b].z - z) ? i : b), 0) };
}

function bfs(nodes: NavNode[], from: number, to: number): number[] {
  if (from === to) return [to];
  const prev = new Int32Array(nodes.length).fill(-1);
  prev[from] = from;
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (cur === to) break;
    for (const nb of nodes[cur].links) {
      if (prev[nb] !== -1) continue;
      prev[nb] = cur;
      q.push(nb);
    }
  }
  if (prev[to] === -1) return [to];
  const out = [to];
  for (let c = to; c !== from; c = prev[c]) out.push(prev[c]);
  return out.reverse();
}

// ---------- รูปทรงชิ้นส่วนร่างกาย ----------
function coatGeometry(seg: number) {
  const prof = [
    [0.0, 0.74],
    [0.26, 0.76],
    [0.24, 0.95],
    [0.205, 1.18],
    [0.215, 1.34],
    [0.17, 1.42],
    [0.07, 1.47],
    [0.0, 1.47],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(prof, seg);
  g.scale(1, 1, 0.78); // ลำตัวแบนหน้าหลังเล็กน้อย
  return g;
}
const limb = (r0: number, r1: number, len: number, seg: number) => new THREE.CylinderGeometry(r0, r1, len, seg).translate(0, -len / 2, 0);

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, "rgba(0,0,0,0.42)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function buildPlazaCrowd(opts: { small: boolean; camera: THREE.Camera; overlay: HTMLElement }): PlazaCrowd {
  const { small, camera } = opts;
  const MAX = small ? 20 : 40;
  const MIN = small ? 6 : 8;
  const MAX_CHATS = small ? 2 : 4;
  const MAX_BUBBLES = small ? 3 : 6;
  const seg = small ? 8 : 12;
  const group = new THREE.Group();
  group.name = "plaza-crowd";

  // ---------- วัสดุและ InstancedMesh ของแต่ละส่วน ----------
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0 });
  const geos: THREE.BufferGeometry[] = [];
  const keepG = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const meshes: THREE.InstancedMesh[] = [];
  const inst = (geo: THREE.BufferGeometry, m: THREE.Material, n: number) => {
    const im = new THREE.InstancedMesh(keepG(geo), m, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.count = 0;
    group.add(im);
    meshes.push(im);
    return im;
  };
  const coatM = inst(coatGeometry(seg), mat, MAX);
  const headM = inst(new THREE.SphereGeometry(0.118, seg, Math.max(6, seg - 4)), mat, MAX);
  const thighM = inst(limb(0.078, 0.07, THIGH, 6), mat, MAX * 2);
  const shinM = inst(limb(0.068, 0.06, SHIN, 6), mat, MAX * 2);
  const footM = inst(new THREE.BoxGeometry(0.1, 0.07, 0.2).translate(0, -0.035, 0.04), mat, MAX * 2);
  const armM = inst(limb(0.058, 0.05, 0.58, 6), mat, MAX * 2);
  const scarfM = inst(new THREE.TorusGeometry(0.1, 0.045, 6, seg).rotateX(Math.PI / 2), accentMat, MAX);
  const tailM = inst(new THREE.BoxGeometry(0.09, 0.26, 0.03).translate(0, -0.13, 0), accentMat, MAX);
  const beanieM = inst(
    new THREE.SphereGeometry(0.128, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    accentMat,
    MAX,
  );
  const santaM = inst(new THREE.ConeGeometry(0.125, 0.3, seg).translate(0, 0.15, 0).rotateX(-0.35), accentMat, MAX);
  const pomM = inst(new THREE.SphereGeometry(0.045, 6, 4), mat, MAX);
  const shadowTex = shadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  const shadowM = inst(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), shadowMat, MAX);
  shadowM.renderOrder = -1;

  // ---------- ทางเดินและจุดกิจกรรม ----------
  const nav = buildNav();
  const seats: Seat[] = [];
  const statics: CrowdObstacle[] = [];
  for (const d of DECOR_SPOTS) {
    if (d.kind === "bench") {
      // ม้านั่งหันหน้าตามมุมที่หมุนไว้ในฉาก: แกน -z ของม้านั่งคือด้านหน้า
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - d.a);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      for (const sx of [-0.42, 0.42]) {
        const p = new THREE.Vector3(sx, 0, 0.02).applyQuaternion(q);
        seats.push({ x: d.x + p.x, z: d.z + p.z, face: Math.atan2(fwd.x, fwd.z), taken: false });
      }
      statics.push({ x: d.x, z: d.z, r: 0.85 });
    } else statics.push({ x: d.x, z: d.z, r: d.kind === "lamp" ? 0.35 : d.r });
  }
  for (const f of PLAZA_FEATURES) statics.push({ x: f.x, z: f.z, r: f.r });
  statics.push({ x: 0, z: 0, r: 3.9 });
  let snowmen: CrowdObstacle[] = [];
  let houses: CrowdObstacle[] = [];
  let wishes: string[] = [];

  const treePois: Poi[] = [];
  const cardPois: Poi[] = [];
  const featurePois: Poi[] = [];
  const railPois: Poi[] = [];
  const poi = (kind: Poi["kind"], x: number, z: number, face: number, dur: [number, number], seat?: Seat): Poi => ({ kind, x, z, face, node: nav.nearest(x, z), dur, seat });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1;
    treePois.push(poi("tree", Math.cos(a) * 4.6, Math.sin(a) * 4.6, Math.atan2(-Math.cos(a), -Math.sin(a)), [8, 16]));
  }
  for (const s of ZONE_STOPS) {
    // ยืนบนทางเดินหน้ากำแพง หันหน้าหาการ์ด
    const x = s.center.x + s.normal.x * 1.35;
    const z = s.center.z + s.normal.z * 1.35;
    cardPois.push(poi("card", x, z, Math.atan2(-s.normal.x, -s.normal.z), [9, 18]));
  }
  for (const f of PLAZA_FEATURES) {
    const d = Math.hypot(f.x, f.z);
    for (const off of [-0.35, 0, 0.35]) {
      const a = Math.atan2(f.z, f.x) + off * (8 / d);
      const r = d - f.r - 1.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      featurePois.push(poi("feature", x, z, Math.atan2(f.x - x, f.z - z), [8, 15]));
    }
  }
  for (const a of AVENUE_ANGLES) {
    for (const off of [-1.6, 1.6]) {
      const x = Math.cos(a) * 55 + Math.cos(a + Math.PI / 2) * off;
      const z = Math.sin(a) * 55 + Math.sin(a + Math.PI / 2) * off;
      railPois.push(poi("rail", x, z, Math.atan2(Math.cos(a), Math.sin(a)), [9, 16]));
    }
  }
  const seatPois = seats.map((s) => poi("bench", s.x, s.z, s.face, [14, 30], s));

  function choosePoi(n: Npc): Poi {
    const r = Math.random();
    if (r < 0.14) {
      const free = seatPois.filter((p) => !p.seat!.taken);
      if (free.length) return pick(free);
    }
    if (r < 0.26 && snowmen.length) {
      const s = pick(snowmen);
      const a = Math.atan2(-s.z, -s.x) + (Math.random() - 0.5) * 0.8; // ยืนด้านที่หันมาทางต้นไม้
      const x = s.x + Math.cos(a) * 1.7;
      const z = s.z + Math.sin(a) * 1.7;
      if (clearSpot(x, z)) return poi("photo", x, z, Math.atan2(s.x - x, s.z - z), [5, 9]);
    }
    if (r < 0.32 && houses.length) {
      const h = pick(houses);
      // ลองหลายมุมรอบบ้าน เลือกจุดแรกที่ยืนได้จริง (บ้านใกล้ต้น ฝั่งที่หันเข้าต้นอาจไม่มีที่)
      const base = Math.atan2(-h.z, -h.x);
      for (const off of [0, 0.7, -0.7, 1.4, -1.4, Math.PI]) {
        const a = base + off;
        const x = h.x + Math.cos(a) * 3.1;
        const z = h.z + Math.sin(a) * 3.1;
        if (clearSpot(x, z)) return poi("house", x, z, Math.atan2(h.x - x, h.z - z), [7, 13]);
      }
    }
    if (r < 0.9) {
      // เลือกหมวดก่อน (จุดชมการ์ดมีจำนวนจุดมาก ถ้าสุ่มรวมคนจะไปกองที่โซน)
      // แล้วในหมวดเลือกจุดที่ใกล้กว่าบ่อยกว่า คนจึงเดินกระจายพอดี ไม่ข้ามลานตลอดเวลา
      const c = Math.random();
      const pool = c < 0.34 ? treePois : c < 0.62 ? cardPois : c < 0.88 ? featurePois : railPois;
      const cands = pool.filter((p) => p !== n.poi);
      let best = pick(cands);
      for (let k = 0; k < 5; k++) {
        const c = pick(cands);
        if (Math.hypot(c.x - n.x, c.z - n.z) < Math.hypot(best.x - n.x, best.z - n.z)) best = c;
      }
      return best;
    }
    const node = nav.nodes[Math.floor(Math.random() * nav.nodes.length)];
    return poi("wander", node.x, node.z, Math.random() * Math.PI * 2, [2, 5]);
  }

  // ระยะจากจุดกลางต้นถึงเส้นตรง a→b (ใช้ตรวจว่าเดินตรงไปแล้วจะทะลุต้นไม้ไหม)
  function crossesTree(ax: number, az: number, bx: number, bz: number) {
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / l2));
    return Math.hypot(ax + dx * t, az + dz * t) < 4.3;
  }
  function startNode(n: Npc) {
    const near = nav.nearest(n.x, n.z);
    const nd = nav.nodes[near];
    if (!crossesTree(n.x, n.z, nd.x, nd.z)) return near;
    // อยู่ชิดต้น: เริ่มจากโหนดบนวงทางเดินฝั่งเดียวกับตัวเอง
    const a = Math.atan2(n.z, n.x);
    return nav.inner.reduce((b, id) => {
      const da = Math.abs(wrapAngle(Math.atan2(nav.nodes[id].z, nav.nodes[id].x) - a));
      const db = Math.abs(wrapAngle(Math.atan2(nav.nodes[b].z, nav.nodes[b].x) - a));
      return da < db ? id : b;
    }, nav.inner[0]);
  }
  function planTo(n: Npc, p: Poi) {
    n.stuckN = 0;
    const ids = bfs(nav.nodes, startNode(n), p.node);
    // เดินชิดซ้ายขวาของทางต่างกันเล็กน้อย ไม่เดินทับเส้นเดียวกันหมด
    n.path = ids.map((id, i) => {
      const a = nav.nodes[id];
      const b = nav.nodes[ids[Math.min(i + 1, ids.length - 1)]];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      return { x: a.x + (-dz / l) * n.lane, z: a.z + (dx / l) * n.lane };
    });
    n.path.push({ x: p.x, z: p.z });
    n.poi = p;
    n.act = "walk";
    n.t = 0;
  }

  // ---------- ผู้คน ----------
  const npcs: Npc[] = [];
  let nextId = 1;
  let online = 0;
  function spawn(initial: boolean) {
    const child = Math.random() < 0.14;
    const n: Npc = {
      id: nextId++,
      x: 0,
      z: 0,
      yaw: Math.random() * Math.PI * 2,
      speed: (child ? 1.4 : 1.2) + Math.random() * 0.35,
      lane: (Math.random() - 0.5) * 1.3,
      scale: child ? 0.66 + Math.random() * 0.06 : 0.94 + Math.random() * 0.12,
      coat: pick(COATS),
      accent: pick(ACCENTS),
      skin: pick(SKIN),
      hat: Math.random() < 0.38 ? 1 : Math.random() < 0.35 ? 2 : 0,
      act: "idle",
      t: 0,
      dur: 0,
      path: [],
      poi: null,
      phase: Math.random() * 6,
      fade: initial ? 1 : 0,
      leaving: false,
      partner: null,
      chatCool: 4 + Math.random() * 6,
      lastX: 0,
      lastZ: 0,
      stuckT: 0,
      sitK: 0,
      faceTo: null,
      stuckN: 0,
    };
    const p = choosePoi(n);
    if (initial) {
      // เริ่มที่จุดกิจกรรมเลย บางคนกำลังเดินอยู่กลางทาง
      if (Math.random() < 0.55) {
        n.x = p.x;
        n.z = p.z;
        n.poi = p;
        arrive(n, p);
        n.t = Math.random() * n.dur;
      } else {
        const node = nav.nodes[Math.floor(Math.random() * nav.nodes.length)];
        n.x = node.x;
        n.z = node.z;
        planTo(n, p);
      }
    } else {
      // คนใหม่เดินเข้ามาจากขอบลาน
      const end = nav.nodes[pick(nav.avenueEnds)];
      n.x = end.x;
      n.z = end.z;
      planTo(n, p);
    }
    n.lastX = n.x;
    n.lastZ = n.z;
    npcs.push(n);
  }
  function arrive(n: Npc, p: Poi) {
    n.yaw = p.face;
    n.t = 0;
    n.dur = p.dur[0] + Math.random() * (p.dur[1] - p.dur[0]);
    if (p.seat) {
      if (p.seat.taken) {
        n.act = "idle";
        return;
      }
      p.seat.taken = true;
      n.act = "sit";
    } else n.act = p.kind === "card" ? "card" : p.kind === "photo" ? "photo" : p.kind === "wander" ? "idle" : "look";
    if (Math.random() < 0.18) say(n, museFor(p.kind), 2.6);
  }
  function museFor(kind: Poi["kind"]) {
    if (kind === "card" && wishes.length && Math.random() < 0.6) return `“${pick(wishes)}”`;
    const key = kind === "house" ? "feature" : kind === "wander" ? "tree" : kind;
    return pick(MUSE[key] ?? MUSE.tree);
  }
  function release(n: Npc) {
    if (n.poi?.seat && n.act === "sit") n.poi.seat.taken = false;
  }
  function wanted() {
    return Math.max(MIN, Math.min(MAX, Math.round(4 + online * 0.32)));
  }
  function sync() {
    const want = wanted();
    const alive = npcs.filter((n) => !n.leaving);
    if (alive.length < want) for (let i = alive.length; i < want; i++) spawn(npcs.length < MIN);
    else if (alive.length > want) {
      alive.slice(want).forEach((n) => {
        n.leaving = true;
        if (n.partner) endChat(n);
      });
    }
  }

  // ---------- ฟองคำพูด (DOM บนจอ) ----------
  const layer = document.createElement("div");
  layer.className = "xnpc-layer";
  layer.setAttribute("aria-hidden", "true");
  opts.overlay.appendChild(layer);
  const bubbles: Bubble[] = [];
  function say(n: Npc, text: string, dur: number) {
    const old = bubbles.findIndex((b) => b.npc === n);
    if (old >= 0) removeBubble(old);
    if (bubbles.length >= MAX_BUBBLES) return;
    const el = document.createElement("div");
    el.className = "xnpc-bubble";
    el.textContent = text.length > 46 ? `${text.slice(0, 44)}…”` : text;
    layer.appendChild(el);
    bubbles.push({ npc: n, text, t: 0, dur, el });
  }
  function removeBubble(i: number) {
    bubbles[i].el.remove();
    bubbles.splice(i, 1);
  }

  // ---------- คุยกัน ----------
  let chats = 0;
  function startChat(a: Npc, b: Npc) {
    release(a);
    release(b);
    a.partner = b;
    b.partner = a;
    for (const n of [a, b]) {
      n.act = "chat";
      n.t = 0;
      n.dur = 7.5 + Math.random() * 2;
      n.path = [];
    }
    chats++;
    // หยุดตรงนั้นแล้วค่อย ๆ หันหน้าเข้าหากัน (ไม่กระโดดย้ายตำแหน่ง)
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    a.faceTo = Math.atan2(dx, dz);
    b.faceTo = Math.atan2(-dx, -dz);
    a.phase = 0;
    say(a, pick(GREET), 2.4);
    window.setTimeout(() => b.partner === a && say(b, pick(REPLY), 2.6), 2300);
    window.setTimeout(() => {
      if (a.partner !== b) return;
      const closing = wishes.length && Math.random() < 0.35 ? `ขอให้ ${pick(wishes).replace(/^ขอให้\s*/, "")}` : pick(CLOSE);
      say(a, closing, 2.6);
    }, 4800);
  }
  function endChat(n: Npc) {
    const p = n.partner;
    if (!p) return;
    n.partner = null;
    p.partner = null;
    chats = Math.max(0, chats - 1);
    for (const m of [n, p]) {
      m.chatCool = 14 + Math.random() * 12;
      if (!m.leaving) planTo(m, choosePoi(m));
    }
  }

  // ---------- เมทริกซ์ ----------
  const root = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, "YXZ");
  const v = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const col = new THREE.Color();
  function part(m: THREE.InstancedMesh, i: number, px: number, py: number, pz: number, rx: number, ry: number, rz: number, s = 1) {
    e.set(rx, ry, rz, "YXZ");
    q.setFromEuler(e);
    local.compose(v.set(px, py, pz), q, one.set(s, s, s));
    out.multiplyMatrices(root, local);
    m.setMatrixAt(i, out);
    one.set(1, 1, 1);
  }

  // ท่าทางของคนหนึ่งคน (ทุกค่าอยู่ในพิกัดของตัวคนนั้น หน้าตรง +z)
  function pose(n: Npc, i: number, t: number) {
    const k = n.scale * Math.min(1, n.fade);
    const walking = n.act === "walk" || n.act === "leave";
    const sit = n.sitK;
    const bob = walking ? Math.abs(Math.sin(n.phase)) * 0.035 : Math.sin(t * 1.3 + n.id) * 0.006;
    const lowered = -(HIP_Y - SEAT_Y) * sit;
    root.compose(v.set(n.x, (bob + lowered) * n.scale, n.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), n.yaw), one.set(k, k, k));
    one.set(1, 1, 1);
    const lean = walking ? 0.06 : 0;
    // ลำตัวและศีรษะ
    part(coatM, i, 0, 0, 0, lean, 0, 0);
    let headX = 0;
    let headY = 0;
    if (n.act === "card") headX = -0.12;
    if (n.act === "look") headX = -0.18 + Math.sin(t * 0.4 + n.id) * 0.06;
    if (n.act === "chat") headX = Math.sin(t * 5 + n.id) * 0.06;
    if (n.act === "idle") headY = Math.sin(t * 0.5 + n.id) * 0.4;
    if (n.act === "sit") headY = Math.sin(t * 0.3 + n.id) * 0.3;
    part(headM, i, 0, 1.585, lean * 0.4, headX, headY, 0);
    part(scarfM, i, 0, 1.43, 0.0, 0.08, 0, 0);
    part(tailM, i, 0.07, 1.42, 0.1, -0.15 - (walking ? Math.abs(Math.sin(n.phase)) * 0.25 : 0), 0, 0.08);
    // หมวก: ไหมพรม / หมวกซานต้า / ไม่ใส่
    const hatY = 1.62;
    if (n.hat === 1) {
      part(beanieM, i, 0, hatY, 0, headX * 0.8, headY, 0);
      part(pomM, i, 0, hatY + 0.135, 0, 0, 0, 0);
      santaM.setMatrixAt(i, zero);
    } else if (n.hat === 2) {
      part(santaM, i, 0, hatY + 0.01, 0, headX * 0.8, headY, 0);
      part(pomM, i, 0, hatY + 0.29, -0.1, 0, 0, 0);
      beanieM.setMatrixAt(i, zero);
    } else {
      beanieM.setMatrixAt(i, zero);
      santaM.setMatrixAt(i, zero);
      pomM.setMatrixAt(i, zero);
    }
    // ขา: ต้นขาแกว่งจากสะโพก หน้าแข้งงอที่เข่า นั่งแล้วต้นขายื่นไปข้างหน้า
    for (const side of [-1, 1]) {
      const j = i * 2 + (side < 0 ? 0 : 1);
      const swing = walking ? Math.sin(n.phase + (side < 0 ? 0 : Math.PI)) * 0.5 : 0;
      const thighA = swing * (1 - sit) - (Math.PI / 2) * sit;
      const bend = (walking ? Math.max(0, Math.sin(n.phase + (side < 0 ? 0 : Math.PI) - 1.2)) * 0.8 : 0) * (1 - sit) + (Math.PI / 2) * sit;
      const hx = side * 0.1;
      part(thighM, j, hx, HIP_Y, 0, thighA, 0, 0);
      const kx = hx;
      const ky = HIP_Y - Math.cos(thighA) * THIGH;
      const kz = -Math.sin(thighA) * THIGH;
      part(shinM, j, kx, ky, kz, thighA + bend, 0, 0);
      const fy = ky - Math.cos(thighA + bend) * SHIN;
      const fz = kz - Math.sin(thighA + bend) * SHIN;
      part(footM, j, kx, fy, fz, 0, 0, 0);
    }
    // แขน: แกว่งตอนเดิน โบกมือตอนทัก ยกถ่ายรูป วางบนตักตอนนั่ง
    for (const side of [-1, 1]) {
      const j = i * 2 + (side < 0 ? 0 : 1);
      let ax = 0;
      let az = side * 0.1;
      if (walking) ax = Math.sin(n.phase + (side < 0 ? Math.PI : 0)) * 0.45;
      else if (n.act === "sit") ax = -0.55;
      else if (n.act === "photo") {
        ax = -1.45;
        az = side * -0.35;
      } else if (n.act === "chat" && side > 0) {
        // ทักทาย: โบกมือช่วงแรก แล้วขยับมือประกอบการพูด
        if (n.t < 1.6 && n.partner && n.id < n.partner.id) {
          ax = 0;
          az = 2.55 + Math.sin(t * 9) * 0.25;
        } else ax = -0.35 - Math.abs(Math.sin(t * 2.6 + n.id)) * 0.35;
      } else if (n.act === "card" && side > 0) ax = -0.25;
      part(armM, j, side * SHOULDER_X, SHOULDER_Y, 0, ax, 0, az);
    }
    // เงาที่พื้น (ไม่ยุบตามตอนนั่ง)
    shadowM.setMatrixAt(i, out.compose(v.set(n.x, 0.03, n.z), q.identity(), one.set(k, 1, k)));
    one.set(1, 1, 1);
  }

  function writeColors(i: number, n: Npc) {
    coatM.setColorAt(i, col.setHex(n.coat));
    headM.setColorAt(i, col.setHex(n.skin));
    for (const j of [i * 2, i * 2 + 1]) {
      thighM.setColorAt(j, col.setHex(LEGS));
      shinM.setColorAt(j, col.setHex(LEGS));
      footM.setColorAt(j, col.setHex(0x14161b));
      armM.setColorAt(j, col.setHex(n.coat).multiplyScalar(0.9));
    }
    scarfM.setColorAt(i, col.setHex(n.accent));
    tailM.setColorAt(i, col.setHex(n.accent));
    beanieM.setColorAt(i, col.setHex(n.accent));
    santaM.setColorAt(i, col.setHex(0xc8243b));
    pomM.setColorAt(i, col.setHex(0xf6f1e6));
    shadowM.setColorAt(i, col.setHex(0xffffff));
  }

  // ---------- การเคลื่อนที่ ----------
  function steer(n: Npc, tx: number, tz: number, dt: number, target: Poi | null) {
    let dx = tx - n.x;
    let dz = tz - n.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    // หลบสิ่งกีดขวางรอบตัว (ไม่หลบจุดที่ตั้งใจจะไป เช่น ม้านั่งหรือตุ๊กตาที่จะถ่ายรูป)
    const avoid = (o: CrowdObstacle, pad: number) => {
      const ox = n.x - o.x;
      const oz = n.z - o.z;
      const od = Math.hypot(ox, oz);
      const lim = o.r + pad;
      if (od >= lim || od < 1e-4) return;
      // ยกเว้นเฉพาะของชิ้นเล็กที่ตั้งใจเดินไปหา (ม้านั่ง ตุ๊กตาหิมะ) ของใหญ่อย่างต้นไม้ต้องอ้อมเสมอ
      if (o.r < 1.2 && target && Math.hypot(target.x - o.x, target.z - o.z) < o.r + 1.9 && d < o.r + 2.2) return;
      const w = (lim - od) / lim;
      // ดันออกด้านข้าง (ตั้งฉากกับทิศเดิน) มากกว่าดันถอยหลัง จึงเดินอ้อมได้ลื่น ไม่ชะงัก
      const side = Math.sign(ox * dz - oz * dx) || 1;
      const tx = -dz * side;
      const tz = dx * side;
      dx += (ox / od) * w * 1.2 + tx * w * 1.1;
      dz += (oz / od) * w * 1.2 + tz * w * 1.1;
    };
    for (const o of statics) avoid(o, 0.6);
    for (const o of snowmen) avoid(o, 0.45);
    for (const o of houses) avoid(o, 0.6);
    for (const m of npcs) {
      if (m === n || m.fade < 0.3) continue;
      const ox = n.x - m.x;
      const oz = n.z - m.z;
      const od = Math.hypot(ox, oz);
      if (od < 0.75 && od > 1e-4) {
        dx += (ox / od) * (0.75 - od) * 2.2;
        dz += (oz / od) * (0.75 - od) * 2.2;
      }
    }
    const l = Math.hypot(dx, dz) || 1;
    const sp = n.speed * dt;
    n.x += (dx / l) * sp;
    n.z += (dz / l) * sp;
    pushOut(n);
    const want = Math.atan2(dx, dz);
    n.yaw += wrapAngle(want - n.yaw) * Math.min(1, dt * 8);
    n.phase += sp * (4.6 / n.scale);
  }

  // กันหลุดเข้าไปในของใหญ่ (ต้นไม้ เครื่องเล่น บ้าน) ดันออกไปที่ขอบทันที
  function pushOut(n: Npc) {
    const solid = (o: CrowdObstacle) => {
      if (o.r < 1.2) return;
      const ox = n.x - o.x;
      const oz = n.z - o.z;
      const od = Math.hypot(ox, oz);
      if (od >= o.r || od < 1e-4) return;
      n.x = o.x + (ox / od) * o.r;
      n.z = o.z + (oz / od) * o.r;
    };
    statics.forEach(solid);
    houses.forEach(solid);
  }
  // จุดยืนที่ปลอดภัย: ไม่ทับของใหญ่ และอยู่ในลาน
  function clearSpot(x: number, z: number) {
    const r = Math.hypot(x, z);
    if (r < 4.4 || r > 56) return false;
    return !statics.some((o) => o.r >= 1.2 && Math.hypot(x - o.x, z - o.z) < o.r + 0.4) && !houses.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 0.4);
  }

  function step(n: Npc, dt: number) {
    n.t += dt;
    n.chatCool -= dt;
    n.fade = n.leaving ? n.fade - dt * 1.2 : Math.min(1, n.fade + dt * 1.2);
    const sitting = n.act === "sit";
    n.sitK += ((sitting ? 1 : 0) - n.sitK) * Math.min(1, dt * 5);
    if (n.act === "walk") {
      const wp = n.path[0];
      if (!wp) {
        if (n.poi) arrive(n, n.poi);
        return;
      }
      steer(n, wp.x, wp.z, dt, n.path.length === 1 ? n.poi : null);
      const reach = n.path.length === 1 ? 0.25 : 0.9;
      if (Math.hypot(wp.x - n.x, wp.z - n.z) < reach) {
        n.path.shift();
        if (!n.path.length && n.poi) {
          n.x = n.poi.x;
          n.z = n.poi.z;
          arrive(n, n.poi);
        }
      }
      // ติดอยู่กับที่นานเกิน: ข้ามจุดนี้ไป
      n.stuckT += dt;
      if (n.stuckT > 2.5) {
        if (Math.hypot(n.x - n.lastX, n.z - n.lastZ) < 0.6) {
          n.stuckN++;
          // ติดซ้ำสองรอบ: เปลี่ยนจุดหมายใหม่เลย
          if (n.stuckN >= 2) {
            planTo(n, choosePoi(n));
            return;
          }
          n.path.shift();
        } else n.stuckN = 0;
        n.lastX = n.x;
        n.lastZ = n.z;
        n.stuckT = 0;
      }
      return;
    }
    if (n.faceTo !== null) {
      const diff = wrapAngle(n.faceTo - n.yaw);
      n.yaw += diff * Math.min(1, dt * 6);
      if (Math.abs(diff) < 0.01) n.faceTo = null;
    }
    if (n.act === "chat") {
      if (n.t > n.dur && n.partner && n.id < n.partner.id) endChat(n);
      return;
    }
    // ทำกิจกรรมครบเวลาแล้ว ไปที่อื่นต่อ
    if (n.t > n.dur) {
      release(n);
      planTo(n, choosePoi(n));
    }
  }

  function tryChats() {
    if (chats >= MAX_CHATS) return;
    for (const a of npcs) {
      if (a.leaving || a.partner || a.chatCool > 0 || (a.act !== "walk" && a.act !== "look" && a.act !== "idle")) continue;
      for (const b of npcs) {
        if (b === a || b.leaving || b.partner || b.chatCool > 0 || (b.act !== "walk" && b.act !== "look" && b.act !== "idle")) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 1.7 && d > 0.7 && Math.random() < 0.5) {
          startChat(a, b);
          return;
        }
      }
      a.chatCool = 2 + Math.random() * 3;
    }
  }

  // ---------- วาดฟองคำพูดตามตำแหน่งหัว ----------
  const proj = new THREE.Vector3();
  function placeBubbles(dt: number) {
    const w = opts.overlay.clientWidth;
    const h = opts.overlay.clientHeight;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.t += dt;
      if (b.t > b.dur || !npcs.includes(b.npc) || b.npc.fade <= 0) {
        removeBubble(i);
        continue;
      }
      const n = b.npc;
      proj.set(n.x, (1.95 - (HIP_Y - SEAT_Y) * n.sitK) * n.scale, n.z);
      const dist = proj.distanceTo((camera as THREE.PerspectiveCamera).position);
      proj.project(camera);
      const on = proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05 && dist < 30;
      const a = Math.min(1, b.t * 5, (b.dur - b.t) * 4);
      b.el.style.opacity = on ? String(Math.max(0, a)) : "0";
      if (!on) continue;
      const sx = ((proj.x + 1) / 2) * w;
      const sy = ((1 - proj.y) / 2) * h;
      const s = Math.max(0.72, Math.min(1, 14 / dist));
      b.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${(sy - (1 - Math.min(1, b.t * 6)) * 6).toFixed(1)}px, 0) translate(-50%, -100%) scale(${s.toFixed(3)})`;
    }
  }

  let chatTimer = 0;
  function update(dt: number, t: number, reduced: boolean) {
    for (let i = npcs.length - 1; i >= 0; i--) {
      const n = npcs[i];
      if (!reduced) step(n, dt);
      else n.fade = n.leaving ? 0 : 1;
      if (n.leaving && n.fade <= 0) {
        release(n);
        if (n.partner) endChat(n);
        npcs.splice(i, 1);
      }
    }
    if (!reduced) {
      chatTimer -= dt;
      if (chatTimer <= 0) {
        chatTimer = 0.4;
        tryChats();
      }
    }
    const count = Math.min(npcs.length, MAX);
    for (let i = 0; i < count; i++) {
      const n = npcs[i];
      if ((n as Npc & { colored?: number }).colored !== i) {
        writeColors(i, n);
        (n as Npc & { colored?: number }).colored = i;
        for (const m of meshes) if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      pose(n, i, t);
    }
    coatM.count = headM.count = scarfM.count = tailM.count = beanieM.count = santaM.count = pomM.count = shadowM.count = count;
    thighM.count = shinM.count = footM.count = armM.count = count * 2;
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    if (reduced) {
      while (bubbles.length) removeBubble(0);
    } else placeBubbles(dt);
  }

  return {
    group,
    setOnline: (o) => {
      online = Math.max(0, o);
      sync();
    },
    setObstacles: (sm, hs) => {
      snowmen = sm.map((s) => ({ x: s.x, z: s.z, r: 0.5 }));
      houses = hs.map((s) => ({ x: s.x, z: s.z, r: 1.9 }));
    },
    setWishes: (list) => {
      wishes = list
        .map((w) => w.trim())
        .filter((w) => w.length >= 4 && w.length <= 40)
        .slice(0, 60);
    },
    update,
    count: () => npcs.filter((n) => !n.leaving).length,
    list: () => npcs.map((n) => ({ x: +n.x.toFixed(2), z: +n.z.toFixed(2), act: n.act, poi: n.poi?.kind ?? null })),
    dispose: () => {
      geos.forEach((g) => g.dispose());
      [mat, accentMat, shadowMat].forEach((m) => m.dispose());
      shadowTex.dispose();
      meshes.forEach((m) => m.dispose());
      layer.remove();
    },
  };
}
