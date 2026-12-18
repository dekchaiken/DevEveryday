// สร้างโมเดลตุ๊กตาที่ปั้นเอง จากข้อมูล Build (ก้อนหิมะ + ของตกแต่ง)
// ใช้ทั้งในหน้าปั้นและในหมู่บ้าน จึงต้องสร้างซ้ำได้ถูกและเร็ว
import * as THREE from "three";
import { ballCenterY, type Build, type BuildItem } from "@/lib/christmas/village";
import { buildProp, disposeProp, propSpec, snapBall, snapPhi } from "./villageProps";

// ของตกแต่งทุกชิ้นวาดไว้สำหรับก้อนหิมะรัศมีประมาณนี้
const REF_R = 0.24;

let snowGeo: THREE.SphereGeometry | null = null;
let snowMat: THREE.Material | null = null;

// ก้อนหิมะใช้รูปทรงรัศมี 1 ก้อนเดียวแล้วย่อขยายเอา จึงไม่ต้องสร้างรูปทรงใหม่ทุกขนาด
function snowBall(): { geo: THREE.SphereGeometry; mat: THREE.Material } {
  if (!snowGeo) {
    snowGeo = new THREE.SphereGeometry(1, 30, 20);
    snowGeo.userData.shared = true;
  }
  if (!snowMat) {
    snowMat = new THREE.MeshPhysicalMaterial({
      color: 0xfdfdff,
      roughness: 0.68,
      sheen: 0.6,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xdcecff),
    });
    snowMat.userData.shared = true;
  }
  return { geo: snowGeo, mat: snowMat };
}

// จุดบนผิวก้อนและทิศตั้งฉากกับผิว ณ มุมที่กำหนด
export function surfacePoint(balls: number[], it: { b: number; th: number; ph: number }, out = new THREE.Vector3()): { pos: THREE.Vector3; normal: THREE.Vector3 } {
  const b = Math.min(balls.length - 1, Math.max(0, it.b));
  const r = balls[b] ?? 0.3;
  const sp = Math.sin(it.ph);
  const normal = new THREE.Vector3(sp * Math.sin(it.th), Math.cos(it.ph), sp * Math.cos(it.th));
  out.copy(normal).multiplyScalar(r).setY(out.y + ballCenterY(balls, b));
  return { pos: out, normal };
}

// วางของตกแต่งหนึ่งชิ้นให้ถูกตำแหน่งและมุมบนตัวตุ๊กตา
export function placeItem(obj: THREE.Object3D, balls: number[], it: BuildItem) {
  const spec = propSpec(it.k);
  // ดูดเข้าช่วงที่ของชิ้นนี้ควรอยู่เสมอ (หมวกบนหัว ผ้าพันคอที่คอ) ทั้งตอนวางและตอนแสดงผล
  const { pos, normal } = surfacePoint(balls, { ...it, b: snapBall(it.k, it.b, balls.length), ph: snapPhi(it.k, it.ph) });
  obj.position.copy(pos);
  obj.scale.setScalar(it.sc);
  if (spec?.align === "axis") {
    // ของที่สมมาตรรอบตัว (ผ้าพันคอ แขน ที่ปิดหู) วางกลางแกนก้อน ที่ความสูงตามมุมที่แปะ
    const b = Math.min(balls.length - 1, Math.max(0, snapBall(it.k, it.b, balls.length)));
    const r = balls[b] ?? 0.3;
    obj.position.set(0, ballCenterY(balls, b) + Math.cos(snapPhi(it.k, it.ph)) * r, 0);
    obj.rotation.set(0, it.th + it.rot, 0);
    // ของพวกนี้วาดไว้สำหรับก้อนขนาดอ้างอิง ถ้าก้อนใหญ่กว่านั้นจะจมหายเข้าไปในก้อน
    // จึงขยายตามขนาดก้อนที่เกาะอยู่เสมอ
    obj.scale.setScalar(it.sc * (r / REF_R));
    return;
  }
  if (spec?.align === "out") {
    // ปักออกตั้งฉากกับผิว เช่น จมูกหรือกระดุม
    const up = new THREE.Vector3(0, 1, 0);
    obj.quaternion.setFromUnitVectors(up, normal);
    obj.rotateY(it.rot);
  } else {
    // ตั้งตรงเสมอ หันหน้าออกตามมุมที่แปะ เช่น หมวกหรือของห้อย
    obj.rotation.set(0, it.th + it.rot, 0);
    const rb = balls[Math.min(balls.length - 1, Math.max(0, snapBall(it.k, it.b, balls.length)))] ?? REF_R;
    // โตตามก้อนครึ่งทาง ก้อนใหญ่ของก็ใหญ่ขึ้นบ้างแต่ไม่ถึงกับล้นตัว
    obj.scale.setScalar(it.sc * (0.5 + 0.5 * (rb / REF_R)));
    // ของที่ตั้งตรงมีจุดกำเนิดอยู่ที่ฐาน ถ้าวางบนผิวโค้งด้านข้างจะดูจมเข้าไป
    // จึงขยับออกตามแนวตั้งฉากนิดหนึ่งให้ฐานแตะผิวพอดี
    obj.position.addScaledVector(normal, 0.02 * it.sc);
  }
}

export type BuildModel = THREE.Group & { userData: { top: number } };

// สร้างตุ๊กตาทั้งตัว คืนกลุ่มที่ฐานอยู่ที่ y = 0
export function buildDoll(build: Build): BuildModel {
  const root = new THREE.Group() as BuildModel;
  root.name = "build-doll";
  const { geo, mat } = snowBall();
  build.balls.forEach((r, i) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.setScalar(r);
    m.position.y = ballCenterY(build.balls, i);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  });
  for (const it of build.items) {
    if (!propSpec(it.k)) continue;
    const p = buildProp(it.k);
    placeItem(p, build.balls, it);
    root.add(p);
  }
  root.userData.top = build.balls.length ? ballCenterY(build.balls, build.balls.length - 1) + build.balls[build.balls.length - 1] : 0;
  return root;
}

export function disposeDoll(o: THREE.Object3D) {
  disposeProp(o);
}
