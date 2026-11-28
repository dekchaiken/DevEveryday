// ลานเทศกาลคริสต์มาส: ถนนไฟสี่สายจากลานต้นไม้ถึงทางรถไฟ และจุดเด่นรอบลาน
// ชิงช้าสวรรค์ ม้าหมุน ลานสเก็ตน้ำแข็ง ตลาดคริสต์มาส กองของขวัญยักษ์ ลูกแก้วหิมะยักษ์ คอกกวางเรนเดียร์ สวนไฟ
// ตำแหน่งมาจาก lib/christmas/layout.ts (สงวนช่องไว้แล้ว ไม่ทับตุ๊กตาหรือบ้านหิมะ)
// ความลื่น: แต่ละจุดรวมชิ้นตามวัสดุ เสาไฟ/ซุ้ม/แสงพื้นใช้ InstancedMesh และ Points
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AVENUE_ANGLES, AVENUE_FROM, AVENUE_TO, PLAZA_FEATURES, type PlazaFeature } from "@/lib/christmas/layout";
import { buildReindeer, makeMats } from "./sleighModel";
import { buildHouse } from "./exclusiveHouse";
import { buildItemModel } from "./decorItems";

type Upd = (t: number, reduced: boolean) => void;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const tm = new THREE.Matrix4();
const tq = new THREE.Quaternion();
const te = new THREE.Euler();
class Bake {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    tm.compose(V(...p), tq.setFromEuler(te.set(...r)), V(...s));
    g = g.applyMatrix4(tm);
    const l = this.parts.get(mat) ?? [];
    l.push(g);
    this.parts.set(mat, l);
  }
  build(shadow = false) {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const m = mergeGeometries(list, false);
      if (!m) continue;
      const mesh = new THREE.Mesh(m, mat);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      grp.add(mesh);
    }
    this.parts.clear();
    return grp;
  }
}
// ท่อเชื่อมจุด a ไป b
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, radial = 6) {
  const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), radial);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}
