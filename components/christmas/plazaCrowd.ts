// ผู้คนเดินเล่นในลานคริสต์มาส: มาสคอตตัวกลม หัวโต ตาแป๋ว แก้มแดง ใส่ผ้าพันคอ ถุงมือ และหมวกตามธีม
// เดินบนแผนที่พื้นที่เดินได้ที่สร้างจากรูปทรงจริงของฉาก (navGrid.ts) จึงไม่ทะลุโคม ซุ้ม กำแพง หรือของตกแต่ง
// แวะยืนชมต้นไม้ อ่านการ์ด นั่งม้านั่ง ถ่ายรูปกับตุ๊กตาหิมะ ดูเครื่องเล่น รอรถไฟ
// เดินสวนกันจะหยุดทักทายคุยกัน มีฟองคำพูด (บางครั้งเป็นคำอวยพรจริงของคนในห้อง)
//
// ประสิทธิภาพ: ทุกส่วนของร่างกายเป็น InstancedMesh คิดเส้นทางทีละไม่กี่คนต่อเฟรม จำนวนคนมีเพดานตามเครื่อง
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AVENUE_ANGLES, AVENUE_FROM, AVENUE_HALF, AVENUE_TO, DECOR_SPOTS, PATH_HALF, PLAZA_FEATURES, ZONE, ZONE_STOPS, ZONE_WALKWAYS, avenueDist, distToPath } from "@/lib/christmas/layout";
import { createNavGrid, type NavGrid } from "./navGrid";

export type PlazaCrowd = {
  group: THREE.Group;
  setOnline: (online: number) => void;
  setLimit: (max: number) => void; // เพดานจำนวนคนจากหน้าแอดมิน (เครื่องเล็กใช้ครึ่งหนึ่ง) 0 = ปิด
  // สร้างแผนที่เดินได้จากกลุ่มวัตถุในฉาก (เรียกหลังฉากสร้างครบ)
  buildNav: (roots: THREE.Object3D[], skip: (o: THREE.Object3D) => boolean) => void;
  // ของที่เดินทะลุไม่ได้ เพิ่มเข้ามาหลังสร้างแผนที่: ตุ๊กตาที่วาง บ้าน Exclusive และต้นอนุสรณ์ด้านหลัง
  setObstacles: (snowmen: { x: number; z: number }[], houses: { x: number; z: number }[], trees?: { x: number; z: number }[]) => void;
  setWishes: (wishes: string[]) => void;
  update: (dt: number, t: number, reduced: boolean) => void;
  count: () => number;
  list: () => { x: number; z: number; yaw: number; act: string; poi: string | null; free: boolean }[]; // ใช้ตรวจงานตอนพัฒนา
  navFree: (x: number, z: number) => boolean; // ใช้ตรวจงานตอนพัฒนา
  navFreeWalk: (x: number, z: number) => boolean; // ผู้เล่นเดินเอง: ตุ๊กตาหิมะกันทางน้อยกว่าคนในลาน
  navNearestFree: (x: number, z: number, maxR?: number) => { x: number; z: number } | null;
  pick: (raycaster: THREE.Raycaster) => number | null; // แตะโดนคนไหน (id)
  greet: (id: number, name: string) => void; // คนนั้นหันมาโบกมือทักผู้ใช้
  // เกมปาหิมะ: ลำตัวของทุกคน (ไว้ตรวจว่าก้อนหิมะโดนใคร) และท่าทางตอนโดนปา
  bodies: () => { id: number; x: number; z: number; h: number; r: number }[];
  hit: (id: number, fromX: number, fromZ: number, allowThrow: boolean) => HitReaction | null;
  onThrowBack: (fn: ((x: number, y: number, z: number) => void) | null) => void; // คนที่ปาคืนปล่อยก้อนหิมะตรงนี้
  // จุดว่างที่เดินถึงได้ กระจายทั่วลาน สุ่มแบบกำหนดค่าได้ (ใช้ซ่อนของขวัญประจำวัน)
  scatterSpots: (seed: string, n: number) => { x: number; z: number }[];
  dispose: () => void;
};

// ---------- ประโยคที่ใช้คุยกัน ----------
const GREET = ["สุขสันต์วันคริสต์มาส!", "สวัสดีปีใหม่นะ", "ไม่เจอกันนานเลย!", "หวัดดี สบายดีไหม", "Merry Christmas!", "มาเที่ยวลานด้วยเหรอ"];
const REPLY = ["สบายดี ขอบคุณนะ", "ขอให้ปีนี้มีแต่เรื่องดี ๆ", "แขวนลูกบอลหรือยัง?", "ไปดูการ์ดที่โซนกัน", "ต้นปีนี้สวยมากเลย", "หนาวแต่ใจฟูมาก"];
const HELLO = ["ยินดีที่ได้เจอนะ!", "สุขสันต์วันคริสต์มาส!", "มาแขวนคำอวยพรด้วยกันนะ", "ขอให้ปีหน้าปังกว่าเดิม!", "อากาศดีจัง ใช่มั้ย", "ไปดูการ์ดที่โซนกันมั้ย"];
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

// ---------- สี ----------
// มาสคอตใช้โทนลูกกวาด: ตัวสีสดอิ่ม ไม่ใช่โค้ทหม่น ๆ แบบคนจริง จะได้อ่านออกแต่ไกลว่าน่ารัก
const COATS = [0xd94a5a, 0x2f8a5a, 0x3f74b8, 0xe0a03c, 0x8e5ab8, 0xe07a4a, 0x2f9a93, 0xc8406e, 0x5a6fd0, 0x3f9a4d];
const ACCENTS = [0xf4e3b8, 0xc8323f, 0xf5c542, 0xf7f2e6, 0x2f8a5a, 0x7dd3fc, 0xf9a8d4, 0xffa14a];
const SKIN = [0xf3cfae, 0xe6b48d, 0xcf9268, 0xa87150, 0xf8dcc2];
const PANTS = [0x3a4150, 0x4a3f33, 0x2f333d, 0x4b4456];
const HAIR = [0x3f2e23, 0x55392a, 0x7a5133, 0x2e2622, 0x99703f, 0xc39a5e, 0x6b3326];
const BOOTS = 0x3a2d26;
const EYE = 0x2b2320; // ตาสีน้ำตาลเข้ม นุ่มกว่าดำสนิท
const BLUSH = 0xf59aa0;

// ---------- สัดส่วนมาสคอต (สูงรวมราว 1.77 เท่าเดิม แต่หัวโตกว่าสามเท่า) ----------
// หัวกินราว 40% ของความสูง ตัวเป็นไข่กลม ขาสั้นจุ๊ดจู๋ แขนสั้นมีถุงมือกลม
// สัดส่วนนี้คือหัวใจของความน่ารัก: หัวใหญ่ ตาต่ำ แขนขาสั้น
const HEAD_R = 0.35; // รัศมีหัว
const HEAD_Y = 1.42; // จุดศูนย์กลางหัว (ยอดหัวอยู่ 1.77)
const BODY_BOTTOM = 0.34;
const BODY_TOP = 1.18;
const HIP_Y = 0.4;
const LEG = 0.3; // ขาท่อนเดียว สะโพกถึงข้อเท้า (ไม่มีเข่า มาสคอตไม่ต้องมี)
const SHOULDER_Y = 0.95;
const SHOULDER_X = 0.3;
const ARM = 0.36;
const SEAT_Y = 0.47; // ความสูงที่นั่งของม้านั่ง (ขาสั้นจึงยกตัวขึ้นไปเกาะ ไม่ใช่ย่อลง)
const TOP_Y = HEAD_Y + HEAD_R;

