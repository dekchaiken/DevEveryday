// รถไฟคริสต์มาสของหมู่บ้านปั้นหิมะ (แกน +x = หน้ารถ จุดกำเนิดของแต่ละตู้อยู่กลางตู้ระดับราง)
//
// รายละเอียดเยอะกว่ารถไฟรอบลานหลัก: ล้อมีซี่และก้านสูบ หม้อน้ำเคลือบเงามีห่วงทองเหลือง กันชนหน้าแบบซี่
// ตู้ชมวิวไม้จริง (พื้นผิวไม้เดียวกับบ้าน) ราวทองเหลือง พวงมาลัยสนกับไฟประดับรอบตู้ ตะเกียงจริงที่มุมตู้
// ชิ้นที่ไม่ขยับรวมเป็นก้อนเดียวต่อวัสดุ ตู้หนึ่งตู้จึงวาดไม่กี่ครั้ง
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { worldUV } from "./realScene";

type V3 = [number, number, number];
class Bake {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv" && k !== "color") g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
    g = g.applyMatrix4(m);
    const l = this.parts.get(mat) ?? [];
    l.push(g);
    this.parts.set(mat, l);
    geo.dispose();
  }
  build(): THREE.Group {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      // บางชิ้นมีสีต่อจุดยอด (หลอดไฟ) บางชิ้นไม่มี รวมเฉพาะกลุ่มที่ช่องข้อมูลตรงกัน
      const withC = list.filter((g) => g.attributes.color);
      const noC = list.filter((g) => !g.attributes.color);
      for (const set of [withC, noC]) {
        if (!set.length) continue;
        const m = mergeGeometries(set, false);
        if (!m) continue;
        const mesh = new THREE.Mesh(m, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        grp.add(mesh);
      }
    }
    return grp;
  }
}

export type TrainMats = ReturnType<typeof trainMats>;
function trainMats(plank: THREE.MeshStandardMaterial | null) {
  return {
    red: new THREE.MeshPhysicalMaterial({ color: 0x9c0f24, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.15 }),
    green: new THREE.MeshPhysicalMaterial({ color: 0x174d33, roughness: 0.36, clearcoat: 0.9, clearcoatRoughness: 0.2 }),
    black: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.45, metalness: 0.55 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3c42, roughness: 0.38, metalness: 0.85 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.22, metalness: 1 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.24, metalness: 1 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf2e7cf, roughness: 0.55 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.85 }),
    window: new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffaa44, emissiveIntensity: 1.4, roughness: 0.3 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffd27a, emissiveIntensity: 2.4 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x1d4d2c, roughness: 0.9 }),
    berry: new THREE.MeshStandardMaterial({ color: 0xc21a32, roughness: 0.4 }),
    bulbs: new THREE.MeshBasicMaterial({ vertexColors: true }),
    wood: plank ?? new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.85 }),
    gift: new THREE.MeshStandardMaterial({ color: 0x2f6fd6, roughness: 0.5 }),
    gift2: new THREE.MeshStandardMaterial({ color: 0xe0b23a, roughness: 0.4 }),
  };
}

const BULB = [0xff4d5e, 0xffd04a, 0x58d1ff, 0x74ff8a];
const coloredSphere = (r: number, c: number) => {
  const g = new THREE.SphereGeometry(r, 6, 4).toNonIndexed();
  const col = new THREE.Color(c);
  const a = new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([col.r * 1.7, col.g * 1.7, col.b * 1.7], i);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};

// ล้อเหล็กมีซี่: ขอบล้อ ดุมทองเหลือง ซี่ล้อสิบซี่ (ล้อขับเคลื่อน) หรือจานทึบ (ล้อเล็ก)
function wheel(b: Bake, M: TrainMats, x: number, z: number, r: number, spokes: boolean) {
  const rx: V3 = [Math.PI / 2, 0, 0];
  b.add(new THREE.TorusGeometry(r * 0.92, r * 0.1, 6, 24), M.iron, [x, r, z]);
  b.add(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.05, 24), M.steel, [x, r, z - Math.sign(z) * 0.03], rx);
  b.add(new THREE.CylinderGeometry(r * 0.22, r * 0.22, 0.14, 12), M.brass, [x, r, z], rx);
  if (spokes) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      b.add(new THREE.BoxGeometry(0.035, r * 0.8, 0.04), M.iron, [x + Math.sin(a) * r * 0.42, r + Math.cos(a) * r * 0.42, z], [0, 0, -a]);
    }
  } else b.add(new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.06, 18), M.iron, [x, r, z], rx);
}

