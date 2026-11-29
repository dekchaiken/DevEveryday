// เกมปาก้อนหิมะในลาน: กดค้างที่เป้าหมายเพื่อเล็ง วงแหวนพลังวิ่งขึ้นลง ปล่อยตอนอยู่ในช่องทองจะแม่นที่สุด
// เส้นโค้งจุด ๆ บอกทางที่ก้อนหิมะจะลอยไป วงบนพื้นบอกจุดตก
// โดนเป้ากวางเรนเดียร์ +3 โดนคนในลาน +1 ปล่อยในช่องทอง +1 คนที่โดนอาจหัวเราะ ปัดเสื้อ หรือก้มปั้นหิมะปาคืน
//
// ประสิทธิภาพ: ก้อนหิมะ เกล็ดหิมะแตก และรอยหิมะบนพื้นใช้ของชุดเดิมวนใช้ (pool) ไม่สร้างใหม่ระหว่างเล่น
import * as THREE from "three";
import type { PlazaCrowd } from "./plazaCrowd";

export type SnowHitKind = "target" | "person" | "tree" | "ground";
export type SnowballGame = {
  group: THREE.Group;
  setActive: (on: boolean, opts: { targets: boolean; throwBack: boolean }) => void;
  placeTargets: () => void; // วางเป้าใหม่ทั้งหมดรอบมุมกล้องปัจจุบัน (เรียกหลังกล้องลงถึงระดับสายตา)
  aimStart: (clientX: number, clientY: number, coarse: boolean) => void;
  aimMove: (clientX: number, clientY: number) => void;
  aimEnd: () => void;
  aimCancel: () => void;
  aiming: () => boolean;
  debug: () => { aim: number[]; land: number[]; via: string };
  update: (dt: number, t: number) => void;
  dispose: () => void;
};

type Deps = {
  camera: THREE.PerspectiveCamera;
  dom: HTMLElement; // แคนวาส (ใช้หาพิกัดจุดแตะ)
  overlay: HTMLElement; // ชั้นสำหรับวงแหวนพลังและตัวเลขคะแนน
  crowd: PlazaCrowd;
  small: boolean;
  pixelRatio: () => number;
  onHit: (kind: SnowHitKind, points: number, perfect: boolean) => void;
  onThrow: () => void;
  onSplat: () => void; // โดนคนในลานปาคืนใส่จอ
};

const G = 9.8;
const SWEET = 0.72; // กลางช่องทองบนวงแหวนพลัง
const HALF = 0.13; // ครึ่งความกว้างช่องทอง
const PERIOD = 1.7; // วินาทีที่วงแหวนวิ่งขึ้นและลงหนึ่งรอบ
const RANGE = 30; // ปาได้ไกลสุด (เมตร)
const BALL_R = 0.11;
const TARGET_R = 0.62;
const C = 2 * Math.PI * 32; // เส้นรอบวงของวงแหวนพลัง (SVG r=32)

// ---------- ลายหน้าเป้ากวางเรนเดียร์ ----------
function targetTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const ring = (r: number, col: string) => {
    g.beginPath();
    g.arc(128, 128, r, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  };
  ring(127, "#f6efe2");
  ring(118, "#c8323f");
  ring(100, "#f6efe2");
  ring(90, "#c8323f");
  ring(80, "#8a5a3b");
  // ลายขีดรอบขอบเหมือนลูกกวาด
  g.save();
  g.translate(128, 128);
  for (let i = 0; i < 16; i++) {
    g.rotate((Math.PI * 2) / 16);
    g.fillStyle = "rgba(246,239,226,0.9)";
    g.fillRect(104, -4, 12, 8);
  }
  g.restore();
  // ตา จมูกแดง แก้ม ปาก
  const dot = (x: number, y: number, r: number, col: string) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  };
  ring(56, "#a06b46");
  dot(100, 108, 13, "#fff");
  dot(156, 108, 13, "#fff");
  dot(102, 111, 7, "#1d1410");
  dot(154, 111, 7, "#1d1410");
  dot(104, 108, 2.5, "#fff");
  dot(156, 108, 2.5, "#fff");
  dot(86, 140, 9, "rgba(240,140,150,0.55)");
  dot(170, 140, 9, "rgba(240,140,150,0.55)");
  dot(128, 140, 17, "#e0283a");
  dot(122, 134, 5, "rgba(255,255,255,0.7)");
  g.beginPath();
  g.arc(128, 150, 16, 0.2 * Math.PI, 0.8 * Math.PI);
  g.strokeStyle = "#3b2518";
  g.lineWidth = 4;
  g.lineCap = "round";
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// รอยหิมะแตกบนพื้น: ก้อนกลมขอบหยัก
function splatTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(255,255,255,0.95)";
  g.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 34 + Math.sin(i * 2.7) * 7 + Math.cos(i * 1.3) * 5;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  for (let i = 0; i < 9; i++) {
    const a = i * 0.71 * Math.PI;
    const r = 44 + (i % 3) * 7;
    g.beginPath();
    g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 4 + (i % 4) * 2, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function antler(side: number) {
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.12, 0.22, 0),
    new THREE.Vector3(side * 0.3, 0.38, 0),
    new THREE.Vector3(side * 0.36, 0.56, 0),
  ];
  const main = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035, 6);
  const b1 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pts[1], new THREE.Vector3(side * 0.06, 0.4, 0), new THREE.Vector3(side * 0.02, 0.5, 0)]), 6, 0.028, 5);
  const b2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pts[2], new THREE.Vector3(side * 0.42, 0.4, 0), new THREE.Vector3(side * 0.52, 0.46, 0)]), 6, 0.026, 5);
  return [main, b1, b2];
}

