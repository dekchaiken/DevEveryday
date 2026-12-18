"use client";

// หมู่บ้านปั้นหิมะ: ถนนวงแหวนรอบต้นคริสต์มาสใหญ่ ตุ๊กตาของทุกคนตั้งเรียงสองข้างทาง มีป้ายชื่อไม้หน้าตัว
//
// ตุ๊กตาเก็บเป็นลำดับแปรง ต้องเล่นแปรงซ้ำถึงจะได้โมเดล จึงทำเป็นชั้นตามระยะจากจุดที่กำลังดู
//   ไกล      ตุ๊กตาสามก้อนสำเร็จรูป วาดรวดเดียวทั้งหมู่บ้าน (ยังไม่ต้องโหลดอะไร)
//   กลาง     โหลดงานแล้วเล่นแปรงบนตารางหยาบ (เร็ว ได้รูปทรงคร่าว ๆ พร้อมสี)
//   ใกล้      เล่นแปรงบนตารางละเอียดเท่าลานปั้น พร้อมของตกแต่ง
// งานหนักทำทีละชิ้นต่อเฟรม ภาพจึงไม่กระตุกตอนเดินดู
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { applyStroke, createField, unpackStrokes, type Stroke } from "@/lib/christmas/sculpt";
import { meshAll, type Mesh } from "@/lib/christmas/sculptMesh";
import type { Item, SavedWork } from "@/lib/christmas/villageWork";
import { buildBackdrop, skyEnvironment } from "./villageScene";
import { buildProp, disposeProp } from "./villageProps";
import { placeProp } from "./sculptItems";
import { buildCottage, miniPine, snowSurface, std, type Updater } from "./zoneScenery";

export type TownEntry = { id: string; name: string; createdAt: number; likes: number; v: number };
export type TownApi = { go: (i: number) => void };

type Props = {
  room: string;
  entries: TownEntry[];
  mine: string | null;
  start: number;
  onFocus: (i: number) => void;
  onReady: (api: TownApi) => void;
};

// ระยะห่างตุ๊กตาตามแนวถนน และระยะจากกลางถนนถึงตัวตุ๊กตา
const SPACING = 3.2;
const SIDE = 2.7;
const ROAD_HALF = 1.45;
// ขนาดลานปั้น (ต้องตรงกับ SculptStudio ไม่งั้นตุ๊กตาจะลอยหรือจม)
const SPAN = 2.24;
const NEAR = 9; // เมตรจากจุดที่ดู: ละเอียดเต็มพร้อมของตกแต่ง
const MID = 42; // โหลดงานและเล่นแปรงแบบหยาบ
const FAR = 70; // ไกลกว่านี้คืนหน่วยความจำ
const FULL_MAX = 6; // ตัวละเอียดเต็มพร้อมกันได้ไม่เกินนี้

type Slot = {
  e: TownEntry;
  pos: THREE.Vector3;
  face: THREE.Vector3; // ทิศที่ตุ๊กตาหันไป (ไปทางถนน)
  rotY: number;
  group: THREE.Group;
  lod: 0 | 1 | 2;
  strokes: Stroke[] | null;
  items: Item[];
  state: "idle" | "loading" | "ready" | "failed";
  mesh: THREE.Mesh | null;
  props: THREE.Group | null;
};

// รัศมีถนน ขยายตามจำนวนตุ๊กตา (สองข้างทาง) แต่ไม่เล็กกว่าลานรอบต้นไม้
export function roadRadius(n: number): number {
  return Math.max(10, (Math.ceil(n / 2) * SPACING) / (Math.PI * 2));
}