// พวงมาลัยสนห้อยโค้งพร้อมผลเบอร์รีกับไฟประดับ ตามแนวตั้งแต่ x0 ถึง x1 ที่ด้าน z
function garland(b: Bake, M: TrainMats, x0: number, x1: number, y: number, z: number, loops: number) {
  const n = Math.round((x1 - x0) * 14);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const sag = Math.sin(((t * loops) % 1) * Math.PI) * 0.12;
    b.add(new THREE.IcosahedronGeometry(0.06, 0), M.pine, [x, y - sag, z], [i, i * 2, 0]);
    if (i % 3 === 0) b.add(coloredSphere(0.032, BULB[(i / 3) % BULB.length]), M.bulbs, [x, y - sag - 0.05, z + Math.sign(z) * 0.04]);
    if (i % 7 === 3) b.add(new THREE.SphereGeometry(0.03, 6, 4), M.berry, [x, y - sag + 0.03, z + Math.sign(z) * 0.05]);
  }
}

function locomotive(M: TrainMats): THREE.Group {
  const b = new Bake();
  // โครงล่างและคานกันชน
  b.add(new THREE.BoxGeometry(4.2, 0.28, 1.05), M.black, [0, 0.62, 0]);
  b.add(new THREE.BoxGeometry(0.18, 0.4, 1.35), M.red, [2.15, 0.62, 0]);
  // กันชนหน้าแบบซี่ (cowcatcher) ซี่เหล็กเอียงเป็นรูปลิ่ม
  for (let k = -5; k <= 5; k++) {
    const z = k * 0.12;
    b.add(new THREE.BoxGeometry(0.75, 0.05, 0.05), M.iron, [2.5, 0.32 + Math.abs(k) * 0.008, z], [0, -z * 0.9, -0.55]);
  }
  // หม้อน้ำสีแดงเคลือบเงา ห่วงทองเหลืองสามวง ห้องควันสีดำด้านหน้ามีฝาวงกลมและเลขทองเหลือง
  b.add(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 28), M.red, [0.55, 1.35, 0], [0, 0, Math.PI / 2]);
  for (const x of [-0.35, 0.45, 1.25]) b.add(new THREE.TorusGeometry(0.56, 0.03, 8, 32), M.brass, [x, 1.35, 0], [0, Math.PI / 2, 0]);
  b.add(new THREE.CylinderGeometry(0.58, 0.58, 0.6, 28), M.black, [1.95, 1.35, 0], [0, 0, Math.PI / 2]);
  b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 24), M.iron, [2.27, 1.35, 0], [0, 0, Math.PI / 2]);
  b.add(new THREE.TorusGeometry(0.42, 0.035, 8, 28), M.brass, [2.29, 1.35, 0], [0, Math.PI / 2, 0]);
  // พวงหรีดหน้ารถกับโบว์แดง
  b.add(new THREE.TorusGeometry(0.24, 0.07, 8, 24), M.pine, [2.33, 1.35, 0], [0, Math.PI / 2, 0]);
  b.add(new THREE.SphereGeometry(0.07, 8, 6), M.berry, [2.38, 1.12, 0]);
  // ปล่องควันทรงบาน ปากปล่องทองเหลือง โดมไอน้ำกับโดมทราย ระฆัง ไฟหน้า
  b.add(new THREE.CylinderGeometry(0.16, 0.12, 0.55, 16), M.black, [1.9, 2.15, 0]);
  b.add(new THREE.CylinderGeometry(0.34, 0.17, 0.42, 18), M.black, [1.9, 2.58, 0]);
  b.add(new THREE.TorusGeometry(0.34, 0.04, 8, 24), M.brass, [1.9, 2.79, 0], [Math.PI / 2, 0, 0]);
  b.add(new THREE.SphereGeometry(0.26, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.brass, [0.95, 1.85, 0]);
  b.add(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 16), M.brass, [0.95, 1.85, 0]);
  b.add(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.red, [0.25, 1.85, 0]);
  b.add(new THREE.ConeGeometry(0.11, 0.18, 12, 1, true), M.brass, [1.42, 2.02, 0], [Math.PI, 0, 0]);
  b.add(new THREE.BoxGeometry(0.26, 0.26, 0.26), M.black, [2.05, 2.02, 0]);
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 14), M.lamp, [2.19, 2.02, 0], [0, 0, Math.PI / 2]);
  // ห้องคนขับ หลังคาโค้งดำมีหิมะ หน้าต่างไฟอุ่นทั้งสองข้าง
  b.add(new THREE.BoxGeometry(1.25, 1.35, 1.32), M.red, [-1.2, 1.45, 0]);
  b.add(new THREE.BoxGeometry(1.29, 0.08, 1.36), M.brass, [-1.2, 0.82, 0]);
  b.add(new THREE.CylinderGeometry(0.8, 0.8, 1.55, 18, 1, false, 0, Math.PI), M.black, [-1.2, 2.12, 0], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.28]);
  b.add(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 16, 1, false, 0, Math.PI), M.snow, [-1.2, 2.2, 0], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.25]);
  for (const z of [-0.665, 0.665]) {
    b.add(new THREE.BoxGeometry(0.62, 0.5, 0.02), M.window, [-1.2, 1.7, z]);
    b.add(new THREE.BoxGeometry(0.7, 0.06, 0.04), M.brass, [-1.2, 1.97, z]);
    b.add(new THREE.BoxGeometry(0.7, 0.06, 0.04), M.brass, [-1.2, 1.43, z]);
  }
  // ล้อขับเคลื่อนสามคู่มีซี่ ล้อนำหน้าเล็ก ก้านสูบเงินเชื่อมล้อ กระบอกสูบด้านหน้า
  for (const z of [-0.52, 0.52]) {
    for (const x of [-0.75, 0.15, 1.05]) wheel(b, M, x, z, 0.42, true);
    wheel(b, M, 1.85, z, 0.24, false);
    b.add(new THREE.BoxGeometry(1.9, 0.06, 0.04), M.steel, [0.15, 0.5, z + Math.sign(z) * 0.08]);
    b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 14), M.iron, [1.75, 0.62, z + Math.sign(z) * 0.06], [0, 0, Math.PI / 2]);
  }
  garland(b, M, -1.82, -0.58, 2.02, 0.69, 2);
  garland(b, M, -1.82, -0.58, 2.02, -0.69, 2);
  return b.build();
}