const easeOutBack = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);

export function buildSnowballGame(d: Deps): SnowballGame {
  const { camera, crowd } = d;
  const group = new THREE.Group();
  group.name = "snowball-game";
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  // ---------- ก้อนหิมะ ----------
  const ballGeo = keep(new THREE.IcosahedronGeometry(BALL_R, 2));
  // ผิวขรุขระเล็กน้อยให้ดูเป็นหิมะปั้น
  {
    const p = ballGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const n = 1 + Math.sin(v.x * 91 + v.y * 57) * 0.06 + Math.cos(v.z * 73) * 0.05;
      v.multiplyScalar(n);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    ballGeo.computeVertexNormals();
  }
  const ballMat = keep(new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.92, metalness: 0, emissive: 0x9fb8d8, emissiveIntensity: 0.22 }));
  type Ball = { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; life: number; on: boolean; mine: boolean; perfect: boolean; trail: number; aimCam: THREE.Vector3 | null };
  const balls: Ball[] = [];
  for (let i = 0; i < 10; i++) {
    const mesh = new THREE.Mesh(ballGeo, ballMat);
    mesh.visible = false;
    mesh.castShadow = !d.small;
    group.add(mesh);
    balls.push({ mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, on: false, mine: true, perfect: false, trail: 0, aimCam: null });
  }

  // ---------- เกล็ดหิมะแตกกระจาย (จุดนุ่ม ๆ มีสีและจางหายเองทีละเม็ด) ----------
  const PN = d.small ? 260 : 480;
  const pPos = new Float32Array(PN * 3);
  const pCol = new Float32Array(PN * 3);
  const pA = new Float32Array(PN);
  const pS = new Float32Array(PN);
  const pVel = new Float32Array(PN * 3);
  const pLife = new Float32Array(PN);
  const pMax = new Float32Array(PN).fill(1);
  const pGeo = keep(new THREE.BufferGeometry());
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute("aAlpha", new THREE.BufferAttribute(pA, 1));
  pGeo.setAttribute("aSize", new THREE.BufferAttribute(pS, 1));
  const pMat = keep(
    new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: `
        attribute float aAlpha; attribute float aSize; attribute vec3 color;
        uniform float uScale; varying float vA; varying vec3 vC;
        void main() {
          vA = aAlpha; vC = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aAlpha > 0.001 ? aSize * uScale / max(0.1, -mv.z) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vA; varying vec3 vC;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.12, r) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vC, a);
        }`,
      transparent: true,
      depthWrite: false,
    }),
  );
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  group.add(points);
  let pNext = 0;
  const tmpCol = new THREE.Color();
  function puff(at: THREE.Vector3, n: number, speed: number, hex = 0xffffff, size = 0.09, up = 1.6) {
    tmpCol.setHex(hex);
    for (let k = 0; k < n; k++) {
      const i = pNext;
      pNext = (pNext + 1) % PN;
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const sp = speed * (0.35 + Math.random() * 0.75);
      pPos[i * 3] = at.x;
      pPos[i * 3 + 1] = at.y;
      pPos[i * 3 + 2] = at.z;
      pVel[i * 3] = s * Math.cos(th) * sp;
      pVel[i * 3 + 1] = Math.abs(u) * sp * up * 0.7 + sp * 0.3;
      pVel[i * 3 + 2] = s * Math.sin(th) * sp;
      pCol[i * 3] = tmpCol.r;
      pCol[i * 3 + 1] = tmpCol.g;
      pCol[i * 3 + 2] = tmpCol.b;
      pS[i] = size * (0.6 + Math.random() * 0.9);
      pMax[i] = 0.55 + Math.random() * 0.55;
      pLife[i] = pMax[i];
      pA[i] = 1;
    }
  }

  // ---------- รอยหิมะบนพื้น ----------
  const splatTex = keep(splatTexture());
  const splatGeo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  type Splat = { mesh: THREE.Mesh; t: number; on: boolean; size: number };
  const splats: Splat[] = [];
  for (let i = 0; i < 10; i++) {
    const mat = keep(new THREE.MeshBasicMaterial({ map: splatTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, color: 0xf5f9ff }));
    const mesh = new THREE.Mesh(splatGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    splats.push({ mesh, t: 0, on: false, size: 1 });
  }
  let splatNext = 0;
  function groundSplat(x: number, z: number, size: number) {
    const s = splats[splatNext];
    splatNext = (splatNext + 1) % splats.length;
    s.on = true;
    s.t = 0;
    s.size = size;
    s.mesh.position.set(x, 0.035, z);
    s.mesh.rotation.y = Math.random() * Math.PI * 2;
    s.mesh.visible = true;
  }

  // ---------- เส้นโค้งเล็ง และวงจุดตก ----------
  const ARC_N = 30;
  const arcPos = new Float32Array(ARC_N * 3);
  const arcA = new Float32Array(ARC_N);
  const arcGeo = keep(new THREE.BufferGeometry());
  arcGeo.setAttribute("position", new THREE.BufferAttribute(arcPos, 3));
  arcGeo.setAttribute("aAlpha", new THREE.BufferAttribute(arcA, 1));
  const arcMat = keep(
    new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 }, uColor: { value: new THREE.Color(0xffffff) } },
      vertexShader: `
        attribute float aAlpha; uniform float uScale; varying float vA;
        void main() {
          vA = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = 0.075 * uScale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.25, r) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  const arc = new THREE.Points(arcGeo, arcMat);
  arc.frustumCulled = false;
  arc.renderOrder = 10;
  arc.visible = false;
  group.add(arc);
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.36, 0.46, 40).rotateX(-Math.PI / 2)), ringMat);
  const ringDot = new THREE.Mesh(keep(new THREE.CircleGeometry(0.1, 20).rotateX(-Math.PI / 2)), ringMat);
  const reticle = new THREE.Group();
  reticle.add(ring, ringDot);
  reticle.visible = false;
  reticle.renderOrder = 9;
  group.add(reticle);

  // ---------- เป้ากวางเรนเดียร์ ----------
  const faceTex = keep(targetTexture());
  const faceMat = keep(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 0.28 }));
  const woodMat = keep(new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.8 }));
  const faceGeo = keep(new THREE.CircleGeometry(TARGET_R, 40));
  const rimGeo = keep(new THREE.CylinderGeometry(TARGET_R + 0.02, TARGET_R + 0.02, 0.07, 40, 1, true).rotateX(Math.PI / 2));
  const backGeo = keep(new THREE.CircleGeometry(TARGET_R + 0.02, 40).rotateY(Math.PI));
  const earGeo = keep(new THREE.SphereGeometry(0.13, 10, 8).scale(1.5, 0.75, 0.4));
  const antlerGeos = [...antler(-1), ...antler(1)].map(keep);
  const glowMat = keep(new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.0, depthWrite: false }));
  const haloGeo = keep(new THREE.RingGeometry(TARGET_R + 0.06, TARGET_R + 0.2, 40));
  type Target = { root: THREE.Group; board: THREE.Group; halo: THREE.Mesh; anchor: THREE.Vector3; side: THREE.Vector3; amp: number; ph: number; speed: number; baseY: number; state: "in" | "live" | "hit" | "gone"; t: number; pos: THREE.Vector3 };
  const targets: Target[] = [];
  for (let i = 0; i < 3; i++) {
    const root = new THREE.Group();
    const board = new THREE.Group();
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.z = 0.036;
    const rim = new THREE.Mesh(rimGeo, woodMat);
    const back = new THREE.Mesh(backGeo, woodMat);
    back.position.z = -0.036;
    board.add(face, rim, back);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, woodMat);
      ear.position.set(side * 0.62, 0.32, 0);
      ear.rotation.z = side * -0.5;
      board.add(ear);
    }
    antlerGeos.forEach((g, k) => {
      const m = new THREE.Mesh(g, woodMat);
      m.position.set(k < 3 ? -0.26 : 0.26, 0.5, 0);
      board.add(m);
    });
    board.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = !d.small) : null));
    const halo = new THREE.Mesh(haloGeo, glowMat.clone());
    disposables.push(halo.material as THREE.Material);
    halo.position.z = 0.04;
    board.add(halo);
    root.add(board);
    root.visible = false;
    group.add(root);
    targets.push({ root, board, halo, anchor: new THREE.Vector3(), side: new THREE.Vector3(1, 0, 0), amp: 2, ph: 0, speed: 0.6, baseY: 1.8, state: "gone", t: 0, pos: new THREE.Vector3() });
  }
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  function placeTarget(tg: Target, i: number, initial: boolean) {
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    right.set(-fwd.z, 0, fwd.x);
    // วางให้อยู่ในมุมมองและระยะปาถึงสบาย ๆ (6–13 เมตร) ไม่หลุดขอบจอแม้จอแนวตั้ง
    const halfH = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
    const camGround = new THREE.Vector3(camera.position.x, 0, camera.position.z);
    for (let tries = 0; tries < 16; tries++) {
      const dist = initial ? 7 + i * 2.6 + Math.random() * 1.2 : 6 + Math.random() * 7;
      const maxLat = dist * Math.tan(halfH) * 0.62;
      const lat = initial ? (i - 1) * Math.min(3.2, maxLat) : (Math.random() * 2 - 1) * maxLat;
      tg.anchor.set(camera.position.x + fwd.x * dist + right.x * lat, 0, camera.position.z + fwd.z * dist + right.z * lat);
      const r = Math.hypot(tg.anchor.x, tg.anchor.z);
      if (r < 4.6) tg.anchor.multiplyScalar(4.6 / Math.max(0.1, r));
      if (r > 50) tg.anchor.multiplyScalar(50 / r);
      const d2 = tg.anchor.distanceTo(camGround);
      if (d2 > 4.5 && d2 < 15 && !targets.some((o) => o !== tg && o.state !== "gone" && o.anchor.distanceTo(tg.anchor) < 2.5)) break;
    }
    tg.side.copy(right);
    tg.amp = 1.1 + Math.random() * 1.4;
    tg.ph = Math.random() * Math.PI * 2;
    tg.speed = 0.45 + Math.random() * 0.5;
    tg.baseY = 1.4 + Math.random() * 0.9;
    tg.state = "in";
    tg.t = 0;
    tg.root.visible = true;
    tg.root.scale.setScalar(0.001);
    tg.board.rotation.set(0, 0, 0);
  }

  // ---------- วงแหวนพลังและตัวเลขคะแนนบนจอ ----------
  const layer = document.createElement("div");
  layer.className = "xsb-layer";
  layer.setAttribute("aria-hidden", "true");
  d.overlay.appendChild(layer);
  const meter = document.createElement("div");
  meter.className = "xsb-meter";
  meter.innerHTML = `<svg viewBox="0 0 80 80"><circle class="xsb-trk" cx="40" cy="40" r="32"/><circle class="xsb-zone" cx="40" cy="40" r="32" stroke-dasharray="${(C * HALF * 2).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-C * (SWEET - HALF)).toFixed(1)}"/><circle class="xsb-fill" cx="40" cy="40" r="32" stroke-dasharray="0 ${C.toFixed(1)}"/></svg><span class="xsb-ball"></span><b>ปล่อย!</b>`;
  layer.appendChild(meter);
  const meterFill = meter.querySelector(".xsb-fill") as SVGCircleElement;
  function popText(at: THREE.Vector3, text: string, cls: string) {
    const p = at.clone().project(camera);
    if (p.z > 1) return;
    const el = document.createElement("div");
    el.className = `xsb-pop ${cls}`;
    el.textContent = text;
    el.style.left = `${(((p.x + 1) / 2) * d.overlay.clientWidth).toFixed(1)}px`;
    el.style.top = `${(((1 - p.y) / 2) * d.overlay.clientHeight).toFixed(1)}px`;
    layer.appendChild(el);
    window.setTimeout(() => el.remove(), 1300);
  }

  // ---------- สถานะ ----------
  let active = false;
  let useTargets = true;
  let throwBack = true;
  let aim: { x: number; y: number; t: number; coarse: boolean } | null = null;
  let cool = 0;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const start = new THREE.Vector3();
  const aimPt = new THREE.Vector3();
  const land = new THREE.Vector3();
  const v0 = new THREE.Vector3();
  let power = 0;
  let perfect = false;
  let via = "";

  function throwOrigin(out: THREE.Vector3) {
    camera.getWorldDirection(fwd);
    right.crossVectors(fwd, camera.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    return out.copy(camera.position).addScaledVector(fwd, 0.7).addScaledVector(right, 0.28).addScaledVector(up, -0.32);
  }
  // จุดที่นิ้วชี้: เป้า > คน > พื้น (ถ้าชี้ฟ้าใช้จุดไกลสุดตามแนวสายตา)
  function pointAt(cx: number, cy: number, out: THREE.Vector3) {
    const rect = d.dom.getBoundingClientRect();
    ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const ray = raycaster.ray;
    // เลือกสิ่งที่อยู่ใกล้กล้องที่สุดตามแนวนิ้ว ระหว่างเป้ากวางกับคน (เผื่อระยะให้แตะง่ายบนมือถือ)
    let best = Infinity;
    via = "";
    const tmp = new THREE.Vector3();
    for (const tg of targets) {
      if (tg.state !== "live" && tg.state !== "in") continue;
      const along = tmp.copy(tg.pos).sub(ray.origin).dot(ray.direction);
      if (along > 0 && along < best && ray.distanceSqToPoint(tg.pos) < (TARGET_R + 0.3) ** 2) {
        best = along;
        out.copy(tg.pos);
        via = "target";
      }
    }
    for (const b of crowd.bodies()) {
      // ตรวจทั้งระดับอกและศีรษะ
      for (const hy of [0.62, 0.92]) {
        tmp.set(b.x, b.h * hy, b.z);
        const along = tmp.clone().sub(ray.origin).dot(ray.direction);
        if (along > 0 && along < best && ray.distanceSqToPoint(tmp) < (b.r + 0.28) ** 2) {
          best = along;
          out.set(b.x, b.h * 0.62, b.z);
          via = "person";
        }
      }
    }
    if (via) return;
    via = "ground";
    if (ray.direction.y < -0.01) {
      const tt = -ray.origin.y / ray.direction.y;
      out.copy(ray.origin).addScaledVector(ray.direction, tt);
      return;
    }
    out.copy(ray.origin).addScaledVector(ray.direction, RANGE);
    out.y = Math.max(0, out.y);
  }
  // คำนวณความเร็วต้นจากจุดเล็งและพลัง: ปล่อยนอกช่องทองจะตกก่อนหรือเลยเป้า
  function solve() {
    throwOrigin(start);
    const dx = aimPt.x - start.x;
    const dz = aimPt.z - start.z;
    const hd = Math.hypot(dx, dz);
    if (hd > RANGE) aimPt.set(start.x + (dx / hd) * RANGE, aimPt.y, start.z + (dz / hd) * RANGE);
    const e = power - SWEET;
    perfect = Math.abs(e) <= HALF;
    const f = perfect ? 1 : Math.max(0.12, 1 + (e - Math.sign(e) * HALF) * 1.5);
    land.copy(start).lerp(aimPt, f);
    const dist = start.distanceTo(land);
    const T = 0.38 + dist / 27;
    v0.copy(land).sub(start).divideScalar(T);
    v0.y += 0.5 * G * T;
    return T;
  }
  function drawArc() {
    const T = solve();
    const tMax = T * 1.6;
    let gx = land.x;
    let gz = land.z;
    let ended = false;
    for (let i = 0; i < ARC_N; i++) {
      const tt = (i / (ARC_N - 1)) * tMax;
      const x = start.x + v0.x * tt;
      const y = start.y + v0.y * tt - 0.5 * G * tt * tt;
      const z = start.z + v0.z * tt;
      arcPos[i * 3] = x;
      arcPos[i * 3 + 1] = Math.max(0.05, y);
      arcPos[i * 3 + 2] = z;
      if (!ended && y <= 0.05) {
        ended = true;
        gx = x;
        gz = z;
      }
      arcA[i] = ended ? 0 : Math.min(1, i / 3) * (1 - (i / ARC_N) * 0.55);
    }
    arcGeo.attributes.position.needsUpdate = true;
    arcGeo.attributes.aAlpha.needsUpdate = true;
    (arcMat.uniforms.uColor.value as THREE.Color).setHex(perfect ? 0xffd25e : 0xeaf2ff);
    ringMat.color.setHex(perfect ? 0xffd25e : 0xeaf2ff);
    reticle.position.set(gx, 0.05, gz);
  }

  function launch(b: Ball, from: THREE.Vector3, vel: THREE.Vector3, mine: boolean) {
    b.on = true;
    b.mine = mine;
    b.perfect = mine && perfect;
    b.life = 0;
    b.trail = 0;
    b.pos.copy(from);
    b.vel.copy(vel);
    b.mesh.position.copy(from);
    b.mesh.visible = true;
    b.mesh.scale.setScalar(mine ? 1 : 1.15);
  }
  function freeBall() {
    return balls.find((b) => !b.on) ?? balls.reduce((a, b) => (a.life > b.life ? a : b));
  }

  // คนในลานปาคืน: เล็งไปที่กล้อง (ส่วนใหญ่โดน บางครั้งพลาดเฉียดไป)
  crowd.onThrowBack((x, y, z) => {
    if (!active || !throwBack) return;
    const from = new THREE.Vector3(x, y, z);
    const to = camera.position.clone();
    const miss = Math.random() < 0.22;
    if (miss) {
      camera.getWorldDirection(fwd);
      right.crossVectors(fwd, camera.up).normalize();
      to.addScaledVector(right, (Math.random() < 0.5 ? -1 : 1) * 1.7).y += 0.5;
    }
    const dist = from.distanceTo(to);
    if (dist > 26) return;
    const T = 0.55 + dist / 22;
    const vel = to.clone().sub(from).divideScalar(T);
    vel.y += 0.5 * G * T;
    const b = freeBall();
    launch(b, from, vel, false);
    b.aimCam = miss ? null : to;
  });

  function hitTest(b: Ball): boolean {
    const p = b.pos;
    if (b.mine) {
      // เป้ากวาง
      for (const tg of targets) {
        if (tg.state !== "live" && tg.state !== "in") continue;
        if (p.distanceToSquared(tg.pos) < (TARGET_R + BALL_R) ** 2) {
          tg.state = "hit";
          tg.t = 0;
          puff(p, d.small ? 26 : 44, 3.2, 0xffffff, 0.11);
          puff(tg.pos, d.small ? 18 : 30, 4.2, 0xffcf5a, 0.08, 1.2);
          puff(tg.pos, d.small ? 8 : 14, 3.4, 0xff5a6a, 0.08, 1.2);
          const pts = 3 + (b.perfect ? 1 : 0);
          popText(tg.pos.clone().setY(tg.pos.y + 0.7), `+${pts}`, b.perfect ? "is-gold" : "is-target");
          if (b.perfect) popText(tg.pos.clone().setY(tg.pos.y + 1.25), "แม่นเป๊ะ!", "is-word");
          d.onHit("target", pts, b.perfect);
          return true;
        }
      }
      // คนในลาน
      for (const body of crowd.bodies()) {
        const dx = p.x - body.x;
        const dz = p.z - body.z;
        if (dx * dx + dz * dz < (body.r + BALL_R) ** 2 && p.y > 0.15 && p.y < body.h + 0.08) {
          const allow = throwBack && Math.hypot(camera.position.x - body.x, camera.position.z - body.z) < 22;
          const react = crowd.hit(body.id, camera.position.x, camera.position.z, allow);
          puff(p, d.small ? 22 : 36, 2.6, 0xffffff, 0.1);
          if (react) {
            const pts = 1 + (b.perfect ? 1 : 0);
            popText(new THREE.Vector3(body.x, body.h + 0.55, body.z), `+${pts}`, b.perfect ? "is-gold" : "");
            d.onHit("person", pts, b.perfect);
          }
          return true;
        }
      }
    }
    // ต้นคริสต์มาส (กรวยคร่าว ๆ)
    if (p.y < 6.6 && Math.hypot(p.x, p.z) < 2.75 * (1 - p.y / 6.6)) {
      puff(p, d.small ? 18 : 30, 2.2, 0xffffff, 0.1);
      if (b.mine) d.onHit("tree", 0, false);
      return true;
    }
    if (p.y <= BALL_R * 0.5) {
      puff(p.setY(0.05), d.small ? 16 : 26, 2, 0xffffff, 0.09, 1.1);
      groundSplat(p.x, p.z, 0.75 + Math.random() * 0.3);
      if (b.mine) d.onHit("ground", 0, false);
      return true;
    }
    // ก้อนที่คนปาคืนมาถึงกล้อง
    if (!b.mine && b.aimCam && p.distanceToSquared(camera.position) < 1.1) {
      d.onSplat();
      return true;
    }
    return false;
  }

  const tmpV = new THREE.Vector3();
  return {
    group,
    setActive: (on, opts) => {
      useTargets = opts.targets;
      throwBack = opts.throwBack;
      if (on === active) {
        // เปิดอยู่แล้ว: ปรับเฉพาะเป้า
        if (on) targets.forEach((tg, i) => (useTargets ? tg.state === "gone" && placeTarget(tg, i, true) : ((tg.state = "gone"), (tg.root.visible = false))));
        return;
      }
      active = on;
      aim = null;
      meter.classList.remove("is-on");
      arc.visible = false;
      reticle.visible = false;
      if (!on) {
        targets.forEach((tg) => {
          tg.state = "gone";
          tg.root.visible = false;
        });
        balls.forEach((b) => {
          b.on = false;
          b.mesh.visible = false;
        });
      }
    },
    placeTargets: () => {
      if (!active || !useTargets) return;
      targets.forEach((tg, i) => placeTarget(tg, i, true));
    },
    aimStart: (cx, cy, coarse) => {
      if (!active || cool > 0) return;
      aim = { x: cx, y: cy, t: 0, coarse };
      power = 0;
      pointAt(cx, cy, aimPt);
      meter.classList.add("is-on");
      meter.classList.toggle("is-touch", coarse);
      arc.visible = true;
      reticle.visible = true;
    },
    aimMove: (cx, cy) => {
      if (!aim) return;
      aim.x = cx;
      aim.y = cy;
    },
    aimEnd: () => {
      if (!aim) return;
      aim = null;
      meter.classList.remove("is-on", "is-perfect");
      arc.visible = false;
      reticle.visible = false;
      solve();
      launch(freeBall(), start, v0, true);
      cool = 0.32;
      d.onThrow();
    },
    aimCancel: () => {
      aim = null;
      meter.classList.remove("is-on", "is-perfect");
      arc.visible = false;
      reticle.visible = false;
    },
    aiming: () => aim !== null,
    debug: () => ({ aim: aimPt.toArray().map((x) => +x.toFixed(2)), land: land.toArray().map((x) => +x.toFixed(2)), via }),
    update: (dt, t) => {
      const scale = (d.dom.clientHeight * d.pixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      pMat.uniforms.uScale.value = scale;
      arcMat.uniforms.uScale.value = scale;
      cool = Math.max(0, cool - dt);
      // เล็ง: วงแหวนพลังวิ่งขึ้นลง เส้นโค้งยืดหดตาม
      if (aim) {
        aim.t += dt;
        power = 0.5 - 0.5 * Math.cos((aim.t / PERIOD) * Math.PI * 2);
        pointAt(aim.x, aim.y, aimPt);
        drawArc();
        meterFill.setAttribute("stroke-dasharray", `${(C * power).toFixed(1)} ${C.toFixed(1)}`);
        meter.classList.toggle("is-perfect", perfect);
        const r = d.dom.getBoundingClientRect();
        const ox = aim.x - r.left;
        const oy = aim.y - r.top - (aim.coarse ? 86 : 0);
        meter.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        const k = 1 + Math.sin(t * 8) * 0.08;
        reticle.scale.set(k, 1, k);
      }
      // ก้อนหิมะลอยตามแรงโน้มถ่วง ตรวจชนสองครั้งต่อเฟรมกันทะลุ
      for (const b of balls) {
        if (!b.on) continue;
        b.life += dt;
        let done = false;
        for (let s = 0; s < 2 && !done; s++) {
          const h = dt / 2;
          b.pos.addScaledVector(b.vel, h);
          b.vel.y -= G * h;
          done = hitTest(b);
        }
        if (!done && (b.life > 4 || Math.hypot(b.pos.x, b.pos.z) > 75)) done = true;
        if (done) {
          b.on = false;
          b.mesh.visible = false;
          continue;
        }
        b.mesh.position.copy(b.pos);
        b.mesh.rotation.x += dt * 9;
        b.mesh.rotation.z += dt * 5;
        // หางเกล็ดหิมะเล็ก ๆ ตามหลัง
        b.trail += dt;
        if (b.trail > 0.035) {
          b.trail = 0;
          puff(tmpV.copy(b.pos), 1, 0.25, b.perfect ? 0xffe08a : 0xffffff, 0.06, 0.3);
        }
      }
      // เกล็ดหิมะแตก: ตกตามแรงโน้มถ่วง มีแรงต้านอากาศ แล้วจางหาย
      for (let i = 0; i < PN; i++) {
        if (pLife[i] <= 0) continue;
        pLife[i] -= dt;
        const drag = Math.max(0, 1 - dt * 2.2);
        pVel[i * 3] *= drag;
        pVel[i * 3 + 2] *= drag;
        pVel[i * 3 + 1] = pVel[i * 3 + 1] * drag - 5.5 * dt;
        pPos[i * 3] += pVel[i * 3] * dt;
        pPos[i * 3 + 1] = Math.max(0.03, pPos[i * 3 + 1] + pVel[i * 3 + 1] * dt);
        pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        pA[i] = Math.max(0, pLife[i] / pMax[i]);
      }
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.aAlpha.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
      pGeo.attributes.aSize.needsUpdate = true;
      // รอยหิมะบนพื้น: กางออกเร็ว ค้างไว้ แล้วจางหาย
      for (const s of splats) {
        if (!s.on) continue;
        s.t += dt;
        const grow = Math.min(1, s.t / 0.14);
        const sc = s.size * (0.4 + 0.6 * easeOutBack(grow));
        s.mesh.scale.set(sc, 1, sc);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = s.t < 2.2 ? 0.92 : Math.max(0, 0.92 - (s.t - 2.2) / 1.2);
        if (s.t > 3.4) {
          s.on = false;
          s.mesh.visible = false;
        }
      }
      // เป้ากวาง: โผล่ขึ้นมาเด้ง ๆ ลอยส่ายไปมา หันหากล้อง โดนแล้วหมุนติ้วหายไปแล้วไปโผล่ที่ใหม่
      targets.forEach((tg, i) => {
        if (tg.state === "gone") return;
        tg.t += dt;
        const sway = Math.sin(t * tg.speed + tg.ph) * tg.amp;
        tg.pos.set(tg.anchor.x + tg.side.x * sway, tg.baseY + Math.sin(t * 1.6 + tg.ph) * 0.28, tg.anchor.z + tg.side.z * sway);
        tg.root.position.copy(tg.pos);
        const yaw = Math.atan2(camera.position.x - tg.pos.x, camera.position.z - tg.pos.z);
        tg.root.rotation.y += Math.atan2(Math.sin(yaw - tg.root.rotation.y), Math.cos(yaw - tg.root.rotation.y)) * Math.min(1, dt * 4);
        tg.board.rotation.z = Math.sin(t * 2.1 + tg.ph) * 0.08;
        const halo = tg.halo.material as THREE.MeshBasicMaterial;
        if (tg.state === "in") {
          const k = Math.min(1, tg.t / 0.55);
          tg.root.scale.setScalar(Math.max(0.001, easeOutBack(k)));
          halo.opacity = 0.6 * (1 - k);
          if (k >= 1) tg.state = "live";
        } else if (tg.state === "live") {
          halo.opacity = 0.16 + Math.sin(t * 3 + i) * 0.1;
          // ผู้เล่นเดินห่างไปไกลหรือหันหลังให้นาน: ย้ายเป้าไปโผล่ใกล้ ๆ ข้างหน้าใหม่
          const dd = Math.hypot(tg.pos.x - camera.position.x, tg.pos.z - camera.position.z);
          if (dd > 20 || dd < 3.2) {
            tg.state = "hit";
            tg.t = 0.6;
          }
        } else if (tg.state === "hit") {
          const k = tg.t / 0.9;
          tg.board.rotation.y = easeOutBack(Math.min(1, k)) * Math.PI * 4;
          tg.root.scale.setScalar(Math.max(0.001, k < 0.6 ? 1 + Math.sin(k * 12) * 0.08 : 1 - (k - 0.6) / 0.4));
          halo.opacity = Math.max(0, 0.9 - k);
          if (k >= 1) {
            tg.state = "gone";
            tg.root.visible = false;
            window.setTimeout(() => active && useTargets && tg.state === "gone" && placeTarget(tg, i, false), 1600 + Math.random() * 1400);
          }
        }
      });
    },
    dispose: () => {
      crowd.onThrowBack(null);
      disposables.forEach((x) => x.dispose());
      layer.remove();
    },
  };
}
