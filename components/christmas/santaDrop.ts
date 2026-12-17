// ของขวัญที่ซานตาโปรยลงมาระหว่างบิน: ร่อนลงด้วยร่มชูชีพเล็ก ๆ แล้ววางอยู่บนลานให้เก็บ
//
// ทุกอย่างคำนวณจากเวลาเซิร์ฟเวอร์ล้วน ๆ (ไม่มีการสุ่มสด) คนทุกคนในห้องเดียวกัน
// จึงเห็นของขวัญตกที่เดิมและเวลาเดียวกัน ส่วนการเก็บเป็นของแต่ละเครื่อง
// (เหมือนล่าของขวัญประจำวัน) จึงไม่ต้องแย่งกันและไม่ต้องคุยกับเซิร์ฟเวอร์เพิ่ม
import * as THREE from "three";
import { FLIGHT_DURATION_MS, FLIGHT_PERIOD_MS, sleighPointAt } from "./sleighFlight";

// จังหวะที่ปล่อยของขวัญ คิดเป็นสัดส่วนของเส้นทางบิน (เว้นหัวท้ายไว้ให้เข้าและออกจอ)
const RELEASE_AT = [0.17, 0.3, 0.43, 0.56, 0.69, 0.82];
const FALL_MS = 4200; // เวลาร่อนจากฟ้าถึงพื้น
const LINGER_MS = 75000; // วางอยู่บนพื้นให้เก็บนานเท่าไรหลังบินจบ
const FADE_MS = 2500;
// ของขวัญต้องตกในลานที่คนเดินถึง ไม่ใช่ทุ่งหิมะนอกลานที่ไม่มีใครไป
const LAND_MIN_R = 11;
const LAND_MAX_R = 33;

const BOX = [0xc8323f, 0x2f8a5a, 0x3f74b8, 0xd9a93a, 0x8b5cf6, 0xe0607e];
const RIBBON = [0xf5e6b8, 0xf6f1e6, 0xf5c542, 0xc8323f, 0xf6f1e6, 0xfff0c4];

export type SantaDropItem = { x: number; z: number; found: boolean; landed: boolean };
export type SantaDrop = {
  group: THREE.Group;
  // คืนค่าดัชนีของขวัญที่เพิ่งถึงพื้นในเฟรมนี้ (ไว้เล่นเสียง) และจำนวนที่ยังเก็บได้
  update: (serverMs: number, dt: number) => { landedNow: number[]; active: number };
  pick: (ray: THREE.Raycaster) => number | null;
  collect: (i: number) => THREE.Vector3 | null;
  setFound: (keys: string[]) => void;
  keyOf: (i: number) => string | null;
  items: () => SantaDropItem[];
  dispose: () => void;
};

