// ฉากหลังของลานปั้นหิมะ: ฟ้า ลานหิมะ ภูเขาไกล ป่าสน บ้านไม้ และของจริงรอบลาน
// แสงไม่อยู่ในนี้ ลานปั้นตั้งเอง (ต้องการเงาบนรูปทรงชัดกว่าหน้าเดินชม)
import * as THREE from "three";
import type { Updater } from "./zoneScenery";
import { mountainGeometry, worldUV, type RealKit } from "./realScene";

export type Backdrop = {
  group: THREE.Group;
  update: Updater;
  dispose: () => void;
};

// ลานปั้นรัศมี 9 เมตร ตรงกลางเรียบไว้ปั้น
export const CLEARING_R = 9;

// ฉากหลังของลานปั้น ใช้ชุดเครื่องมือฉากสมจริงชุดเดียวกับหมู่บ้าน (พื้นหิมะ ต้นสน บ้านไม้ทาสี เสาไฟจริง)
export function buildBackdrop(kit: RealKit, opts: { small: boolean; clearing?: number }): Backdrop {
  const C = opts.clearing ?? CLEARING_R;
  const group = new THREE.Group();
  const owned: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x);
  let seed = 20261219;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ฟ้าไล่สี บนฟ้าเย็น ขอบฟ้าอุ่นฝั่งพระอาทิตย์
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(200, 32, 16)),
    keep(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color(0x7fa3c9) }, mid: { value: new THREE.Color(0xdfe7f1) }, warm: { value: new THREE.Color(0xf7dcc0) } },
        vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `
          varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 warm;
          void main(){
            vec3 d = normalize(vP);
            float h = max(d.y, 0.0);
            vec3 c = mix(mid, top, pow(h, 0.6));
            float sunSide = max(dot(normalize(vec3(0.6, 0.0, 0.5)), normalize(vec3(d.x, 0.0, d.z))), 0.0);
            c = mix(c, warm, pow(1.0 - h, 6.0) * pow(sunSide, 2.0) * 0.8);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    ),
  );
  sky.frustumCulled = false;
  group.add(sky);

  // พื้นหิมะ: กลางลานเรียบ ขอบนอกเป็นลอนหิมะนุ่ม ๆ (หลายวงจากกลางถึงขอบ แสงจึงไม่เป็นแถบ)
  const R = C + 70;
  const groundGeo = keep(new THREE.RingGeometry(0, R, 128, 48));
  {
    const pos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const d = Math.hypot(x, y);
      const w = Math.min(1, Math.max(0, (d - C + 1) / 8));
      pos.setZ(i, (Math.sin(x * 0.45) * Math.cos(y * 0.5) * 0.25 + Math.sin(d * 0.9) * 0.12) * w);
    }
    groundGeo.computeVertexNormals();
    groundGeo.rotateX(-Math.PI / 2);
    worldUV(groundGeo, 3);
  }
  const ground = new THREE.Mesh(groundGeo, kit.mats.snow);
  ground.receiveShadow = true;
  ground.name = "ground";
  group.add(ground);

  // ภูเขาหิมะไกล ๆ รอบทิศ
  const mGeos = [11, 23, 37].map((sd) => keep(mountainGeometry(sd)));
  const mMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rnd() * 0.3;
    const m = new THREE.Mesh(mGeos[k % 3], mMat);
    m.scale.set(90 + rnd() * 40, 30 + rnd() * 22, 40);
    m.position.set(Math.cos(a) * (R - 12), -3, Math.sin(a) * (R - 12));
    // หันด้านกว้างเข้าหากลางลาน
    m.rotation.y = -a + Math.PI / 2;
    group.add(m);
  }

  // ป่าสนรอบลาน วาดทีละชนิดด้วย InstancedMesh
  const nTrees = opts.small ? 46 : 80;
  const mats = kit.trees.map(() => [] as THREE.Matrix4[]);
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nTrees; i++) {
    const a = rnd() * Math.PI * 2;
    // เว้นช่องตรงที่บ้านตั้งอยู่
    const r = C + 2 + rnd() * 34;
    const kind = Math.floor(rnd() * kit.trees.length);
    const sc = 0.75 + rnd() * 0.6;
    mats[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), q.setFromAxisAngle(up, rnd() * 6.28).clone(), new THREE.Vector3(sc, sc, sc)));
  }
  kit.trees.forEach((t, k) => {
    // ป่ารอบลานอยู่ไกลเกินกล่องเงา: ใช้ต้นรุ่นเบาและไม่ต้องวาดลงเงา (เดิมวาดทั้งป่าลงเงาทุกเฟรม)
    const im = new THREE.InstancedMesh(t.far, kit.treeMaterials, Math.max(1, mats[k].length));
    mats[k].forEach((m, i) => im.setMatrixAt(i, m));
    im.count = mats[k].length;
    im.castShadow = false;
    im.receiveShadow = true;
    group.add(im);
    owned.push({ dispose: () => im.dispose() });
  });

  // บ้านไม้ทาสีสามหลังหันเข้าหาลาน
  const LOOKS = [
    { tint: 0xa8322a, door: 0x1f4d34 },
    { tint: 0xf0e2c4, door: 0x7c1d24 },
    { tint: 0x6f8fae, door: 0x5a2d16 },
  ];
  LOOKS.forEach((l, i) => {
    const a = -2.0 + i * 1.05;
    const r = C + 7 + i * 1.5;
    const h = kit.house({ ...l, width: 5.8, depth: 5, seed: i + 3 });
    h.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    h.rotation.y = Math.atan2(-h.position.x, -h.position.z);
    group.add(h);
  });

  // ของจริงรอบลาน: เสาไฟสี่ต้น ม้านั่ง กองไฟมีแสงวูบวาบ ลังไม้
  let fire: THREE.Sprite | null = null;
  void kit.models.then((m) => {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const lamp = m.lamp.clone();
      lamp.position.set(Math.cos(a) * (C - 0.6), 0, Math.sin(a) * (C - 0.6));
      lamp.rotation.y = -a;
      group.add(lamp);
      const g = new THREE.Sprite(kit.mats.glow);
      g.position.set(lamp.position.x, 3.55, lamp.position.z);
      g.scale.setScalar(1.6);
      group.add(g);
    }
    const bench = m.bench.clone();
    bench.position.set(-C + 2.4, 0, 2.4);
    bench.rotation.y = Math.PI / 2 + 0.4;
    group.add(bench);
    const pit = m.firepit.clone();
    pit.position.set(C - 3.2, 0, -2.5);
    group.add(pit);
    fire = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: kit.glowTexture, color: 0xff8a3a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    fire.position.set(pit.position.x, 0.55, pit.position.z);
    fire.scale.setScalar(1.6);
    group.add(fire);
    for (const [x, z, ry, y] of [[2.8, -C + 2.2, 0.4, 0], [3.0, -C + 2.1, -0.3, 0.35]] as const) {
      const c = m.crate.clone();
      c.position.set(x, y, z);
      c.rotation.y = ry;
      group.add(c);
    }
  });

  return {
    group,
    update: (t) => {
      if (fire) fire.scale.setScalar(1.4 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.06);
    },
    dispose: () => {
      for (const o of owned) o.dispose();
    },
  };
}

// แสงสะท้อนรอบทิศจากฟ้าหิมะของเราเอง (แทน RoomEnvironment ที่เป็นห้องสตูดิโอมีโคมไฟสี่เหลี่ยมบนเพดาน)
// หิมะมีผิวมันนิด ๆ ถ้าสะท้อนห้องจะเห็นแผ่นสี่เหลี่ยมเทา ๆ บนพื้นเวลามองจากมุมสูง
// สะท้อนฟ้าจริง: ด้านบนฟ้าเย็น ขอบฟ้าสว่าง ด้านล่างขาวหิมะ และมีจุดแดดอุ่นตามทิศดวงอาทิตย์
export function skyEnvironment(renderer: THREE.WebGLRenderer, sunDir = new THREE.Vector3(0.5, 0.75, 0.35)): THREE.Texture {
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 48, 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(0x8fb2d6), mid = new THREE.Color(0xe4ecf5), bot = new THREE.Color(0xf1f4f8);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 10;
    if (h > 0) c.copy(mid).lerp(top, Math.pow(h, 0.7));
    else c.copy(mid).lerp(bot, Math.pow(-h, 0.5));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  s.add(new THREE.Mesh(geo, mat));
  // ดวงอาทิตย์สว่างเกินหนึ่ง (HDR) ให้ผิวหิมะมีประกายตามทิศแดดจริง
  const sunGeo = new THREE.SphereGeometry(0.9, 16, 12);
  const sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0d6).multiplyScalar(6) });
  const sun = new THREE.Mesh(sunGeo, sunMat);
  sun.position.copy(sunDir).normalize().multiplyScalar(8.5);
  s.add(sun);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  geo.dispose();
  mat.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  return tex;
}