type Activity = "walk" | "idle" | "look" | "card" | "sit" | "photo" | "chat" | "plan" | "greet" | "hit";
export type HitReaction = "flinch" | "laugh" | "brush" | "throw";
const HIT_SAY: Record<HitReaction, string[]> = {
  flinch: ["โอ๊ะ!", "เฮ้ย! เย็นนน", "ตกใจหมดเลย"],
  laugh: ["ฮ่า ๆ โดนซะแล้ว!", "แม่นมากเลยนะ!", "555 ยอมแล้ว ๆ"],
  brush: ["เย็นจัง! ปัดก่อน", "หิมะเต็มเสื้อเลย", "โดนจนได้นะ"],
  throw: ["เอาคืนบ้าง!", "รับนี่ไป!", "ระวังนะ!"],
};
const THROW_AT = 1.2; // วินาทีหลังโดนปาที่ปล่อยก้อนหิมะคืน
type PoiKind = "tree" | "card" | "bench" | "photo" | "feature" | "rail" | "wander" | "house";
type Seat = { x: number; z: number; face: number; taken: boolean };
type Poi = { kind: PoiKind; x: number; z: number; face: number; dur: [number, number]; seat?: Seat };
type Npc = {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  scale: number;
  coat: number;
  accent: number;
  skin: number;
  pants: number;
  hair: number;
  longHair: boolean;
  hat: 0 | 1 | 2 | 3;
  blink: number; // จังหวะกะพริบของตัวเอง ทุกคนไม่พร้อมกัน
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
  stuckN: number;
  sitK: number;
  faceTo: number | null;
  slot: number;
  react: HitReaction;
  thrown: boolean;
};
type Bubble = { npc: Npc; t: number; dur: number; el: HTMLDivElement };

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- รูปทรงชิ้นส่วน (โค้งมนทั้งหมด) ----------
// ตัวเป็นไข่: ก้นป่องกว้าง เอวไม่คอด ไหล่สอบเข้าหาคอ ไม่มีคอให้เห็น หัวจึงวางทับได้พอดี
function bodyGeometry(seg: number) {
  const pts: THREE.Vector2[] = [];
  const prof: [number, number][] = [
    [0.0, BODY_BOTTOM],
    [0.2, BODY_BOTTOM + 0.01],
    [0.3, BODY_BOTTOM + 0.07],
    [0.335, BODY_BOTTOM + 0.17],
    [0.338, BODY_BOTTOM + 0.3],
    [0.318, BODY_BOTTOM + 0.45],
    [0.288, BODY_BOTTOM + 0.59],
    [0.242, BODY_BOTTOM + 0.71],
    [0.17, BODY_BOTTOM + 0.79],
    [0.085, BODY_TOP - 0.02],
    [0.0, BODY_TOP],
  ];
  const curve = new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y)));
  for (const p of curve.getPoints(24)) pts.push(new THREE.Vector2(Math.max(0, p.x), p.y));
  const g = new THREE.LatheGeometry(pts, seg);
  g.scale(1, 1, 0.9);
  g.computeVertexNormals();
  return g;
}
// แขนขาเป็นแคปซูล จุดหมุนอยู่ปลายบน
const capsule = (r: number, len: number, seg: number) => new THREE.CapsuleGeometry(r, Math.max(0.01, len - r * 2), 4, seg).translate(0, -len / 2, 0);
// รองเท้าบู๊ตกลมป้อม หัวมนโผล่ไปข้างหน้า
function bootGeometry(seg: number) {
  const top = new THREE.CapsuleGeometry(0.1, 0.1, 4, seg);
  top.rotateX(Math.PI / 2);
  top.scale(1, 0.82, 1.15);
  top.translate(0, -0.045, 0.045);
  // พื้นรองเท้าแบน ๆ ใต้บู๊ต ทำให้ไม่ใช่แค่แคปซูลกลม
  const sole = new THREE.BoxGeometry(0.21, 0.05, 0.3);
  sole.translate(0, -0.125, 0.05);
  const merged = mergeGeometries([top.toNonIndexed(), sole.toNonIndexed()], false)!;
  top.dispose();
  sole.dispose();
  return merged;
}
// หมวกซานต้า: กรวยที่ค่อย ๆ เรียวและโค้งพับไปด้านหลัง (ของเดิมเป็นกรวยตรงสั้น ๆ
// เอียงไปข้างหลังเฉย ๆ เลยดูเหมือนสามเหลี่ยมแปะหัว ไม่เหมือนหมวก)
function santaHatGeometry(headR: number) {
  const parts: THREE.BufferGeometry[] = [];
  // ส่วนครอบกระหม่อม: ครึ่งทรงกลมคลุมหัวก่อน แล้วค่อยต่อเป็นกรวยห้อย
  const dome = new THREE.SphereGeometry(headR + 0.022, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.56);
  dome.translate(0, headR * 0.1, 0);
  parts.push(dome.toNonIndexed());
  const N = 7;
  let x = 0;
  let y = headR * 0.1;
  let z = 0;
  let a = 0; // มุมเอนจากแนวตั้ง เพิ่มขึ้นเรื่อย ๆ ทำให้ปลายหมวกห้อยไปข้างหลัง
  for (let i = 0; i < N; i++) {
    const t0 = i / N;
    const t1 = (i + 1) / N;
    const r0 = headR * (1.03 - t0 * 0.92);
    const r1 = headR * (1.03 - t1 * 0.92);
    const len = headR * 0.42;
    a += 0.2 + t0 * 0.32;
    const nx = x + Math.sin(a) * 0;
    const ny = y + Math.cos(a) * len;
    const nz = z - Math.sin(a) * len;
    const g = new THREE.CylinderGeometry(r1, r0, len, 10, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx - x, ny - y, nz - z).normalize()));
    g.translate((x + nx) / 2, (y + ny) / 2, (z + nz) / 2);
    parts.push(g.toNonIndexed());
    x = nx;
    y = ny;
    z = nz;
  }
  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  merged.userData.tip = [x, y, z];
  return merged;
}

// เขากวาง: ก้านหลักเอียงออก มีแขนงสองกิ่ง ทำทีเดียวทั้งซ้ายขวาแล้วรวมเป็นรูปทรงเดียว
function antlerGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const main = new THREE.CapsuleGeometry(0.028, 0.26, 3, 6);
    main.translate(0, 0.13, 0);
    main.rotateZ(side * -0.42);
    main.translate(side * 0.13, 0.04, 0);
    parts.push(main);
    for (const [h, len, tilt] of [
      [0.12, 0.13, 1.0],
      [0.24, 0.15, 0.6],
    ] as [number, number, number][]) {
      const b = new THREE.CapsuleGeometry(0.019, len, 3, 6);
      b.translate(0, len / 2, 0);
      b.rotateZ(side * -tilt);
      b.translate(side * (0.13 + h * 0.42), 0.04 + h, 0);
      parts.push(b);
    }
  }
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  for (const g of parts) g.dispose();
  return merged;
}

