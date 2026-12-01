// ไถลเล่นในลานสเก็ต: ผู้เล่นคุมนักสเก็ตตัวน้อยด้วยการลากนิ้ว (จุดที่แตะคือกลางจอยลอย) หรือ WASD/ลูกศร
// น้ำแข็งลื่น ค่อย ๆ เร่ง ไถลต่อเมื่อปล่อย ชนขอบลานแล้วเด้งกลับ มีรอยใบมีดบนน้ำแข็ง
// เก็บดาวทองที่ลอยอยู่บนลาน และหมุนตัวโชว์ได้ (Space หรือปุ่มหมุนตัว)
import * as THREE from "three";
import { ICE_R, iceSlope, iceY } from "./rinkShape";

export type Skater = {
  group: THREE.Group;
  start: () => { pos: THREE.Vector3; tgt: THREE.Vector3 }; // มุมกล้องเริ่มต้น (ให้กล้องบินไปก่อน)
  stop: () => void;
  update: (dt: number, t: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, follow: boolean) => void;
  setStick: (x: number, y: number) => void; // ทิศเทียบกับจอ (y บวก = ออกห่างกล้อง)
  key: (code: string, down: boolean) => boolean;
  spin: () => void;
  clearKeys: () => void;
  dispose: () => void;
};

const MAX_SPEED = 7.6; // ลานใหญ่ขึ้นแล้ว เร่งได้เร็วขึ้นตาม
const PUSH = 8.6; // แรงเร่งจากการถีบ
const GRAV = 8.5; // แรงที่ดึงลงตามความชันของน้ำแข็ง

// ชุดสีนักสเก็ต: โค้ท ผ้าพันคอ/ถุงมือ หมวก ผม
export type SkaterLook = { coat: number; scarf: number; hat: number; hair: number; skin?: number };
export function buildSkaterModel(look: SkaterLook = { coat: 0xc8243b, scarf: 0x1f6b3f, hat: 0xc8243b, hair: 0x3a2a20 }) {
  const root = new THREE.Group();
  const coat = new THREE.MeshPhysicalMaterial({ color: look.coat, roughness: 0.55, clearcoat: 0.2 });
  const hatM = new THREE.MeshStandardMaterial({ color: look.hat, roughness: 0.85 });
  const knit = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.95 });
  const scarfM = new THREE.MeshStandardMaterial({ color: look.scarf, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: look.skin ?? 0xf0c9a8, roughness: 0.6 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.8 });
  const boot = new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.5 });
  const blade = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.2, metalness: 0.9 });
  const hair = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.9 });
  const torso = new THREE.Group();
  torso.position.y = 0.86;
  root.add(torso);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.42, 6, 14), coat);
  body.position.y = 0.3;
  torso.add(body);
  const hem = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.32, 16, 1, true), coat);
  hem.position.y = 0.02;
  torso.add(hem);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), skin);
  head.position.y = 0.82;
  torso.add(head);
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.178, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  hairM.position.y = 0.83;
  hairM.rotation.x = -0.25;
  torso.add(hairM);
  const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.182, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hatM);
  beanie.position.y = 0.86;
  torso.add(beanie);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.04, 8, 20), knit);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = 0.87;
  torso.add(cuff);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), knit);
  pom.position.y = 1.06;
  torso.add(pom);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pants);
    eye.position.set(s * 0.06, 0.84, 0.15);
    torso.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf28b9a, roughness: 0.7 }));
    cheek.position.set(s * 0.1, 0.78, 0.13);
    torso.add(cheek);
  }
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.055, 8, 18), scarfM);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.62;
  torso.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.03), scarfM);
  tail.position.set(0.08, 0.48, -0.14);
  torso.add(tail);
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.25, 0.52, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.36, 4, 8), coat);
    arm.position.y = -0.22;
    sh.add(arm);
    const mit = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), scarfM);
    mit.position.y = -0.46;
    sh.add(mit);
    sh.rotation.z = s * 0.35;
    torso.add(sh);
    arms.push(sh);
  }
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.1, 0.86, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.6, 4, 8), pants);
    leg.position.y = -0.38;
    hip.add(leg);
    const bt = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.26), boot);
    bt.position.set(0, -0.74, 0.04);
    hip.add(bt);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.34), blade);
    bl.position.set(0, -0.84, 0.04);
    hip.add(bl);
    root.add(hip);
    legs.push(hip);
  }
  root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
  // ท่าไถล: push = กำลังออกแรงไถล (0..1) lean = เอียงเข้าโค้ง
  const pose = (phase: number, push: number, lean: number, speed: number) => {
    const sL = Math.max(0, Math.sin(phase)) * push;
    const sR = Math.max(0, -Math.sin(phase)) * push;
    legs[0].rotation.set(-sL * 0.55, 0, 0.12 + sL * 0.25);
    legs[1].rotation.set(-sR * 0.55, 0, -0.12 - sR * 0.25);
    torso.rotation.set(0.18 + Math.min(0.2, speed * 0.04), 0, lean * 0.6);
    arms[0].rotation.set(Math.sin(phase) * (0.1 + push * 0.4), 0, -0.9 - Math.min(0.4, speed * 0.06));
    arms[1].rotation.set(-Math.sin(phase) * (0.1 + push * 0.4), 0, 0.9 + Math.min(0.4, speed * 0.06));
    tail.rotation.x = -0.3 - Math.min(0.9, speed * 0.15);
  };
  return { root, torso, arms, legs, tail, pose };
}