function tender(M: TrainMats): THREE.Group {
  const b = new Bake();
  b.add(new THREE.BoxGeometry(2.0, 0.28, 1.05), M.black, [0, 0.62, 0]);
  b.add(new THREE.BoxGeometry(1.9, 0.9, 1.3), M.green, [0, 1.2, 0]);
  b.add(new THREE.BoxGeometry(1.94, 0.07, 1.34), M.brass, [0, 1.66, 0]);
  b.add(new THREE.BoxGeometry(1.94, 0.07, 1.34), M.brass, [0, 0.79, 0]);
  // กองของขวัญแทนถ่านหิน ผูกริบบิ้นทอง
  const gifts: [number, number, number, number, THREE.Material][] = [
    [-0.5, 0.2, 0.46, 0.4, M.red],
    [0.15, -0.25, 0.5, 0.36, M.gift],
    [0.55, 0.28, 0.4, 0.32, M.gift2],
    [-0.1, 0.25, 0.34, 0.3, M.green],
  ];
  for (const [x, z, sz, h, m] of gifts) {
    b.add(new THREE.BoxGeometry(sz, h, sz), m, [x, 1.7 + h / 2, z]);
    b.add(new THREE.BoxGeometry(sz + 0.02, h + 0.02, 0.06), M.brass, [x, 1.7 + h / 2, z]);
    b.add(new THREE.BoxGeometry(0.06, h + 0.02, sz + 0.02), M.brass, [x, 1.7 + h / 2, z]);
  }
  for (const z of [-0.52, 0.52]) for (const x of [-0.55, 0.55]) wheel(b, M, x, z, 0.3, false);
  return b.build();
}