// ทรงผม: เปลือกคลุมหัวที่ขอบล่างไม่เท่ากันรอบหัว
// หน้าลงมาเป็นหน้าม้าเหนือคิ้ว ข้างคลุมหู หลังยาวถึงท้ายทอย (แบบยาวคลุมถึงบ่า)
// ขอบล่างหยักเล็กน้อยเหมือนปอยผม ไม่ใช่วงกลมเรียบ
// ของเดิมเป็นเปลือกทรงกลมครอบเฉพาะด้านหลัง มองจากหน้าจึงเห็นเป็นหัวล้านมีปีกสองข้าง
function hairGeometry(headR: number, long: boolean) {
  const SEG = 30; // รอบหัว
  const RING = 12; // จากกระหม่อมลงมา
  const pos: number[] = [];
  const idx: number[] = [];
  // ขอบล่างของผมที่มุม phi (0 = ด้านหน้า)
  const hemAt = (phi: number) => {
    const f = Math.cos(phi); // 1 = หน้า, -1 = หลัง
    const front = Math.PI * 0.33; // เหนือตาเสมอ (ขอบบนของตาอยู่ที่ราว 0.41π)
    const side = Math.PI * 0.56; // คลุมหู
    const back = Math.PI * (long ? 0.92 : 0.64);
    const base = f > 0 ? side + (front - side) * f : side + (back - side) * -f;
    // หยักเป็นปอยด้วยฟังก์ชันคู่ ซ้ายขวาจึงเท่ากันเป๊ะ (ถ้าใช้ sin จะเบี้ยวข้างเดียว)
    return base + Math.PI * 0.015 * Math.cos(phi * 6) + Math.PI * 0.009 * Math.cos(phi * 10);
  };
  for (let j = 0; j <= RING; j++) {
    const v = j / RING;
    for (let i = 0; i <= SEG; i++) {
      const phi = (i / SEG) * Math.PI * 2;
      const th = hemAt(phi) * v;
      // ผมหนาที่สุดกลางกระหม่อม บางลงที่ปลาย จึงไม่ดูเป็นหมวกกันน็อก
      const r = headR + 0.014 + 0.016 * Math.sin(Math.PI * Math.min(1, v * 1.15));
      // ต่ำกว่าระดับหู ผมห้อยลงตรง ๆ ไม่โค้งเข้าหาคอตามทรงกลม (ไม่งั้นผมยาวจะหายเข้าไปในผ้าพันคอ)
      let rr: number;
      let y: number;
      if (th <= Math.PI / 2) {
        rr = Math.sin(th) * r;
        y = Math.cos(th) * r;
      } else {
        const drop = th - Math.PI / 2;
        rr = r * (1 - drop * 0.06);
        y = -drop * r;
      }
      pos.push(Math.sin(phi) * rr, y, Math.cos(phi) * rr);
    }
  }
  const W = SEG + 1;
  for (let j = 0; j < RING; j++)
    for (let i = 0; i < SEG; i++) {
      const a = j * W + i;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, "rgba(10,20,30,0.38)");
  grd.addColorStop(1, "rgba(10,20,30,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ทางเดินที่อยากให้คนเดิน: ถนนไฟ วงรอบต้น ทางไปโซน ทางเดินในหมู่บ้านการ์ด และวงนอก
function preferredWalk(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r > 4.4 && r < 7.3) return true;
  if (avenueDist(x, z) < AVENUE_HALF + 0.4) return true;
  if (distToPath(x, z) < PATH_HALF + 0.3 && r > 4) return true;
  const zr = Math.hypot(x - ZONE.x, z - ZONE.z);
  if (ZONE_WALKWAYS.some((w) => Math.abs(zr - w.r) < 1.1)) return true;
  return r > 51 && r < 55;
}

export function buildPlazaCrowd(opts: { small: boolean; camera: THREE.Camera; overlay: HTMLElement }): PlazaCrowd {
  const { small, camera } = opts;
  const CAP = small ? 30 : 60; // ความจุของ InstancedMesh (เพดานสูงสุดที่แอดมินตั้งได้)
  let MAX = small ? 20 : 40;
  let MIN = small ? 6 : 8;
  const MAX_CHATS = small ? 2 : 4;
  const MAX_BUBBLES = small ? 3 : 6;
  const PLANS_PER_FRAME = small ? 1 : 2;
  const seg = small ? 12 : 18;
  const limbSeg = small ? 8 : 10;
  const group = new THREE.Group();
  group.name = "plaza-crowd";

  // ---------- วัสดุและชิ้นส่วน ----------
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0 });
  const knitMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.98, metalness: 0 });
  // ผมไม่ใช่ไหมพรม: ผิวเรียบกว่าและมีประกายอ่อน ๆ รับแสงไฟในลาน จึงอ่านออกว่าเป็นผม ไม่ใช่หมวกผ้า
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0.05 });
  const geos: THREE.BufferGeometry[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  const inst = (geo: THREE.BufferGeometry, m: THREE.Material, n: number) => {
    geos.push(geo);
    const im = new THREE.InstancedMesh(geo, m, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.count = 0;
    group.add(im);
    meshes.push(im);
    return im;
  };
  const bodyM = inst(bodyGeometry(seg), clothMat, CAP);
  const headM = inst(new THREE.SphereGeometry(HEAD_R, seg, Math.round(seg * 0.8)), skinMat, CAP);
  // ผมสองทรง: สั้นคลุมท้ายทอย กับยาวลงถึงบ่า ทั้งคู่มีหน้าม้าคลุมหน้าผาก
  const hairM = inst(hairGeometry(HEAD_R, false), hairMat, CAP);
  const hairLongM = inst(hairGeometry(HEAD_R, true), hairMat, CAP);
  const legM = inst(capsule(0.097, LEG, limbSeg), clothMat, CAP * 2);
  const bootM = inst(bootGeometry(limbSeg), clothMat, CAP * 2);
  const armM = inst(capsule(0.086, ARM, limbSeg), clothMat, CAP * 2);
  const mittenM = inst(new THREE.SphereGeometry(0.112, limbSeg, 6).scale(0.92, 1.08, 0.85), knitMat, CAP * 2);
  const scarfM = inst(new THREE.TorusGeometry(0.228, 0.062, 8, seg).rotateX(Math.PI / 2), knitMat, CAP);
  // หางผ้าพันคอ: แบนแบบผ้า ไม่ใช่ท่อกลม และปลายมีพู่
  const tailM = inst(new THREE.BoxGeometry(0.17, 0.42, 0.055).translate(0, -0.21, 0), knitMat, CAP);
  // ชายเสื้อขอบขนสีอ่อน กับสาบหน้าและกระดุมสองเม็ด ทำให้ตัวไม่ใช่ไข่เปล่า ๆ
  const hemM = inst(new THREE.TorusGeometry(0.3, 0.052, 7, seg).rotateX(Math.PI / 2), knitMat, CAP);
  const plackM = inst(new THREE.BoxGeometry(0.075, 0.52, 0.045), knitMat, CAP);
  const buttonM = inst(new THREE.SphereGeometry(0.042, 8, 6).scale(1, 1, 0.6), knitMat, CAP * 2);
  // ลูกกลมที่ข้อต่อไหล่กับสะโพก ปิดรอยต่อไม่ให้แขนขาดูเสียบเข้าไปเฉย ๆ
  const jointM = inst(new THREE.SphereGeometry(0.082, 8, 6), clothMat, CAP * 4);
  // ข้อต่อใช้สองช่วงดัชนี (สะโพก 0..CAP*2 และไหล่ CAP*2..) ช่วงที่ยังไม่ได้ใช้ต้องย่อเป็นศูนย์ไว้ก่อน
  // ไม่งั้นเฟรมแรกจะมีลูกกลมโผล่กองอยู่ที่จุดกำเนิดของฉาก
  {
    const z0 = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < CAP * 4; i++) jointM.setMatrixAt(i, z0);
  }
  // ---------- หน้าตา: หัวใจของความเป็นมาสคอต ----------
  // ตาเป็นทรงกลมแบน ๆ จมเข้าไปในหัวนิดหน่อย กะพริบด้วยการบีบแกน Y (ไม่เปลืองอะไรเลย)
  const eyeMat = new THREE.MeshStandardMaterial({ color: EYE, roughness: 0.35, metalness: 0 });
  const eyeM = inst(new THREE.SphereGeometry(0.072, 10, 8).scale(1, 1, 0.5), eyeMat, CAP * 2);
  // ประกายในตา เม็ดเล็ก ๆ สีขาว ทำให้ตาดูมีชีวิต
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfdfbf4 });
  const sparkM = inst(new THREE.SphereGeometry(0.021, 6, 5).scale(1, 1, 0.5), sparkMat, CAP * 2);
  const blushMat = new THREE.MeshStandardMaterial({ color: BLUSH, roughness: 1, transparent: true, opacity: 0.85 });
  const blushM = inst(new THREE.SphereGeometry(0.068, 10, 6).scale(1, 0.62, 0.3), blushMat, CAP * 2);
  // ปาก: ครึ่งวงกลมคว่ำ = ยิ้ม (หมุนให้ส่วนโค้งอยู่ด้านล่าง)
  const mouthM = inst(new THREE.TorusGeometry(0.075, 0.018, 5, 12, Math.PI).rotateZ(Math.PI), eyeMat, CAP);
  // จมูกกลมเล็ก สีผิวเข้มกว่านิดหน่อย ช่วยให้หน้าไม่แบน
  const noseM = inst(new THREE.SphereGeometry(0.038, 8, 7).scale(1, 0.9, 0.8), skinMat, CAP);
  const beanieM = inst(new THREE.SphereGeometry(HEAD_R + 0.022, seg, 8, 0, Math.PI * 2, 0, Math.PI * 0.64), knitMat, CAP);
  const cuffM = inst(new THREE.TorusGeometry(HEAD_R + 0.005, 0.062, 6, seg).rotateX(Math.PI / 2), knitMat, CAP);
  const santaGeo = santaHatGeometry(HEAD_R);
  const santaTip = santaGeo.userData.tip as [number, number, number];
  const santaM = inst(santaGeo, knitMat, CAP);
  const pomM = inst(new THREE.SphereGeometry(0.095, 8, 6), knitMat, CAP);
  const antlerM = inst(antlerGeometry(), knitMat, CAP);
  const shadowTex = shadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  const shadowM = inst(new THREE.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2), shadowMat, CAP);
  shadowM.renderOrder = -1;

  // ---------- แผนที่เดินได้และจุดกิจกรรม ----------
  let nav: NavGrid | null = null;
  const seats: Seat[] = [];
  for (const d of DECOR_SPOTS) {
    if (d.kind !== "bench") continue;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - d.a);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    for (const sx of [-0.4, 0.4]) {
      const p = new THREE.Vector3(sx, 0, 0.0).applyQuaternion(q);
      seats.push({ x: d.x + p.x, z: d.z + p.z, face: Math.atan2(fwd.x, fwd.z), taken: false });
    }
  }
  let pois: Record<"tree" | "card" | "feature" | "rail" | "bench", Poi[]> = { tree: [], card: [], feature: [], rail: [], bench: [] };
  let snowmen: { x: number; z: number }[] = [];
  let houses: { x: number; z: number }[] = [];
  let groveTrees: { x: number; z: number }[] = [];
  let wishes: string[] = [];

  // จุดยืนต้องเป็นช่องเดินได้จริง: ถ้าทับของให้ขยับไปช่องว่างใกล้สุด (ไม่ได้ก็ตัดทิ้ง)
  const mkPoi = (kind: PoiKind, x: number, z: number, lookX: number, lookZ: number, dur: [number, number], seat?: Seat): Poi | null => {
    if (!nav) return null;
    const p = nav.nearestFree(x, z, 1.6);
    if (!p) return null;
    return { kind, x: p.x, z: p.z, face: Math.atan2(lookX - p.x, lookZ - p.z), dur, seat };
  };
  function buildPois() {
    const next: typeof pois = { tree: [], card: [], feature: [], rail: [], bench: [] };
    const push = (arr: Poi[], p: Poi | null) => p && arr.push(p);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.1;
      push(next.tree, mkPoi("tree", Math.cos(a) * 5.2, Math.sin(a) * 5.2, 0, 0, [8, 16]));
    }
    for (const s of ZONE_STOPS) push(next.card, mkPoi("card", s.center.x + s.normal.x * 1.35, s.center.z + s.normal.z * 1.35, s.center.x, s.center.z, [9, 18]));
    for (const f of PLAZA_FEATURES) {
      const d = Math.hypot(f.x, f.z);
      for (const off of [-0.35, 0, 0.35]) {
        const a = Math.atan2(f.z, f.x) + off * (8 / d);
        const r = d - f.r - 1.4;
        push(next.feature, mkPoi("feature", Math.cos(a) * r, Math.sin(a) * r, f.x, f.z, [8, 15]));
      }
    }
    for (const a of AVENUE_ANGLES)
      for (const off of [-1.4, 1.4]) {
        const x = Math.cos(a) * 54 + Math.cos(a + Math.PI / 2) * off;
        const z = Math.sin(a) * 54 + Math.sin(a + Math.PI / 2) * off;
        push(next.rail, mkPoi("rail", x, z, Math.cos(a) * 60, Math.sin(a) * 60, [9, 16]));
      }
    // ม้านั่ง: จุดยืนหน้าม้านั่ง (เดินมาถึงแล้วค่อยนั่งลงบนที่นั่ง)
    for (const s of seats) {
      const fx = Math.sin(s.face);
      const fz = Math.cos(s.face);
      const p = mkPoi("bench", s.x + fx * 0.75, s.z + fz * 0.75, s.x + fx * 3, s.z + fz * 3, [14, 30], s);
      if (p) {
        p.face = s.face;
        next.bench.push(p);
      }
    }
    pois = next;
  }

  // จุดนี้มีคนจองหรือยืนอยู่แล้วหรือยัง (กันคนสองคนไปยืนซ้อนที่จุดเดียวกัน)
  const SPOT_GAP = 0.95;
  function spotTaken(x: number, z: number, self: Npc) {
    for (const m of npcs) {
      if (m === self || m.leaving) continue;
      if (m.poi && m.act !== "plan" && Math.hypot(m.poi.x - x, m.poi.z - z) < SPOT_GAP) return true;
      if (m.act !== "walk" && Math.hypot(m.x - x, m.z - z) < SPOT_GAP) return true;
    }
    return false;
  }
  function choosePoi(n: Npc): Poi | null {
    const p = choosePoiRaw(n);
    if (!p || p.seat) return p;
    return spotTaken(p.x, p.z, n) ? null : p;
  }
  function choosePoiRaw(n: Npc): Poi | null {
    if (!nav) return null;
    const r = Math.random();
    if (r < 0.14) {
      const free = pois.bench.filter((p) => !p.seat!.taken && !spotTaken(p.x, p.z, n) && !npcs.some((m) => m !== n && m.poi === p));
      if (free.length) return pick(free);
    }
    if (r < 0.26 && snowmen.length) {
      const s = pick(snowmen);
      const a = Math.atan2(-s.z, -s.x) + (Math.random() - 0.5) * 0.8;
      const p = mkPoi("photo", s.x + Math.cos(a) * 1.6, s.z + Math.sin(a) * 1.6, s.x, s.z, [5, 9]);
      if (p) return p;
    }
    if (r < 0.32 && houses.length) {
      const h = pick(houses);
      const a = Math.atan2(-h.z, -h.x) + (Math.random() - 0.5) * 0.9;
      const p = mkPoi("house", h.x + Math.cos(a) * 3.2, h.z + Math.sin(a) * 3.2, h.x, h.z, [7, 13]);
      if (p) return p;
    }
    if (r < 0.93) {
      // เลือกหมวดก่อน แล้วในหมวดเลือกจุดใกล้บ่อยกว่า คนจึงกระจายพอดี ไม่ข้ามลานตลอดเวลา
      const c = Math.random();
      const pool = c < 0.36 ? pois.tree : c < 0.62 ? pois.card : c < 0.88 ? pois.feature : pois.rail;
      const cands = pool.filter((p) => p !== n.poi && !spotTaken(p.x, p.z, n));
      if (!cands.length) return null;
      let best = pick(cands);
      for (let k = 0; k < 5; k++) {
        const c2 = pick(cands);
        if (Math.hypot(c2.x - n.x, c2.z - n.z) < Math.hypot(best.x - n.x, best.z - n.z)) best = c2;
      }
      return best;
    }
    // เดินเล่นไปตามถนนไฟ
    const a = pick(AVENUE_ANGLES);
    const d = AVENUE_FROM + Math.random() * (AVENUE_TO - AVENUE_FROM);
    return mkPoi("wander", Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * 100, Math.sin(a) * 100, [2, 5]);
  }

  // ---------- คิวคิดเส้นทาง (จำกัดจำนวนต่อเฟรม ไม่ให้เฟรมสะดุด) ----------
  const planQueue: Npc[] = [];
  function requestPlan(n: Npc) {
    n.act = "plan";
    n.path = [];
    n.t = 0;
    if (!planQueue.includes(n)) planQueue.push(n);
  }
  function runPlans() {
    if (!nav) return;
    const t0 = performance.now();
    // งบเวลาต่อเฟรม: คิดเส้นทางได้ไม่เกิน ~3 ms ที่เหลือรอเฟรมถัดไป เฟรมจึงไม่สะดุด
    for (let k = 0; k < PLANS_PER_FRAME && planQueue.length && performance.now() - t0 < 3; k++) {
      const n = planQueue.shift()!;
      if (!npcs.includes(n) || n.act !== "plan") continue;
      let ok = false;
      for (let tries = 0; tries < 5 && !ok; tries++) {
        const p = choosePoi(n);
        if (!p) continue;
        const path = nav.findPath(n.x, n.z, p.x, p.z, 9000);
        if (!path) continue;
        n.path = path;
        n.poi = p;
        n.act = "walk";
        n.t = 0;
        n.stuckN = 0;
        n.stuckT = 0;
        n.lastX = n.x;
        n.lastZ = n.z;
        ok = true;
      }
      if (!ok) {
        n.act = "idle";
        n.t = 0;
        n.dur = 2 + Math.random() * 2;
      }
    }
  }

  // ---------- ผู้คน ----------
  const npcs: Npc[] = [];
  let nextId = 1;
  let online = 0;
  const crowdedAt = (x: number, z: number) => npcs.some((m) => !m.leaving && Math.hypot(m.x - x, m.z - z) < 1.1);
  function randomFreeSpot(): { x: number; z: number } | null {
    if (!nav) return null;
    const all = [...pois.tree, ...pois.card, ...pois.feature, ...pois.rail];
    for (let k = 0; k < 12 && all.length; k++) {
      const p = pick(all);
      if (!crowdedAt(p.x, p.z)) return p;
    }
    return null;
  }
  function spawn(initial: boolean) {
    if (!nav) return;
    const child = Math.random() < 0.13;
    const n: Npc = {
      id: nextId++,
      x: 0,
      z: 0,
      yaw: Math.random() * Math.PI * 2,
      speed: (child ? 1.35 : 1.15) + Math.random() * 0.35,
      scale: child ? 0.68 + Math.random() * 0.05 : 0.95 + Math.random() * 0.1,
      coat: pick(COATS),
      accent: pick(ACCENTS),
      skin: pick(SKIN),
      pants: pick(PANTS),
      hair: pick(HAIR),
      longHair: Math.random() < 0.42,
      // หมวกตามธีม: ไหมพรม หมวกซานต้า เขากวาง หรือไม่ใส่ (โชว์ทรงผม)
      hat: ((): 0 | 1 | 2 | 3 => {
        const r = Math.random();
        return r < 0.34 ? 1 : r < 0.56 ? 2 : r < 0.72 ? 3 : 0;
      })(),
      blink: Math.random() * 4.4,
      act: "plan",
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
      stuckN: 0,
      sitK: 0,
      faceTo: null,
      slot: -1,
      react: "flinch",
      thrown: false,
    };
    if (initial) {
      // เริ่มที่จุดกิจกรรมเลย (ทำกิจกรรมค้างอยู่แล้ว) ลานจึงดูมีชีวิตตั้งแต่เปิดหน้า
      const p = choosePoi(n);
      if (p && !p.seat && !crowdedAt(p.x, p.z)) {
        n.x = p.x;
        n.z = p.z;
        n.poi = p;
        arrive(n, p);
        n.t = Math.random() * n.dur;
      } else {
        const s = randomFreeSpot();
        if (!s) return;
        n.x = s.x;
        n.z = s.z;
        requestPlan(n);
      }
    } else {
      // คนใหม่เดินเข้ามาจากปลายถนนไฟ (เลือกจุดที่ไม่มีคนยืนอยู่ ไม่เกิดซ้อนกัน)
      let s: { x: number; z: number } | null = null;
      for (let k = 0; k < 10 && !s; k++) {
        const a = pick(AVENUE_ANGLES) + (Math.random() - 0.5) * 0.05;
        const c = nav.nearestFree(Math.cos(a) * (50 + Math.random() * 4), Math.sin(a) * (50 + Math.random() * 4), 3);
        if (c && !crowdedAt(c.x, c.z)) s = c;
      }
      if (!s) return;
      n.x = s.x;
      n.z = s.z;
      requestPlan(n);
    }
    n.lastX = n.x;
    n.lastZ = n.z;
    npcs.push(n);
  }
  function arrive(n: Npc, p: Poi) {
    n.t = 0;
    n.dur = p.dur[0] + Math.random() * (p.dur[1] - p.dur[0]);
    n.faceTo = p.face;
    if (p.seat) {
      if (p.seat.taken) {
        n.act = "idle";
        n.dur = 2;
        return;
      }
      p.seat.taken = true;
      n.act = "sit";
    } else n.act = p.kind === "card" ? "card" : p.kind === "photo" ? "photo" : p.kind === "wander" ? "idle" : "look";
    if (Math.random() < 0.18) say(n, museFor(p.kind), 2.6);
  }
  function museFor(kind: PoiKind) {
    if (kind === "card" && wishes.length && Math.random() < 0.6) return `“${pick(wishes)}”`;
    const key = kind === "house" ? "feature" : kind === "wander" ? "tree" : kind;
    return pick(MUSE[key] ?? MUSE.tree);
  }
  function release(n: Npc) {
    if (n.poi?.seat && n.act === "sit") n.poi.seat.taken = false;
  }
  function wanted() {
    if (MAX <= 0) return 0;
    return Math.max(Math.min(MIN, MAX), Math.min(MAX, Math.round(4 + online * 0.32)));
  }
  function sync() {
    if (!nav) return;
    const want = wanted();
    const alive = npcs.filter((n) => !n.leaving);
    if (alive.length < want) {
      const first = npcs.length === 0;
      for (let i = alive.length; i < want; i++) spawn(first);
    } else if (alive.length > want) {
      alive.slice(want).forEach((n) => {
        n.leaving = true;
        if (n.partner) endChat(n);
      });
    }
  }

  // ---------- ฟองคำพูด ----------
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
    bubbles.push({ npc: n, t: 0, dur, el });
  }
  function removeBubble(i: number) {
    bubbles[i].el.remove();
    bubbles.splice(i, 1);
  }

  // ---------- คุยกัน ----------
  let chats = 0;
  function startChat(a: Npc, b: Npc) {
    a.partner = b;
    b.partner = a;
    for (const n of [a, b]) {
      n.act = "chat";
      n.t = 0;
      n.dur = 7.5 + Math.random() * 2;
      n.path = [];
    }
    chats++;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    a.faceTo = Math.atan2(dx, dz);
    b.faceTo = Math.atan2(-dx, -dz);
    say(a, pick(GREET), 2.4);
    window.setTimeout(() => b.partner === a && say(b, pick(REPLY), 2.6), 2300);
    window.setTimeout(() => {
      if (a.partner !== b) return;
      say(a, wishes.length && Math.random() < 0.35 ? `ขอให้ ${pick(wishes).replace(/^ขอให้\s*/, "")}` : pick(CLOSE), 2.6);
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
      if (!m.leaving) requestPlan(m);
    }
  }
  function tryChats() {
    if (chats >= MAX_CHATS) return;
    for (const a of npcs) {
      if (a.leaving || a.partner || a.chatCool > 0 || (a.act !== "walk" && a.act !== "look" && a.act !== "idle")) continue;
      for (const b of npcs) {
        if (b === a || b.leaving || b.partner || b.chatCool > 0 || (b.act !== "walk" && b.act !== "look" && b.act !== "idle")) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 1.7 && d > 0.85 && Math.random() < 0.5) {
          startChat(a, b);
          return;
        }
      }
      a.chatCool = 2 + Math.random() * 3;
    }
  }

  // ---------- การเคลื่อนที่: ตามเส้นทาง หลบกันเอง และตรวจทุกก้าวว่าไม่ทับของ ----------
  function move(n: Npc, tx: number, tz: number, dt: number) {
    let dx = tx - n.x;
    let dz = tz - n.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    for (const m of npcs) {
      if (m === n || m.fade < 0.3) continue;
      const ox = n.x - m.x;
      const oz = n.z - m.z;
      const od = Math.hypot(ox, oz);
      // คนที่อยู่ข้างหน้าในทิศที่เดิน เริ่มเบี่ยงหลบตั้งแต่ไกลกว่า
      const ahead = -(ox * dx + oz * dz) > 0;
      if (od < (ahead ? 1.3 : 0.8) && od > 1e-4) {
        // หลบไปด้านข้างเป็นหลัก ไม่ผลักถอยหลัง เดินสวนกันจึงเบี่ยงนุ่ม ๆ
        const lim = ahead ? 1.3 : 0.8;
        const w = (lim - od) / lim;
        const side = Math.sign(ox * dz - oz * dx) || (n.id % 2 ? 1 : -1);
        const tx = -dz * side;
        const tz = dx * side;
        dx += (ox / od) * w * 0.8 + tx * w * 0.9;
        dz += (oz / od) * w * 0.8 + tz * w * 0.9;
      }
    }
    const l = Math.hypot(dx, dz) || 1;
    const sp = Math.min(n.speed * dt, d);
    const nx = n.x + (dx / l) * sp;
    const nz = n.z + (dz / l) * sp;
    if (!nav || nav.free(nx, nz)) {
      n.x = nx;
      n.z = nz;
    } else if (nav.free(nx, n.z)) n.x = nx;
    else if (nav.free(n.x, nz)) n.z = nz;
    // ลานที่คนวางตุ๊กตาเต็มทุกช่องจะไม่เหลือทางที่เว้นระยะไหล่เลย ถ้ายึดกฎเดิมคนทั้งลานจะยืนค้าง
    // กรณีนั้นยอมให้เบียดผ่านช่องระหว่างตุ๊กตา (ซึ่งสูงแค่เข่า) แทนที่จะหยุดนิ่ง
    else if (nav.freeWalk(nx, nz)) {
      n.x = nx;
      n.z = nz;
    } else return;
    const want = Math.atan2(dx, dz);
    n.yaw += wrapAngle(want - n.yaw) * Math.min(1, dt * 7);
    n.phase += sp * (6.6 / n.scale);
  }

  function step(n: Npc, dt: number) {
    n.t += dt;
    n.chatCool -= dt;
    n.fade = n.leaving ? n.fade - dt * 1.2 : Math.min(1, n.fade + dt * 1.2);
    n.sitK += ((n.act === "sit" ? 1 : 0) - n.sitK) * Math.min(1, dt * 4);
    if (n.faceTo !== null) {
      const diff = wrapAngle(n.faceTo - n.yaw);
      n.yaw += diff * Math.min(1, dt * 6);
      if (Math.abs(diff) < 0.01) n.faceTo = null;
    }
    if (n.act === "plan") return;
    if (n.act === "walk") {
      const wp = n.path[0];
      if (!wp) {
        if (n.poi) arrive(n, n.poi);
        else requestPlan(n);
        return;
      }
      move(n, wp.x, wp.z, dt);
      if (Math.hypot(wp.x - n.x, wp.z - n.z) < (n.path.length === 1 ? 0.12 : 0.45)) {
        n.path.shift();
        if (!n.path.length && n.poi) arrive(n, n.poi);
      }
      // เดินไม่ไปไหนนาน: คิดเส้นทางใหม่ (ปกติเกิดตอนคนอื่นยืนขวางทาง)
      n.stuckT += dt;
      if (n.stuckT > 2.2) {
        if (Math.hypot(n.x - n.lastX, n.z - n.lastZ) < 0.5) {
          if (++n.stuckN >= 2) requestPlan(n);
          else n.path.shift();
        } else n.stuckN = 0;
        n.lastX = n.x;
        n.lastZ = n.z;
        n.stuckT = 0;
      }
      return;
    }
    // ยืนอยู่กับที่ก็ยังเว้นระยะจากคนข้าง ๆ (ค่อย ๆ ขยับออก ไม่ให้ตัวซ้อนกัน) และไม่ขยับเข้าไปในของ
    if (n.act !== "sit" && nav) {
      let px = 0;
      let pz = 0;
      for (const m of npcs) {
        if (m === n || m.fade < 0.3 || m.act === "sit") continue;
        const ox = n.x - m.x;
        const oz = n.z - m.z;
        const od = Math.hypot(ox, oz);
        if (od < 0.62) {
          const w = (0.62 - od) / 0.62;
          if (od < 1e-3) {
            px += ((n.id % 7) - 3) * 0.1 + 0.05;
            pz += ((n.id % 5) - 2) * 0.1;
          } else {
            px += (ox / od) * w;
            pz += (oz / od) * w;
          }
        }
      }
      if (px || pz) {
        const k = Math.min(0.9 * dt, 0.05);
        const nx = n.x + px * k * 4;
        const nz = n.z + pz * k * 4;
        if (nav.free(nx, nz)) {
          n.x = nx;
          n.z = nz;
        }
      }
    }
    if (n.act === "sit" && n.poi?.seat) {
      // ค่อย ๆ เลื่อนจากจุดยืนหน้าม้านั่งไปนั่งบนที่นั่ง
      const s = n.poi.seat;
      n.x += (s.x - n.x) * Math.min(1, dt * 3);
      n.z += (s.z - n.z) * Math.min(1, dt * 3);
    }
    if (n.act === "chat") {
      if (n.t > n.dur && n.partner && n.id < n.partner.id) endChat(n);
      return;
    }
    if (n.act === "hit" && n.react === "throw" && !n.thrown && n.t > THROW_AT) {
      n.thrown = true;
      throwBack?.(n.x + Math.sin(n.yaw) * 0.3 + Math.cos(n.yaw) * 0.24, (SHOULDER_Y + 0.25) * n.scale, n.z + Math.cos(n.yaw) * 0.3 - Math.sin(n.yaw) * 0.24);
    }
    if (n.t > n.dur) {
      if (n.act === "sit" && n.poi) {
        // ลุกขึ้นกลับไปยืนหน้าม้านั่งก่อนเดินต่อ
        release(n);
        n.x = n.poi.x;
        n.z = n.poi.z;
      }
      requestPlan(n);
    }
  }

  // ---------- เมทริกซ์ของแต่ละส่วน ----------
  const root = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, "YXZ");
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const col = new THREE.Color();
  function part(m: THREE.InstancedMesh, i: number, px: number, py: number, pz: number, rx: number, ry: number, rz: number) {
    e.set(rx, ry, rz, "YXZ");
    q.setFromEuler(e);
    local.compose(v.set(px, py, pz), q, sc.set(1, 1, 1));
    out.multiplyMatrices(root, local);
    m.setMatrixAt(i, out);
  }
  // เหมือน part แต่ย่อ/ยืดได้ ใช้กับตาตอนกะพริบและตัวตอนหายใจ
  function partS(m: THREE.InstancedMesh, i: number, px: number, py: number, pz: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) {
    e.set(rx, ry, rz, "YXZ");
    q.setFromEuler(e);
    local.compose(v.set(px, py, pz), q, sc.set(sx, sy, sz));
    out.multiplyMatrices(root, local);
    m.setMatrixAt(i, out);
  }
  // จุดบนผิวหัว: ให้ชิ้นส่วนหน้าตาแปะอยู่บนทรงกลมพอดี ไม่ลอยและไม่จม
  const faceZ = (x: number, y: number, inset: number) => Math.sqrt(Math.max(0.0004, HEAD_R * HEAD_R - x * x - y * y)) - inset;
  // หน้าตาอยู่ในพิกัดของหัว ไม่ใช่ของตัว (หัวหันไปไหน ตากับปากต้องไปด้วย)
  const faceRoot = new THREE.Matrix4();
  const headQ = new THREE.Quaternion();
  const vHead = new THREE.Vector3();
  function faceAt(m: THREE.InstancedMesh, i: number, px: number, py: number, pz: number, sx: number, sy: number, sz: number) {
    local.compose(v.set(px, py, pz), qId, sc.set(sx, sy, sz));
    out.multiplyMatrices(faceRoot, local);
    m.setMatrixAt(i, out);
  }
  const qId = new THREE.Quaternion();

  function pose(n: Npc, i: number, t: number) {
    const k = n.scale * Math.min(1, Math.max(0, n.fade));
    const walking = n.act === "walk";
    const sit = n.sitK;
    // โดนปาหิมะ: สะดุ้งเอนหลัง แล้วหัวเราะตัวโยก ปัดเสื้อ หรือก้มปั้นหิมะปาคืน
    const ht = n.act === "hit" ? n.t : -1;
    const jolt = ht >= 0 ? Math.max(0, 1 - ht / 0.5) * Math.sin(Math.min(1, ht / 0.1) * Math.PI * 0.5) : 0;
    let hitLean = -0.26 * jolt;
    let hitBob = 0;
    if (ht >= 0 && n.react === "laugh" && ht > 0.4 && ht < 2.3) {
      hitBob = Math.abs(Math.sin(ht * 15)) * 0.03;
      hitLean += 0.1;
    }
    if (ht >= 0 && n.react === "throw" && ht > 0.4 && ht < 0.95) hitLean += 0.42 * Math.sin(((ht - 0.4) / 0.55) * Math.PI);
    // เดินแบบมาสคอต: เด้งขึ้นลงชัดกว่าคนจริง และโยกซ้ายขวาเป็นจังหวะ (ตัวกลมหัวโตต้องเดินเตาะแตะ)
    const bob = (walking ? Math.abs(Math.sin(n.phase)) * 0.055 : Math.sin(t * 1.3 + n.id) * 0.008) + hitBob;
    const waddle = walking ? Math.sin(n.phase) * 0.07 : Math.sin(t * 0.9 + n.id) * 0.012;
    const lowered = -(HIP_Y - SEAT_Y) * sit;
    e.set(0, n.yaw, waddle, "YXZ");
    root.compose(v.set(n.x, (bob + lowered) * n.scale, n.z), q.setFromEuler(e), sc.set(k, k, k));
    const lean = (walking ? 0.05 : -0.04 * sit) + hitLean;
    // ตัวยืดหดตามจังหวะเดิน/หายใจ นิดเดียวพอ ให้ดูนุ่มไม่แข็งทื่อ
    const squash = walking ? 1 + Math.sin(n.phase * 2) * 0.022 : 1 + Math.sin(t * 1.6 + n.id) * 0.012;
    partS(bodyM, i, 0, 0, 0, lean, 0, 0, 2 - squash, squash, 2 - squash);

    // ---------- หัว ----------
    let hx = 0;
    let hy = 0;
    if (n.act === "card") hx = -0.1;
    else if (n.act === "look") hx = -0.16 + Math.sin(t * 0.4 + n.id) * 0.05;
    else if (n.act === "chat") hx = Math.sin(t * 5 + n.id) * 0.05;
    else if (n.act === "idle" || n.act === "plan") hy = Math.sin(t * 0.5 + n.id) * 0.4;
    else if (n.act === "sit") hy = Math.sin(t * 0.3 + n.id) * 0.3;
    else if (n.act === "hit") {
      hx = -0.3 * jolt + (n.react === "laugh" && ht > 0.4 && ht < 2.3 ? -0.22 : n.react === "brush" && ht > 0.45 ? 0.28 : 0);
      hy = n.react === "brush" && ht > 0.45 ? 0.25 : 0;
    }
    // หัวโตจึงมีแรงเฉื่อย: เอียงสวนทางการโยกตัวเล็กน้อย ดูมีน้ำหนักและน่ารักขึ้น
    const headRoll = -waddle * 0.55;
    const headY = HEAD_Y + (walking ? Math.sin(n.phase * 2 + 0.6) * 0.012 : 0);
    partS(headM, i, 0, headY, lean * 0.3, hx, hy, headRoll, 1, 1, 1);
    // ใส่หมวกไหมพรมหรือหมวกซานต้าแล้วไม่ต้องวาดผม หมวกคลุมอยู่แล้วและจะซ้อนกันจนเป็นปื้น
    // ใส่หมวกไหมพรมหรือหมวกซานต้าแล้วไม่ต้องวาดผม หมวกคลุมอยู่แล้วและจะซ้อนกันจนเป็นปื้น
    const wig = n.hat === 1 || n.hat === 2 ? null : n.longHair ? hairLongM : hairM;
    for (const m of [hairM, hairLongM]) if (m !== wig) m.setMatrixAt(i, zero);
    if (wig) part(wig, i, 0, headY + 0.004, lean * 0.3 - 0.004, hx, hy, headRoll);

    // ---------- หน้าตา ----------
    // ตำแหน่งหน้าตาอยู่ในพิกัดของหัว จึงต้องเอาการหมุนหัวมาคูณก่อน
    e.set(hx, hy, headRoll, "YXZ");
    headQ.setFromEuler(e);
    faceRoot.compose(vHead.set(0, headY, lean * 0.3), headQ, sc.set(1, 1, 1));
    faceRoot.premultiply(root);
    const blinkT = (t * 0.73 + n.blink) % 4.4; // กะพริบทุก ~4.4 วินาที คนละจังหวะกัน
    let lidY = blinkT < 0.13 ? Math.max(0.08, Math.abs(blinkT - 0.065) / 0.065) : 1;
    let eyeS = 1;
    if (ht >= 0 && ht < 0.5) {
      eyeS = 1 + 0.35 * jolt; // ตาโตตอนตกใจ
      lidY = 1;
    } else if (ht >= 0 && n.react === "laugh" && ht > 0.4 && ht < 2.3) lidY = 0.16; // หัวเราะตาหยี
    else if (n.act === "greet" || n.act === "chat") lidY = Math.min(lidY, 0.72);
    const eyeX = 0.136;
    const eyeY = 0.028;
    const eyeZ = faceZ(eyeX, eyeY, 0.022);
    for (const side of [-1, 1]) {
      const j = i * 2 + (side < 0 ? 0 : 1);
      faceAt(eyeM, j, side * eyeX, eyeY, eyeZ, eyeS, eyeS * lidY, 1);
      // ประกายตาอยู่เยื้องบนซ้ายของลูกตาเสมอ (เหมือนไฟสะท้อนจุดเดียว)
      faceAt(sparkM, j, side * eyeX - 0.019, eyeY + 0.022, eyeZ + 0.032, lidY > 0.4 ? 1 : 0, lidY > 0.4 ? 1 : 0, 1);
      const bx = 0.225;
      const by = -0.085;
      faceAt(blushM, j, side * bx, by, faceZ(bx, by, 0.012), 1, 1, 1);
    }
    faceAt(noseM, i, 0, -0.035, faceZ(0, -0.035, 0.012), 1, 1, 1);
    const my = -0.125;
    faceAt(mouthM, i, 0, my, faceZ(0, my, 0.016), 1, ht >= 0 && n.react === "laugh" ? 1.5 : 1, 1);

    part(scarfM, i, 0, BODY_TOP - 0.11, 0.005, 0.06, 0, 0);
    part(tailM, i, 0.115, BODY_TOP - 0.19, 0.19, -0.14 - (walking ? Math.abs(Math.sin(n.phase)) * 0.26 : 0), 0, 0.14);
    // ชายเสื้อขอบขน สาบหน้า และกระดุมสองเม็ด
    part(hemM, i, 0, BODY_BOTTOM + 0.12, 0, lean, 0, 0);
    part(plackM, i, 0, BODY_BOTTOM + 0.44, 0.3, lean, 0, 0);
    for (let k = 0; k < 2; k++) part(buttonM, i * 2 + k, 0, BODY_BOTTOM + 0.58 - k * 0.22, 0.33, lean, 0, 0);

    // ---------- หมวกตามธีม ----------
    const hatY = headY;
    if (n.hat === 1) {
      part(beanieM, i, 0, hatY + 0.012, 0, hx, hy, headRoll);
      part(cuffM, i, 0, hatY + 0.02, 0, hx, hy, headRoll);
      part(pomM, i, 0, hatY + HEAD_R + 0.055, 0, 0, 0, 0);
      santaM.setMatrixAt(i, zero);
      antlerM.setMatrixAt(i, zero);
    } else if (n.hat === 2) {
      part(santaM, i, 0, hatY, 0, hx, hy, headRoll);
      part(cuffM, i, 0, hatY + 0.055, 0, hx, hy, headRoll);
      // ปอมปอมเกาะปลายหมวกจริง ๆ (ตำแหน่งปลายมาจากตัวรูปทรงหมวกเอง)
      part(pomM, i, santaTip[0], hatY + santaTip[1], santaTip[2], hx, hy, headRoll);
      beanieM.setMatrixAt(i, zero);
      antlerM.setMatrixAt(i, zero);
    } else if (n.hat === 3) {
      part(antlerM, i, 0, hatY + HEAD_R * 0.62, -0.03, hx, hy, headRoll);
      part(cuffM, i, 0, hatY + 0.11, 0, hx, hy, headRoll);
      beanieM.setMatrixAt(i, zero);
      santaM.setMatrixAt(i, zero);
      pomM.setMatrixAt(i, zero);
    } else {
      beanieM.setMatrixAt(i, zero);
      santaM.setMatrixAt(i, zero);
      cuffM.setMatrixAt(i, zero);
      pomM.setMatrixAt(i, zero);
      antlerM.setMatrixAt(i, zero);
    }

    // ---------- ขา: ท่อนเดียวแกว่งจากสะโพก ตอนนั่งยื่นไปข้างหน้า ----------
    for (const side of [-1, 1]) {
      const j = i * 2 + (side < 0 ? 0 : 1);
      const ph = n.phase + (side < 0 ? 0 : Math.PI);
      const swing = walking ? Math.sin(ph) * 0.62 : 0;
      const legA = swing * (1 - sit) - 1.25 * sit;
      const hx2 = side * 0.135;
      part(jointM, j, hx2, HIP_Y, 0, 0, 0, 0);
      part(legM, j, hx2, HIP_Y, 0, legA, 0, 0);
      const fy = HIP_Y - Math.cos(legA) * LEG;
      const fz = -Math.sin(legA) * LEG;
      part(bootM, j, hx2, Math.max(0.085, fy + 0.03), fz, (walking ? Math.max(0, -Math.sin(ph)) * 0.35 : 0) + legA * 0.35 * sit, 0, 0);
    }
    // ---------- แขน: สั้นป้อม ปลายเป็นถุงมือกลม ----------
    for (const side of [-1, 1]) {
      const j = i * 2 + (side < 0 ? 0 : 1);
      let ax = 0;
      let az = side * 0.34; // ยืนเฉย ๆ แขนห้อยเฉียงออกเล็กน้อย (กางมากจะดูเหมือนครีบ)
      if (walking) {
        ax = Math.sin(n.phase + (side < 0 ? Math.PI : 0)) * 0.52;
        az = side * 0.3;
      } else if (n.act === "sit") {
        ax = -0.55;
        az = side * 0.2; // นั่งแล้วเอามือวางบนตัก ไม่ใช่กางออกข้าง
      }
      else if (n.act === "photo") {
        ax = -1.4;
        az = side * -0.38;
      } else if (n.act === "chat" && side > 0) {
        if (n.t < 1.6 && n.partner && n.id < n.partner.id) {
          ax = 0;
          az = 2.6 + Math.sin(t * 9) * 0.22;
        } else ax = -0.35 - Math.abs(Math.sin(t * 2.6 + n.id)) * 0.35;
      } else if (n.act === "greet" && side > 0) {
        // โบกมือทักผู้ใช้
        ax = 0;
        az = n.t < 2.4 ? 2.6 + Math.sin(t * 10) * 0.25 : 0.34;
      } else if (n.act === "card" && side > 0) ax = -0.25;
      else if (n.act === "hit") {
        if (ht < 0.45) {
          // ยกแขนกันหน้า
          ax = -0.9 * Math.min(1, ht / 0.08);
          az = side * 0.95;
        } else if (n.react === "laugh") {
          ax = -0.62 + Math.sin(ht * 15) * 0.06; // กุมท้องหัวเราะ
          az = side * 0.1;
        } else if (n.react === "brush" && side > 0) {
          ax = -1.25;
          az = -0.35 + Math.sin(ht * 13) * 0.4; // ปัดหิมะออกจากอก
        } else if (n.react === "brush") {
          ax = -0.2;
        } else if (n.react === "throw" && side > 0) {
          if (ht < 0.95) ax = -0.4 - Math.sin(((ht - 0.45) / 0.5) * Math.PI) * 0.5; // ก้มกอบหิมะ
          else if (ht < THROW_AT) ax = -0.4 + ((ht - 0.95) / (THROW_AT - 0.95)) * 3.0; // ง้างแขนไปด้านหลัง
          else if (ht < THROW_AT + 0.22) ax = 2.6 - ((ht - THROW_AT) / 0.22) * 4.2; // เหวี่ยงไปข้างหน้า
          else ax = -1.6 + Math.min(1, (ht - THROW_AT - 0.22) / 0.5) * 1.6;
          az = 0.18;
        } else if (n.react === "throw") {
          ax = ht > 0.95 && ht < THROW_AT + 0.3 ? -0.9 : -0.2; // แขนซ้ายชี้เล็ง
        } else {
          ax = -0.9 * Math.max(0, 1 - (ht - 0.45) / 0.4);
          az = side * (0.34 + 0.63 * Math.max(0, 1 - (ht - 0.45) / 0.4));
        }
      }
      part(jointM, CAP * 2 + j, side * SHOULDER_X, SHOULDER_Y, 0, 0, 0, 0);
      part(armM, j, side * SHOULDER_X, SHOULDER_Y, 0, ax, 0, az);
      // ปลายแขน = ไหล่ + ทิศของแขน (หมุน Rz ก่อนแล้ว Rx ตามลำดับ YXZ)
      const lx = Math.sin(az) * ARM;
      const ly0 = -Math.cos(az) * ARM;
      const ly = ly0 * Math.cos(ax);
      const lz = ly0 * Math.sin(ax) * -1;
      part(mittenM, j, side * SHOULDER_X + lx * 0.94, SHOULDER_Y + ly * 0.94, -lz * 0.94, ax, 0, az);
    }
    shadowM.setMatrixAt(i, out.compose(v.set(n.x, 0.03, n.z), q.identity(), sc.set(k, 1, k)));
  }

  function writeColors(i: number, n: Npc) {
    bodyM.setColorAt(i, col.setHex(n.coat));
    headM.setColorAt(i, col.setHex(n.skin));
    hairM.setColorAt(i, col.setHex(n.hair));
    hairLongM.setColorAt(i, col.setHex(n.hair));
    for (const j of [i * 2, i * 2 + 1]) {
      legM.setColorAt(j, col.setHex(n.pants));
      bootM.setColorAt(j, col.setHex(BOOTS));
      armM.setColorAt(j, col.setHex(n.coat).multiplyScalar(0.84));
      mittenM.setColorAt(j, col.setHex(n.accent));
      eyeM.setColorAt(j, col.setHex(EYE));
      sparkM.setColorAt(j, col.setHex(0xffffff));
      blushM.setColorAt(j, col.setHex(BLUSH));
    }
    mouthM.setColorAt(i, col.setHex(EYE));
    noseM.setColorAt(i, col.setHex(n.skin).multiplyScalar(0.9));
    hemM.setColorAt(i, col.setHex(0xf7f2e6));
    plackM.setColorAt(i, col.setHex(n.coat).multiplyScalar(0.86));
    for (const j of [i * 2, i * 2 + 1]) buttonM.setColorAt(j, col.setHex(0xf2c25a));
    for (const j of [i * 2, i * 2 + 1]) jointM.setColorAt(j, col.setHex(n.pants));
    for (const j of [CAP * 2 + i * 2, CAP * 2 + i * 2 + 1]) jointM.setColorAt(j, col.setHex(n.coat).multiplyScalar(0.94));
    scarfM.setColorAt(i, col.setHex(n.accent));
    tailM.setColorAt(i, col.setHex(n.accent));
    beanieM.setColorAt(i, col.setHex(n.accent));
    cuffM.setColorAt(i, col.setHex(n.hat === 2 ? 0xf6f1e6 : n.hat === 3 ? 0x7a5436 : n.accent).multiplyScalar(n.hat === 1 ? 0.85 : 1));
    santaM.setColorAt(i, col.setHex(0xc8243b));
    pomM.setColorAt(i, col.setHex(0xf6f1e6));
    antlerM.setColorAt(i, col.setHex(0x7a5436));
    shadowM.setColorAt(i, col.setHex(0xffffff));
  }

  // ---------- ฟองคำพูดตามตำแหน่งหัว ----------
  const proj = new THREE.Vector3();
  // ขนาดชั้นซ้อนทับ: อ่านใหม่เฉพาะตอนเปลี่ยนขนาดจอ (อ่านทุกเฟรมทำให้เบราว์เซอร์ต้องจัดหน้าใหม่ทุกเฟรม)
  let ovW = 0;
  let ovH = 0;
  const measure = () => {
    ovW = opts.overlay.clientWidth;
    ovH = opts.overlay.clientHeight;
  };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(measure).observe(opts.overlay);
  function placeBubbles(dt: number) {
    if (!bubbles.length) return;
    if (!ovW) measure();
    const w = ovW;
    const h = ovH;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.t += dt;
      const n = b.npc;
      if (b.t > b.dur || !npcs.includes(n) || n.fade <= 0) {
        removeBubble(i);
        continue;
      }
      proj.set(n.x, (TOP_Y + 0.16 - (HIP_Y - SEAT_Y) * n.sitK) * n.scale, n.z);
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

  // แยกตัวที่ซ้อนกัน: คู่ที่ใกล้กันเกินความกว้างลำตัว ดันออกคนละครึ่ง (คนนั่งไม่ขยับ) ไม่ดันเข้าไปในของ
  const BODY_GAP = 0.52;
  function resolveOverlaps() {
    if (!nav) return;
    for (let a = 0; a < npcs.length; a++) {
      const A = npcs[a];
      if (A.fade < 0.2) continue;
      for (let b = a + 1; b < npcs.length; b++) {
        const B = npcs[b];
        if (B.fade < 0.2 || (A.act === "sit" && B.act === "sit")) continue;
        let dx = B.x - A.x;
        let dz = B.z - A.z;
        let d = Math.hypot(dx, dz);
        if (d >= BODY_GAP) continue;
        if (d < 1e-4) {
          dx = Math.cos(A.id);
          dz = Math.sin(A.id);
          d = 1;
        } else {
          dx /= d;
          dz /= d;
        }
        const push = BODY_GAP - (d < 1e-4 ? 0 : d);
        const aFixed = A.act === "sit";
        const bFixed = B.act === "sit";
        const ka = aFixed ? 0 : bFixed ? 1 : 0.5;
        const kb = bFixed ? 0 : aFixed ? 1 : 0.5;
        const ax = A.x - dx * push * ka;
        const az = A.z - dz * push * ka;
        const bx = B.x + dx * push * kb;
        const bz = B.z + dz * push * kb;
        if (ka && nav.free(ax, az)) {
          A.x = ax;
          A.z = az;
        }
        if (kb && nav.free(bx, bz)) {
          B.x = bx;
          B.z = bz;
        }
      }
    }
  }

  let chatTimer = 0;
  function update(dt: number, t: number, reduced: boolean) {
    if (!nav) return;
    runPlans();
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
    if (!reduced) resolveOverlaps();
    if (!reduced) {
      chatTimer -= dt;
      if (chatTimer <= 0) {
        chatTimer = 0.4;
        tryChats();
      }
    }
    const count = Math.min(npcs.length, CAP);
    let recolor = false;
    for (let i = 0; i < count; i++) {
      const n = npcs[i];
      if (n.slot !== i) {
        writeColors(i, n);
        n.slot = i;
        recolor = true;
      }
      pose(n, i, t);
    }
    if (recolor) for (const m of meshes) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    for (const m of [bodyM, headM, hairM, hairLongM, scarfM, tailM, mouthM, noseM, hemM, plackM, beanieM, cuffM, santaM, pomM, antlerM, shadowM]) m.count = count;
    for (const m of [legM, bootM, armM, mittenM, eyeM, sparkM, blushM, buttonM]) m.count = count * 2;
    jointM.count = CAP * 2 + count * 2;
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    if (reduced) while (bubbles.length) removeBubble(0);
    else placeBubbles(dt);
  }

  function applyDynamic() {
    if (!nav) return;
    // ตุ๊กตาที่คนวางสูงราว 0.7 ม. ฐานกว้างราว 0.35 ม. เท่านั้น (ย่อไว้ 0.46 เท่า)
    // เดิมกันไว้ 0.45 ม. ซึ่งกว้างกว่าตัวจริงสองเท่าครึ่ง ลานที่วางเต็มจึงตันไปหมด
    nav.setDynamic([
      ...snowmen.map((s) => ({ x: s.x, z: s.z, r: 0.26, soft: true })),
      ...houses.map((h) => ({ x: h.x, z: h.z, r: 1.9 })),
      ...groveTrees.map((g) => ({ x: g.x, z: g.z, r: 1.6 })),
    ]);
    buildPois();
    // ใครยืนทับของใหม่ (เช่น ตุ๊กตาที่เพิ่งวาง) ให้ขยับออกแล้วคิดทางใหม่
    for (const n of npcs) {
      if (n.act === "sit" || nav.free(n.x, n.z)) continue;
      const p = nav.nearestFree(n.x, n.z, 3) ?? nav.nearestFreeWalk(n.x, n.z, 6);
      if (p) {
        n.x = p.x;
        n.z = p.z;
      }
      if (n.act === "walk") requestPlan(n);
    }
  }

  // แตะโดนคนไหน: ตรวจกับลำตัวและศีรษะ (InstancedMesh ลำดับเดียวกับรายชื่อคน)
  function pickNpc(raycaster: THREE.Raycaster): number | null {
    // คนเดินไปเรื่อย ๆ ขอบเขตรวมที่ three.js จำไว้จึงเก่า ต้องคำนวณใหม่ก่อนตรวจการแตะ
    for (const m of [bodyM, headM]) {
      m.computeBoundingSphere();
      m.computeBoundingBox();
    }
    const hit = raycaster.intersectObjects([bodyM, headM], false)[0];
    if (!hit || hit.instanceId === undefined) return null;
    const n = npcs[hit.instanceId];
    return n && !n.leaving ? n.id : null;
  }
  function greetNpc(id: number, name: string) {
    const n = npcs.find((m) => m.id === id);
    if (!n || n.leaving) return;
    if (n.partner) endChat(n);
    release(n);
    const cam = (camera as THREE.PerspectiveCamera).position;
    n.act = "greet";
    n.t = 0;
    n.dur = 3.6;
    n.path = [];
    n.faceTo = Math.atan2(cam.x - n.x, cam.z - n.z);
    const who = name.trim();
    say(n, who ? `สวัสดี ${who}! ${pick(HELLO)}` : `สวัสดี! ${pick(HELLO)}`, 3.2);
  }
  let throwBack: ((x: number, y: number, z: number) => void) | null = null;
  function hitNpc(id: number, fromX: number, fromZ: number, allowThrow: boolean): HitReaction | null {
    const n = npcs.find((m) => m.id === id);
    if (!n || n.leaving || n.act === "hit") return null;
    if (n.partner) endChat(n);
    if (n.act === "sit" && n.poi) {
      release(n);
      n.x = n.poi.x;
      n.z = n.poi.z;
    }
    const r = Math.random();
    const react: HitReaction = allowThrow
      ? r < 0.32 ? "throw" : r < 0.62 ? "laugh" : r < 0.86 ? "brush" : "flinch"
      : r < 0.42 ? "laugh" : r < 0.78 ? "brush" : "flinch";
    n.act = "hit";
    n.react = react;
    n.thrown = false;
    n.t = 0;
    n.dur = react === "throw" ? 2.4 : react === "flinch" ? 1.3 : 2.6;
    n.path = [];
    n.faceTo = Math.atan2(fromX - n.x, fromZ - n.z);
    // ถูกดันถอยเล็กน้อยตามแรงก้อนหิมะ
    const dx = n.x - fromX;
    const dz = n.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    const nx = n.x + (dx / d) * 0.14;
    const nz = n.z + (dz / d) * 0.14;
    if (!nav || nav.free(nx, nz)) {
      n.x = nx;
      n.z = nz;
    }
    say(n, pick(HIT_SAY[react]), react === "throw" ? 1.6 : 2);
    return react;
  }
  function scatter(seed: string, count: number) {
    if (!nav) return [];
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
    let a = h >>> 0;
    const rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const out: { x: number; z: number }[] = [];
    for (let tries = 0; tries < 400 && out.length < count; tries++) {
      // กระจายเป็นวงรอบลาน (ใกล้บ้าง ไกลบ้าง) และห่างกันอย่างน้อย 9 เมตร
      const ang = rnd() * Math.PI * 2;
      const r = 7 + Math.sqrt(rnd()) * 42;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      if (!nav.free(x, z) || !nav.free(x + 0.5, z) || !nav.free(x - 0.5, z) || !nav.free(x, z + 0.5) || !nav.free(x, z - 0.5)) continue;
      if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 9)) continue;
      out.push({ x, z });
    }
    return out;
  }

  return {
    group,
    pick: pickNpc,
    greet: greetNpc,
    hit: hitNpc,
    onThrowBack: (fn) => {
      throwBack = fn;
    },
    bodies: () =>
      npcs
        .filter((n) => !n.leaving && n.fade > 0.5)
        .map((n) => ({ id: n.id, x: n.x, z: n.z, h: (TOP_Y - (HIP_Y - SEAT_Y) * n.sitK) * n.scale, r: 0.36 * n.scale })),
    scatterSpots: scatter,
    setOnline: (o) => {
      online = Math.max(0, o);
      sync();
    },
    setLimit: (max) => {
      const m = Math.max(0, Math.round(max));
      MAX = small ? Math.ceil(m / 2) : m;
      MIN = small ? 6 : 8;
      sync();
    },
    buildNav: (roots, skip) => {
      const g = createNavGrid({ walkLimit: 55.2, preferred: preferredWalk });
      g.rasterize(roots, skip);
      g.stampSolid(0, 0, 2.7); // โคนต้นและผ้าคลุม
      nav = g;
      applyDynamic();
      sync();
    },
    setObstacles: (sm, hs, tr) => {
      snowmen = sm;
      houses = hs;
      groveTrees = tr ?? groveTrees;
      applyDynamic();
    },
    setWishes: (list) => {
      wishes = list
        .map((w) => w.trim())
        .filter((w) => w.length >= 4 && w.length <= 40)
        .slice(0, 60);
    },
    update,
    count: () => npcs.filter((n) => !n.leaving).length,
    list: () => npcs.map((n) => ({ x: +n.x.toFixed(2), z: +n.z.toFixed(2), yaw: +n.yaw.toFixed(2), act: n.act, hat: n.hat, longHair: n.longHair, poi: n.poi?.kind ?? null, free: nav ? nav.free(n.x, n.z) : true })),
    navFree: (x, z) => (nav ? nav.free(x, z) : true),
    navFreeWalk: (x, z) => (nav ? nav.freeWalk(x, z) : true),
    navNearestFree: (x, z, r) => (nav ? nav.nearestFreeWalk(x, z, r) : { x, z }),
    dispose: () => {
      geos.forEach((g) => g.dispose());
      [clothMat, skinMat, knitMat, hairMat, shadowMat, eyeMat, sparkMat, blushMat].forEach((m) => m.dispose());
      shadowTex.dispose();
      meshes.forEach((m) => m.dispose());
      layer.remove();
    },
  };
}