export function createSkater(opts: { center: THREE.Vector3; glowTex: THREE.Texture; overlay: HTMLElement; onStar: (n: number) => void; onSpin: () => void; onBump: () => void }): Skater {
  const C = opts.center;
  const group = new THREE.Group();
  group.name = "skater";
  group.visible = false;
  const model = buildSkaterModel();
  group.add(model.root);
  const p = new THREE.Vector2(0, 5.2); // ตำแหน่งในลาน (เทียบกลางลาน)
  const v = new THREE.Vector2();
  let heading = Math.PI;
  let phase = 0;
  let spinT = -1;
  let lean = 0;
  let active = false;
  let starsGot = 0;
  const stick = new THREE.Vector2();
  const keys = new Set<string>();
  const camYaw = { v: 0 };

  // ---------- ดาวทองให้เก็บ ----------
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.08 : 0.2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).center();
  const starMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb830, emissiveIntensity: 1.1, metalness: 0.5, roughness: 0.3 });
  const glowMat = new THREE.SpriteMaterial({ map: opts.glowTex, color: 0xffd98a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
  type Star = { mesh: THREE.Mesh; glow: THREE.Sprite; x: number; z: number; state: number; t: number };
  const stars: Star[] = [];
  for (let i = 0; i < 9; i++) {
    const mesh = new THREE.Mesh(starGeo, starMat);
    const glow = new THREE.Sprite(glowMat.clone());
    glow.scale.setScalar(0.9);
    group.add(mesh, glow);
    stars.push({ mesh, glow, x: 0, z: 0, state: 0, t: 0 });
  }
  function placeStar(s: Star) {
    for (let k = 0; k < 20; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.sqrt(Math.random()) * (ICE_R - 1.6);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.hypot(x - p.x, z - p.y) < 2.2) continue;
      if (stars.some((o) => o !== s && o.state === 0 && Math.hypot(o.x - x, o.z - z) < 2.4)) continue;
      s.x = x;
      s.z = z;
      break;
    }
    s.state = 0;
    s.t = 0;
  }

  // ---------- รอยใบมีดบนน้ำแข็ง ----------
  const markGeo = new THREE.PlaneGeometry(0.05, 0.32).rotateX(-Math.PI / 2);
  type Mark = { mesh: THREE.Mesh; t: number };
  const marks: Mark[] = [];
  for (let i = 0; i < 70; i++) {
    const mesh = new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    mesh.visible = false;
    group.add(mesh);
    marks.push({ mesh, t: 99 });
  }
  let markNext = 0;
  let sinceMark = 0;

  // ---------- เกล็ดน้ำแข็งกระจาย (ชนขอบ / หมุนตัว) ----------
  const sprayMat = new THREE.SpriteMaterial({ map: opts.glowTex, color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false });
  const spray: { s: THREE.Sprite; v: THREE.Vector3; t: number }[] = [];
  for (let i = 0; i < 30; i++) {
    const s = new THREE.Sprite(sprayMat.clone());
    s.visible = false;
    group.add(s);
    spray.push({ s, v: new THREE.Vector3(), t: 9 });
  }
  let sprayNext = 0;
  function burst(x: number, y: number, z: number, n: number, color = 0xeaf6ff) {
    for (let k = 0; k < n; k++) {
      const sp = spray[sprayNext];
      sprayNext = (sprayNext + 1) % spray.length;
      sp.t = 0;
      sp.s.visible = true;
      sp.s.position.set(x, y, z);
      (sp.s.material as THREE.SpriteMaterial).color.setHex(color);
      const a = Math.random() * Math.PI * 2;
      sp.v.set(Math.cos(a) * (0.8 + Math.random() * 1.6), 0.8 + Math.random() * 1.6, Math.sin(a) * (0.8 + Math.random() * 1.6));
    }
  }

  // จอยลอยบนจอ (วาดเป็นวงตรงจุดที่แตะ)
  const ring = document.createElement("div");
  ring.className = "xsk-float";
  ring.setAttribute("aria-hidden", "true");
  ring.innerHTML = "<i></i>";
  opts.overlay.appendChild(ring);

  const camPos = new THREE.Vector3();
  const camTgt = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const slope = new THREE.Vector2();

  return {
    group,
    start: () => {
      active = true;
      group.visible = true;
      p.set(0, 5.2);
      v.set(0, 0);
      heading = Math.atan2(-p.x, -p.y);
      starsGot = 0;
      stars.forEach(placeStar);
      // มุมกล้องเริ่ม: หลังนักสเก็ต มองเข้ากลางลาน
      const dir = new THREE.Vector2(p.x, p.y).normalize();
      camYaw.v = Math.atan2(-dir.x, -dir.y);
      camPos.set(C.x + p.x + dir.x * 8.4, 4.1 + iceY(p.x + dir.x * 8.4, p.y + dir.y * 8.4), C.z + p.y + dir.y * 8.4);
      camTgt.set(C.x + p.x, 1.1 + iceY(p.x, p.y), C.z + p.y);
      return { pos: camPos.clone(), tgt: camTgt.clone() };
    },
    stop: () => {
      active = false;
      group.visible = false;
      keys.clear();
      stick.set(0, 0);
      ring.classList.remove("is-on");
    },
    update: (dt, t, camera, target, follow) => {
      // ดาว: หมุน ลอยขึ้นลง เก็บแล้วพุ่งขึ้นจางหาย แล้วไปโผล่ที่ใหม่
      stars.forEach((s, i) => {
        s.t += dt;
        if (s.state === 0) {
          s.mesh.visible = s.glow.visible = active;
          s.mesh.position.set(C.x + s.x, 0.85 + iceY(s.x, s.z) + Math.sin(t * 2.4 + i) * 0.1, C.z + s.z);
          s.mesh.rotation.y = t * 2 + i;
          s.mesh.scale.setScalar(Math.min(1, s.t * 3));
          s.glow.position.copy(s.mesh.position);
          (s.glow.material as THREE.SpriteMaterial).opacity = 0.45 + Math.sin(t * 3 + i) * 0.15;
          if (active && Math.hypot(s.x - p.x, s.z - p.y) < 0.62) {
            s.state = 1;
            s.t = 0;
            starsGot++;
            opts.onStar(starsGot);
            burst(C.x + s.x, 0.9 + iceY(s.x, s.z), C.z + s.z, 10, 0xffd76a);
          }
        } else {
          const k = s.t / 0.5;
          s.mesh.position.y += dt * 2.2;
          s.mesh.rotation.y += dt * 14;
          s.mesh.scale.setScalar(Math.max(0.001, 1 + k * 0.6) * Math.max(0, 1 - k));
          (s.glow.material as THREE.SpriteMaterial).opacity = Math.max(0, 0.7 * (1 - k));
          s.glow.position.copy(s.mesh.position);
          if (s.t > 1.4) placeStar(s);
        }
      });
      // เกล็ดน้ำแข็ง
      for (const sp of spray) {
        if (sp.t > 1) continue;
        sp.t += dt;
        sp.v.y -= 6 * dt;
        sp.s.position.addScaledVector(sp.v, dt);
        sp.s.scale.setScalar(0.18 * (1 - sp.t * 0.5));
        (sp.s.material as THREE.SpriteMaterial).opacity = Math.max(0, 0.85 * (1 - sp.t));
        if (sp.t > 1) sp.s.visible = false;
      }
      // รอยใบมีดจางหายใน 3 วินาที
      for (const m of marks) {
        if (m.t > 3) continue;
        m.t += dt;
        (m.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.42 * (1 - m.t / 3));
        if (m.t > 3) m.mesh.visible = false;
      }
      if (!active) return;

      // ---------- การเคลื่อนที่บนน้ำแข็ง ----------
      let ix = stick.x;
      let iy = stick.y;
      if (keys.has("KeyW") || keys.has("ArrowUp")) iy += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) iy -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
      const il = Math.hypot(ix, iy);
      if (il > 1) {
        ix /= il;
        iy /= il;
      }
      // แปลงทิศจากจอเป็นทิศในลาน ตามมุมกล้องตอนนี้
      const cf = new THREE.Vector2(Math.sin(camYaw.v), Math.cos(camYaw.v));
      const cr = new THREE.Vector2(-cf.y, cf.x);
      const ax = (cf.x * iy + cr.x * ix) * PUSH;
      const az = (cf.y * iy + cr.y * ix) * PUSH;
      v.x += ax * dt;
      v.y += az * dt;
      // ความชันของน้ำแข็ง: ขึ้นเนินช้าลง ลงเนินเร่งเอง ขึ้นขอบชามแล้วไหลกลับลงมา
      iceSlope(p.x, p.y, slope);
      v.x -= slope.x * GRAV * dt;
      v.y -= slope.y * GRAV * dt;
      const drag = il > 0.05 ? 0.25 : 0.42; // ปล่อยแล้วไถลต่อ ค่อย ๆ ช้าลง
      v.multiplyScalar(Math.max(0, 1 - drag * dt));
      const sp = v.length();
      if (sp > MAX_SPEED) v.multiplyScalar(MAX_SPEED / sp);
      p.x += v.x * dt;
      p.y += v.y * dt;
      // ชนขอบลาน: เด้งกลับ เสียความเร็วบางส่วน
      const r = p.length();
      if (r > ICE_R) {
        const nx = p.x / r;
        const nz = p.y / r;
        p.set(nx * ICE_R, nz * ICE_R);
        const vn = v.x * nx + v.y * nz;
        if (vn > 0) {
          v.x -= 1.6 * vn * nx;
          v.y -= 1.6 * vn * nz;
          if (vn > 1.2) {
            burst(C.x + p.x + nx * 0.3, 0.3 + iceY(p.x, p.y), C.z + p.y + nz * 0.3, Math.min(14, Math.round(vn * 3)));
            opts.onBump();
          }
        }
      }
      // หันตัวตามทิศที่ไถล เอียงเข้าโค้ง
      if (sp > 0.25) {
        const want = Math.atan2(v.x, v.y);
        const diff = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
        heading += diff * Math.min(1, dt * 6);
        lean += (-diff * 0.9 - lean) * Math.min(1, dt * 5);
      } else lean *= 1 - Math.min(1, dt * 4);
      // หมุนตัวโชว์
      let spinA = 0;
      if (spinT >= 0) {
        spinT += dt;
        const k = Math.min(1, spinT / 0.9);
        spinA = (1 - Math.pow(1 - k, 3)) * Math.PI * 4;
        if (Math.floor(spinT * 20) % 2 === 0) burst(C.x + p.x, 0.15 + iceY(p.x, p.y), C.z + p.y, 1, 0xffffff);
        if (k >= 1) spinT = -1;
      }
      const pushing = il > 0.05 && sp < MAX_SPEED * 0.95;
      phase += dt * (pushing ? 5.5 : 1.2);
      // ท่าทาง: ไถลขาสลับเมื่อเร่ง ตัวโน้มไปหน้า แขนกางทรงตัว
      const strokeL = pushing ? Math.max(0, Math.sin(phase)) : 0;
      const strokeR = pushing ? Math.max(0, -Math.sin(phase)) : 0;
      model.legs[0].rotation.set(-strokeL * 0.55, 0, 0.12 + strokeL * 0.25);
      model.legs[1].rotation.set(-strokeR * 0.55, 0, -0.12 - strokeR * 0.25);
      model.torso.rotation.set(0.18 + Math.min(0.2, sp * 0.04), 0, lean * 0.6);
      model.arms[0].rotation.set(Math.sin(phase) * (pushing ? 0.5 : 0.1), 0, -0.9 - Math.min(0.4, sp * 0.06));
      model.arms[1].rotation.set(-Math.sin(phase) * (pushing ? 0.5 : 0.1), 0, 0.9 + Math.min(0.4, sp * 0.06));
      model.tail.rotation.x = -0.3 - Math.min(0.9, sp * 0.15) + Math.sin(t * 9) * 0.05;
      const groundY = iceY(p.x, p.y);
      model.root.position.set(C.x + p.x, 0.12 + groundY, C.z + p.y);
      model.root.rotation.set(0, heading + spinA, lean * 0.35);
      // รอยใบมีด
      sinceMark += sp * dt;
      if (sinceMark > 0.22 && sp > 0.6) {
        sinceMark = 0;
        const m = marks[markNext];
        markNext = (markNext + 1) % marks.length;
        m.t = 0;
        m.mesh.visible = true;
        const side = markNext % 2 ? 0.08 : -0.08;
        m.mesh.position.set(C.x + p.x + Math.cos(heading) * side, 0.1 + groundY, C.z + p.y - Math.sin(heading) * side);
        m.mesh.rotation.set(0, heading, 0);
      }
      // ---------- กล้องตามหลัง: หมุนตามทิศไถลช้า ๆ ไม่เวียนหัว ----------
      if (follow) {
        if (sp > 0.8) {
          const want = Math.atan2(v.x, v.y);
          camYaw.v += Math.atan2(Math.sin(want - camYaw.v), Math.cos(want - camYaw.v)) * Math.min(1, dt * 1.2);
        }
        const back = 8.4 + Math.min(2.4, sp * 0.3);
        let cx = p.x - Math.sin(camYaw.v) * back;
        let cz = p.y - Math.cos(camYaw.v) * back;
        // กล้องไม่ออกนอกขอบลานมากนัก (ไม่ให้ราวกั้นมาบังจอ) ยิ่งใกล้ขอบยิ่งยกกล้องสูงมองข้ามราว
        const cr = Math.hypot(cx, cz);
        const lim = ICE_R + 2.4; // ออกนอกรั้วได้นิดหน่อย กล้องสูงพอมองข้ามรั้วอยู่แล้ว
        if (cr > lim) {
          cx *= lim / cr;
          cz *= lim / cr;
        }
        const lift = Math.max(0, Math.min(1, (cr - ICE_R * 0.6) / 3));
        // กล้องลอยเหนือผิวน้ำแข็งตรงจุดที่มันอยู่ ไม่จมเนินและไม่ลอยสูงตอนลงเนิน
        tmp.set(C.x + cx, 4.1 + iceY(cx, cz) + lift * 1.4, C.z + cz);
        camPos.lerp(tmp, Math.min(1, dt * 4));
        camTgt.lerp(tmp.set(C.x + p.x + Math.sin(camYaw.v) * 2.4, 1.1 + groundY, C.z + p.y + Math.cos(camYaw.v) * 2.4), Math.min(1, dt * 6));
        camera.position.copy(camPos);
        target.copy(camTgt);
        camera.lookAt(camTgt);
      } else {
        camPos.copy(camera.position);
        camTgt.copy(target);
      }
    },
    setStick: (x, y) => {
      stick.set(x, y);
    },
    key: (code, down) => {
      if (code === "Space") {
        if (down && active) {
          spinT = 0;
          opts.onSpin();
        }
        return true;
      }
      if (!["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) return false;
      if (down) keys.add(code);
      else keys.delete(code);
      return true;
    },
    spin: () => {
      if (!active || spinT >= 0) return;
      spinT = 0;
      opts.onSpin();
    },
    clearKeys: () => {
      keys.clear();
      stick.set(0, 0);
    },
    dispose: () => {
      ring.remove();
      starGeo.dispose();
      markGeo.dispose();
    },
  };
}

// วาดจอยลอยตามนิ้ว (เรียกจากตัวจัดการ pointer ในฉาก)
export function floatStick(overlay: HTMLElement, show: boolean, ox = 0, oy = 0, dx = 0, dy = 0) {
  const ring = overlay.querySelector<HTMLDivElement>(".xsk-float");
  if (!ring) return;
  ring.classList.toggle("is-on", show);
  if (!show) return;
  const r = overlay.getBoundingClientRect();
  ring.style.transform = `translate3d(${(ox - r.left).toFixed(1)}px, ${(oy - r.top).toFixed(1)}px, 0) translate(-50%, -50%)`;
  const knob = ring.firstElementChild as HTMLElement;
  knob.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
}