export default function VillageTown({ room, entries, mine, start, onFocus, onReady }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onFocus, onReady });
  cbs.current = { onFocus, onReady };
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !coarse, powerPreference: "high-performance" });
    } catch {
      setLost(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.6 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    const n = entries.length;
    const R = roadRadius(n);
    const scene = new THREE.Scene();
    const env = skyEnvironment(renderer, new THREE.Vector3(9, 14, 6));
    scene.environment = env;
    scene.environmentIntensity = 0.6;
    scene.fog = new THREE.Fog(0xdfe8f2, 26, 78);
    const backdrop = buildBackdrop({ clearing: R + SIDE + 6, trees: coarse ? 44 : 70, seed: 7 + n });
    scene.add(backdrop.group);

    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 400);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.8;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.47;

    // แดดบ่ายเฉียงต่ำ เงาทอดยาว กล่องเงาเลื่อนตามจุดที่กำลังดู เงาจึงคมทุกที่โดยไม่ต้องใช้แผนที่เงาใหญ่
    const sun = new THREE.DirectionalLight(0xfff0d6, 1.75);
    sun.castShadow = true;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    sun.shadow.radius = 3;
    sun.shadow.normalBias = 0.02;
    const sc = sun.shadow.camera;
    sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 40;
    scene.add(sun, sun.target);
    scene.add(new THREE.HemisphereLight(0xb8d2ee, 0xf3e9da, 0.7));
    const SUN_OFF = new THREE.Vector3(9, 14, 6);

    // ---------- ถนนและของกลางหมู่บ้าน ----------
    const owned: { dispose: () => void }[] = [];
    const keep = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x);
    const road = new THREE.Mesh(
      keep(new THREE.RingGeometry(R - ROAD_HALF, R + ROAD_HALF, 160, 1)),
      keep(new THREE.MeshStandardMaterial({ color: 0xdfe6ef, roughness: 0.92 })),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.012;
    road.receiveShadow = true;
    road.name = "road";
    scene.add(road);
    // ร่องล้อเลื่อนสองเส้นบนถนน ให้รู้ว่าเป็นทางที่มีคนผ่านจริง
    const rutMat = keep(new THREE.MeshBasicMaterial({ color: 0xc9d4e2, transparent: true, opacity: 0.7, depthWrite: false }));
    for (const off of [-0.55, 0.55]) {
      const rut = new THREE.Mesh(keep(new THREE.RingGeometry(R + off - 0.09, R + off + 0.09, 160, 1)), rutMat);
      rut.rotation.x = -Math.PI / 2;
      rut.position.y = 0.016;
      rut.name = "rut";
      scene.add(rut);
    }

    // ต้นคริสต์มาสใหญ่กลางหมู่บ้าน เป็นจุดหมายตาให้รู้ทิศ
    const center = new THREE.Group();
    const bigTree = miniPine(7.5, 2.4);
    center.add(bigTree);
    const starMat = keep(new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc94a, emissiveIntensity: 1.6 }));
    const star = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.42, 0)), starMat);
    star.position.y = 7.9;
    center.add(star);
    const bulbGeo = keep(new THREE.SphereGeometry(0.09, 8, 6));
    const bulbCols = [0xff5a5a, 0xffd04a, 0x6ad1ff, 0x8cff8a];
    const bulbMats = bulbCols.map((c) => keep(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2 })));
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const h = 1.2 + t * 5.6;
      const rr = (1 - t) * 2.5 + 0.35;
      const a = i * 2.39;
      const b = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
      b.position.set(Math.cos(a) * rr, h, Math.sin(a) * rr);
      center.add(b);
    }
    scene.add(center);

    // เสาไฟริมถนนด้านนอก ทุก ๆ สี่ช่อง โคมเรืองแสงเอง ไม่ใช้แสงจริงเพราะแพงบนมือถือ
    const postGeo = keep(new THREE.CylinderGeometry(0.05, 0.07, 2.4, 8));
    const postMat = keep(std(0x2d2a2e, 0.55, 0.4));
    const lampGeo = keep(new THREE.SphereGeometry(0.17, 12, 10));
    const lampMat = keep(new THREE.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffcf7a, emissiveIntensity: 1.5 }));
    // ปักตรงกึ่งกลางระหว่างตุ๊กตาสองตัวฝั่งนอก ทุก ๆ สองช่อง ไม่บังตัวไหนตอนยืนดูจากถนน
    const lamps = Math.max(6, Math.floor((2 * Math.PI * R) / (SPACING * 2)));
    for (let i = 0; i < lamps; i++) {
      const a = ((i * 2 + 0.5) * SPACING) / R + Math.PI / 2;
      // อยู่แนวเดียวกับตุ๊กตา (ไม่ยื่นลงถนน) คนยืนดูจากถนนจะไม่โดนเสาบัง
      const x = Math.cos(a) * (R + SIDE), z = Math.sin(a) * (R + SIDE);
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(x, 1.2, z);
      p.castShadow = true;
      const l = new THREE.Mesh(lampGeo, lampMat);
      l.position.set(x, 2.45, z);
      scene.add(p, l);
    }

    // ---------- บ้านเรือนริมถนน ----------
    // บ้านไม้มีไฟในหน้าต่างเรียงหลังแถวตุ๊กตาฝั่งนอก ต้นสนแซมระหว่างหลัง และอีกแถวฝั่งในก่อนถึงต้นไม้ใหญ่
    // ไกลเกินระยะหมอกซ่อนไว้ ไม่ต้องวาด (ทั้งวงแหวนใหญ่ได้หลายสิบหลัง)
    const street: { obj: THREE.Object3D; pos: THREE.Vector3; update?: Updater }[] = [];
    const BODIES = ["cream", "mint", "sky", "blush", "pearl", "ice"];
    const Ro = R + SIDE + 4.6;
    const houses = Math.max(5, Math.floor((2 * Math.PI * Ro) / 10.5));
    for (let i = 0; i < houses; i++) {
      const a = (i / houses) * Math.PI * 2 + 0.26;
      const c = buildCottage({ body: BODIES[i % BODIES.length], lights: "warm" });
      c.group.position.set(Math.cos(a) * Ro, 0, Math.sin(a) * Ro);
      c.group.rotation.y = -a - Math.PI / 2;
      c.group.scale.setScalar(1.15);
      scene.add(c.group);
      street.push({ obj: c.group, pos: c.group.position.clone(), update: c.update });
      for (const off of [0.45, 0.62]) {
        const b = a + (off * Math.PI * 2) / houses;
        const t = miniPine(2.2 + ((i * 7 + off * 10) % 3) * 0.6, 1);
        t.position.set(Math.cos(b) * (Ro + 0.6), 0, Math.sin(b) * (Ro + 0.6));
        scene.add(t);
        street.push({ obj: t, pos: t.position.clone() });
      }
    }
    const Ri = R - SIDE - 2.3;
    if (Ri > 4.2) {
      const pines = Math.floor((2 * Math.PI * Ri) / 4.2);
      for (let i = 0; i < pines; i++) {
        const a = (i / pines) * Math.PI * 2 + 0.4;
        const t = miniPine(1.6 + (i % 3) * 0.5, 0.9);
        t.position.set(Math.cos(a) * Ri, 0, Math.sin(a) * Ri);
        scene.add(t);
        street.push({ obj: t, pos: t.position.clone() });
      }
    }

    // ---------- ช่องของตุ๊กตาแต่ละตัว ----------
    // เรียงตามเวลาที่ตั้ง สลับฝั่งนอก/ใน ตัวแรกอยู่ตรงหน้ากล้องตอนเข้าหมู่บ้าน
    const slots: Slot[] = entries.map((e, i) => {
      const k = Math.floor(i / 2);
      const outer = i % 2 === 0;
      const a = (k * SPACING) / R + (outer ? 0 : SPACING / (2 * R)) + Math.PI / 2;
      const r = outer ? R + SIDE : R - SIDE;
      const pos = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      // หันหน้าเข้าหาถนน: ฝั่งนอกหันเข้าหาศูนย์กลาง ฝั่งในหันออก
      const face = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(outer ? -1 : 1);
      const group = new THREE.Group();
      group.position.copy(pos);
      const rotY = Math.atan2(face.x, face.z);
      group.rotation.y = rotY;
      group.userData.slot = i;
      scene.add(group);
      return { e, pos, face, rotY, group, lod: 0, strokes: null, items: [], state: "idle", mesh: null, props: null };
    });

    // แท่นหิมะของทุกช่อง วาดรวดเดียวด้วย InstancedMesh
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const plinth = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.82, 0.9, 0.14, 28)), keep(snowSurface()), Math.max(1, n));
    plinth.receiveShadow = true;
    slots.forEach((s, i) => plinth.setMatrixAt(i, m4.compose(new THREE.Vector3(s.pos.x, 0.07, s.pos.z), q, one)));
    plinth.count = n;
    scene.add(plinth);

    // ตุ๊กตาสำเร็จรูปสามก้อนแทนตัวที่ยังไม่โหลด ไกล ๆ ดูไม่ออกว่าไม่ใช่ตัวจริง
    const phGeo = (() => {
      const parts = [
        new THREE.SphereGeometry(0.42, 16, 12).translate(0, 0.4, 0),
        new THREE.SphereGeometry(0.31, 16, 12).translate(0, 0.98, 0),
        new THREE.SphereGeometry(0.22, 16, 12).translate(0, 1.42, 0),
      ];
      const merged = new THREE.BufferGeometry();
      const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
      let off = 0;
      for (const g of parts) {
        const p = g.attributes.position as THREE.BufferAttribute;
        const nn = g.attributes.normal as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          pos.push(p.getX(i), p.getY(i), p.getZ(i));
          nrm.push(nn.getX(i), nn.getY(i), nn.getZ(i));
        }
        const gi = g.index!;
        for (let i = 0; i < gi.count; i++) idx.push(gi.getX(i) + off);
        off += p.count;
        g.dispose();
      }
      merged.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      merged.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
      merged.setIndex(idx);
      return keep(merged);
    })();
    const placeholder = new THREE.InstancedMesh(phGeo, keep(snowSurface()), Math.max(1, n));
    placeholder.count = n;
    placeholder.castShadow = true;
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    const showPlaceholder = (i: number, on: boolean) => {
      const s = slots[i];
      placeholder.setMatrixAt(i, on ? m4.compose(new THREE.Vector3(s.pos.x, 0.14, s.pos.z), q, one) : hide);
      placeholder.instanceMatrix.needsUpdate = true;
    };
    slots.forEach((_, i) => showPlaceholder(i, true));
    scene.add(placeholder);
    // วัสดุตัวหิมะที่ปั้นแล้ว สีมาจากการทาสี
    const sculptMat = keep(snowSurface());
    sculptMat.vertexColors = true;

    // ป้ายชื่อไม้หน้าตุ๊กตา ข้อความวาดลงผ้าใบ สร้างเฉพาะช่องที่อยู่ใกล้ ไกลไปก็อ่านไม่ออกอยู่แล้ว
    const font = getComputedStyle(document.body).fontFamily || "sans-serif";
    const signGeo = keep(new THREE.PlaneGeometry(0.95, 0.25));
    const signPostGeo = keep(new THREE.BoxGeometry(0.05, 0.34, 0.05));
    const woodMat = keep(std(0x7a4f2c, 0.8));
    const signs = new Map<number, THREE.Group>();
    const makeSign = (i: number) => {
      const s = slots[i];
      const cv = document.createElement("canvas");
      cv.width = 512;
      cv.height = 134;
      const ctx = cv.getContext("2d");
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 0, 134);
        g.addColorStop(0, "#9a6a40");
        g.addColorStop(1, "#7a4f2c");
        ctx.fillStyle = g;
        ctx.beginPath();
        // Safari รุ่นเก่ายังไม่มี roundRect ใช้สี่เหลี่ยมธรรมดาแทน
        if (typeof ctx.roundRect === "function") ctx.roundRect(4, 4, 504, 126, 22);
        else ctx.rect(4, 4, 504, 126);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,240,210,0.35)";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = "#fff6e4";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        let size = 58;
        ctx.font = `700 ${size}px ${font}`;
        while (ctx.measureText(s.e.name).width > 470 && size > 26) ctx.font = `700 ${(size -= 4)}px ${font}`;
        ctx.fillText(s.e.name, 256, 70);
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const g = new THREE.Group();
      const board = new THREE.Mesh(signGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
      board.position.y = 0.4;
      board.castShadow = true;
      const post = new THREE.Mesh(signPostGeo, woodMat);
      post.position.y = 0.17;
      g.add(post, board);
      // ป้ายปักมุมหน้าซ้ายของแท่น ต่ำกว่าเอว ไม่บังตัวตุ๊กตา เอียงเข้าหาคนที่ยืนดูนิดหนึ่ง
      const side = new THREE.Vector3(-s.face.z, 0, s.face.x);
      g.position.copy(s.pos).addScaledVector(s.face, 0.92).addScaledVector(side, -0.7);
      g.rotation.y = s.rotY + 0.25;
      scene.add(g);
      signs.set(i, g);
    };
    const dropSign = (i: number) => {
      const g = signs.get(i);
      if (!g) return;
      scene.remove(g);
      const board = g.children[1] as THREE.Mesh;
      const mat = board.material as THREE.MeshStandardMaterial;
      mat.map?.dispose();
      mat.dispose();
      signs.delete(i);
    };

    // ป้ายทองเหนือหัวตุ๊กตาของเจ้าของเครื่อง หาตัวเองเจอง่าย
    const mineIdx = slots.findIndex((s) => s.e.id === mine);
    const mineTag = new THREE.Mesh(
      keep(new THREE.ConeGeometry(0.14, 0.26, 4)),
      keep(new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xffb02e, emissiveIntensity: 0.9 })),
    );
    mineTag.rotation.x = Math.PI;
    mineTag.visible = mineIdx >= 0;
    scene.add(mineTag);

    // ---------- โหลดและเล่นแปรงซ้ำ ----------
    const toGeo = (m: Mesh) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(m.nrm, 3));
      g.setAttribute("color", new THREE.BufferAttribute(m.col, 3));
      g.setIndex(new THREE.BufferAttribute(m.idx, 1));
      g.computeBoundingSphere();
      return g;
    };
    const replay = (strokes: Stroke[], N: number) => {
      const cell = SPAN / N;
      const f = createField(N, N, N, cell, -SPAN / 2, -cell * 1.5, -SPAN / 2);
      for (const st of strokes) applyStroke(f, st);
      return meshAll(f);
    };
    const setMesh = (s: Slot, m: Mesh, lod: 1 | 2) => {
      if (s.mesh) {
        s.group.remove(s.mesh);
        s.mesh.geometry.dispose();
      }
      const mesh = new THREE.Mesh(toGeo(m), sculptMat);
      mesh.castShadow = true;
      mesh.receiveShadow = lod === 2;
      mesh.position.y = 0.14; // ยืนบนแท่น
      mesh.userData.slot = slots.indexOf(s);
      s.group.add(mesh);
      s.mesh = mesh;
      s.lod = lod;
    };
    const setProps = (s: Slot, on: boolean) => {
      if (on && !s.props && s.items.length) {
        const g = new THREE.Group();
        g.position.y = 0.14;
        for (const it of s.items) {
          const o = buildProp(it.k);
          placeProp(o, it);
          o.traverse((c) => {
            c.castShadow = true;
            c.userData.slot = slots.indexOf(s);
          });
          g.add(o);
        }
        s.group.add(g);
        s.props = g;
      } else if (!on && s.props) {
        s.group.remove(s.props);
        disposeProp(s.props);
        s.props = null;
      }
    };
    const unload = (s: Slot, i: number) => {
      if (s.mesh) {
        s.group.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh = null;
      }
      setProps(s, false);
      s.lod = 0;
      showPlaceholder(i, true);
    };

    let inflight = 0;
    const fetchWork = async (s: Slot) => {
      s.state = "loading";
      inflight++;
      try {
        const r = await fetch(`/api/christmas/village/work?room=${room}&id=${s.e.id}&v=${s.e.v}`);
        if (!r.ok) throw new Error(String(r.status));
        const w = (await r.json()) as SavedWork;
        s.strokes = unpackStrokes(w.strokes);
        s.items = Array.isArray(w.items) ? w.items : [];
        s.state = s.strokes ? "ready" : "failed";
      } catch {
        s.state = "failed"; // ตัวนี้โหลดไม่ได้ ก็คงเป็นตุ๊กตาสำเร็จรูปไป
      } finally {
        inflight--;
      }
    };

    // ---------- กล้อง: บินไปหน้าตุ๊กตาตัวที่เลือก ----------
    let focus = Math.max(0, Math.min(n - 1, start));
    type Fly = { t0: number; dur: number; fromT: THREE.Vector3; toT: THREE.Vector3; fromP: THREE.Vector3; toP: THREE.Vector3 };
    let fly: Fly | null = null;
    const viewOf = (i: number) => {
      const s = slots[i];
      const t = s.pos.clone().setY(0.95);
      // ยืนกลางถนนตรงหน้าตุ๊กตา เฉียงนิดหนึ่งให้เห็นเป็นสามมิติ
      const side = new THREE.Vector3(-s.face.z, 0, s.face.x);
      const p = t.clone().addScaledVector(s.face, 4.8).addScaledVector(side, 1.2).setY(2.5);
      return { t, p };
    };
    const go = (i: number, instant = false, dur = 1100) => {
      if (n === 0) return;
      focus = ((i % n) + n) % n;
      const { t, p } = viewOf(focus);
      if (instant || reduced) {
        controls.target.copy(t);
        camera.position.copy(p);
        fly = null;
      } else {
        fly = { t0: performance.now(), dur, fromT: controls.target.clone(), toT: t, fromP: camera.position.clone(), toP: p };
      }
      cbs.current.onFocus(focus);
    };
    if (n > 0) {
      // เข้าหมู่บ้านครั้งแรก: เริ่มจากมุมสูงเห็นทั้งวงแหวนกับต้นไม้กลาง แล้วบินลงไปหน้าตุ๊กตาตัวแรก
      if (reduced) go(focus, true);
      else {
        controls.target.set(0, 2, 0);
        camera.position.set(0, R * 0.9 + 12, R * 1.25 + 14);
        go(focus, false, 2600);
      }
    } else {
      // หมู่บ้านว่าง มองต้นไม้กลางหมู่บ้านจากถนน
      controls.target.set(0, 2.4, 0);
      camera.position.set(0, 3.2, R + 6);
    }

    // ---------- แตะตุ๊กตาเพื่อไปดูตัวนั้น ----------
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let downAt: { x: number; y: number } | null = null;
    const el = renderer.domElement;
    const onDown = (e: PointerEvent) => (downAt = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return;
      downAt = null;
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const targets: THREE.Object3D[] = [placeholder, ...slots.map((s) => s.group)];
      const hit = ray.intersectObjects(targets, true)[0];
      if (!hit) return;
      const i = hit.object === placeholder ? hit.instanceId ?? -1 : (hit.object.userData.slot as number | undefined) ?? -1;
      if (i >= 0 && i !== focus) go(i);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);

    cbs.current.onReady({ go: (i) => go(i) });
    // ตัวเลขการวาดสำหรับสคริปต์ทดสอบ (จำนวนคำสั่งวาด สามเหลี่ยม ตุ๊กตาแต่ละระดับ)
    (window as unknown as { __town?: unknown }).__town = {
      info: () => ({
        calls: renderer.info.render.calls,
        tris: renderer.info.render.triangles,
        full: slots.filter((s) => s.lod === 2).length,
        coarse: slots.filter((s) => s.lod === 1).length,
        signs: signs.size,
      }),
      // ใช้ไล่หาต้นเหตุตอนทดสอบเท่านั้น
      scene,
      renderer,
      backdrop: backdrop.group,
      hide: (name: string) => scene.traverse((o) => {
        if (o.name === name) o.visible = false;
      }),
      // วางกล้องตรง ๆ ใช้ถ่ายภาพมุมสูงตอนทดสอบ
      view: (px: number, py: number, pz: number, tx: number, ty: number, tz: number) => {
        fly = null;
        camera.position.set(px, py, pz);
        controls.target.set(tx, ty, tz);
        controls.maxDistance = 200;
        controls.update();
      },
    };

    const resize = () => {
      const w = mount.clientWidth, h = mount.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // ---------- วงจรต่อเฟรม ----------
    const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
    const t0 = performance.now();
    let lastPlan = 0;
    let order: number[] = [];
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      if (fly) {
        const k = Math.min(1, (now - fly.t0) / fly.dur);
        const e = ease(k);
        controls.target.lerpVectors(fly.fromT, fly.toT, e);
        camera.position.lerpVectors(fly.fromP, fly.toP, e);
        // ยกกล้องขึ้นกลางทางนิดหนึ่ง ให้รู้สึกว่าบินข้ามหมู่บ้าน ไม่ใช่ลากผ่านตัวตุ๊กตา
        camera.position.y += Math.sin(e * Math.PI) * 1.4;
        if (k >= 1) fly = null;
      }
      controls.enabled = !fly;
      controls.update();

      const F = controls.target;
      sun.position.copy(F).add(SUN_OFF);
      sun.target.position.copy(F);

      // วางแผนทุก 300 ms: เรียงตามระยะจากจุดที่ดู แล้วตัดสินว่าแต่ละตัวควรละเอียดแค่ไหน
      if (now - lastPlan > 300 && n > 0) {
        lastPlan = now;
        const d = slots.map((s) => s.pos.distanceTo(F));
        for (const st of street) st.obj.visible = st.pos.distanceTo(F) < 58;
        order = slots.map((_, i) => i).sort((a, b) => d[a] - d[b]);
        order.forEach((i, rank) => {
          const s = slots[i];
          if (d[i] > FAR && s.lod > 0) unload(s, i);
          // ป้ายชื่อเฉพาะ 24 ตัวที่ใกล้ที่สุด
          if (rank < 24 && d[i] < MID) {
            if (!signs.has(i)) makeSign(i);
          } else if (signs.has(i)) dropSign(i);
          // ของตกแต่งเฉพาะตัวที่ละเอียดเต็ม
          if (s.lod === 2) setProps(s, d[i] < NEAR * 1.6);
          // ตัวละเอียดเต็มที่หลุดออกไปไกลแล้ว ลดเป็นหยาบ
          if (s.lod === 2 && (d[i] > NEAR * 1.6 || rank >= FULL_MAX + 2) && s.strokes) {
            setMesh(s, replay(s.strokes, 24), 1);
            setProps(s, false);
          }
        });
        // โหลดงานของตัวที่ใกล้ที่สุดก่อน พร้อมกันไม่เกินสามคำขอ
        for (const i of order) {
          if (inflight >= 3) break;
          const s = slots[i];
          if (d[i] > MID) break;
          if (s.state === "idle") void fetchWork(s);
        }
      }

      // งานเล่นแปรงซ้ำทำทีละชิ้นต่อเฟรม เลือกตัวที่ใกล้ที่สุดที่ยังละเอียดไม่พอ
      if (!fly || now - (fly?.t0 ?? 0) > 400) {
        for (let rank = 0; rank < order.length; rank++) {
          const i = order[rank];
          const s = slots[i];
          if (s.state !== "ready" || !s.strokes) continue;
          const dist = s.pos.distanceTo(F);
          const want = dist < NEAR && rank < FULL_MAX ? 2 : dist < MID ? 1 : 0;
          if (want > s.lod) {
            setMesh(s, replay(s.strokes, want === 2 ? (coarse ? 48 : 56) : 24), want as 1 | 2);
            if (want === 2) setProps(s, true);
            showPlaceholder(i, false);
            break;
          }
        }
      }

      if (mineIdx >= 0) {
        const s = slots[mineIdx];
        mineTag.position.set(s.pos.x, 2.35 + Math.sin((now - t0) / 380) * 0.08, s.pos.z);
        mineTag.rotation.y = (now - t0) / 900;
      }
      star.rotation.y = (now - t0) / 1600;
      backdrop.update((now - t0) / 1000, reduced);
      for (const st of street) if (st.update && st.obj.visible) st.update((now - t0) / 1000, reduced);
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      slots.forEach((s, i) => {
        unload(s, i);
        dropSign(i);
      });
      for (const st of street) {
        scene.remove(st.obj);
        st.obj.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          if (!m.geometry.userData?.shared) m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const x of mats) if (!x.userData?.shared) x.dispose();
        });
      }
      center.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (!m.geometry.userData?.shared) m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const x of mats) if (!x.userData?.shared) x.dispose();
      });
      for (const o of owned) o.dispose();
      backdrop.dispose();
      env.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [room, entries, mine, start]);

  if (lost) {
    return (
      <div className="xs-lost">
        <p>เครื่องนี้เปิดฉากสามมิติไม่ได้ ลองเปิดด้วย Chrome หรือ Safari รุ่นใหม่</p>
      </div>
    );
  }
  return <div className="xs-stage" ref={mountRef} />;
}
