// ต้นที่แขวนเต็มไปแล้ว ยืนเรียงอยู่ด้านหลังต้นที่กำลังแขวน
//
// พอต้นหนึ่งครบ 999 ลูก ห้องจะปลูกต้นใหม่แล้วแขวนต่อ ต้นเก่ายังอยู่เป็นอนุสรณ์
// คำอวยพรทุกใบยังเก็บไว้ครบในฐานข้อมูล (เปิดดูได้ในประวัติ) แต่ฉากไม่ได้วาดทีละลูก
//
// ต้นพวกนี้เป็นฉากหลัง ไม่ใช่พระเอก จึงทำให้เบาที่สุดเท่าที่ยังสวย:
//   - ไม่ใช้โมเดลต้นจริง (ต้นจริงหนึ่งต้นคือเมชกว่า 60 ชิ้นและแปดหมื่นสามเหลี่ยม
//     หกต้นกินไปเกือบห้าแสนสามเหลี่ยมกับสี่ร้อยคำสั่งวาด มากกว่าต้นหลักที่แขวนเต็ม 999 ลูกอีก)
//     เปลี่ยนเป็นกรวยซ้อนชั้นที่รวมเป็นรูปทรงเดียว แล้ววาดทุกต้นด้วยคำสั่งเดียวแบบ instanced
//   - ลูกประดับทุกต้นรวมอยู่ใน instanced mesh เดียวกันหมด
//   - ไม่มีไฟจุด ไม่มีเงา ไม่มีอนิเมชันต่อเฟรม

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeCanvasTexture } from "./giantSign";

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
const BALLS = 44; // ลูกประดับต่อต้น (พอให้ดูเต็ม ไม่ใช่ 999 ลูกจริง)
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

// ต้นสนแบบกรวยซ้อนชั้น รวมทุกชิ้นเป็นรูปทรงเดียว (ใบ ลำต้น และขอบหิมะแยกวัสดุ)
// สูงราว 3.9 หน่วย เล็กกว่าต้นหลักชัดเจน แต่ยังอ่านออกว่าเป็นต้นคริสต์มาส
function coneTreeGeometry() {
  const tiers = [
    { y: 0.62, r: 1.28, h: 1.25 },
    { y: 1.44, r: 1.0, h: 1.1 },
    { y: 2.16, r: 0.72, h: 0.95 },
    { y: 2.78, r: 0.44, h: 0.8 },
  ];
  const leafParts: THREE.BufferGeometry[] = [];
  const snowParts: THREE.BufferGeometry[] = [];
  for (const t of tiers) {
    const c = new THREE.ConeGeometry(t.r, t.h, 10, 1);
    c.translate(0, t.y + t.h / 2, 0);
    leafParts.push(c);
    // ขอบหิมะบาง ๆ ที่ฐานของแต่ละชั้น ทำให้ดูเป็นต้นในหิมะ ไม่แบนทื่อ
    const s = new THREE.ConeGeometry(t.r * 1.03, t.h * 0.26, 10, 1, true);
    s.translate(0, t.y + t.h * 0.13, 0);
    snowParts.push(s);
  }
  const trunk = new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8);
  trunk.translate(0, 0.35, 0);
  // ดาวบนยอด รวมเข้าไปในชั้นใบเลย จะได้ไม่เปลืองคำสั่งวาดเพิ่ม
  const star = new THREE.OctahedronGeometry(0.2, 0);
  star.translate(0, 3.72, 0);
  // รวมรูปทรงได้ต่อเมื่อทุกชิ้นมีหรือไม่มีดัชนีเหมือนกันหมด
  // กรวยมีดัชนี แต่ทรงแปดหน้า (ดาว) ไม่มี จึงถอดดัชนีออกให้เหมือนกันก่อนรวม
  const flat = (list: THREE.BufferGeometry[]) =>
    list.map((g) => {
      if (!g.index) return g;
      const n = g.toNonIndexed();
      g.dispose();
      return n;
    });
  return {
    leaf: mergeGeometries(flat([...leafParts, star]), false)!,
    trunk,
    snow: mergeGeometries(flat(snowParts), false)!,
  };
}

export function createTreeGrove(): TreeGrove {
  const group = new THREE.Group();
  group.name = "grove";

  const { leaf, trunk, snow } = coneTreeGeometry();
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1f7a4d, roughness: 0.85, metalness: 0.02, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4128, roughness: 0.9 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fb, roughness: 0.8 });
  const ballGeo = new THREE.SphereGeometry(0.1, 6, 4);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.3 });

  // หนึ่ง instanced mesh ต่อหนึ่งวัสดุ ครอบคลุมทุกต้นรวมกัน
  const parts: THREE.InstancedMesh[] = [
    new THREE.InstancedMesh(leaf, leafMat, MAX_SHOWN),
    new THREE.InstancedMesh(trunk, trunkMat, MAX_SHOWN),
    new THREE.InstancedMesh(snow, snowMat, MAX_SHOWN),
  ];
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, MAX_SHOWN * BALLS);
  for (const m of [...parts, balls]) {
    m.count = 0;
    m.castShadow = false;
    m.receiveShadow = false;
    group.add(m);
  }

  // เขียนตำแหน่งของทุกต้นไว้ล่วงหน้าครั้งเดียว แล้วใช้ count คุมว่าจะโชว์กี่ต้น
  const mat = new THREE.Matrix4();
  const col = new THREE.Color();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  SPOTS.forEach(([x, z], i) => {
    // หันเยื้อง ๆ กันเล็กน้อยและสูงไม่เท่ากันนิดหน่อย ให้ดูเป็นหมู่ไม่ใช่แถวตรง
    const r = rng(500 + i * 31);
    const yaw = Math.atan2(-x, -z) * 0.4 + (r() - 0.5) * 0.5;
    const s = 0.92 + r() * 0.22;
    q.setFromAxisAngle(up, yaw);
    pos.set(x, 0, z);
    scl.setScalar(s);
    mat.compose(pos, q, scl);
    for (const m of parts) m.setMatrixAt(i, mat);

    for (let b = 0; b < BALLS; b++) {
      const h = 0.1 + r() * 0.78;
      const ang = r() * Math.PI * 2;
      const rad = (1 - h) * 1.2 + 0.12;
      pos.set(x + Math.cos(ang) * rad * s, (0.7 + h * 2.6) * s, z + Math.sin(ang) * rad * s);
      scl.setScalar(s);
      mat.compose(pos, q, scl);
      balls.setMatrixAt(i * BALLS + b, mat);
      balls.setColorAt(i * BALLS + b, col.setHex(BALL_COLORS[Math.floor(r() * BALL_COLORS.length)]));
    }
  });
  for (const m of parts) m.instanceMatrix.needsUpdate = true;
  balls.instanceMatrix.needsUpdate = true;
  if (balls.instanceColor) balls.instanceColor.needsUpdate = true;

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
    const want = Math.max(0, Math.min(MAX_SHOWN, n));
    for (const m of parts) m.count = want;
    balls.count = want * BALLS;
    for (let i = 0; i < want; i++) plaqueFor(i).visible = true;
    for (let i = want; i < plaques.length; i++) if (plaques[i]) plaques[i].visible = false;
  }

  // ต้นเหล่านี้เป็นฉากหลังนิ่ง ๆ ไม่มีอะไรต้องขยับต่อเฟรม
  function update() {}

  function dispose() {
    leaf.dispose();
    trunk.dispose();
    snow.dispose();
    ballGeo.dispose();
    leafMat.dispose();
    trunkMat.dispose();
    snowMat.dispose();
    ballMat.dispose();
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
