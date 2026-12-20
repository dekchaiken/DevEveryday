// ลานกองไฟ: วงหินจริง (Poly Haven stone_fire_pit) ฟืนเปลือกไม้ เปลวไฟสมจริง ประกายไฟลอยขึ้น แสงไฟกะพริบ
// ขอนไม้นั่งล้อมวง หิมะปุยรอบลาน ป้ายลอย "กองไฟ · คุยกัน" กดที่กองไฟเพื่อเปิดห้องแชทของจังหวัด
//
// เปลวไฟ: แผ่นไขว้กันสามแผ่นหันเข้ากล้องเสมอ เชดเดอร์สร้างรูปเปลวจากลายสุ่มที่ไหลขึ้น (ไม่ใช่ภาพนิ่ง)
// สีไล่จากแกนขาวอมเหลือง → ส้ม → แดงที่ปลาย ขอบนุ่ม บวกแสง (additive) จึงสว่างซ้อนกันเหมือนไฟจริง
import * as THREE from "three";
import { realBark } from "./realMats";
import { sculptSnowMaterial } from "./sculptSnow";

export type Campfire = {
  group: THREE.Group;
  center: THREE.Vector3;
  pick: (ray: THREE.Raycaster) => boolean;
  showLabel: (on: boolean) => void; // ซ่อนป้ายลอยตอนกล้องมานั่งข้างกองไฟ (ใกล้แล้วป้ายบังจอ)
  update: (t: number, dt: number, reduced: boolean) => void;
  dispose: () => void;
};

const FLAME_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // หันเข้ากล้องเสมอรอบแกนตั้ง (billboard แนวตั้ง)
    vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 s = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.0);
    c.xy += position.xy * s.xy;
    gl_Position = projectionMatrix * c;
  }
`;
const FLAME_FS = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * n(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    vec2 uv = vUv;
    float t = uTime * 1.6 + uSeed * 10.0;
    // ลายสุ่มไหลขึ้น บิดซ้ายขวาเล็กน้อย เป็นลิ้นไฟ
    float wob = (fbm(vec2(uv.y * 3.0 - t * 0.7, uSeed)) - 0.5) * 0.35 * uv.y;
    float x = (uv.x - 0.5 + wob) * 2.0;
    float q = fbm(vec2(x * 1.8, uv.y * 3.2 - t * 1.4));
    // รูปเปลว: กว้างที่โคน แหลมที่ยอด ลายสุ่มกินขอบ
    float shape = 1.0 - abs(x) / mix(1.0, 0.05, pow(uv.y, 0.8));
    float flame = smoothstep(0.0, 0.35, shape - (1.0 - q) * 0.55 * uv.y - uv.y * 0.25);
    flame *= smoothstep(0.0, 0.08, uv.y) * (1.0 - smoothstep(0.75, 1.0, uv.y));
    // สีตามความร้อน
    float heat = flame * (1.0 - uv.y * 0.65);
    vec3 col = mix(vec3(0.75, 0.12, 0.02), vec3(1.0, 0.45, 0.06), smoothstep(0.1, 0.5, heat));
    col = mix(col, vec3(1.0, 0.88, 0.55), smoothstep(0.55, 0.9, heat));
    gl_FragColor = vec4(col * 1.6, flame);
  }
`;

