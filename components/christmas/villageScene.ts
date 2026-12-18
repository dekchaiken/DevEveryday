// ฉากหลังของโซนหมู่บ้านปั้นหิมะ: ฟ้า ลานหิมะ เนินไกล ป่าสน บ้านไม้ และของวางรอบลาน
//
// แยกออกมาจากหน้าปั้น เพราะหน้าหมู่บ้านรวม (เฟส C) จะใช้ฉากชุดเดียวกัน
// แสงไม่อยู่ในนี้ แต่ละหน้าตั้งเอง: หน้าปั้นต้องการเงาบนรูปทรงชัดกว่าหน้าเดินชม
import * as THREE from "three";
import { buildCottage, candyCane, giftBox, miniPine, snowSurface, type Updater } from "./zoneScenery";

export type Backdrop = {
  group: THREE.Group;
  update: Updater;
  dispose: () => void;
};

// ลานกลางเรียบ ขอบนอกเป็นคลื่นหิมะ ลานปั้นใช้ 9 เมตร หมู่บ้านขยายตามจำนวนตุ๊กตา
export const CLEARING_R = 9;

export function buildBackdrop(opts: { seed?: number; trees?: number; clearing?: number } = {}): Backdrop {
  const C = opts.clearing ?? CLEARING_R;
  const group = new THREE.Group();
  const owned: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x);

  // ฟ้าไล่สีแบบเช้าหิมะตก ขอบฟ้าอุ่นนิดหนึ่ง ด้านบนเย็น ไม่ให้เป็นสีเดียวแบน ๆ
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(Math.max(120, C + 110), 32, 20)),
    keep(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color(0x9ab8d4) }, mid: { value: new THREE.Color(0xdfe8f2) }, bot: { value: new THREE.Color(0xf6ead9) } },
        vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `
          varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
          void main(){
            float h = normalize(vP).y;
            vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.7)) : mix(mid, bot, pow(-h, 0.6));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    ),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  group.add(sky);

  // ลานหิมะ: กลางเรียบไว้ปั้น ขอบนอกค่อย ๆ เป็นลูกคลื่น
  // ต้องมีจุดยอดหลายวงจากกลางถึงขอบ (RingGeometry วงในรัศมีศูนย์)
  // เดิมใช้ CircleGeometry(C, 96, 1) โดยเข้าใจว่า 1 คือจำนวนวง แต่ที่จริงคือมุมเริ่มต้น
  // พื้นจึงเป็นสามเหลี่ยมยาวจากกลางถึงขอบ แสงถูกเกลี่ยตามแนวยาว เห็นเป็นแถบเทาเป็นรัศมีเวลามองจากมุมสูง
  const groundGeo = keep(new THREE.RingGeometry(0, C, 128, Math.max(16, Math.round(C * 1.6))));
  {
    const pos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const d = Math.hypot(x, y);
      const flat = C - 5.6;
      const w = Math.max(0, (d - flat) / (C - flat));
      pos.setZ(i, (Math.sin(x * 0.9) * Math.cos(y * 1.1) * 0.1 + Math.sin(d * 1.7) * 0.05) * w * w);
    }
    groundGeo.computeVertexNormals();
  }
  const ground = new THREE.Mesh(groundGeo, keep(snowSurface()));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = "ground";
  group.add(ground);

  // ทุ่งหิมะกว้างรอบนอก ให้ขอบลานไม่เป็นเส้นตัดชัด
  const far = new THREE.Mesh(keep(new THREE.CircleGeometry(Math.max(90, C + 80), 56)), keep(new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.95 })));
  far.rotation.x = -Math.PI / 2;
  far.position.y = -0.03;
  group.add(far);

  // เนินหิมะไกล ๆ ให้ขอบฟ้าไม่ว่างเปล่า ใช้รูปทรงกับวัสดุชุดเดียวทุกลูก
  const hillGeo = keep(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const hillMat = keep(new THREE.MeshStandardMaterial({ color: 0xe9f1fb, roughness: 0.96 }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r = Math.max(42, C + 34) + (i % 3) * 7;
    const w = 16 + (i % 4) * 5;
    const h = new THREE.Mesh(hillGeo, hillMat);
    h.scale.set(w, w * 0.26, w);
    h.position.set(Math.cos(a) * r, -1.2, Math.sin(a) * r);
    group.add(h);
  }

  // ป่าสนมีหิมะเกาะยอด ตัวเดียวกับที่ใช้ในลานหลัก ทั้งเว็บจึงดูเป็นโลกเดียวกัน
  let seed = opts.seed ?? 20261218;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const nTrees = opts.trees ?? 54;
  for (let i = 0; i < nTrees; i++) {
    const a = rnd() * Math.PI * 2;
    const r = C + 0.4 + rnd() * 26;
    const t = miniPine(1.5 + rnd() * 2.6, 0.85 + rnd() * 0.5);
    t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    t.rotation.y = rnd() * Math.PI * 2;
    group.add(t);
  }

  // บ้านไม้สองหลัง ให้รู้สึกว่าลานนี้อยู่ในหมู่บ้าน ไม่ใช่กลางทุ่งเปล่า
  const cottages = [buildCottage({ body: "cream", lights: "warm" }), buildCottage({ body: "mint", lights: "warm" })];
  cottages.forEach((c, i) => {
    const a = -1.15 + i * 1.75;
    const r = C + 4 + i * 2;
    c.group.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    c.group.rotation.y = -a + Math.PI / 2;
    c.group.scale.setScalar(1.25);
    group.add(c.group);
  });

  // ของเล็ก ๆ วางรอบลาน ให้สายตามีอะไรให้ดูระหว่างปั้น
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const r = C - 1.6 - rnd() * 1.8;
    const g = rnd() < 0.55 ? giftBox(0.3 + rnd() * 0.2, [0xc8323f, 0x2f7a4a, 0x3f74b8][i % 3], 0xf5e6b8) : candyCane();
    g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    g.rotation.y = rnd() * Math.PI * 2;
    group.add(g);
  }

  return {
    group,
    update: (t, reduced) => cottages.forEach((c) => c.update(t, reduced)),
    dispose: () => {
      for (const o of owned) o.dispose();
      // ต้นสน บ้าน และของวาง สร้างด้วยรูปทรงของตัวเอง คืนให้หมด ยกเว้นที่ถูกทำเครื่องหมายว่าใช้ร่วม
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (!m.geometry.userData?.shared) m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const x of mats) if (!x.userData?.shared) x.dispose();
      });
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