function stripeTex(a: string, b: string, n = 8, vertical = true) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? b : a;
    if (vertical) g.fillRect((i * 128) / n, 0, 128 / n + 1, 128);
    else g.fillRect(0, (i * 128) / n, 128, 128 / n + 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function cobbleTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b7aa96";
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const ox = (y % 2) * 8;
      g.fillStyle = ["#c9bda8", "#a99b85", "#bfb19b", "#d3c8b4"][(x * 7 + y * 3) % 4];
      g.beginPath();
      g.roundRect(x * 16 + ox - 8 + 1.5, y * 16 + 1.5, 13, 13, 4);
      g.fill();
    }
  // หิมะโรยบาง ๆ
  g.fillStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 60; i++) g.fillRect((i * 53) % 128, (i * 97) % 128, 3, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function buildPlazaFeatures(opts: { small: boolean; glowTex: THREE.Texture }) {
  const group = new THREE.Group();
  group.name = "plaza-features";
  const updates: Upd[] = [];
  const glowTex = opts.glowTex;
  const M = {
    wood: new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.85 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.9 }),
    red: new THREE.MeshPhysicalMaterial({ color: 0xb3162f, roughness: 0.35, clearcoat: 0.6 }),
    green: new THREE.MeshPhysicalMaterial({ color: 0x1b6b42, roughness: 0.4, clearcoat: 0.5 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xf2c25a, roughness: 0.25, metalness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.5 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
    black: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.4, metalness: 0.4 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x1f6b3f, roughness: 0.8 }),
    warm: new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb347, emissiveIntensity: 1.6 }),
    bulbR: new THREE.MeshStandardMaterial({ color: 0xff5a6e, emissive: 0xff3b50, emissiveIntensity: 1.6 }),
    bulbG: new THREE.MeshStandardMaterial({ color: 0x9dffbd, emissive: 0x38d97a, emissiveIntensity: 1.6 }),
    bulbB: new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x4aa8ff, emissiveIntensity: 1.6 }),
    bulbY: new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffd34d, emissiveIntensity: 1.6 }),
    ice: new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, roughness: 0.05, clearcoat: 1, metalness: 0.1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdff3ff, roughness: 0.05, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf2c9a8, roughness: 0.6 }),
    hay: new THREE.MeshStandardMaterial({ color: 0xd8b45a, roughness: 1 }),
  };
  const bulbs = [M.bulbR, M.bulbG, M.bulbY, M.bulbB];
  const glowPts: number[] = [];
  const glowCol: number[] = [];
  const addGlow = (p: THREE.Vector3, color: number) => {
    glowPts.push(p.x, p.y, p.z);
    const c = new THREE.Color(color);
    glowCol.push(c.r, c.g, c.b);
  };

  // ---------- ถนนไฟสี่สาย: ทางหินปูหิมะ เสาไฟสองฝั่ง ซุ้มมาลัยไฟเป็นระยะ และแสงไฟตกกระทบพื้น ----------
  const cob = cobbleTex();
  const len = AVENUE_TO - AVENUE_FROM;
  cob.repeat.set(len / 2.4, 1);
  const pathMat = new THREE.MeshStandardMaterial({ map: cob, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
  const lampPos: THREE.Vector3[] = [];
  const arch = new Bake();
  for (const a of AVENUE_ANGLES) {
    const dir = V(Math.cos(a), 0, Math.sin(a));
    const side = V(-Math.sin(a), 0, Math.cos(a));
    const mid = dir.clone().multiplyScalar(AVENUE_FROM + len / 2);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.2), pathMat);
    strip.rotation.set(-Math.PI / 2, 0, -a);
    strip.position.set(mid.x, 0.03, mid.z);
    strip.receiveShadow = true;
    group.add(strip);
    for (let t = AVENUE_FROM + 2; t < AVENUE_TO - 0.5; t += 5.5) {
      for (const s of [-1, 1]) lampPos.push(dir.clone().multiplyScalar(t).addScaledVector(side, s * 1.2));
    }
    // ซุ้มมาลัยไฟข้ามถนน
    for (let t = AVENUE_FROM + 4.75; t < AVENUE_TO - 2; t += 11) {
      const c = dir.clone().multiplyScalar(t);
      const ry = -a + Math.PI / 2;
      const ring = new THREE.TorusGeometry(1.25, 0.1, 6, 24, Math.PI);
      arch.add(ring, M.leaf, [c.x, 2.3, c.z], [0, ry, 0]);
      for (const s of [-1, 1]) arch.add(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 6), M.leaf, [c.x + side.x * s * 1.25, 1.15, c.z + side.z * s * 1.25]);
      for (let k = 0; k <= 10; k++) {
        const th = (k / 10) * Math.PI;
        const p = c.clone().addScaledVector(side, Math.cos(th) * 1.25).setY(2.3 + Math.sin(th) * 1.25);
        arch.add(new THREE.SphereGeometry(0.07, 6, 4), bulbs[k % 4], [p.x, p.y, p.z]);
      }
      arch.add(new THREE.SphereGeometry(0.16, 8, 6), M.red, [c.x, 3.6, c.z]);
      addGlow(c.clone().setY(3.5), 0xffd38a);
    }
  }
  group.add(arch.build());
  const nL = lampPos.length;
  const lPost = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.08, 2.3, 6), M.black, nL);
  const lHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), M.warm, nL);
  const pool = new THREE.InstancedMesh(new THREE.CircleGeometry(1.5, 20), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb35c, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), nL);
  const dummy = new THREE.Object3D();
  lampPos.forEach((p, i) => {
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(p.x, 1.15, p.z);
    dummy.updateMatrix();
    lPost.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 2.4, p.z);
    dummy.updateMatrix();
    lHead.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 0.06, p.z);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    pool.setMatrixAt(i, dummy.matrix);
    addGlow(p.clone().setY(2.4), 0xffc46b);
  });
  group.add(lPost, lHead, pool);

  // ---------- จุดเด่นแต่ละจุด (หน้าหันเข้าหาต้นไม้กลางลาน) ----------
  const place = (f: PlazaFeature, obj: THREE.Object3D) => {
    obj.position.set(f.x, 0, f.z);
    obj.rotation.y = Math.atan2(-f.x, -f.z);
    group.add(obj);
    return obj;
  };
  const world = (f: PlazaFeature, local: THREE.Vector3) => local.clone().applyAxisAngle(V(0, 1, 0), Math.atan2(-f.x, -f.z)).add(V(f.x, 0, f.z));

  for (const f of PLAZA_FEATURES) {
    const root = new THREE.Group();
    if (f.kind === "ferris") {
      // ชิงช้าสวรรค์: ขาโครงทอง ล้อไฟหลากสีหมุนช้า ๆ กระเช้าตั้งตรงเสมอ
      const b = new Bake();
      b.add(new THREE.CylinderGeometry(3, 3.2, 0.3, 28), M.wood, [0, 0.15, 0]);
      const hub = V(0, 5.6, 0);
      for (const z of [-0.7, 0.7]) for (const x of [-2.2, 2.2]) b.add(rod(V(x, 0.3, z), hub.clone().setZ(z * 0.6), 0.12), M.gold);
      b.add(new THREE.CylinderGeometry(0.25, 0.25, 1.4, 12), M.gold, [0, 5.6, 0], [Math.PI / 2, 0, 0]);
      root.add(b.build(true));
      const wheel = new THREE.Group();
      wheel.position.copy(hub);
      const wb = new Bake();
      const R = 4.3;
      for (const z of [-0.4, 0.4]) {
        wb.add(new THREE.TorusGeometry(R, 0.08, 6, 64), M.white, [0, 0, z]);
        wb.add(new THREE.TorusGeometry(R * 0.55, 0.06, 6, 40), M.white, [0, 0, z]);
        for (let k = 0; k < 16; k++) {
          const th = (k / 16) * Math.PI * 2;
          wb.add(rod(V(0, 0, z), V(Math.cos(th) * R, Math.sin(th) * R, z), 0.04, 4), M.white);
        }
        for (let k = 0; k < 48; k++) {
          const th = (k / 48) * Math.PI * 2;
          wb.add(new THREE.SphereGeometry(0.08, 6, 4), bulbs[k % 4], [Math.cos(th) * R, Math.sin(th) * R, z + Math.sign(z) * 0.08]);
        }
      }
      wheel.add(wb.build());
      root.add(wheel);
      const cabins: THREE.Group[] = [];
      const cabMats = [M.red, M.green, M.gold, M.white];
      for (let k = 0; k < 8; k++) {
        const cb = new Bake();
        cb.add(new THREE.BoxGeometry(0.85, 0.75, 0.9), cabMats[k % 4], [0, -0.55, 0]);
        cb.add(new THREE.ConeGeometry(0.7, 0.35, 4), M.red, [0, -0.02, 0], [0, Math.PI / 4, 0]);
        cb.add(new THREE.BoxGeometry(0.6, 0.3, 0.92), M.warm, [0, -0.45, 0]);
        cb.add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 4), M.black, [0, 0.15, 0]);
        const cab = cb.build();
        root.add(cab);
        cabins.push(cab);
      }
      addGlow(world(f, hub), 0xffe7a3);
      updates.push((t, r) => {
        const rot = r ? 0 : t * 0.12;
        wheel.rotation.z = rot;
        cabins.forEach((c, k) => {
          const th = rot + (k / 8) * Math.PI * 2;
          c.position.set(Math.cos(th) * R, hub.y + Math.sin(th) * R, 0);
        });
      });
    } else if (f.kind === "carousel") {
      // ม้าหมุน: หลังคาลายแดงขาว ขอบไฟ ม้าขาวขึ้นลงตามจังหวะ
      const b = new Bake();
      b.add(new THREE.CylinderGeometry(3.7, 3.8, 0.35, 32), M.wood, [0, 0.17, 0]);
      b.add(new THREE.TorusGeometry(3.72, 0.06, 6, 48), M.gold, [0, 0.36, 0], [Math.PI / 2, 0, 0]);
      root.add(b.build(true));
      const spin = new THREE.Group();
      root.add(spin);
      const sb = new Bake();
      sb.add(new THREE.CylinderGeometry(0.4, 0.4, 3.6, 14), M.red, [0, 2.1, 0]);
      for (let k = 0; k < 5; k++) sb.add(new THREE.TorusGeometry(0.41, 0.04, 6, 16), M.gold, [0, 0.6 + k * 0.7, 0], [Math.PI / 2, 0, 0]);
      const roofMat = new THREE.MeshStandardMaterial({ map: stripeTex("#c8102e", "#fff6ea", 16), roughness: 0.5 });
      sb.add(new THREE.ConeGeometry(4.1, 1.7, 32, 1, true), roofMat, [0, 4.65, 0]);
      sb.add(new THREE.CylinderGeometry(4.1, 4.1, 0.45, 32, 1, true), roofMat, [0, 3.6, 0]);
      sb.add(new THREE.SphereGeometry(0.3, 12, 8), M.gold, [0, 5.6, 0]);
      for (let k = 0; k < 32; k++) {
        const th = (k / 32) * Math.PI * 2;
        sb.add(new THREE.SphereGeometry(0.08, 6, 4), k % 2 ? M.bulbY : M.bulbR, [Math.cos(th) * 4.12, 3.4, Math.sin(th) * 4.12]);
      }
      spin.add(sb.build());
      const horses: THREE.Group[] = [];
      for (let k = 0; k < 8; k++) {
        const th = (k / 8) * Math.PI * 2;
        const hb = new Bake();
        hb.add(new THREE.SphereGeometry(0.45, 12, 8), M.white, [0, 0, 0], [0, 0, 0], [1.5, 0.75, 0.7]);
        hb.add(rod(V(0.45, 0.15, 0), V(0.75, 0.65, 0), 0.16), M.white);
        hb.add(new THREE.SphereGeometry(0.2, 10, 8), M.white, [0.85, 0.72, 0], [0, 0, 0.5], [1.4, 0.8, 0.8]);
        for (const [x, z] of [[0.4, 0.18], [0.4, -0.18], [-0.4, 0.18], [-0.4, -0.18]]) hb.add(rod(V(x, -0.15, z), V(x + (x > 0 ? 0.2 : -0.2), -0.7, z), 0.06), M.white);
        hb.add(new THREE.BoxGeometry(0.5, 0.12, 0.62), M.red, [0, 0.32, 0]);
        hb.add(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), M.gold, [0, 0.6, 0]);
        hb.add(new THREE.SphereGeometry(0.09, 6, 4), M.gold, [0.95, 0.95, 0]);
        const h = hb.build();
        h.rotation.y = -th + Math.PI;
        spin.add(h);
        horses.push(h);
        h.userData.th = th;
      }
      addGlow(world(f, V(0, 3.5, 0)), 0xffd38a);
      updates.push((t, r) => {
        spin.rotation.y = r ? 0 : t * 0.35;
        horses.forEach((h, k) => {
          const th = h.userData.th as number;
          h.position.set(Math.cos(th) * 2.7, 1.5 + (r ? 0 : Math.sin(t * 2.2 + k * 1.6) * 0.3), Math.sin(th) * 2.7);
        });
      });
    } else if (f.kind === "rink") {
      // ลานสเก็ตน้ำแข็ง: ขอบขาวแดง ไฟประดับรอบลาน คนเล่นสเก็ตวนรอบ
      const b = new Bake();
      b.add(new THREE.CircleGeometry(5, 48), M.ice, [0, 0.08, 0], [-Math.PI / 2, 0, 0]);
      b.add(new THREE.CylinderGeometry(5.1, 5.1, 0.45, 48, 1, true), M.white, [0, 0.25, 0]);
      b.add(new THREE.TorusGeometry(5.1, 0.07, 6, 64), M.red, [0, 0.48, 0], [Math.PI / 2, 0, 0]);
      const posts: THREE.Vector3[] = [];
      for (let k = 0; k < 12; k++) {
        const th = (k / 12) * Math.PI * 2;
        const p = V(Math.cos(th) * 5.25, 0, Math.sin(th) * 5.25);
        posts.push(p.clone().setY(2.2));
        b.add(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 6), M.black, [p.x, 1.1, p.z]);
      }
      for (let k = 0; k < 12; k++) {
        const a0 = posts[k];
        const a1 = posts[(k + 1) % 12];
        for (let j = 0; j < 6; j++) {
          const u = j / 6;
          const p = a0.clone().lerp(a1, u);
          p.y -= Math.sin(u * Math.PI) * 0.35;
          b.add(new THREE.SphereGeometry(0.07, 6, 4), bulbs[(k + j) % 4], [p.x, p.y, p.z]);
        }
      }
      root.add(b.build());
      const coats = [M.red, M.green, M.gold, M.white];
      const skaters: THREE.Group[] = [];
      for (let k = 0; k < 5; k++) {
        const sk = new Bake();
        sk.add(new THREE.CapsuleGeometry(0.22, 0.55, 4, 8), coats[k % 4], [0, 0.75, 0]);
        sk.add(new THREE.SphereGeometry(0.22, 12, 10), M.skin, [0, 1.4, 0]);
        sk.add(new THREE.ConeGeometry(0.2, 0.34, 10), k % 2 ? M.red : M.green, [0, 1.72, 0]);
        sk.add(new THREE.SphereGeometry(0.07, 6, 4), M.white, [0, 1.9, 0]);
        for (const z of [-0.08, 0.08]) sk.add(new THREE.SphereGeometry(0.03, 6, 4), M.black, [0.19, 1.45, z]);
        sk.add(new THREE.TorusGeometry(0.17, 0.06, 6, 12), k % 2 ? M.green : M.red, [0, 1.18, 0], [Math.PI / 2, 0, 0]);
        for (const z of [-0.1, 0.1]) sk.add(new THREE.BoxGeometry(0.32, 0.06, 0.08), M.black, [0.03, 0.12, z]);
        const s = sk.build();
        root.add(s);
        skaters.push(s);
      }
      updates.push((t, r) => {
        skaters.forEach((s, k) => {
          const rad = 2.2 + (k % 3) * 0.9;
          const th = (r ? 0 : t * (0.35 + k * 0.05)) + k * 1.3;
          s.position.set(Math.cos(th) * rad, 0.08, Math.sin(th) * rad);
          s.rotation.set(0, -th, 0.06);
        });
      });
    } else if (f.kind === "market") {
      // ตลาดคริสต์มาส: ร้านไม้หลังคาผ้าลาย ป้ายไฟ โคมเรียง และต้นสนประดับกลางตลาด
      const b = new Bake();
      const awnings = [stripeTex("#c8102e", "#fff6ea", 10), stripeTex("#1b6b42", "#fff6ea", 10)];
      const awnMats = awnings.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide }));
      for (let k = 0; k < 5; k++) {
        const th = -Math.PI / 2 - 1.3 + (k / 4) * 2.6; // โค้งด้านหลัง หน้าร้านหันออกหาลานต้นไม้
        const cx = Math.cos(th) * 3.3;
        const cz = Math.sin(th) * 3.3;
        const ry = -th - Math.PI / 2;
        const loc = (x: number, y: number, z: number): [number, number, number] => {
          const v = V(x, y, z).applyAxisAngle(V(0, 1, 0), ry);
          return [cx + v.x, v.y, cz + v.z];
        };
        b.add(new THREE.BoxGeometry(1.7, 0.9, 0.8), M.wood, loc(0, 0.45, 0), [0, ry, 0]);
        b.add(new THREE.BoxGeometry(1.8, 0.08, 0.9), M.darkWood, loc(0, 0.93, 0), [0, ry, 0]);
        b.add(new THREE.BoxGeometry(1.7, 1.6, 0.1), M.darkWood, loc(0, 1.3, -0.45), [0, ry, 0]);
        for (const x of [-0.82, 0.82]) b.add(new THREE.BoxGeometry(0.08, 2.1, 0.08), M.darkWood, loc(x, 1.05, 0.38), [0, ry, 0]);
        b.add(new THREE.BoxGeometry(2.0, 0.05, 1.2), awnMats[k % 2], loc(0, 2.2, 0.05), [0.25, ry, 0]);
        b.add(new THREE.BoxGeometry(1.1, 0.3, 0.05), M.warm, loc(0, 2.45, -0.42), [0, ry, 0]);
        for (let j = 0; j < 4; j++) b.add(new THREE.BoxGeometry(0.22, 0.22, 0.22), [M.red, M.green, M.gold, M.white][(j + k) % 4], loc(-0.55 + j * 0.37, 1.08, 0.05), [0, ry, 0]);
        for (let j = 0; j < 5; j++) b.add(new THREE.SphereGeometry(0.08, 6, 4), bulbs[(j + k) % 4], loc(-0.8 + j * 0.4, 1.98, 0.6));
        addGlow(V(...loc(0, 2.0, 0.4)), 0xffc46b);
      }
      b.add(new THREE.ConeGeometry(1.0, 2.6, 12), M.leaf, [0, 1.5, 0]);
      b.add(new THREE.ConeGeometry(0.7, 1.8, 12), M.leaf, [0, 2.6, 0]);
      b.add(new THREE.OctahedronGeometry(0.22), M.bulbY, [0, 3.6, 0]);
      for (let j = 0; j < 14; j++) {
        const th = j * 1.9;
        const y = 0.6 + (j / 14) * 2.6;
        const rr = 0.95 * (1 - (y - 0.4) / 3.3);
        b.add(new THREE.SphereGeometry(0.08, 6, 4), bulbs[j % 4], [Math.cos(th) * rr, y, Math.sin(th) * rr]);
      }
      root.add(b.build(true));
      addGlow(world(f, V(0, 3.6, 0)), 0xffe08a);
    } else if (f.kind === "gifts") {
      // กองของขวัญยักษ์กับไม้เท้าขนมคู่
      const b = new Bake();
      const box = (w: number, h: number, x: number, y: number, z: number, mat: THREE.Material, rib: THREE.Material, ry = 0) => {
        b.add(new THREE.BoxGeometry(w, h, w), mat, [x, y + h / 2, z], [0, ry, 0]);
        b.add(new THREE.BoxGeometry(w * 1.02, h * 1.02, w * 0.16), rib, [x, y + h / 2, z], [0, ry, 0]);
        b.add(new THREE.BoxGeometry(w * 0.16, h * 1.02, w * 1.02), rib, [x, y + h / 2, z], [0, ry, 0]);
        for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(w * 0.17, w * 0.05, 6, 14), rib, [x + s * w * 0.12, y + h + w * 0.1, z], [0, ry + Math.PI / 2, s * 0.6]);
      };
      box(1.6, 1.3, -0.6, 0, 0.2, M.red, M.gold, 0.2);
      box(1.2, 1.0, 1.0, 0, -0.3, M.green, M.white, -0.3);
      box(1.0, 0.9, -0.4, 1.3, 0.1, M.gold, M.red, 0.5);
      box(0.8, 0.7, 0.9, 1.0, -0.2, M.white, M.green, 0.1);
      const candy = new THREE.MeshStandardMaterial({ map: stripeTex("#c8102e", "#ffffff", 12, false), roughness: 0.35 });
      for (const s of [-1, 1]) {
        const c = new THREE.CatmullRomCurve3([V(s * 2.2, 0, 0.6), V(s * 2.2, 2.4, 0.6), V(s * 1.9, 3.1, 0.6), V(s * 1.4, 3.0, 0.6), V(s * 1.3, 2.6, 0.6)]);
        const g = new THREE.TubeGeometry(c, 30, 0.16, 10, false);
        const uv = g.getAttribute("uv") as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i));
        b.add(g, candy);
      }
      root.add(b.build(true));
      addGlow(world(f, V(0, 1.2, 0)), 0xffd38a);
    } else if (f.kind === "globe") {
      // ลูกแก้วหิมะยักษ์: ฐานทอง บ้านหิมะจิ๋วกับต้นสนข้างใน หิมะลอยวน
      const b = new Bake();
      b.add(new THREE.CylinderGeometry(1.5, 1.8, 0.7, 32), M.darkWood, [0, 0.35, 0]);
      b.add(new THREE.TorusGeometry(1.52, 0.08, 8, 40), M.gold, [0, 0.7, 0], [Math.PI / 2, 0, 0]);
      b.add(new THREE.CylinderGeometry(1.45, 1.45, 0.08, 32), M.snow, [0, 0.74, 0]);
      root.add(b.build(true));
      const house = buildHouse("cottage", "cream", "red");
      if (house) {
        house.group.scale.setScalar(1.15);
        house.group.position.set(-0.2, 0.76, -0.2);
        root.add(house.group);
        updates.push(house.update);
      }
      const tree = buildItemModel("pine", { leaf: "forest", ball: "red", top: "gold" });
      tree.scale.setScalar(1.2);
      tree.position.set(0.85, 0.76, 0.5);
      root.add(tree);
      const glass = new THREE.Mesh(new THREE.SphereGeometry(1.9, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.78), M.glass);
      glass.position.y = 1.95;
      glass.renderOrder = 2;
      root.add(glass);
      const flakes = new THREE.BufferGeometry();
      const fp = new Float32Array(40 * 3);
      flakes.setAttribute("position", new THREE.BufferAttribute(fp, 3));
      const pts = new THREE.Points(flakes, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, map: glowTex, transparent: true, depthWrite: false }));
      root.add(pts);
      updates.push((t, r) => {
        for (let i = 0; i < 40; i++) {
          const th = i * 2.4 + (r ? 0 : t * 0.4);
          const rr = 0.3 + ((i * 37) % 10) / 10 * 1.2;
          const y = 0.9 + ((i * 0.37 + (r ? 0 : t * 0.08)) % 1) * 2.4;
          fp.set([Math.cos(th) * rr, y, Math.sin(th) * rr], i * 3);
        }
        flakes.attributes.position.needsUpdate = true;
      });
    } else if (f.kind === "stable") {
      // คอกกวางเรนเดียร์: โรงไม้หลังคาหิมะ หน้าต่างไฟ พวงหรีด กวางสองตัว และฟาง
      const b = new Bake();
      b.add(new THREE.BoxGeometry(3, 1.8, 2), M.red, [0, 0.9, -1]);
      // หลังคาจั่ว: ไม้แดงเข้ม หิมะหนาทับด้านบน
      for (const sz of [-1, 1]) {
        b.add(new THREE.BoxGeometry(3.4, 0.12, 1.45), M.darkWood, [0, 2.15, -1 + sz * 0.58], [sz * 0.62, 0, 0]);
        b.add(new THREE.BoxGeometry(3.35, 0.1, 1.2), M.snow, [0, 2.24, -1 + sz * 0.5], [sz * 0.62, 0, 0]);
      }
      for (const x of [-1.5, 1.5]) {
        const tri = new THREE.Shape();
        tri.moveTo(-1, 0);
        tri.lineTo(1, 0);
        tri.lineTo(0, 0.75);
        tri.closePath();
        b.add(new THREE.ExtrudeGeometry(tri, { depth: 0.05, bevelEnabled: false }), M.red, [x, 1.8, -1], [0, Math.PI / 2, 0]);
      }
      b.add(new THREE.BoxGeometry(1.1, 1.3, 0.05), M.darkWood, [0, 0.65, 0.01]);
      b.add(new THREE.BoxGeometry(0.5, 0.4, 0.05), M.warm, [0.95, 1.2, 0.01]);
      b.add(new THREE.TorusGeometry(0.28, 0.09, 6, 16), M.leaf, [0, 1.6, 0.05]);
      for (const x of [-1.6, 1.6]) b.add(new THREE.BoxGeometry(0.7, 0.5, 0.6), M.hay, [x, 0.25, 0.6]);
      for (let k = 0; k < 9; k++) b.add(new THREE.SphereGeometry(0.06, 6, 4), bulbs[k % 4], [-1.4 + k * 0.35, 1.82, 0.05]);
      root.add(b.build(true));
      const mats = makeMats();
      for (const [x, ry, lead] of [
        [-1.1, 0.6, true],
        [1.2, -0.4, false],
      ] as [number, number, boolean][]) {
        const d = buildReindeer(mats, lead);
        d.group.scale.setScalar(1.9);
        d.group.position.set(x, 0.95, 1.1);
        d.group.rotation.y = ry;
        root.add(d.group);
        updates.push((t, r) => (d.head.rotation.z = r ? 0 : Math.sin(t * 0.9 + x) * 0.12 - 0.1));
      }
      addGlow(world(f, V(0.95, 1.2, 0.2)), 0xffc46b);
    } else if (f.kind === "garden") {
      // สวนไฟ: ต้นสนไฟหลากสี ดาวยอดเรืองแสง และทางเดินไฟวงกลม
      const b = new Bake();
      const cols = [M.bulbY, M.bulbB, M.bulbR, M.bulbG, M.bulbY, M.bulbB, M.bulbY];
      const gardenCone = new THREE.MeshStandardMaterial({ color: 0x173d29, emissive: 0x0b2a1a, emissiveIntensity: 0.6, roughness: 0.9, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
      for (let k = 0; k < 7; k++) {
        const th = (k / 7) * Math.PI * 2;
        const rr = k === 0 ? 0 : 3;
        const cx = k === 0 ? 0 : Math.cos(th) * rr;
        const cz = k === 0 ? 0 : Math.sin(th) * rr;
        const h = k === 0 ? 4 : 2.4;
        const w = k === 0 ? 1.4 : 0.9;
        b.add(new THREE.ConeGeometry(w, h, 10, 1, true), gardenCone, [cx, h / 2, cz]);
        const n = k === 0 ? 70 : 40;
        for (let j = 0; j < n; j++) {
          const u = j / n;
          const r2 = w * (1 - u) + 0.04;
          const a2 = u * Math.PI * 11;
          b.add(new THREE.SphereGeometry(k === 0 ? 0.09 : 0.075, 6, 4), cols[k], [cx + Math.cos(a2) * r2, 0.1 + u * h * 0.95, cz + Math.sin(a2) * r2]);
        }
        b.add(new THREE.OctahedronGeometry(k === 0 ? 0.3 : 0.16), M.bulbY, [cx, h + 0.15, cz]);
        addGlow(world(f, V(cx, h * 0.5, cz)), [0xffe08a, 0x9fdcff, 0xff8fa3, 0x9dffbd][k % 4]);
      }
      for (let j = 0; j < 36; j++) {
        const th = (j / 36) * Math.PI * 2;
        b.add(new THREE.SphereGeometry(0.07, 6, 4), bulbs[j % 4], [Math.cos(th) * 4.4, 0.12, Math.sin(th) * 4.4]);
      }
      root.add(b.build());
    }
    place(f, root);
  }

  // แสงเรืองรอบจุดไฟทั้งหมด (ก้อนเดียว)
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute("position", new THREE.Float32BufferAttribute(glowPts, 3));
  gGeo.setAttribute("color", new THREE.Float32BufferAttribute(glowCol, 3));
  const glow = new THREE.Points(gGeo, new THREE.PointsMaterial({ size: opts.small ? 1.8 : 1.5, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  glow.frustumCulled = false;
  group.add(glow);

  // ไฟประดับกะพริบสลับสีเบา ๆ (ปรับความสว่างของวัสดุหลอดไฟสี่สี ไม่แตะเรขาคณิต)
  updates.push((t, r) => {
    bulbs.forEach((m, i) => (m.emissiveIntensity = r ? 1.5 : 1.1 + 0.7 * Math.max(0, Math.sin(t * 2.2 + i * 1.6))));
  });

  return { group, update: (t: number, r: boolean) => updates.forEach((u) => u(t, r)) };
}
