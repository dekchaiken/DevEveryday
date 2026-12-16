// กล้องเดินเล่นในโหมดปาหิมะ: มุมมองระดับสายตา เดินด้วยจอยสติ๊ก (มือถือ) หรือ WASD/ลูกศร (คอม)
// ลากบนจอเพื่อหันมอง ชนกับของในฉากด้วยแผนที่เดินได้ชุดเดียวกับผู้คนในลาน จึงไม่เดินทะลุต้นไม้ ม้านั่ง หรือซุ้ม
import * as THREE from "three";

export type SnowWalker = {
  start: (from: THREE.Vector3) => { pos: THREE.Vector3; tgt: THREE.Vector3 }; // จุดเริ่มต้นและจุดมอง (ไว้ให้กล้องบินไปก่อน)
  at: () => { x: number; z: number };
  update: (dt: number, t: number) => void; // เขียนตำแหน่งกล้องและจุดมองทุกเฟรม
  look: (dxPx: number, dyPx: number) => void;
  setStick: (x: number, y: number) => void; // -1..1 (y บวก = เดินหน้า)
  key: (code: string, down: boolean) => boolean; // คืน true ถ้าเป็นปุ่มที่ใช้เดิน
  clearKeys: () => void;
};

const EYE = 1.72;
const SPEED = 4.6; // เมตร/วินาที
// แผนที่เดินได้ขยายขอบของใหญ่ไว้แล้วเท่าครึ่งความกว้างไหล่ ตรงนี้จึงเผื่อแค่กันกล้องเฉียดผิวของ
// (เดิมเผื่อ 0.32 ม. ซึ่งเป็นการกันซ้ำสองชั้น ทางแคบ ๆ อย่างช่องระหว่างตุ๊กตาจึงเดินไม่ผ่าน)
const RADIUS = 0.18;
const LIMIT = 53.5;
const STUCK_MS = 1500; // จมอยู่ในของนานเท่านี้ = ออกเองไม่ได้ ให้ย้ายไปที่ว่างใกล้สุด