// ตู้ชมวิวเปิดโล่ง: พื้นไม้ ผนังไม้เตี้ย ราวทองเหลือง ม้านั่งหันออกด้านข้าง (คนนั่งมองตุ๊กตาริมทาง)
function observationCar(M: TrainMats): THREE.Group {
  const b = new Bake();
  b.add(new THREE.BoxGeometry(3.1, 0.28, 1.05), M.black, [0, 0.62, 0]);
  b.add(worldUV(new THREE.BoxGeometry(3.0, 0.12, 1.4), 1.2), M.wood, [0, 0.82, 0]);
  for (const z of [-0.68, 0.68]) {
    b.add(worldUV(new THREE.BoxGeometry(3.0, 0.5, 0.06), 1.2), M.wood, [0, 1.12, z]);
    b.add(new THREE.BoxGeometry(3.04, 0.05, 0.08), M.red, [0, 0.9, z]);
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 3.0, 10), M.brass, [0, 1.42, z], [0, 0, Math.PI / 2]);
    for (const x of [-1.45, -0.725, 0, 0.725, 1.45]) b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.32, 8), M.brass, [x, 1.25, z]);
    garland(b, M, -1.5, 1.5, 1.38, z * 1.04, 4);
  }
  for (const x of [-1.5, 1.5]) {
    b.add(worldUV(new THREE.BoxGeometry(0.06, 0.5, 1.4), 1.2), M.wood, [x, 1.12, 0]);
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.36, 10), M.brass, [x, 1.42, 0], [Math.PI / 2, 0, 0]);
  }
  // ม้านั่งสองตัวหันหลังชนกันกลางตู้ คนนั่งหันออกสองข้าง
  for (const x of [-0.75, 0.75]) {
    b.add(worldUV(new THREE.BoxGeometry(1.1, 0.08, 0.9), 1.2), M.wood, [x, 1.15, 0]);
    b.add(worldUV(new THREE.BoxGeometry(1.1, 0.5, 0.06), 1.2), M.wood, [x, 1.42, 0]);
    b.add(new THREE.BoxGeometry(1.1, 0.06, 0.95), M.red, [x, 1.21, 0]);
  }
  for (const z of [-0.52, 0.52]) for (const x of [-1.0, 1.0]) wheel(b, M, x, z, 0.3, false);
  return b.build();
}

function coach(M: TrainMats, body: THREE.Material): THREE.Group {
  const b = new Bake();
  b.add(new THREE.BoxGeometry(3.3, 0.28, 1.05), M.black, [0, 0.62, 0]);
  b.add(new THREE.BoxGeometry(3.2, 1.25, 1.35), body, [0, 1.42, 0]);
  b.add(new THREE.BoxGeometry(3.24, 0.07, 1.39), M.brass, [0, 0.82, 0]);
  b.add(new THREE.BoxGeometry(3.24, 0.07, 1.39), M.brass, [0, 2.05, 0]);
  b.add(new THREE.CylinderGeometry(0.75, 0.75, 3.3, 18, 1, false, 0, Math.PI), M.cream, [0, 2.08, 0], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.3]);
  b.add(new THREE.CylinderGeometry(0.66, 0.66, 3.1, 16, 1, false, 0, Math.PI), M.snow, [0, 2.16, 0], [Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.28]);
  for (const z of [-0.685, 0.685]) {
    for (const x of [-1.1, -0.37, 0.37, 1.1]) {
      b.add(new THREE.BoxGeometry(0.5, 0.52, 0.02), M.window, [x, 1.52, z]);
      b.add(new THREE.BoxGeometry(0.56, 0.05, 0.04), M.brass, [x, 1.8, z]);
    }
    garland(b, M, -1.6, 1.6, 2.04, z * 1.03, 4);
  }
  for (const z of [-0.52, 0.52]) for (const x of [-1.1, 1.1]) wheel(b, M, x, z, 0.3, false);
  return b.build();
}

function caboose(M: TrainMats): THREE.Group {
  const b = new Bake();
  b.add(new THREE.BoxGeometry(2.3, 0.28, 1.05), M.black, [0, 0.62, 0]);
  b.add(new THREE.BoxGeometry(2.2, 1.2, 1.35), M.red, [0, 1.4, 0]);
  b.add(new THREE.BoxGeometry(2.4, 0.1, 1.5), M.black, [0, 2.05, 0]);
  b.add(new THREE.BoxGeometry(2.4, 0.08, 1.5), M.snow, [0, 2.13, 0]);
  b.add(new THREE.BoxGeometry(0.95, 0.55, 1.05), M.red, [0, 2.38, 0]);
  b.add(new THREE.BoxGeometry(1.05, 0.08, 1.15), M.snow, [0, 2.7, 0]);
  for (const z of [-0.685, 0.685]) for (const x of [-0.55, 0.55]) b.add(new THREE.BoxGeometry(0.44, 0.48, 0.02), M.window, [x, 1.5, z]);
  b.add(new THREE.SphereGeometry(0.11, 10, 8), M.lamp, [-1.15, 1.7, 0]);
  for (const z of [-0.52, 0.52]) for (const x of [-0.7, 0.7]) wheel(b, M, x, z, 0.3, false);
  return b.build();
}

export type XmasTrain = {
  group: THREE.Group;
  cars: { obj: THREE.Group; len: number }[];
  seat: number; // ตู้ที่นั่ง (ตู้ชมวิว)
  // วางทั้งขบวนให้ตู้ที่นั่งอยู่ที่ x (วิ่งตามแนว x บนราง z)
  place: (x: number, z: number) => void;
  // ควันจากปล่องและล้อ ใช้ตอนวิ่ง
  update: (t: number, moving: number) => void;
  dispose: () => void;
};

