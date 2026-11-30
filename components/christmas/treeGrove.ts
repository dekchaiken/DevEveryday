// ต้นที่แขวนเต็มไปแล้ว ยืนเรียงอยู่ด้านหลังต้นที่กำลังแขวน
//
// พอต้นหนึ่งครบ 999 ลูก ห้องจะปลูกต้นใหม่แล้วแขวนต่อ ต้นเก่ายังอยู่เป็นอนุสรณ์
// คำอวยพรทุกใบยังเก็บไว้ครบในฐานข้อมูล (เปิดดูได้ในประวัติ) แต่ฉากไม่ได้วาดทีละลูก
// เพราะ 999 ลูกต่อต้นคูณหลายต้นจะหนักเกินไป จึงประดับด้วยลูกบอลชุดย่อที่สุ่มแบบคงที่
// ให้เห็นว่าเต็มแน่น ๆ โดยใช้สามเหลี่ยมแค่ไม่กี่หมื่น

import * as THREE from "three";
import { buildTreeModel, type TreeModel, type TreeVariant } from "./treeModel";

export type TreeGrove = {
  group: THREE.Group;
  setRounds: (n: number) => void;
  update: (t: number, reduced: boolean) => void;
  dispose: () => void;
};

// จุดยืนของต้นที่เต็มแล้ว: เรียงออกจากกลางลานไปด้านหลัง สลับซ้ายขวา
// ค่าพวกนี้ปรับได้ถ้าไปทับของอื่นในลาน
const SPOTS: [number, number][] = [
  [-6.6, -7.2],
  [6.6, -7.2],
  [-12.4, -9.4],
  [12.4, -9.4],
  [-18.0, -12.2],
  [18.0, -12.2],
];
const MAX_SHOWN = SPOTS.length;
const SCALE = 0.52;
const BALLS = 150; // ลูกประดับต่อหนึ่งต้น (ไม่ใช่ 999 ลูกจริง แค่ให้ดูเต็ม)
const BALL_COLORS = [0xf5c542, 0xdc2643, 0x7dd3fc, 0x86efac, 0xf9a8d4, 0xffffff, 0xc084fc, 0xfb923c];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

export function createTreeGrove(opts: { variant: TreeVariant; glowTex: THREE.Texture; small: boolean }): TreeGrove {
  const group = new THREE.Group();
  group.name = "grove";
  const built: { model: TreeModel; balls: THREE.InstancedMesh; holder: THREE.Group }[] = [];
  let shown = 0;

  // ลูกประดับใช้รูปทรงกับวัสดุชุดเดียวกันทุกต้น จึงเสียคำสั่งวาดต้นละหนึ่งครั้งเท่านั้น
  const ballGeo = new THREE.SphereGeometry(0.075, 8, 6);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.25 });

  function buildOne(index: number) {
    const holder = new THREE.Group();
    const [x, z] = SPOTS[index];
    holder.position.set(x, 0, z);
    holder.scale.setScalar(SCALE);
    // หันหน้าเข้าหากลางลานเล็กน้อย ให้ดูเป็นหมู่ไม่ใช่แถวตรง
    holder.rotation.y = Math.atan2(-x, -z) * 0.35;

    const model = buildTreeModel({ variant: opts.variant, small: true, glowTex: opts.glowTex, starLight: false, mini: true });
    holder.add(model.group);

    // ลูกบอลประดับกระจายบนผิวกรวยของต้น สุ่มแบบคงที่ตามลำดับต้น ทุกเครื่องเห็นเหมือนกัน
    const r = rng(1000 + index * 77);
    const balls = new THREE.InstancedMesh(ballGeo, ballMat, BALLS);
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    for (let i = 0; i < BALLS; i++) {
      const h = 0.08 + r() * 0.86; // สัดส่วนความสูงบนต้น
      const ang = r() * Math.PI * 2;
      const y = 0.5 + h * 6.4;
      const rad = (1 - h) * 2.45 + 0.25;
      m.makeTranslation(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
      balls.setMatrixAt(i, m);
      balls.setColorAt(i, col.setHex(BALL_COLORS[Math.floor(r() * BALL_COLORS.length)]));
    }
    balls.instanceMatrix.needsUpdate = true;
    if (balls.instanceColor) balls.instanceColor.needsUpdate = true;
    balls.castShadow = false;
    holder.add(balls);

    group.add(holder);
    built.push({ model, balls, holder });
  }

  // สร้างเท่าที่ต้องใช้ ไม่สร้างล่วงหน้าทั้งหมด
  function setRounds(n: number) {
    const want = Math.max(0, Math.min(MAX_SHOWN, n));
    while (built.length < want) buildOne(built.length);
    shown = want;
    built.forEach((b, i) => (b.holder.visible = i < shown));
  }

  function update(t: number, reduced: boolean) {
    for (let i = 0; i < shown; i++) built[i].model.update(t, reduced);
  }

  function dispose() {
    for (const b of built) b.model.dispose();
    ballGeo.dispose();
    ballMat.dispose();
    group.clear();
    built.length = 0;
  }

  return { group, setRounds, update, dispose };
}