export function createSnowWalker(opts: {
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
  free: (x: number, z: number) => boolean;
  // ที่ว่างใกล้ที่สุด ใช้ตอนผู้เล่นโดนของที่วางใหม่ล้อมจนขยับไม่ได้
  rescue?: (x: number, z: number) => { x: number; z: number } | null;
  small: boolean;
}): SnowWalker {
  const { camera, target } = opts;
  let x = 0;
  let z = 11;
  let yaw = Math.PI;
  let pitch = 0.06;
  let vx = 0;
  let vz = 0;
  let stepPhase = 0;
  const stick = { x: 0, y: 0 };
  const keys = new Set<string>();
  let stuckFor = 0;
  const ok = (px: number, pz: number) => {
    if (Math.hypot(px, pz) > LIMIT) return false;
    // ตรวจรอบตัวเล็กน้อย กันกล้องจมเข้าไปในของ
    return opts.free(px, pz) && opts.free(px + RADIUS, pz) && opts.free(px - RADIUS, pz) && opts.free(px, pz + RADIUS) && opts.free(px, pz - RADIUS);
  };
  const fwd = () => ({ fx: Math.sin(yaw), fz: Math.cos(yaw) });

  function apply(bob: number) {
    const { fx, fz } = fwd();
    camera.position.set(x, EYE + bob, z);
    const cp = Math.cos(pitch);
    target.set(x + fx * cp * 10, EYE + bob + Math.sin(pitch) * 10, z + fz * cp * 10);
    camera.lookAt(target);
  }

  return {
    start: (from) => {
      // เริ่มที่ลานหน้าต้นไม้ฝั่งเดียวกับที่กล้องอยู่ หันหน้าเข้าหาต้น
      let dx = from.x;
      let dz = from.z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d;
      dz /= d;
      let found = false;
      stuckFor = 0;
      for (const r of [11, 12.5, 14, 9.5, 16, 18, 20, 23]) {
        for (const off of [0, 0.25, -0.25, 0.5, -0.5]) {
          const a = Math.atan2(dz, dx) + off;
          const px = Math.cos(a) * r;
          const pz = Math.sin(a) * r;
          if (ok(px, pz)) {
            x = px;
            z = pz;
            found = true;
            break;
          }
        }
        if (found) break;
      }
      if (!found) {
        // ทุกวงที่ลองมีของวางเต็ม: ขอที่ว่างที่ใกล้ที่สุดจากแผนที่เดินได้ตรง ๆ
        const safe = opts.rescue?.(dx * 12, dz * 12);
        x = safe ? safe.x : dx * 12;
        z = safe ? safe.z : dz * 12;
      }
      yaw = Math.atan2(-x, -z);
      pitch = 0.1;
      vx = 0;
      vz = 0;
      const pos = new THREE.Vector3(x, EYE, z);
      const { fx, fz } = fwd();
      const cp = Math.cos(pitch);
      const tgt = new THREE.Vector3(x + fx * cp * 10, EYE + Math.sin(pitch) * 10, z + fz * cp * 10);
      return { pos, tgt };
    },
    update: (dt, t) => {
      void t;
      // ทิศที่อยากเดิน: จอยสติ๊ก + ปุ่ม (ไปข้างหน้า/ถอย และเดินข้าง)
      let mf = stick.y;
      let ms = stick.x;
      if (keys.has("KeyW") || keys.has("ArrowUp")) mf += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) mf -= 1;
      if (keys.has("KeyD")) ms += 1;
      if (keys.has("KeyA")) ms -= 1;
      // ลูกศรซ้ายขวา = หันตัว
      if (keys.has("ArrowLeft")) yaw += dt * 1.9;
      if (keys.has("ArrowRight")) yaw -= dt * 1.9;
      const len = Math.hypot(mf, ms);
      if (len > 1) {
        mf /= len;
        ms /= len;
      }
      const { fx, fz } = fwd();
      const rx = -fz;
      const rz = fx;
      const wantX = (fx * mf + rx * ms) * SPEED;
      const wantZ = (fz * mf + rz * ms) * SPEED;
      // เร่ง/หยุดนุ่ม ๆ ไม่กระชาก
      const k = Math.min(1, dt * 9);
      vx += (wantX - vx) * k;
      vz += (wantZ - vz) * k;
      const px = x;
      const pz = z;
      const nx = x + vx * dt;
      const nz = z + vz * dt;
      const want = Math.hypot(wantX, wantZ) > 0.2;
      // ยืนอยู่ในที่ที่เดินไม่ได้อยู่แล้ว (มีคนวางตุ๊กตาทับ หรือโผล่มาในมุมแคบ):
      // ปล่อยให้เดินออกมาได้ก่อน ไม่งั้นจะค้างอยู่กับที่ตลอดไป
      const stuckHere = !ok(x, z);
      if (stuckHere || ok(nx, nz)) {
        x = nx;
        z = nz;
      } else if (ok(nx, z)) {
        x = nx;
        vz *= 0.5;
      } else if (ok(x, nz)) {
        z = nz;
        vx *= 0.5;
      } else {
        vx = 0;
        vz = 0;
      }
      // ยืนจมอยู่ในของแล้วยังออกไม่ได้สักที (เช่น มีคนวางบ้านทับจุดที่ยืนอยู่พอดี)
      // ย้ายไปที่ว่างใกล้สุด — เฉพาะกรณีนี้เท่านั้น การเดินชนของเฉย ๆ ไม่นับ ไม่งั้นจะโดนดึงตัวตอนเดินชนกำแพง
      if (stuckHere && want && Math.hypot(x - px, z - pz) < SPEED * dt * 0.2) stuckFor += dt * 1000;
      else if (!stuckHere) stuckFor = 0;
      if (stuckFor > STUCK_MS) {
        stuckFor = 0;
        const safe = opts.rescue?.(x, z);
        if (safe) {
          x = safe.x;
          z = safe.z;
          vx = 0;
          vz = 0;
        }
      }
      const sp = Math.hypot(vx, vz);
      stepPhase += sp * dt * 2.1;
      const bob = opts.small ? 0 : Math.sin(stepPhase * Math.PI * 2) * 0.025 * Math.min(1, sp / SPEED);
      apply(bob);
    },
    at: () => ({ x, z }),
    look: (dx, dy) => {
      const s = opts.small ? 0.0062 : 0.0042;
      yaw -= dx * s;
      pitch = Math.max(-0.75, Math.min(0.55, pitch - dy * s));
    },
    setStick: (sx, sy) => {
      stick.x = Math.max(-1, Math.min(1, sx));
      stick.y = Math.max(-1, Math.min(1, sy));
    },
    key: (code, down) => {
      if (!["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) return false;
      if (down) keys.add(code);
      else keys.delete(code);
      return true;
    },
    clearKeys: () => {
      keys.clear();
      stick.x = 0;
      stick.y = 0;
    },
  };
}
