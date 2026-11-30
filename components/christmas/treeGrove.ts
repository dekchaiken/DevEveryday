// ต้นที่แขวนเต็มไปแล้ว ยืนเรียงอยู่ด้านหลังต้นที่กำลังแขวน
//
// พอต้นหนึ่งครบ 999 ลูก ห้องจะปลูกต้นใหม่แล้วแขวนต่อ ต้นเก่ายังอยู่เป็นอนุสรณ์
// คำอวยพรทุกใบยังเก็บไว้ครบในฐานข้อมูล (เปิดดูได้ในประวัติ) แต่ฉากไม่ได้วาดทีละลูก
// เพราะ 999 ลูกต่อต้นคูณหลายต้นจะหนักเกินไป จึงประดับด้วยลูกบอลชุดย่อที่สุ่มแบบคงที่
// ให้เห็นว่าเต็มแน่น ๆ โดยใช้สามเหลี่ยมแค่ไม่กี่หมื่น

import * as THREE from "three";
import { buildTreeModel, type TreeModel, type TreeVariant } from "./treeModel";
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
// เหมือนสวนสนที่ค่อย ๆ งอกขึ้นข้างต้นหลัก ไม่บังต้นและไม่ขวางทางเดิน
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
const SCALE = 0.52;
const BALLS = 150; // ลูกประดับต่อหนึ่งต้น (ไม่ใช่ 999 ลูกจริง แค่ให้ดูเต็ม)
const BALL_COLORS = [0xf5c542, 0xdc2643, 0x7dd3fc, 0x86efac, 0xf9a8d4, 0xffffff, 0xc084fc, 0xfb923c];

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
  const built: { model: TreeModel; balls: THREE.InstancedMesh; holder: THREE.Group; plaque: THREE.Mesh }[] = [];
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

    // ป้ายทองหน้าต้น บอกว่าต้นนี้ครบแล้ว หันเข้าหากลางลานเสมอ
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.92), new THREE.MeshBasicMaterial({ map: plaqueTexture(index + 1), transparent: true, depthWrite: false }));
    const toCenter = Math.atan2(-x, -z);
    plaque.position.set(x + Math.sin(toCenter) * 1.5, 1.45, z + Math.cos(toCenter) * 1.5);
    plaque.rotation.y = toCenter;
    plaque.renderOrder = 2;
    group.add(plaque);

    built.push({ model, balls, holder, plaque });
  }

  // สร้างเท่าที่ต้องใช้ ไม่สร้างล่วงหน้าทั้งหมด
  function setRounds(n: number) {
    const want = Math.max(0, Math.min(MAX_SHOWN, n));
    while (built.length < want) buildOne(built.length);
    shown = want;
    built.forEach((b, i) => {
      b.holder.visible = i < shown;
      b.plaque.visible = i < shown;
    });
  }

  function update(t: number, reduced: boolean) {
    for (let i = 0; i < shown; i++) built[i].model.update(t, reduced);
  }

  function dispose() {
    for (const b of built) {
      b.model.dispose();
      b.plaque.geometry.dispose();
      const pm = b.plaque.material as THREE.MeshBasicMaterial;
      pm.map?.dispose();
      pm.dispose();
    }
    ballGeo.dispose();
    ballMat.dispose();
    group.clear();
    built.length = 0;
  }

  return { group, setRounds, update, dispose };
}