export function buildCampfire(opts: { x: number; z: number; glowTex: THREE.Texture; small: boolean }): Campfire {
  const group = new THREE.Group();
  group.name = "campfire";
  group.position.set(opts.x, 0, opts.z);
  // หันหน้า (ที่ว่างของวงนั่ง) เข้าหาต้นไม้กลางลาน
  group.rotation.y = Math.atan2(-opts.x, -opts.z);
  const owned: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x);

  // ---------- พื้นหิมะอัดแน่นรอบกองไฟ (หิมะละลายเป็นวงตรงกลาง) ----------
  const ground = new THREE.Mesh(keep(new THREE.CircleGeometry(3.3, 48).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0xd9dfe6, roughness: 1 })));
  ground.position.y = 0.012;
  ground.receiveShadow = true;
  group.add(ground);
  const dirt = new THREE.Mesh(keep(new THREE.CircleGeometry(1.05, 32).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0x3a2d24, roughness: 1 })));
  dirt.position.y = 0.016;
  group.add(dirt);
  // กองหิมะปุยเป็นขอบวง
  const snowMat = keep(sculptSnowMaterial());
  snowMat.vertexColors = false;
  const moundGeo = keep(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + (k % 2) * 0.12;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < 0.5) continue; // เว้นทางเข้า (ฝั่งหันเข้าลาน)
    const m = new THREE.Mesh(moundGeo, snowMat);
    const s = 0.45 + ((k * 37) % 10) * 0.04;
    m.scale.set(s * 1.5, s * 0.5, s);
    m.position.set(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2);
    m.rotation.y = -a;
    m.receiveShadow = true;
    group.add(m);
  }

  // ---------- วงหินโมเดลจริง (โหลดทีหลัง) ระหว่างรอใช้วงหินจำลอง ----------
  const stoneMat = keep(new THREE.MeshStandardMaterial({ color: 0x6f6a66, roughness: 0.95 }));
  const stoneGeo = keep(new THREE.DodecahedronGeometry(0.16, 0));
  const ring = new THREE.Group();
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const st = new THREE.Mesh(stoneGeo, stoneMat);
    st.position.set(Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62);
    st.scale.set(1.2, 0.8, 1);
    st.rotation.set(k, k * 2, 0);
    st.castShadow = true;
    ring.add(st);
  }
  group.add(ring);
  void import("three/examples/jsm/loaders/GLTFLoader.js").then(({ GLTFLoader }) =>
    new GLTFLoader().load(
      "/village/models/stone_fire_pit/stone_fire_pit.gltf",
      (g) => {
        const src = g.scene;
        const box = new THREE.Box3().setFromObject(src);
        const size = box.getSize(new THREE.Vector3());
        const s = 1.5 / Math.max(size.x, size.z);
        src.scale.setScalar(s);
        const c = box.getCenter(new THREE.Vector3());
        src.position.set(-c.x * s, -box.min.y * s, -c.z * s);
        src.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        ring.clear();
        ring.add(src);
      },
      undefined,
      () => {},
    ),
  );

  // ---------- ฟืน: ท่อนไม้เปลือกจริงวางเป็นกระโจม ปลายไหม้ดำ ----------
  const logGeo = keep(new THREE.CylinderGeometry(0.06, 0.075, 0.9, 10).rotateZ(Math.PI / 2));
  const logMat = realBark(0x6a5a50, 2);
  const seatMat = realBark(0xd0b8a0, 3);
  // หน้าตัดขอนไม้ (วงปีสีอ่อน)
  const endMat = keep(new THREE.MeshStandardMaterial({ color: 0xc8a27a, roughness: 0.9 }));
  const charMat = keep(new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 1, emissive: 0xff3a08, emissiveIntensity: 0.12 }));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const log = new THREE.Mesh(logGeo, k % 2 ? logMat : charMat);
    log.position.set(Math.cos(a) * 0.22, 0.24, Math.sin(a) * 0.22);
    log.rotation.set(0, -a, 0.85);
    log.castShadow = true;
    group.add(log);
  }
  // ถ่านแดงที่โคนไฟ
  const embersBed = new THREE.Mesh(keep(new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: opts.glowTex, color: 0xff5a14, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })));
  embersBed.position.y = 0.05;
  group.add(embersBed);

  // ---------- เปลวไฟ ----------
  const flameGeo = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  const flames: THREE.ShaderMaterial[] = [];
  const flameSpecs = [
    [0, 0, 0.9, 1.45, 0.1],
    [0.12, 0.05, 0.6, 1.05, 0.55],
    [-0.12, -0.04, 0.62, 1.1, 0.83],
    [0.02, -0.1, 0.5, 0.85, 0.31],
  ] as const;
  for (const [x, z, w, hgt, seed] of flameSpecs) {
    const m = keep(
      new THREE.ShaderMaterial({
        vertexShader: FLAME_VS,
        fragmentShader: FLAME_FS,
        uniforms: { uTime: { value: 0 }, uSeed: { value: seed } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    flames.push(m);
    const f = new THREE.Mesh(flameGeo, m);
    f.position.set(x, 0.12, z);
    f.scale.set(w, hgt, 1);
    f.frustumCulled = false;
    f.renderOrder = 5;
    group.add(f);
  }
  // แสงฟุ้งรอบกองไฟ
  const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: opts.glowTex, color: 0xff8a3a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })));
  halo.position.y = 0.7;
  halo.scale.set(3.2, 3.2, 1);
  group.add(halo);
  // แสงไฟส่องพื้นรอบกองไฟ: แผ่นเรืองแสงบนพื้น (ไม่ใช้ไฟจริง ไฟจุดหนึ่งดวงทำให้ทั้งฉากวาดหนักขึ้นมากบนมือถือ)
  const pool = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: opts.glowTex, color: 0xff8a3a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })));
  pool.position.y = 0.04;
  pool.scale.set(6.5, 1, 6.5);
  pool.renderOrder = 3;
  group.add(pool);

  // ---------- ประกายไฟลอยขึ้น ----------
  const N = opts.small ? 40 : 80;
  const sp = new Float32Array(N * 3), sv = new Float32Array(N * 4);
  const reset = (i: number, first = false) => {
    sp[i * 3] = (Math.random() - 0.5) * 0.4;
    sp[i * 3 + 1] = first ? Math.random() * 2.5 : 0.3;
    sp[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    sv[i * 4] = (Math.random() - 0.5) * 0.25;
    sv[i * 4 + 1] = 0.6 + Math.random() * 0.9;
    sv[i * 4 + 2] = (Math.random() - 0.5) * 0.25;
    sv[i * 4 + 3] = Math.random() * 6.28;
  };
  for (let i = 0; i < N; i++) reset(i, true);
  const sparkGeo = keep(new THREE.BufferGeometry());
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const sparks = new THREE.Points(sparkGeo, keep(new THREE.PointsMaterial({ map: opts.glowTex, color: 0xffb060, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  sparks.frustumCulled = false;
  group.add(sparks);

  // ---------- ขอนไม้นั่งล้อมวง (เว้นทางเข้า) ----------
  const seatGeo = keep(new THREE.CylinderGeometry(0.2, 0.22, 1.5, 12).rotateZ(Math.PI / 2));
  const seatSnowGeo = keep(new THREE.CapsuleGeometry(0.09, 1.2, 4, 10).rotateZ(Math.PI / 2));
  for (const a of [Math.PI / 2 + 1.25, Math.PI / 2 + 2.3, Math.PI / 2 + 3.4, Math.PI / 2 + 4.6, Math.PI / 2 + 5.1]) {
    const seat = new THREE.Mesh(seatGeo, [seatMat, endMat, endMat]);
    seat.position.set(Math.cos(a) * 2.0, 0.2, Math.sin(a) * 2.0);
    seat.rotation.y = -a + Math.PI / 2;
    seat.castShadow = true;
    seat.receiveShadow = true;
    group.add(seat);
    const sn = new THREE.Mesh(seatSnowGeo, snowMat);
    sn.position.set(seat.position.x, 0.39, seat.position.z);
    sn.rotation.y = seat.rotation.y;
    sn.scale.set(1, 0.5, 1.4);
    group.add(sn);
  }

  // ---------- ป้ายลอย ----------
  const label = (() => {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 160;
    const g = cv.getContext("2d")!;
    g.fillStyle = "rgba(40, 22, 12, 0.82)";
    g.beginPath();
    g.roundRect(8, 8, 496, 144, 40);
    g.fill();
    g.strokeStyle = "rgba(255, 190, 110, 0.8)";
    g.lineWidth = 4;
    g.stroke();
    // ไอคอนเปลวไฟวาดเอง (ไม่ใช้ emoji)
    g.fillStyle = "#ff9a3a";
    g.beginPath();
    g.moveTo(92, 120);
    g.bezierCurveTo(52, 104, 56, 64, 88, 36);
    g.bezierCurveTo(88, 62, 104, 66, 108, 52);
    g.bezierCurveTo(128, 76, 130, 108, 92, 120);
    g.fill();
    g.fillStyle = "#ffe08a";
    g.beginPath();
    g.ellipse(94, 102, 12, 16, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff3dc";
    g.font = "700 50px 'IBM Plex Sans Thai', sans-serif";
    g.textBaseline = "middle";
    g.fillText("กองไฟ", 150, 62);
    g.font = "500 30px 'IBM Plex Sans Thai', sans-serif";
    g.fillStyle = "rgba(255, 225, 190, 0.85)";
    g.fillText("แตะเพื่อคุยกับคนในจังหวัด", 150, 112);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(t), transparent: true, depthWrite: false })));
    s.scale.set(3.2, 1, 1);
    s.position.y = 3.1;
    return s;
  })();
  group.add(label);

  // พื้นที่กดเลือก (ทรงกระบอกล่องหนครอบกองไฟกับป้าย)
  const hit = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.4, 1.4, 3.6, 12).translate(0, 1.8, 0)), keep(new THREE.MeshBasicMaterial({ visible: false })));
  group.add(hit);

  const center = new THREE.Vector3(opts.x, 0, opts.z);
  return {
    group,
    center,
    pick: (ray) => ray.intersectObject(hit, false).length > 0,
    showLabel: (on) => {
      label.visible = on;
    },
    update: (t, dt, reduced) => {
      for (const m of flames) m.uniforms.uTime.value = reduced ? 0.5 : t;
      const flick = reduced ? 1 : 0.85 + Math.sin(t * 13) * 0.06 + Math.sin(t * 7.3 + 1) * 0.07 + Math.sin(t * 23) * 0.03;
      (pool.material as THREE.MeshBasicMaterial).opacity = 0.5 * flick;
      halo.material.opacity = 0.45 + 0.12 * flick;
      label.position.y = 3.1 + Math.sin(t * 1.4) * 0.06;
      if (reduced) return;
      const p = sparkGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        sv[i * 4 + 3] += dt * 3;
        sp[i * 3] += (sv[i * 4] + Math.sin(sv[i * 4 + 3]) * 0.15) * dt;
        sp[i * 3 + 1] += sv[i * 4 + 1] * dt;
        sp[i * 3 + 2] += (sv[i * 4 + 2] + Math.cos(sv[i * 4 + 3]) * 0.15) * dt;
        if (sp[i * 3 + 1] > 2.6) reset(i);
      }
      p.needsUpdate = true;
    },
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}
