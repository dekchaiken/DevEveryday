// หอดูดาวบนเนินหลังแนวเขา (นอกเขตลาน ไม่กินช่องวางใด ๆ): เนินหิมะ ทางเดินโคมไฟซิกแซกขึ้นยอด
// หอหินกลม ระเบียงไฟประดับ โดมเงินหมุนช้า ๆ กล้องโทรทรรศน์ชี้ฟ้า มีลำแสงจาง ๆ ให้เห็นจากลาน
// วัสดุไม่รับหมอก (เหมือนแนวเขา) จึงเห็นเป็นจุดหมายจากกลางลาน
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const OBS_ANGLE = (252 * Math.PI) / 180;
export const OBS_R = 67;
export const OBS_POS = new THREE.Vector3(Math.cos(OBS_ANGLE) * OBS_R, 0, Math.sin(OBS_ANGLE) * OBS_R);
export const OBS_TOP = 6.6; // ความสูงลานบนยอดเนิน

type V3 = [number, number, number];
const tm = new THREE.Matrix4();
const tq = new THREE.Quaternion();
const te = new THREE.Euler();
class Bake {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv" && k !== "color") g.deleteAttribute(k);
    tm.compose(new THREE.Vector3(...p), tq.setFromEuler(te.set(...r)), new THREE.Vector3(...s));
    g = g.applyMatrix4(tm);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const l = this.parts.get(mat) ?? [];
    l.push(g);
    this.parts.set(mat, l);
  }
  build() {
    const grp = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const hasColor = list.some((g) => g.attributes.color);
      if (hasColor) for (const g of list) if (!g.attributes.color) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
      const m = mergeGeometries(list, false);
      if (!m) continue;
      grp.add(new THREE.Mesh(m, mat));
    }
    this.parts.clear();
    return grp;
  }
}

export type Observatory = {
  group: THREE.Group;
  hit: THREE.Mesh; // ทรงกลมล่องหนไว้ตรวจการแตะ
  viewPos: THREE.Vector3; // จุดกล้องบนระเบียง
  viewTgt: THREE.Vector3; // มองกลับมาที่ต้นคริสต์มาสและท้องฟ้า
  scopeTgt: THREE.Vector3; // มุมกล้องโทรทรรศน์ (ท้องฟ้าเหนือลาน)
  scopePos: THREE.Vector3; // ตำแหน่งกล้องตอนส่อง (เหนือโดม ไม่มีอะไรบัง)
  sky: THREE.Group; // ท้องฟ้าตอนส่องกล้อง: ดาวละเอียด กลุ่มดาวมีชื่อ และดาวตก
  update: (t: number, reduced: boolean) => void;
  dispose: () => void;
};

