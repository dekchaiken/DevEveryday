// วางของตกแต่งหนึ่งชิ้นบนตุ๊กตาที่ปั้น ใช้ร่วมกันระหว่างลานปั้นกับหมู่บ้าน ของจึงอยู่ตรงเดียวกันทั้งสองที่
import * as THREE from "three";
import { surfaceFrame } from "@/lib/christmas/sculpt";
import { propSpec, type Item } from "@/lib/christmas/villageWork";

const basis = new THREE.Matrix4();

export function placeProp(obj: THREE.Object3D, it: Item) {
  const spec = propSpec(it.k);
  obj.position.set(it.x, it.y, it.z);
  obj.scale.setScalar(it.sc);
  if (spec?.align === "out") {
    // ของแนบผิว (ตา จมูก กระดุม) วาดไว้หันหน้าทาง +Z และหัวขึ้นทาง +Y
    // จัดให้ +Z ชี้ออกจากผิว และ +Y ชี้ขึ้นฟ้าเท่าที่ผิวตรงนั้นจะยอม จมูกจึงยื่นออก กระดุมเรียงลงตามตัว
    const f = surfaceFrame(it.nx, it.ny, it.nz);
    basis.set(f.ux, f.vx, it.nx, 0, f.uy, f.vy, it.ny, 0, f.uz, f.vz, it.nz, 0, 0, 0, 0, 1);
    obj.quaternion.setFromRotationMatrix(basis);
    obj.rotateZ(it.rot);
  } else {
    // ตั้งตรงเสมอ หันหน้าออกตามทิศผิวในแนวนอน (ผ้าพันคอ แขน หมวก)
    obj.rotation.set(0, Math.atan2(it.nx, it.nz) + it.rot, 0);
  }
  // เอียงหน้า/หลังตามที่ผู้ใช้ปรับ แล้วยกห่างหรือกดจมตามแนวตั้งฉากกับผิว
  if (it.tl) obj.rotateX(it.tl);
  if (it.lf) obj.position.addScaledVector(lift.set(it.nx, it.ny, it.nz).normalize(), it.lf);
}
const lift = new THREE.Vector3();