// สุ่มแบบคงที่จากเลขชุดเดียว ใครเปิดเมื่อไรก็ได้ผลเดียวกัน
function rngOf(seed: number) {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function buildSantaDrop(opts: { glowTex: THREE.Texture; free: (x: number, z: number) => boolean }): SantaDrop {
  const group = new THREE.Group();
  group.name = "santa-drop";

  // รูปทรงและวัสดุใช้ร่วมกันทุกกล่อง สร้างครั้งเดียว
  const gBox = new THREE.BoxGeometry(0.46, 0.4, 0.46);
  const gLid = new THREE.BoxGeometry(0.52, 0.1, 0.52);
  const gBand1 = new THREE.BoxGeometry(0.48, 0.42, 0.1);
  const gBand2 = new THREE.BoxGeometry(0.1, 0.42, 0.48);
  const gKnot = new THREE.TorusGeometry(0.085, 0.028, 8, 16);
  const gHit = new THREE.SphereGeometry(0.8, 8, 6);
  const gCanopy = new THREE.SphereGeometry(0.62, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const gCord = new THREE.CylinderGeometry(0.006, 0.006, 0.62, 4);
  const mHit = new THREE.MeshBasicMaterial({ visible: false });
  const mCord = new THREE.MeshStandardMaterial({ color: 0xf2e9d8, roughness: 0.9 });
  const owned: THREE.Material[] = [mHit, mCord];
  const boxMats = BOX.map((c) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 });
    owned.push(m);
    return m;
  });
  const ribbonMats = RIBBON.map((c) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.15 });
    owned.push(m);
    return m;
  });
  const canopyMats = BOX.map((c) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    owned.push(m);
    return m;
  });

  type Drop = {
    root: THREE.Group;
    spin: THREE.Group;
    chute: THREE.Group;
    hit: THREE.Mesh;
    glow: THREE.Sprite;
    canopy: THREE.Mesh;
    x: number;
    z: number;
    fromY: number;
    releaseMs: number;
    endMs: number;
    found: boolean;
    landed: boolean;
    pop: number;
    key: string;
  };
  let drops: Drop[] = [];
  let flightKey = -1;
  const foundKeys = new Set<string>();

  function clear() {
    for (const d of drops) group.remove(d.root);
    drops = [];
  }

  // สร้างของขวัญของรอบบินหนึ่งรอบ ตำแหน่งคงที่ตามเวลาเริ่มบิน
  function build(flightStart: number) {
    clear();
    const rnd = rngOf(Math.floor(flightStart / 1000));
    const p = new THREE.Vector3();
    RELEASE_AT.forEach((u, i) => {
      sleighPointAt(u, p);
      // ร่อนออกด้านข้างเล็กน้อยระหว่างตก แล้วดึงเข้าลานและหาจุดที่ไม่ทับของ
      const clamp = (cx: number, cz: number) => {
        const r = Math.hypot(cx, cz) || 1;
        const want = Math.min(LAND_MAX_R, Math.max(LAND_MIN_R, r));
        return [(cx / r) * want, (cz / r) * want] as const;
      };
      let [x, z] = clamp(p.x + (rnd() - 0.5) * 9, p.z + (rnd() - 0.5) * 9);
      for (let k = 0; k < 20 && !opts.free(x, z); k++) {
        const a = rnd() * Math.PI * 2;
        const rr = 1.5 + k * 1.0;
        [x, z] = clamp(x + Math.cos(a) * rr, z + Math.sin(a) * rr);
      }
      const root = new THREE.Group();
      root.position.set(x, 0, z);

      const spin = new THREE.Group();
      const ci = i % BOX.length;
      const box = new THREE.Mesh(gBox, boxMats[ci]);
      box.position.y = 0.2;
      box.castShadow = true;
      const lid = new THREE.Mesh(gLid, ribbonMats[ci]);
      lid.position.y = 0.43;
      const b1 = new THREE.Mesh(gBand1, ribbonMats[ci]);
      b1.position.y = 0.2;
      const b2 = new THREE.Mesh(gBand2, ribbonMats[ci]);
      b2.position.y = 0.2;
      const knot = new THREE.Mesh(gKnot, ribbonMats[ci]);
      knot.position.y = 0.5;
      knot.rotation.x = Math.PI / 2;
      spin.add(box, lid, b1, b2, knot);

      // ร่มชูชีพ จะหายไปเมื่อถึงพื้น
      const chute = new THREE.Group();
      const canopy = new THREE.Mesh(gCanopy, canopyMats[ci]);
      canopy.position.y = 1.5;
      chute.add(canopy);
      for (let k = 0; k < 4; k++) {
        const cord = new THREE.Mesh(gCord, mCord);
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        cord.position.set(Math.cos(a) * 0.3, 1.12, Math.sin(a) * 0.3);
        cord.rotation.z = Math.cos(a) * 0.42;
        cord.rotation.x = -Math.sin(a) * 0.42;
        chute.add(cord);
      }

      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: opts.glowTex, color: 0xffe6a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(2.4);
      glow.position.y = 0.3;

      const hit = new THREE.Mesh(gHit, mHit);
      hit.position.y = 0.35;
      hit.userData.santaDrop = i;

      root.add(spin, chute, glow, hit);
      root.visible = false;
      group.add(root);

      const key = `${flightStart}:${i}`;
      drops.push({
        root,
        spin,
        chute,
        hit,
        glow,
        canopy,
        x,
        z,
        fromY: p.y,
        releaseMs: flightStart + u * FLIGHT_DURATION_MS,
        endMs: flightStart + FLIGHT_DURATION_MS + LINGER_MS,
        found: foundKeys.has(key),
        landed: false,
        pop: 0,
        key,
      });
    });
  }

  return {
    group,
    update(serverMs, dt) {
      const start = Math.floor(serverMs / FLIGHT_PERIOD_MS) * FLIGHT_PERIOD_MS;
      // ของขวัญของรอบก่อนยังอยู่ได้อีกพักหนึ่งหลังรอบใหม่เริ่ม
      const stillOld = drops.length > 0 && serverMs < drops[0].endMs && flightKey !== start;
      if (flightKey !== start && !stillOld) {
        flightKey = start;
        build(start);
      }
      const landedNow: number[] = [];
      let active = 0;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        const age = serverMs - d.releaseMs;
        if (age < 0 || serverMs > d.endMs + FADE_MS) {
          d.root.visible = false;
          continue;
        }
        d.root.visible = true;
        const falling = age < FALL_MS;
        if (falling) {
          const k = age / FALL_MS;
          // ร่อนลงแบบช้าลงเรื่อย ๆ พร้อมแกว่งไปมาเหมือนโดนลม
          const y = d.fromY * (1 - k * k * (3 - 2 * k));
          d.root.position.y = y;
          d.root.position.x = d.x + Math.sin(age / 700) * 0.9 * (1 - k);
          d.root.position.z = d.z + Math.cos(age / 820) * 0.9 * (1 - k);
          d.spin.rotation.y += dt * 0.6;
          d.spin.rotation.z = Math.sin(age / 640) * 0.1;
          d.chute.visible = true;
          d.chute.scale.setScalar(1);
          d.canopy.rotation.z = Math.sin(age / 560) * 0.12;
          d.glow.material.opacity = 0;
        } else {
          if (!d.landed) {
            d.landed = true;
            if (!d.found) landedNow.push(i);
          }
          d.root.position.set(d.x, 0, d.z);
          // ร่มยุบลงกองข้างกล่องแล้วจางหาย
          const since = age - FALL_MS;
          const fold = Math.min(1, since / 900);
          d.chute.visible = fold < 1;
          d.chute.scale.set(1 - fold * 0.7, Math.max(0.02, 1 - fold), 1 - fold * 0.7);
          d.chute.position.y = -fold * 0.9;
          if (!d.found) {
            d.spin.rotation.y += dt * 0.35;
            d.spin.position.y = Math.sin(serverMs / 700 + i) * 0.045;
            d.glow.material.opacity = 0.5 + Math.sin(serverMs / 420 + i) * 0.16;
          }
        }
        if (d.found) {
          d.pop = Math.min(1, d.pop + dt * 2.6);
          const s = 1 - d.pop;
          d.spin.scale.setScalar(Math.max(0.001, s));
          d.glow.material.opacity = Math.max(0, 0.7 * (1 - d.pop));
          if (d.pop >= 1) d.root.visible = false;
        } else {
          // ใกล้หมดเวลา: จางหายไป
          const left = d.endMs - serverMs;
          const fade = left < FADE_MS ? Math.max(0, left / FADE_MS) : 1;
          d.spin.scale.setScalar(fade);
          if (!falling) active++;
        }
      }
      return { landedNow, active };
    },
    pick(ray) {
      const targets = drops.filter((d) => !d.found && d.landed && d.root.visible).map((d) => d.hit);
      if (!targets.length) return null;
      const hits = ray.intersectObjects(targets, false);
      const i = hits.length ? (hits[0].object.userData.santaDrop as number) : null;
      return typeof i === "number" ? i : null;
    },
    collect(i) {
      const d = drops[i];
      if (!d || d.found || !d.landed) return null;
      d.found = true;
      foundKeys.add(d.key);
      return new THREE.Vector3(d.x, 0.5, d.z);
    },
    setFound(keys) {
      foundKeys.clear();
      for (const k of keys) foundKeys.add(k);
      for (const d of drops) if (foundKeys.has(d.key)) d.found = true;
    },
    keyOf(i) {
      return drops[i]?.key ?? null;
    },
    items() {
      return drops.map((d) => ({ x: d.x, z: d.z, found: d.found, landed: d.landed }));
    },
    dispose() {
      clear();
      for (const g of [gBox, gLid, gBand1, gBand2, gKnot, gHit, gCanopy, gCord]) g.dispose();
      for (const m of owned) m.dispose();
    },
  };
}