export function buildObservatory(opts: { small: boolean; glowTex: THREE.Texture; onMeteor?: () => void }): Observatory {
  const group = new THREE.Group();
  group.name = "observatory";
  group.position.copy(OBS_POS);
  // หันหน้าหอเข้าหาต้นคริสต์มาส (+z ของหอ = ทิศไปกลางลาน)
  group.rotation.y = Math.atan2(-OBS_POS.x, -OBS_POS.z);
  const nf = { fog: false } as const;
  const M = {
    hill: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, ...nf }),
    stone: new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 0.9, flatShading: true, ...nf }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.9, flatShading: true, ...nf }),
    dome: new THREE.MeshPhysicalMaterial({ color: 0xdfe6ee, roughness: 0.28, metalness: 0.7, clearcoat: 0.6, ...nf }),
    slit: new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.6, ...nf }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd8a94a, roughness: 0.3, metalness: 0.9, ...nf }),
    iron: new THREE.MeshStandardMaterial({ color: 0x1d2028, roughness: 0.5, metalness: 0.6, ...nf }),
    snow: new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.85, ...nf }),
    warm: new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb347, emissiveIntensity: 1.8, ...nf }),
    pine: new THREE.MeshStandardMaterial({ color: 0x1c4a33, roughness: 0.9, flatShading: true, ...nf }),
    door: new THREE.MeshPhysicalMaterial({ color: 0x1f3d73, roughness: 0.4, clearcoat: 0.5, ...nf }),
    bulbs: [0xfff0b0, 0x9fd8ff, 0xff8fa0, 0xb4ffcc].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.7, ...nf })),
  };
  const b = new Bake();

  // ---------- เนินหิมะ: ฐานกว้าง ยอดแบนสำหรับหอ สีไล่จากเขียวเข้มเป็นหิมะ ----------
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const r = 15 * (1 - u) + 4.4 * u;
    const y = OBS_TOP * (1 - Math.pow(1 - u, 1.8)) - 0.6;
    prof.push(new THREE.Vector2(r, y));
  }
  prof.push(new THREE.Vector2(0, OBS_TOP - 0.6));
  const hillGeo = new THREE.LatheGeometry(prof, opts.small ? 40 : 72);
  {
    const p = hillGeo.getAttribute("position") as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const base = new THREE.Color(0x173a2c);
    const snow = new THREE.Color(0xe8f0f7);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const y = p.getY(i);
      // ผิวเนินขรุขระเล็กน้อย
      const n = Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.35 + Math.sin(x * 2.3 + z * 1.7) * 0.12;
      if (y < OBS_TOP - 0.9) p.setY(i, y + n * Math.min(1, y + 0.6));
      c.copy(base).lerp(snow, Math.min(1, Math.max(0, (y + 0.4) / 3.2)) * 0.92 + (n > 0.15 ? 0.06 : 0));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    hillGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    hillGeo.computeVertexNormals();
  }
  b.add(hillGeo, M.hill);
  // ต้นสนบนไหล่เนิน
  for (let k = 0; k < (opts.small ? 10 : 18); k++) {
    const a = k * 2.399 + 0.4;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.5) continue; // เว้นทางขึ้นด้านหน้า
    const r = 7 + ((k * 37) % 50) / 10;
    const u = (15 - r) / (15 - 4.4);
    const y = OBS_TOP * (1 - Math.pow(1 - u, 1.8)) - 0.7;
    const s = 0.8 + ((k * 13) % 7) / 10;
    for (let j = 0; j < 3; j++) b.add(new THREE.ConeGeometry((1.1 - j * 0.3) * s, 1.3 * s, 7), M.pine, [Math.cos(a) * r, y + (0.7 + j * 0.65) * s, Math.sin(a) * r]);
    b.add(new THREE.ConeGeometry(0.45 * s, 0.4 * s, 7), M.snow, [Math.cos(a) * r, y + 2.3 * s, Math.sin(a) * r]);
  }
  // ทางเดินซิกแซกขึ้นเนินด้านหน้า พร้อมโคมไฟ
  const lamp: THREE.Vector3[] = [];
  const pathPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const r = 14.2 * (1 - u) + 4.6 * u;
    const y = OBS_TOP * (1 - Math.pow(1 - (15 - r) / (15 - 4.4), 1.8)) - 0.52;
    const x = Math.sin(u * Math.PI * 3) * (2.6 - u * 1.8);
    pathPts.push(new THREE.Vector3(x, y, r));
    if (i % 2 === 1) lamp.push(new THREE.Vector3(x + 0.7, y, r));
  }
  for (let i = 0; i < pathPts.length - 1; i++) {
    const a = pathPts[i];
    const c = pathPts[i + 1];
    const mid = a.clone().add(c).multiplyScalar(0.5);
    const len = a.distanceTo(c);
    const yaw = Math.atan2(c.x - a.x, c.z - a.z);
    const pitch = -Math.atan2(c.y - a.y, Math.hypot(c.x - a.x, c.z - a.z));
    b.add(new THREE.BoxGeometry(1.0, 0.06, len + 0.2), M.stoneDark, [mid.x, mid.y + 0.04, mid.z], [pitch, yaw, 0]);
  }
  for (const p of lamp) {
    b.add(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 6), M.iron, [p.x, p.y + 0.55, p.z]);
    b.add(new THREE.SphereGeometry(0.16, 10, 8), M.warm, [p.x, p.y + 1.18, p.z]);
  }

  // ---------- หอดูดาว ----------
  const T = OBS_TOP - 0.6;
  b.add(new THREE.CylinderGeometry(4.3, 4.4, 0.25, 40), M.stoneDark, [0, T + 0.12, 0]);
  b.add(new THREE.CylinderGeometry(2.25, 2.4, 2.7, 18), M.stone, [0, T + 1.35, 0]);
  // แนวหินก้อนใหญ่ที่ฐาน
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.75, 0.36, 0.3), M.stoneDark, [Math.cos(a) * 2.38, T + 0.42, Math.sin(a) * 2.38], [0, -a, 0]);
  }
  // ประตูโค้งและหน้าต่างไฟอุ่น
  b.add(new THREE.BoxGeometry(0.9, 1.2, 0.12), M.door, [0, T + 0.85, 2.36]);
  b.add(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 16, 1, false, 0, Math.PI), M.door, [0, T + 1.45, 2.36], [Math.PI / 2, 0, Math.PI / 2]);
  b.add(new THREE.TorusGeometry(0.47, 0.06, 6, 16, Math.PI), M.brass, [0, T + 1.45, 2.43]);
  for (const a of [0.9, -0.9, 2.4, -2.4]) {
    const x = Math.sin(a) * 2.3;
    const z = Math.cos(a) * 2.3;
    b.add(new THREE.BoxGeometry(0.42, 0.62, 0.06), M.warm, [x, T + 1.65, z], [0, a, 0]);
    b.add(new THREE.BoxGeometry(0.52, 0.08, 0.14), M.stoneDark, [x, T + 1.3, z], [0, a, 0]);
  }
  // ระเบียงรอบหอ + ราวเหล็ก
  b.add(new THREE.CylinderGeometry(3.0, 3.0, 0.16, 36), M.stoneDark, [0, T + 2.78, 0]);
  b.add(new THREE.CylinderGeometry(3.05, 3.05, 0.1, 36), M.snow, [0, T + 2.9, 0]);
  b.add(new THREE.TorusGeometry(2.95, 0.04, 6, 48), M.iron, [0, T + 3.75, 0], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 5), M.iron, [Math.cos(a) * 2.95, T + 3.32, Math.sin(a) * 2.95]);
  }
  // ไฟประดับห้อยรอบราว
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    const sag = Math.sin(((k % 4) / 4) * Math.PI) * 0.18;
    b.add(new THREE.SphereGeometry(0.06, 6, 4), M.bulbs[k % 4], [Math.cos(a) * 2.98, T + 3.7 - sag, Math.sin(a) * 2.98]);
  }
  // คอโดม
  b.add(new THREE.CylinderGeometry(2.1, 2.1, 0.55, 32), M.stone, [0, T + 3.15, 0]);
  b.add(new THREE.TorusGeometry(2.1, 0.08, 8, 40), M.brass, [0, T + 3.42, 0], [Math.PI / 2, 0, 0]);
  const baked = b.build();
  group.add(baked);

  // ---------- โดมหมุนได้ + ช่องเปิด + กล้องโทรทรรศน์ ----------
  const dome = new THREE.Group();
  dome.position.y = T + 3.42;
  group.add(dome);
  const domeMesh = new THREE.Mesh(new THREE.SphereGeometry(2.05, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), M.dome);
  dome.add(domeMesh);
  // ตะเข็บโดมสีทองเหลือง
  for (let k = 0; k < 8; k++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(2.06, 0.025, 4, 32, Math.PI / 2), M.brass);
    rib.rotation.set(0, (k / 8) * Math.PI * 2, Math.PI / 2);
    rib.rotation.order = "YXZ";
    dome.add(rib);
  }
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.2, 0.08), M.slit);
  slit.position.set(0, 1.0, 1.75);
  slit.rotation.x = -0.55;
  dome.add(slit);
  const scope = new THREE.Group();
  scope.position.set(0, 0.9, 0.9);
  scope.rotation.x = -0.75;
  dome.add(scope);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.6, 18), M.brass);
  tube.position.y = 1.0;
  scope.add(tube);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 18), M.iron);
  lens.position.y = 2.3;
  scope.add(lens);
  // ดาวทองบนยอดโดม
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.14 : 0.34;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb830, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3, fog: false }));
  star.position.set(0, T + 5.85, 0);
  group.add(star);

  // ลำแสงจาง ๆ จากกล้องขึ้นฟ้า (เห็นจากลาน)
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xbfe1ff, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.18, 26, 20, 1, true).translate(0, 13 + 2.3, 0), beamMat);
  scope.add(beam);

  // แสงเรืองของโคมและหน้าต่าง
  const glowPts: number[] = [];
  for (const p of lamp) glowPts.push(p.x, p.y + 1.18, p.z);
  glowPts.push(0, T + 1.65, 2.6, 0, T + 5.85, 0);
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute("position", new THREE.Float32BufferAttribute(glowPts, 3));
  const glow = new THREE.Points(gGeo, new THREE.PointsMaterial({ size: 2.2, map: opts.glowTex, color: 0xffc46b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  group.add(glow);

  // ทรงกลมล่องหนไว้แตะ (ใหญ่พอแตะง่ายจากระยะไกล)
  const hit = new THREE.Mesh(new THREE.SphereGeometry(7.5, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = T + 2.5;
  hit.userData.zoneKind = "observatory";
  group.add(hit);

  group.updateMatrixWorld(true);
  const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(group.matrixWorld);
  const viewPos = toWorld(0.6, T + 4.6, 5.2);
  const viewTgt = new THREE.Vector3(0, 6.5, 0);
  const scopeTgt = toWorld(0, T + 60, 70);
  const scopePos = toWorld(0, T + 6.9, 1.4);
  // ---------- ท้องฟ้าตอนส่องกล้อง ----------
  // แยกเป็นกลุ่มเดียว เปิด/ปิดพร้อมกัน: ดาวละเอียดทั้งฟ้า · กลุ่มดาวมีชื่อ · ดาวตก
  const sky = new THREE.Group();
  sky.visible = false;

  const SKY_R = 170;
  // แปลงมุมกวาด (องศา วัดจากทิศที่หอหันหน้า) กับมุมเงย ให้เป็นจุดบนทรงกลมรอบจุดส่องกล้อง
  const dirOf = (az: number, alt: number, r = SKY_R) => {
    const a = (az * Math.PI) / 180;
    const e = (alt * Math.PI) / 180;
    const ce = Math.cos(e);
    return new THREE.Vector3(scopePos.x + Math.sin(a) * ce * r, scopePos.y + Math.sin(e) * r, scopePos.z + Math.cos(a) * ce * r);
  };

  const N = opts.small ? 1800 : 3600;
  const sp = new Float32Array(N * 3);
  const sc = new Float32Array(N * 3);
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const u = Math.random();
    const v = 0.08 + Math.random() * 0.92;
    const th = u * Math.PI * 2;
    const ph = Math.acos(1 - v); // ครึ่งบนของท้องฟ้า
    sp[i * 3] = scopePos.x + Math.sin(ph) * Math.cos(th) * SKY_R;
    sp[i * 3 + 1] = scopePos.y + Math.cos(ph) * SKY_R;
    sp[i * 3 + 2] = scopePos.z + Math.sin(ph) * Math.sin(th) * SKY_R;
    col.setHSL(Math.random() < 0.5 ? 0.58 : 0.1, 0.5, 0.75 + Math.random() * 0.25);
    sc[i * 3] = col.r;
    sc[i * 3 + 1] = col.g;
    sc[i * 3 + 2] = col.b;
  }
  const skyGeo = new THREE.BufferGeometry();
  skyGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  skyGeo.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(skyGeo, new THREE.PointsMaterial({ size: 1.5, map: opts.glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true }));
  stars.frustumCulled = false;
  sky.add(stars);

  // ---------- กลุ่มดาวมีชื่อ: ดาวสว่าง เส้นลาก และป้ายชื่อไทย ----------
  // [มุมกวาด, มุมเงย] ของดาวแต่ละดวง และคู่ที่ลากเส้นถึงกัน
  type Consto = { name: string; note: string; az: number; alt: number; stars: [number, number][]; links: [number, number][] };
  const CONSTOS: Consto[] = [
    {
      name: "นายพราน",
      note: "เข็มขัดสามดวงเรียงกัน",
      az: -72,
      alt: 34,
      stars: [[-7, 9], [7, 8], [-2.5, 1], [0, 0], [2.5, -1], [-6, -9], [6, -10]],
      links: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 1], [5, 6]],
    },
    {
      name: "หมีใหญ่",
      note: "กระบวยตักน้ำเจ็ดดวง",
      az: 54,
      alt: 40,
      stars: [[-11, 2], [-7, 5], [-3, 5], [0, 2], [3, 0], [6, -2], [10, -1]],
      links: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
    },
    {
      name: "ค้างคาว",
      note: "รูปตัว W บนฟ้าเหนือ",
      az: 148,
      alt: 48,
      stars: [[-8, 0], [-4, 5], [0, 0], [4, 5], [8, 1]],
      links: [[0, 1], [1, 2], [2, 3], [3, 4]],
    },
    { name: "ดาวเหนือ", note: "ดวงเดียวที่ไม่ขยับทั้งคืน", az: -168, alt: 30, stars: [[0, 0]], links: [] },
    { name: "ดาวลูกไก่", note: "กระจุกดาวเจ็ดพี่น้อง", az: 112, alt: 26, stars: [[-1.6, 1.2], [0, 0], [1.5, 1], [0.6, -1.4], [-1.2, -1], [2.4, -0.3], [-0.4, 2.2]], links: [] },
  ];

  // ป้ายชื่อไทย: วาดลงแคนวาสแล้วทำเป็นป้ายลอยหันเข้าหากล้องเสมอ
  function thaiFont(px: number, w = 700) {
    const css = typeof window !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue("--font-thai").trim() : "";
    return `${w} ${px}px ${css || '"IBM Plex Sans Thai"'}, "Noto Sans Thai", system-ui, sans-serif`;
  }
  function labelSprite(name: string, note: string) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 160;
    const g = c.getContext("2d")!;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,0.85)";
    g.shadowBlur = 12;
    g.fillStyle = "#ffe6ad";
    g.font = thaiFont(62);
    g.fillText(name, 256, 56);
    g.fillStyle = "rgba(226,238,255,0.72)";
    g.font = thaiFont(34, 500);
    g.fillText(note, 256, 116);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0.9 }));
    spr.scale.set(26, 8.1, 1);
    return spr;
  }

  const brightMat = new THREE.PointsMaterial({ size: 5.6, map: opts.glowTex, color: 0xfff4d6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x8fc4ff, transparent: true, opacity: 0.3, depthWrite: false, fog: false });
  for (const co of CONSTOS) {
    const pts = co.stars.map(([dx, dy]) => dirOf(co.az + dx, co.alt + dy));
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const pm = new THREE.Points(g, brightMat);
    pm.frustumCulled = false;
    sky.add(pm);
    if (co.links.length) {
      const seg: THREE.Vector3[] = [];
      for (const [a, c2] of co.links) seg.push(pts[a], pts[c2]);
      const ls = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), lineMat);
      ls.frustumCulled = false;
      sky.add(ls);
    }
    const lab = labelSprite(co.name, co.note);
    const low = Math.min(...co.stars.map(([, dy]) => dy));
    lab.position.copy(dirOf(co.az, co.alt + low - 7));
    sky.add(lab);
  }

  // ---------- ดาวตก ----------
  // หัวสว่างลากหางยาว ใช้แผ่นสี่เหลี่ยมไล่สีหันเข้าหาจุดส่องกล้องเสมอ (มองจากที่อื่นไม่เห็นอยู่แล้ว)
  const tailCan = document.createElement("canvas");
  tailCan.width = 256;
  tailCan.height = 16;
  {
    const g = tailCan.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.75, "rgba(198,226,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,1)");
    g.fillStyle = grad;
    for (let x = 0; x < 256; x++) {
      const h = 2 + (x / 256) * 13;
      g.fillRect(x, 8 - h / 2, 1, h);
    }
  }
  const tailTex = new THREE.CanvasTexture(tailCan);
  tailTex.colorSpace = THREE.SRGBColorSpace;
  const tailGeo = new THREE.PlaneGeometry(1, 1).translate(-0.5, 0, 0);
  type Meteor = { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; life: number; counted: boolean };
  const meteors: Meteor[] = [];
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(tailGeo, new THREE.MeshBasicMaterial({ map: tailTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, opacity: 0 }));
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false; // คำนวณเมทริกซ์เองทุกเฟรมเพื่อให้หางชี้ไปตามทางที่พุ่ง
    sky.add(mesh);
    meteors.push({ mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 9, life: 1, counted: false });
  }
  let nextMeteor = 1.5;
  function launchMeteor(m: Meteor) {
    // เริ่มจากที่ไหนก็ได้บนฟ้า พุ่งไปอีกทางหนึ่งเป็นระยะหนึ่ง
    const az = Math.random() * 360 - 180;
    const alt = 18 + Math.random() * 55;
    const span = 26 + Math.random() * 30;
    const dir = Math.random() * Math.PI * 2;
    m.from.copy(dirOf(az, alt));
    m.to.copy(dirOf(az + Math.cos(dir) * span, Math.max(4, alt + Math.sin(dir) * span * 0.5)));
    m.t = 0;
    m.life = 0.85 + Math.random() * 0.6;
    m.counted = false;
    m.mesh.visible = true;
  }

  const mTmp = new THREE.Vector3();
  const mHead = new THREE.Vector3();
  const mEye = new THREE.Vector3();
  const mUp = new THREE.Vector3();
  const mScale = new THREE.Vector3();
  let lastT = 0;
  return {
    group,
    hit,
    viewPos,
    viewTgt,
    scopeTgt,
    scopePos,
    sky,
    update: (t, reduced) => {
      if (reduced) return;
      dome.rotation.y = Math.sin(t * 0.08) * 0.5;
      scope.rotation.x = -0.75 + Math.sin(t * 0.13) * 0.08;
      beamMat.opacity = 0.06 + Math.sin(t * 1.3) * 0.025;
      star.rotation.y = t * 0.6;
      if (!sky.visible) return;
      // ดาวตกวิ่งเฉพาะตอนส่องกล้อง (เวลาเดินจากนาฬิกาฉาก ไม่ต้องรับ dt เข้ามา)
      const dt = Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      nextMeteor -= dt;
      if (nextMeteor <= 0) {
        const free = meteors.find((m) => m.t > m.life);
        if (free) launchMeteor(free);
        nextMeteor = 2.2 + Math.random() * 5;
      }
      for (const m of meteors) {
        if (m.t > m.life) {
          if (m.mesh.visible) m.mesh.visible = false;
          continue;
        }
        m.t += dt;
        const k = Math.min(1, m.t / m.life);
        mHead.lerpVectors(m.from, m.to, k);
        // หางยาวขึ้นตอนออกตัวแล้วค่อยสั้นลงตอนจาง
        const tailLen = m.from.distanceTo(m.to) * Math.min(0.26, k * 0.5);
        mTmp.copy(m.from).sub(m.to).normalize();
        // วางแผ่นให้แกนยาวไปตามทางที่พุ่ง และหน้าแผ่นหันเข้าหาจุดส่องกล้อง
        mEye.copy(scopePos).sub(mHead).normalize();
        mUp.crossVectors(mEye, mTmp).normalize();
        mScale.set(Math.max(0.5, tailLen), 2.4, 1);
        m.mesh.matrix.makeBasis(mTmp, mUp, mEye).scale(mScale).setPosition(mHead);
        m.mesh.matrixWorldNeedsUpdate = true;
        (m.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(Math.min(1, k) * Math.PI) * 0.95;
        if (!m.counted && k > 0.35) {
          m.counted = true;
          opts.onMeteor?.();
        }
      }
    },
    dispose: () => {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
      });
    },
  };
}