export function buildXmasTrain(opts: { plank: THREE.MeshStandardMaterial | null; lantern: THREE.Group | null; glow: THREE.Texture }): XmasTrain {
  const M = trainMats(opts.plank);
  const cars = [
    { obj: locomotive(M), len: 5.0 },
    { obj: tender(M), len: 2.2 },
    { obj: observationCar(M), len: 3.3 },
    { obj: coach(M, M.green), len: 3.5 },
    { obj: caboose(M), len: 2.5 },
  ];
  const seat = 2;
  const extraMats: THREE.Material[] = [];
  // ตะเกียงจริงสี่มุมตู้ชมวิว เรืองแสงอุ่น
  if (opts.lantern) {
    for (const [x, z] of [[-1.45, 0.68], [1.45, 0.68], [-1.45, -0.68], [1.45, -0.68]] as const) {
      const l = opts.lantern.clone();
      l.userData.fromModel = true; // รูปทรงเป็นของต้นฉบับ ห้ามคืนตอนทิ้งรถไฟ
      l.scale.setScalar(1.5);
      l.position.set(x, 1.45, z);
      cars[seat].obj.add(l);
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: opts.glow, color: 0xffc46b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      extraMats.push(g.material);
      g.position.set(x, 1.65, z);
      g.scale.setScalar(0.9);
      cars[seat].obj.add(g);
    }
  }
  const group = new THREE.Group();
  for (const c of cars) group.add(c.obj);
  // ระยะของแต่ละตู้จากตู้ที่นั่ง (ตู้หน้า x มากกว่า)
  const offs = cars.map(() => 0);
  for (let i = seat - 1; i >= 0; i--) offs[i] = offs[i + 1] + cars[i].len / 2 + cars[i + 1].len / 2 + 0.2;
  for (let i = seat + 1; i < cars.length; i++) offs[i] = offs[i - 1] - (cars[i - 1].len / 2 + cars[i].len / 2 + 0.2);
  // ไฟหน้ารถเรืองแสง
  const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: opts.glow, color: 0xfff0c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  head.scale.setScalar(2.2);
  head.position.set(2.3, 2.02, 0);
  cars[0].obj.add(head);
  // ควันไอน้ำจากปล่อง ลอยขึ้นแล้วจางหาย ไหลไปด้านหลังตามที่รถวิ่ง
  const puffMat = new THREE.SpriteMaterial({ map: opts.glow, color: 0xe8edf2, transparent: true, depthWrite: false, opacity: 0.6 });
  const puffs: THREE.Sprite[] = [];
  for (let k = 0; k < 9; k++) {
    const p = new THREE.Sprite(puffMat.clone());
    group.add(p);
    puffs.push(p);
  }
  let baseX = 0;
  let baseZ = 0;
  return {
    group,
    cars,
    seat,
    place: (x, z) => {
      baseX = x;
      baseZ = z;
      cars.forEach((c, i) => c.obj.position.set(x + offs[i], 0, z));
    },
    update: (t, moving) => {
      const cx = baseX + offs[0] + 1.9;
      puffs.forEach((p, k) => {
        const ph = (t * (0.45 + moving * 0.6) + k / puffs.length) % 1;
        p.position.set(cx - ph * (0.6 + moving * 2.2), 2.85 + ph * 2.3, baseZ + Math.sin(k * 2.1) * 0.15 * ph);
        p.scale.setScalar(0.5 + ph * 2.4);
        (p.material as THREE.SpriteMaterial).opacity = 0.55 * (1 - ph) * (0.5 + moving * 0.5);
      });
    },
    dispose: () => {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !(opts.lantern && isFrom(o, cars[seat].obj, opts.lantern))) m.geometry.dispose();
      });
      for (const [k, m] of Object.entries(M)) if (!(k === "wood" && opts.plank)) (m as THREE.Material).dispose();
      puffs.forEach((p) => (p.material as THREE.Material).dispose());
      puffMat.dispose();
      (head.material as THREE.Material).dispose();
      extraMats.forEach((m) => m.dispose());
    },
  };
}

// ชิ้นที่โคลนมาจากโมเดลตะเกียงใช้รูปทรงร่วมกับต้นฉบับ ห้ามคืนตรงนี้ (ชุดเครื่องมือฉากเป็นคนคืน)
function isFrom(o: THREE.Object3D, car: THREE.Object3D, _src: THREE.Group): boolean {
  let p: THREE.Object3D | null = o.parent;
  while (p && p !== car) {
    if (p.userData.fromModel) return true;
    p = p.parent;
  }
  return false;
}
