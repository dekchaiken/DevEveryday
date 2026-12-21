"use client";

// หน้าปั้นตุ๊กตาหิมะแบบอิสระ (เฟส B)
//
// เนื้อหิมะเป็นสนามความหนาแน่นใน lib/christmas/sculpt.ts ทุกเครื่องมือปั้นคือแปรงหนึ่งแบบ
// ของตกแต่งเป็นโมเดลแยก วางบนผิวตรงไหนก็ได้ เก็บตำแหน่งและทิศไว้ตรง ๆ
// ประวัติเก็บเป็นรายการ "สิ่งที่ทำ" ย้อนกลับ/ทำซ้ำได้ทั้งแปรงและของตกแต่ง
//
// ส่วนนี้ดูแลแค่ฉากสามมิติกับการแตะ ปุ่มและแผงทั้งหมดอยู่ใน VillageClient
import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  STROKES_MAX,
  applyStroke,
  createField,
  cutSide,
  unpackStrokes,
  type Field,
  type Stroke,
} from "@/lib/christmas/sculpt";
import { chunkCount, dirtyChunks, meshChunk, type Mesh } from "@/lib/christmas/sculptMesh";
import { buildBackdrop, skyEnvironment } from "./villageScene";
import { createRealKit } from "./realScene";
import { ITEMS_MAX, PROPS, propSpec, type Item, type SavedWork, type Work } from "@/lib/christmas/villageWork";
import { buildProp, disposeProp, fabric, preloadPropModels } from "./villageProps";
import { buildGlove, createPuffs, sculptSnowMaterial, snowUV, type HandMode } from "./sculptSnow";
import { createSnowfall } from "./snowfall";
import { placeProp } from "./sculptItems";
import { snowSurface } from "./zoneScenery";

export type SculptTool = "ball" | "add" | "sub" | "smooth" | "drill" | "cut" | "stamp" | "paint" | "deco" | "orbit";
// ของตกแต่งที่เลือกอยู่ (ให้แผงปรับขนาด หมุน เอียง ยก สี)
export type SelItem = { k: string; sc: number; rot: number; tl: number; lf: number; c?: number; tint: boolean };


export type StudioState = {
  canUndo: boolean;
  canRedo: boolean;
  strokes: number;
  items: number;
  selected: boolean; // มีของตกแต่งถูกเลือกอยู่ (โชว์แผงปรับ)
  sel: SelItem | null;
  overBin: boolean; // กำลังลากของไปเหนือถังขยะ
  carrying?: boolean; // กำลังถือก้อนหิมะย้าย (โชว์ถังขยะให้ลากไปลบก้อนได้)
};

export type SculptApi = {
  setTool: (t: SculptTool) => void;
  setBrush: (r: number) => void;
  setColor: (hex: number) => void;
  setStamp: (i: number) => void;
  setStraight: (on: boolean) => void;
  pickItem: (k: string | null) => void;
  itemAction: (a: "rotL" | "rotR" | "bigger" | "smaller" | "delete" | "duplicate" | "done") => void;
  // ปรับของที่เลือกแบบเห็นผลทันทีระหว่างลากแถบ แล้วบันทึกลงประวัติตอนปล่อย
  itemLive: (patch: Partial<Pick<Item, "sc" | "rot" | "tl" | "lf" | "c">>) => void;
  itemCommit: () => void;
  undo: () => void;
  redo: () => void;
  reset: (seed: boolean) => void;
  work: () => Work;
  // โหลดงานที่เคยบันทึก (จากหมู่บ้านหรือร่างในเครื่อง) มาปั้นต่อ ประวัติย้อนกลับเริ่มนับใหม่จากตรงนี้
  load: (w: SavedWork) => boolean;
  // รูปย่อ JPEG สี่เหลี่ยมจัตุรัส จัดกล้องให้เห็นทั้งตัวพร้อมฉากหลัง
  snapshot: (size?: number) => string;
  thumbs: () => Promise<Record<string, string>>;
};

type Props = {
  onState: (s: StudioState) => void;
  onHint: (text: string) => void;
  onReady: (api: SculptApi) => void;
  binRef: RefObject<HTMLElement | null>;
};

// ตุ๊กตาตั้งต้นสามก้อน ปั้นต่อจากตรงนี้ได้เลย ไม่ต้องเริ่มจากศูนย์
const SEED: Stroke[] = [
  { k: "add", x: 0, y: 0.42, z: 0, r: 0.46, s: 1 },
  { k: "add", x: 0, y: 1.08, z: 0, r: 0.34, s: 1 },
  { k: "add", x: 0, y: 1.56, z: 0, r: 0.24, s: 1 },
  { k: "smooth", x: 0, y: 0.82, z: 0, r: 0.3, s: 0.7 },
  { k: "smooth", x: 0, y: 1.36, z: 0, r: 0.22, s: 0.7 },
];

// ของตกแต่งวาดไว้สำหรับก้อนรัศมีราวนี้ (ขนาดหัวตุ๊กตาตั้งต้น)
const REF_R = 0.24;

// r = แทนที่รายการแปรงทั้งหมด (หยิบก้อนที่วางแล้วไปวางที่ใหม่ ต้องเอาแปรงเดิมออกจากกลางรายการ)
type Entry = { t: "s"; list: Stroke[] } | { t: "i"; before: Item[]; after: Item[] } | { t: "r"; after: Stroke[] };

// ก้อนหิมะ = แปรงเติมทรงกลมแรงเต็ม (ปั้นก้อน หรือก้อนของตุ๊กตาพื้นฐาน) หยิบย้ายได้
const isBall = (st: Stroke) => st.k === "add" && st.s >= 1 && st.r >= 0.035;
// รอยเกลี่ยคอระหว่างก้อน (ใส่ให้เองตอนวางก้อนติดกัน) ใช้ความแรงเฉพาะนี้แยกจากการเกลี่ยของผู้ใช้
const NECK_S = 0.97;
const isNeck = (st: Stroke) => st.k === "smooth" && Math.abs(st.s - NECK_S) < 1e-6;
// ตุ๊กตาหิมะหนึ่งตัวปั้นได้ 3 ก้อน (ตัว อก หัว) ขนาดแต่ละก้อนตามใจ ที่เหลือแต่งด้วยเครื่องมืออื่น
const MAX_BALLS = 3;

export default function SculptStudio({ onState, onHint, onReady, binRef }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onState, onHint, onReady });
  cbs.current = { onState, onHint, onReady };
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.75 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    // เส้นตัดของเลื่อย วาดเป็น SVG ทับฉาก ไม่ต้องเรนเดอร์สามมิติ
    const svgNS = "http://www.w3.org/2000/svg";
    const overlay = document.createElementNS(svgNS, "svg");
    overlay.setAttribute("class", "xs-overlay");
    const sawLine = document.createElementNS(svgNS, "line");
    sawLine.setAttribute("class", "xs-saw");
    overlay.appendChild(sawLine);
    overlay.style.display = "none";
    mount.appendChild(overlay);

    const scene = new THREE.Scene();
    const env = skyEnvironment(renderer, new THREE.Vector3(3.5, 6, 2.5));
    scene.environment = env;
    // งานปั้นต้องเห็นเงาบนรูปทรงชัดกว่าฉากทั่วไป จึงลดแสงรอบทิศลงให้แดดเป็นตัวปั้นรูป
    scene.environmentIntensity = 0.7;
    scene.fog = new THREE.Fog(0xdfe8f2, 22, 86);
    // ฉากหลังสมจริงชุดเดียวกับหมู่บ้าน แสงสะท้อนเริ่มจากฟ้าที่สร้างเอง แล้วเปลี่ยนเป็น HDRI ฟ้าหิมะจริงเมื่อโหลดเสร็จ
    const kit = createRealKit(renderer, { small: coarse });
    void kit.env.then((t) => t && (scene.environment = t));
    const backdrop = buildBackdrop(kit, { small: coarse });
    scene.add(backdrop.group);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 300);
    // ถอยกล้องออกนิดหนึ่ง ให้เห็นลานกลิ้งก้อนที่กว้างขึ้นทั้งลาน
    camera.position.set(2.5, 2.15, 4.1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.3;
    controls.maxDistance = 7;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.enablePan = false;

    // แดดเฉียงอุ่น ฟ้าอมฟ้าเก็บด้านมืดให้ออกฟ้าเย็นไม่ใช่เทา และไฟขอบแยกตัวออกจากฉากหลัง
    const sun = new THREE.DirectionalLight(0xfff0d6, 1.9);
    sun.position.set(3.5, 6, 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    sun.shadow.radius = 3;
    sun.shadow.normalBias = 0.02;
    const sc = sun.shadow.camera;
    sc.left = -2.2; sc.right = 2.2; sc.top = 3; sc.bottom = -1.2; sc.near = 1; sc.far = 14;
    scene.add(sun, new THREE.HemisphereLight(0xb8d2ee, 0xf3e9da, 0.55));
    const rim = new THREE.DirectionalLight(0xbfe0ff, 0.5);
    rim.position.set(-3, 2.5, -4);
    scene.add(rim);

    // ---------- เนื้อหิมะ ----------
    // มือถือใช้ตารางหยาบลงนิดหนึ่ง ผิวยังเนียนแต่คำนวณน้อยลงเกือบครึ่ง (วัดไว้ใน docs/snow-village.md)
    const N = coarse ? 48 : 56;
    const SPAN = 2.24;
    const CELL = SPAN / N;
    // แถวล่างสุดของตารางเป็นอากาศเสมอ เลยวางต่ำกว่าพื้นนิดหนึ่ง ฐานตุ๊กตาจะเรียบพอดีพื้น
    const newField = () => createField(N, N, N, CELL, -SPAN / 2, -CELL * 1.5, -SPAN / 2);
    let field: Field = newField();

    // วัสดุตัวหิมะชุดเดียวทุกก้อนย่อย สีมาจากสีต่อจุดยอด (ทาสี) วัสดุจึงต้องเปิด vertexColors
    const snowMat = sculptSnowMaterial();
    const sculpt = new THREE.Group();
    scene.add(sculpt);
    const [kx, ky, kz] = chunkCount(field);
    const chunks: (THREE.Mesh | null)[] = new Array(kx * ky * kz).fill(null);

    const setChunk = (id: number, m: Mesh) => {
      const old = chunks[id];
      if (old) {
        old.geometry.dispose();
        sculpt.remove(old);
        chunks[id] = null;
      }
      if (m.idx.length === 0) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(m.nrm, 3));
      g.setAttribute("color", new THREE.BufferAttribute(m.col, 3));
      g.setIndex(new THREE.BufferAttribute(m.idx, 1));
      snowUV(g);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, snowMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      sculpt.add(mesh);
      chunks[id] = mesh;
    };
    const remeshAll = () => {
      for (let i = 0; i < chunks.length; i++) setChunk(i, meshChunk(field, i));
    };
    const doStroke = (st: Stroke) => {
      const box = applyStroke(field, st);
      for (const id of dirtyChunks(field, box)) setChunk(id, meshChunk(field, id));
    };

    // ---------- ประวัติ ----------
    let base: Stroke[] = SEED.slice();
    let hist: Entry[] = [];
    let hp = 0; // จำนวนรายการที่ใช้อยู่ ที่เกินจากนี้คือของที่ย้อนกลับไปแล้ว รอทำซ้ำ
    let items: Item[] = [];
    let strokeCount = base.length;
    let selected = -1;
    let overBin = false;
    // ถือก้อนอยู่ไหม (ตั้งค่าจริงหลังสร้างตัวแปร ball ด้านล่าง ฟังก์ชัน emit เรียกได้ตั้งแต่ก่อนนั้น)
    let isCarrying = () => false;

    // รายการแปรงทั้งหมดที่ใช้อยู่ตอนนี้ (ฐาน + ประวัติจนถึงจุดปัจจุบัน)
    const liveStrokes = (): Stroke[] => {
      let out = base.slice();
      for (let i = 0; i < hp; i++) {
        const e = hist[i];
        if (e.t === "s") out.push(...e.list);
        else if (e.t === "r") out = e.after.slice();
      }
      return out;
    };
    const countStrokes = () => liveStrokes().length;
    const emit = () => {
      strokeCount = countStrokes();
      const si = items[selected];
      const sel: SelItem | null = si ? { k: si.k, sc: si.sc, rot: si.rot, tl: si.tl ?? 0, lf: si.lf ?? 0, c: si.c, tint: !!propSpec(si.k)?.tint } : null;
      cbs.current.onState({ canUndo: hp > 0, canRedo: hp < hist.length, strokes: strokeCount, items: items.length, selected: selected >= 0, sel, overBin, carrying: isCarrying() });
    };
    const push = (e: Entry) => {
      hist.length = hp; // ทำอะไรใหม่หลังย้อนกลับ = ทิ้งรายการที่รอทำซ้ำ
      hist.push(e);
      hp++;
      emit();
    };
    const replayField = () => {
      field = newField();
      for (const st of liveStrokes()) applyStroke(field, st);
      remeshAll();
    };

    // ---------- ของตกแต่ง ----------
    const itemGroup = new THREE.Group();
    scene.add(itemGroup);
    const up = new THREE.Vector3(0, 1, 0);
    const nv = new THREE.Vector3();

    const placeObj = placeProp;
    const rebuildItems = () => {
      for (const c of [...itemGroup.children]) {
        itemGroup.remove(c);
        disposeProp(c);
      }
      items.forEach((it, i) => {
        const o = buildProp(it.k, it.c);
        o.userData.item = i;
        o.traverse((c) => {
          c.castShadow = true;
          c.userData.item = i;
        });
        placeObj(o, it);
        itemGroup.add(o);
      });
      highlight();
    };
    // ของที่เลือกอยู่มีวงแหวนทองใต้ฐาน
    const selRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.06, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xe3b341, transparent: true, opacity: 0.85, depthTest: false }),
    );
    selRing.renderOrder = 11;
    selRing.visible = false;
    scene.add(selRing);
    const highlight = () => {
      const it = items[selected];
      if (!it) {
        selRing.visible = false;
        return;
      }
      selRing.visible = true;
      selRing.position.set(it.x, it.y, it.z);
      // ของรอบตัว (ผ้าพันคอ แขน) วงแหวนนอนรอบตัว ของอื่นวงแหวนแนบผิวตรงจุดที่วาง
      const axis = propSpec(it.k)?.align === "axis";
      selRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis ? up : nv.set(it.nx, it.ny, it.nz));
      selRing.scale.setScalar((propSpec(it.k)?.r ?? 0.12) * it.sc * 1.15);
    };

    // หาความกว้างของเนื้อหิมะที่ความสูง y: จุดศูนย์กลางและรัศมีเฉลี่ย
    // ใช้วางผ้าพันคอ แขน ที่ปิดหู ให้รอบตัวพอดีไม่ว่าจะปั้นตัวอ้วนหรือผอม
    const layerAt = (y: number) => {
      const j = Math.max(1, Math.min(field.ny - 2, Math.round((y - field.oy) / field.cell)));
      let n = 0, sx = 0, sz = 0;
      for (let k = 0; k < field.nz; k++)
        for (let i = 0; i < field.nx; i++)
          if (field.d[i + field.nx * (j + field.ny * k)] > 0) {
            n++;
            sx += i;
            sz += k;
          }
      if (!n) return null;
      return {
        cx: field.ox + (sx / n) * field.cell,
        cz: field.oz + (sz / n) * field.cell,
        r: Math.sqrt((n * field.cell * field.cell) / Math.PI),
      };
    };

    // ความสูงของผิวด้านบนสุดในแนวตั้งที่ผ่าน (x, z) หาจากเนื้อหิมะในตารางโดยตรง
    const topAt = (x: number, z: number): number | null => {
      const i = Math.round((x - field.ox) / field.cell);
      const k = Math.round((z - field.oz) / field.cell);
      if (i < 1 || k < 1 || i > field.nx - 2 || k > field.nz - 2) return null;
      for (let j = field.ny - 2; j >= 1; j--) {
        const v = field.d[i + field.nx * (j + field.ny * k)];
        if (v <= 0) continue;
        const above = field.d[i + field.nx * (j + 1 + field.ny * k)];
        return field.oy + (j + v / (v - above)) * field.cell;
      }
      return null;
    };

    const makeItem = (k: string, p: THREE.Vector3, n: THREE.Vector3): Item => {
      const spec = propSpec(k);
      if (spec?.group === "หัว" && spec.align === "upright") {
        // หมวก: แตะตรงไหนของหัวก็ได้ หมวกจะไปอยู่กลางยอดหัวเสมอ (แตะเฉียง ๆ หมวกจะไม่ไปเกาะข้างแก้ม)
        const L = layerAt(p.y);
        const cx = L?.cx ?? p.x, cz = L?.cz ?? p.z;
        const top = topAt(cx, cz);
        if (top !== null && top >= p.y - 0.05) return { k, x: cx, y: top - 0.015, z: cz, nx: 0, ny: 1, nz: 0, rot: 0, sc: 1 };
      }
      if (spec?.align === "axis") {
        const L = layerAt(p.y);
        if (L) {
          // หันหน้าตามจุดที่แตะ (แขนจะกางออกด้านซ้ายขวาของจุดนั้น)
          const dx = p.x - L.cx, dz = p.z - L.cz;
          const len = Math.hypot(dx, dz) || 1;
          return { k, x: L.cx, y: p.y, z: L.cz, nx: dx / len, ny: 0, nz: dz / len, rot: 0, sc: L.r / REF_R };
        }
      }
      // ของที่ตั้งตรงมีจุดกำเนิดอยู่ที่ฐาน วางบนผิวโค้งจะดูจม จึงขยับออกตามแนวตั้งฉากนิดหนึ่ง
      const lift = spec?.align === "upright" ? 0.02 : 0;
      return { k, x: p.x + n.x * lift, y: p.y + n.y * lift, z: p.z + n.z * lift, nx: n.x, ny: n.y, nz: n.z, rot: 0, sc: 1 };
    };

    // ---------- ตัวอย่างของที่กำลังจะวาง ----------
    let pending: string | null = null;
    let ghost: THREE.Group | null = null;
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    const setGhost = (k: string | null) => {
      if (ghost) {
        scene.remove(ghost);
        disposeProp(ghost);
        ghost = null;
      }
      if (!k) return;
      ghost = buildProp(k);
      ghost.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.material = ghostMat;
          m.raycast = () => {};
        }
      });
      ghost.visible = false;
      scene.add(ghost);
    };

    // ---------- เครื่องมือ ----------
    // เริ่มที่เครื่องมือปั้นก้อน ลานว่าง กดค้างบนพื้นให้ก้อนหิมะค่อย ๆ โต
    let tool: SculptTool = "ball";
    let brush = 0.11;
    let color = 0xc0354c;
    let stamp = 0;
    let straight = false;

    const applyControls = () => {
      // ปั้นด้วยนิ้วเดียว หมุนกล้องด้วยสองนิ้ว (มือถือ) หรือคลิกขวา (คอม) ได้ทุกเครื่องมือ
      // เครื่องมือหมุนกล้องคือให้นิ้วเดียว/คลิกซ้ายหมุนได้ด้วย
      const orbit = tool === "orbit";
      controls.mouseButtons = {
        LEFT: orbit ? THREE.MOUSE.ROTATE : null,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      controls.touches = { ONE: orbit ? THREE.TOUCH.ROTATE : null, TWO: THREE.TOUCH.DOLLY_ROTATE };
    };
    applyControls();

    // วงแหวนบอกตำแหน่งและขนาดแปรง เห็นก่อนลงมือ
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xc0354c, transparent: true, opacity: 0.6, depthTest: false }),
    );
    ring.renderOrder = 10;
    ring.visible = false;
    scene.add(ring);

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const FIELD_HALF = 1.06; // ครึ่งความกว้างพื้นที่ปั้นจริง
    const YARD = 1.75; // ครึ่งความกว้างลานที่กลิ้งก้อนได้ (ให้เห็นทั้งลานจากมุมกล้องเริ่มต้น)
    const hitP = new THREE.Vector3();
    const hitN = new THREE.Vector3();
    const tmp = new THREE.Vector3();

    const setRay = (cx: number, cy: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
    };
    // หาจุดที่นิ้วชี้: บนก้อนหิมะก่อน ถ้าไม่โดนค่อยดูพื้นกลางลาน
    const pick = (cx: number, cy: number): "snow" | "ground" | null => {
      setRay(cx, cy);
      const hit = ray.intersectObjects(sculpt.children, false)[0];
      if (hit && hit.face) {
        hitP.copy(hit.point);
        hitN.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        return "snow";
      }
      // ปั้นก้อน: กลิ้งได้ทั่วลานกว้าง · เครื่องมืออื่นต้องอยู่ในพื้นที่ปั้นจริง (ตารางเนื้อหิมะ)
      const reach = tool === "ball" ? YARD : 0.95;
      if (ray.ray.intersectPlane(groundPlane, hitP) && Math.abs(hitP.x) < reach && Math.abs(hitP.z) < reach) {
        hitN.set(0, 1, 0);
        return "ground";
      }
      return null;
    };
    const pickItemAt = (cx: number, cy: number): number => {
      setRay(cx, cy);
      const hit = ray.intersectObjects(itemGroup.children, true)[0];
      return hit ? (hit.object.userData.item as number) : -1;
    };

    let current: Stroke[] | null = null;
    let warnedFull = false;
    let editBefore: Item[] | null = null;
    // รูที่กำลังเจาะ ใช้ตอนกดค้างให้รูลึกขึ้นจากปากรูเดิม
    let drillAt: { x: number; y: number; z: number; a: number; b: number; c: number; l: number } | null = null;
    const DRILL_R = 0.35;
    const room = () => {
      if (strokeCount + (current?.length ?? 0) < STROKES_MAX) return true;
      if (!warnedFull) {
        cbs.current.onHint("ตุ๊กตาตัวนี้ปั้นละเอียดจนเต็มที่เก็บแล้ว ย้อนกลับหรือเริ่มใหม่ได้");
        warnedFull = true;
      }
      return false;
    };
    const record = (st: Stroke) => {
      doStroke(st);
      current?.push(st);
    };

    // ลงแปรงตามเครื่องมือ ณ จุดที่ pick เจอล่าสุด
    const strokeAt = (on: "snow" | "ground") => {
      if (!room()) return;
      const r = brush;
      if (tool === "add") {
        if (on === "ground") {
          // บนพื้นเติมได้อย่างเดียว = เริ่มก้อนใหม่ ศูนย์กลางให้ก้อนแตะพื้นพอดี
          record({ k: "add", x: hitP.x, y: r * 0.9, z: hitP.z, r: r * 1.3, s: 1 });
        } else {
          // ศูนย์กลางจมลงในผิวครึ่งแปรง ก้อนเลยนูนขึ้นทีละนิด ไม่ใช่โผล่เป็นลูกบอลติด
          tmp.copy(hitP).addScaledVector(hitN, -r * 0.45);
          record({ k: "add", x: tmp.x, y: tmp.y, z: tmp.z, r, s: 0.55 });
        }
        return;
      }
      if (on !== "snow") return;
      if (tool === "sub") {
        tmp.copy(hitP).addScaledVector(hitN, r * 0.35);
        record({ k: "sub", x: tmp.x, y: tmp.y, z: tmp.z, r, s: 0.6 });
      } else if (tool === "smooth") {
        record({ k: "smooth", x: hitP.x, y: hitP.y, z: hitP.z, r: r * 1.4, s: 0.8 });
      } else if (tool === "drill") {
        // เจาะตามแนวสายตา เริ่มนอกผิวนิดหนึ่งให้ปากรูเรียบ
        // แตะครั้งเดียวได้หลุมตื้นพอเป็นเบ้าตา กดค้างไว้รูจะลึกขึ้นเรื่อย ๆ จนทะลุได้
        const d = ray.ray.direction;
        const rr = r * DRILL_R;
        tmp.copy(hitP).addScaledVector(d, -rr);
        drillAt = { x: tmp.x, y: tmp.y, z: tmp.z, a: d.x, b: d.y, c: d.z, l: rr * 2.6 };
        record({ k: "drill", x: tmp.x, y: tmp.y, z: tmp.z, r: rr, s: 1, a: d.x, b: d.y, c: d.z, l: drillAt.l });
      } else if (tool === "paint") {
        record({ k: "paint", x: hitP.x, y: hitP.y, z: hitP.z, r: r * 0.8, s: 0.9, l: color });
      } else if (tool === "stamp") {
        record({ k: "stamp", x: hitP.x, y: hitP.y, z: hitP.z, r: r * 1.1, s: 1, a: hitN.x, b: hitN.y, c: hitN.z, l: stamp });
      }
    };

    const placeRing = (on: "snow" | "ground" | null) => {
      const show = on && tool !== "orbit" && tool !== "cut" && tool !== "deco" && tool !== "ball" && (on === "snow" || tool === "add");
      if (!show) {
        ring.visible = false;
        return;
      }
      ring.visible = true;
      const r = tool === "smooth" ? brush * 1.4 : tool === "drill" ? brush * DRILL_R : tool === "paint" ? brush * 0.8 : tool === "stamp" ? brush * 1.1 : brush;
      (ring.material as THREE.MeshBasicMaterial).color.set(tool === "paint" ? color : 0xc0354c);
      ring.position.copy(hitP).addScaledVector(hitN, 0.01);
      ring.quaternion.setFromUnitVectors(tmp.set(0, 0, 1), hitN);
      ring.scale.setScalar(r);
    };

    // ---------- ปั้นก้อน: กลิ้งบนพื้นหิมะให้ก้อนโต เหมือนปั้นตุ๊กตาหิมะจริง ----------
    // กดบนพื้นแล้วลาก: ก้อนกลิ้งตามมือ หมุนจริง โตขึ้นตามระยะที่กลิ้ง ทิ้งรอยทางบนหิมะ
    // ลากก้อนขึ้นไปบนก้อนเดิมแล้วปล่อย = ยกขึ้นไปซ้อน · กดบนก้อนเดิมค้างไว้ = โปะก้อนเล็กเพิ่ม (หัว แขน)
    // ระหว่างกดยังเป็นก้อนตัวอย่างแยก (ไม่ได้ใส่ลงเนื้อหิมะ) ปล่อยค่อยใส่จริงเป็นแปรงเดียว
    // เริ่มจากหิมะกำมือเดียว (รัศมี 2.5 ซม.) ไม่ใช่ลูกพร้อมใช้
    const BALL_START = 0.025, BALL_MIN = 0.035, BALL_MAX = 0.48, BALL_RATE = 0.12;
    // พื้นที่ปั้นจริง (ตารางเนื้อหิมะ กว้าง 2.24 เมตร) กับลานที่กลิ้งก้อนได้ (กว้างกว่าเกือบสองเท่า)
    // กลิ้งไกลแค่ไหนก็ได้ในลาน ตอนปล่อยก้อนจะถูกพากลับมาวางในพื้นที่ปั้นให้เอง // เมตร · เมตรต่อวินาที (โปะบนก้อนเดิม)
    // กลิ้งแล้วเก็บหิมะเป็นแถบกว้างตามก้อน ปริมาตรที่ได้ต่อระยะคงที่ต่อหน้ากว้าง → r·dr = K·ds
    // ก้อนเล็กโตเร็ว ก้อนใหญ่โตช้า เหมือนของจริง: กลิ้งราว 1.5 เมตรได้ 11 ซม. · 7 เมตรได้ 24 ซม. · 20 เมตรได้ 41 ซม.
    const ROLL_GATHER = 0.0042;
    // ก้อนตามมือแบบนุ่ม (ไม่กระโดดตามจุดเมาส์) และขนาดที่เห็นค่อย ๆ ขยายตามขนาดจริง
    const FOLLOW = 14, GROW_VIS = 10;
    const ballMat = sculptSnowMaterial();
    ballMat.vertexColors = false;
    const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), ballMat);
    ballMesh.castShadow = true;
    ballMesh.visible = false;
    scene.add(ballMesh);
    // หิมะโปรยรอบลานปั้น บรรยากาศเหมือนปั้นกลางหิมะตกจริง
    const snowfall = createSnowfall({ count: coarse ? 1100 : 2200, box: [14, 8, 14], size: 0.035, speed: 0.6 });
    scene.add(snowfall.points);
    const snowAt = new THREE.Vector3();
    const ball = {
      on: false,
      r: BALL_START,
      vr: BALL_START, // รัศมีที่แสดงบนจอ (ไล่ตาม r)
      p: new THREE.Vector3(),
      n: new THREE.Vector3(0, 1, 0),
      c: new THREE.Vector3(),
      surface: "ground" as "ground" | "snow",
      // จุดที่มือชี้อยู่ (ก้อนเคลื่อนไปหาจุดนี้ทีละนิดทุกเฟรม)
      tp: new THREE.Vector3(),
      tn: new THREE.Vector3(0, 1, 0),
      ts: "ground" as "ground" | "snow",
      moving: 0,
      rolled: 0,
      // หยิบก้อนที่วางแล้ว: ก้อนลอยตามมือ ไม่กลิ้ง ไม่โต (pick = แปรงที่จะย้าย, keep = รายการที่เหลือ)
      carry: false,
      pick: null as { idx: number; downX: number; downY: number; at: number } | null,
      keep: null as Stroke[] | null,
      moved: [] as Stroke[], // รายละเอียดบนก้อน (ตา ปาก สี ลาย) ที่ย้ายตามก้อน เก็บเป็นตำแหน่งเทียบจุดกลางก้อน
      // ดูดซ้อน: ลากเข้าใกล้ก้อนอื่นแล้วก้อนจะไปรอบนยอดก้อนนั้นให้เอง ไม่ต้องเล็งให้ตรงเป๊ะ
      snap: null as Stroke | null,
      snapC: new THREE.Vector3(),
      noGrow: false, // ครบ 3 ก้อนแล้ว กดบนก้อนเดิมได้แค่หยิบย้าย ไม่โปะก้อนใหม่
      pickC: new THREE.Vector3(), // จุดกลางของก้อนที่หยิบขึ้นมา
      grabOff: new THREE.Vector3(), // ระยะจากจุดที่นิ้วจับถึงจุดกลางก้อน (ก้อนไม่กระโดดมาใต้นิ้ว)
    };
    isCarrying = () => ball.carry;
    const snapC2 = new THREE.Vector3();
    const ballShown = new THREE.Vector3();
    // วงแหวนเรืองบนยอดก้อนที่จะซ้อน บอกว่าปล่อยตอนนี้ก้อนจะไปอยู่ตรงนั้น
    const snapRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.85, depthTest: false }),
    );
    snapRing.renderOrder = 11;
    snapRing.visible = false;
    scene.add(snapRing);
    const countBalls = (list: Stroke[]) => list.filter(isBall).length;
    const projV = new THREE.Vector3();
    const toScreen = (x: number, y: number, z: number) => {
      projV.set(x, y, z).project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((projV.x + 1) / 2) * r.width, y: r.top + ((1 - projV.y) / 2) * r.height };
    };
    // หาก้อนที่จะซ้อน: นิ้วอยู่บนก้อน หรืออยู่ใกล้ยอดก้อนบนจอ แล้วไล่ขึ้นไปหาก้อนบนสุดของกองนั้น
    const findSnap = (cx: number, cy: number, on: "snow" | "ground" | null): Stroke | null => {
      const list = (ball.carry ? ball.keep : liveStrokes()) ?? [];
      const balls = list.filter(isBall);
      if (!balls.length) return null;
      let best: Stroke | null = null;
      if (on === "snow") {
        const bi = ballAt(list, hitP);
        if (bi >= 0) best = list[bi];
      }
      if (!best) {
        let bestD = Infinity;
        for (const b of balls) {
          const top = toScreen(b.x, b.y + b.r, b.z);
          const mid = toScreen(b.x, b.y, b.z);
          const rad = Math.hypot(top.x - mid.x, top.y - mid.y);
          const d = Math.hypot(cx - top.x, cy - top.y);
          if (d < Math.max(36, rad * 1.1) && d < bestD) {
            bestD = d;
            best = b;
          }
        }
      }
      if (!best) return null;
      for (let guard = 0; guard < 6; guard++) {
        const b0: Stroke = best;
        const above = balls.find((b) => b !== b0 && b.y > b0.y + b0.r * 0.3 && Math.hypot(b.x - b0.x, b.z - b0.z) < b0.r * 0.8);
        if (!above) break;
        best = above;
      }
      return best;
    };
    const setSnap = (t: Stroke | null) => {
      ball.snap = t;
      snapRing.visible = !!t;
      if (!t) return;
      // จุดกลางก้อนที่จะวาง: ตั้งตรงบนยอด จมลงนิดหนึ่งเหมือนน้ำหนักกด
      const r = Math.max(BALL_MIN, ball.r);
      ball.snapC.set(t.x, t.y + (t.r + r) * 0.86, t.z);
      const ringR = Math.min(t.r * 0.62, r * 0.9);
      snapRing.position.set(t.x, t.y + t.r * 0.97, t.z);
      snapRing.scale.setScalar(ringR);
    };
    // รอยกลิ้งบนหิมะ: แผ่นวงกลมสีหิมะอัดแน่น (ฟ้าอ่อน) วางตามทาง จางหายหลังปล่อย
    const TRAIL_N = 360;
    const trailMat = new THREE.MeshStandardMaterial({ color: 0xb4c6dc, roughness: 1, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const trail = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), trailMat, TRAIL_N);
    trail.count = 0;
    trail.frustumCulled = false;
    trail.renderOrder = 1;
    scene.add(trail);
    let trailFade = 0;
    const trailM = new THREE.Matrix4();
    const lastTrail = new THREE.Vector3(1e9, 0, 0);
    const addTrail = (x: number, z: number, r: number) => {
      if (Math.hypot(x - lastTrail.x, z - lastTrail.z) < r * 0.35) return;
      lastTrail.set(x, 0, z);
      const i = trail.count < TRAIL_N ? trail.count++ : Math.floor(Math.random() * TRAIL_N);
      trailM.compose(new THREE.Vector3(x, 0.006, z), new THREE.Quaternion(), new THREE.Vector3(r * 0.75, 1, r * 0.75));
      trail.setMatrixAt(i, trailM);
      trail.instanceMatrix.needsUpdate = true;
      trailMat.opacity = 0.7;
      trailFade = 0;
    };
    const rollQ = new THREE.Quaternion();
    const rollAxis = new THREE.Vector3();
    const rollDir = new THREE.Vector3();
    // จุดศูนย์กลางก้อนจากจุดแตะ: จมลงในผิวเดิมนิดหนึ่งให้เชื่อมกันเนียน
    // วางซ้อนบนก้อนอื่น: ตั้งตรงขึ้นด้านบนเป็นหลัก (ไม่เอียงตามผิวมากนัก) และจมลงนิดหนึ่งเหมือนน้ำหนักกดลงไป
    const stackN = new THREE.Vector3();
    const settleN = () => (ball.surface === "snow" && ball.carry ? stackN.copy(ball.n).addScaledVector(up, 1.6).normalize() : ball.n);
    const ballCenter = () => ball.c.copy(ball.p).addScaledVector(settleN(), ball.r * (ball.surface === "snow" ? 0.84 : 0.8));
    // ก้อนที่จุดนี้อยู่บนผิว (เลือกก้อนที่ผิวใกล้จุดแตะที่สุด ก้อนที่วางทีหลังชนะ)
    const ballAt = (list: Stroke[], p: THREE.Vector3): number => {
      let best = -1, bestD = Infinity;
      for (let i = 0; i < list.length; i++) {
        const st = list[i];
        if (!isBall(st)) continue;
        const d = Math.hypot(p.x - st.x, p.y - st.y, p.z - st.z);
        if (d > st.r * 1.25) continue;
        const gap = Math.abs(d - st.r);
        if (gap <= bestD + 1e-4) {
          bestD = gap;
          best = i;
        }
      }
      return best;
    };
    // คอระหว่างก้อน: เกลี่ยรอบรอยต่อทุกก้อนที่แตะกัน ให้กลืนเป็นก้อนเดียวกันนุ่ม ๆ ไม่ใช่ลูกบอลสองลูกวางชนกัน
    const necksFor = (list: Stroke[], c: Stroke): Stroke[] => {
      const out: Stroke[] = [];
      for (const o of list) {
        if (o === c || !isBall(o)) continue;
        const dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z;
        const d = Math.hypot(dx, dy, dz);
        if (d < 1e-4 || d > (c.r + o.r) * 1.02 || d < Math.abs(c.r - o.r) * 0.9) continue;
        // วงรอยต่อของสองทรงกลม: ระยะจากจุดกลาง o ตามแนวเส้นต่อจุดกลาง
        const t = (d * d + o.r * o.r - c.r * c.r) / (2 * d);
        const ring = Math.sqrt(Math.max(0, o.r * o.r - t * t));
        const ux = dx / d, uy = dy / d, uz = dz / d;
        const nr = Math.max(0.05, Math.min(c.r, o.r) * 0.62);
        const cx = o.x + ux * t, cy = o.y + uy * t, cz = o.z + uz * t;
        out.push({ k: "smooth", x: cx, y: cy, z: cz, r: Math.max(nr, ring * 0.9), s: NECK_S });
        out.push({ k: "smooth", x: cx, y: cy, z: cz, r: nr * 0.8, s: NECK_S });
      }
      return out;
    };
    // หยิบก้อนออกจากเนื้อหิมะ: เอาแปรงของก้อน คอที่ติดก้อน และรายละเอียดบนผิวก้อนออก เหลือเป็นก้อนลอยในมือ
    const liftBall = (idx: number) => {
      const list = liveStrokes();
      const bst = list[idx];
      if (!bst) return false;
      const keep: Stroke[] = [];
      const moved: Stroke[] = [];
      for (let i = 0; i < list.length; i++) {
        const st = list[i];
        if (i === idx) continue;
        const d = Math.hypot(st.x - bst.x, st.y - bst.y, st.z - bst.z);
        if (isNeck(st) && d < bst.r * 1.15) continue;
        // รายละเอียดที่ทำหลังวางก้อนและอยู่บนผิวก้อนนี้ (ไม่ใช่ก้อนอื่น) ย้ายตามไปด้วย
        if (i > idx && !isBall(st) && !isNeck(st) && st.k !== "cut" && d < bst.r * 1.08) {
          moved.push({ ...st, x: st.x - bst.x, y: st.y - bst.y, z: st.z - bst.z });
          continue;
        }
        keep.push(st);
      }
      ball.keep = keep;
      ball.moved = moved;
      ball.carry = true;
      ball.r = ball.vr = bst.r;
      ball.pickC.set(bst.x, bst.y, bst.z);
      // เนื้อหิมะเหลือเฉพาะส่วนที่ไม่ได้หยิบ (ก้อนในมือแสดงเป็นลูกแยก)
      field = newField();
      for (const st of keep) applyStroke(field, st);
      remeshAll();
      return true;
    };
    // ขนาดใหญ่สุดที่ยังอยู่ในลานปั้น (ตารางกว้าง 2.24 เมตร สูงราว 2.1 เมตร)
    // กลิ้งบนพื้น: ขนาดไม่ขึ้นกับว่าอยู่ใกล้ขอบแค่ไหน (เดิมเข้าใกล้ขอบแล้วก้อนหดเล็กลงทันที)
    // โปะบนก้อนเดิม: ยังต้องอยู่ในพื้นที่ปั้นทั้งลูก
    const ballLimit = () => {
      const c = ballCenter();
      if (ball.surface === "ground" && !ball.carry) return Math.max(BALL_START, Math.min(BALL_MAX, 2.08 - c.y));
      const room = Math.min(FIELD_HALF - Math.abs(c.x), FIELD_HALF - Math.abs(c.z), 2.08 - c.y);
      return Math.max(BALL_START, Math.min(BALL_MAX, room));
    };
    // ก้อนบนพื้นที่วางแล้ว (ไว้กันก้อนที่กำลังกลิ้งไม่ให้จมเข้าไปในก้อนอื่น)
    const groundBalls = () => liveStrokes().filter((st) => isBall(st) && st.y < st.r * 1.25);
    // ดันก้อนออกจากก้อนบนพื้นที่ทับอยู่ (ชนแล้วกลิ้งอ้อม ไม่ทะลุเข้าไป)
    const pushOut = (p: THREE.Vector3, r: number, others: Stroke[]) => {
      for (let pass = 0; pass < 3; pass++) {
        let moved = false;
        for (const b of others) {
          const dx = p.x - b.x, dz = p.z - b.z;
          const d = Math.hypot(dx, dz);
          const minD = (b.r + r) * 0.9;
          if (d >= minD) continue;
          const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0;
          p.x = b.x + ux * minD;
          p.z = b.z + uz * minD;
          moved = true;
        }
        if (!moved) break;
      }
    };

    // ---------- มือถุงมือแทนเคอร์เซอร์ ----------
    const glove = buildGlove(fabric("knit", 0xb3162f, 3), fabric("fleece", 0xfbf8f2, 2));
    glove.group.visible = false;
    scene.add(glove.group);
    const puffs = createPuffs(null);
    scene.add(puffs.points);
    const handP = new THREE.Vector3(), handN = new THREE.Vector3(0, 1, 0);
    let handOn = false;
    let lastPuff = 0;
    const HAND_TOOLS: SculptTool[] = ["ball", "add", "sub", "smooth", "paint"];

    // ---------- การแตะ ----------
    type Drag =
      | { t: "ball" }
      | { t: "sculpt"; on: "snow" | "ground" }
      | { t: "saw"; x0: number; y0: number; x1: number; y1: number }
      | { t: "item"; i: number; before: Item[]; moved: boolean; sx: number; sy: number };
    let drag: Drag | null = null;
    const pointers = new Set<number>();
    let lastAt = new THREE.Vector3(1e9, 0, 0);
    let lastTime = 0;

    const inBin = (cx: number, cy: number) => {
      const el = binRef.current;
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return cx >= r.left - 8 && cx <= r.right + 8 && cy >= r.top - 8 && cy <= r.bottom + 8;
    };
    const finishStroke = () => {
      if (current && current.length) push({ t: "s", list: current });
      current = null;
    };

    const onDown = (e: PointerEvent) => {
      pointers.add(e.pointerId);
      if (pointers.size > 1) {
        // นิ้วที่สองลงมา = กำลังจะหมุน/ซูม เก็บที่ปั้นไปแล้วไว้ แล้วปล่อยให้กล้องจัดการ
        if (drag?.t === "sculpt") finishStroke();
        if (drag?.t === "ball") {
          // ยกเลิกก้อนที่ถืออยู่: ก้อนที่หยิบขึ้นมากลับไปอยู่ที่เดิม
          ball.on = false;
          ball.snap = null;
          snapRing.visible = false;
          ballMesh.visible = false;
          if (ball.carry) {
            ball.carry = false;
            ball.keep = null;
            ball.moved = [];
            replayField();
          }
          ball.pick = null;
        }
        drag = null;
        overlay.style.display = "none";
        ring.visible = false;
        return;
      }
      if (e.button !== 0 || tool === "orbit") return;

      // แตะโดนของตกแต่ง = เลือกและลากย้ายได้ (ทุกเครื่องมือ จะได้ไม่ต้องสลับไปมา)
      const hitItem = pickItemAt(e.clientX, e.clientY);
      if (hitItem >= 0 && !(tool === "deco" && pending)) {
        selected = hitItem;
        highlight();
        drag = { t: "item", i: hitItem, before: items.map((x) => ({ ...x })), moved: false, sx: e.clientX, sy: e.clientY };
        renderer.domElement.setPointerCapture?.(e.pointerId);
        emit();
        return;
      }

      if (tool === "deco") {
        if (pending) {
          const on = pick(e.clientX, e.clientY);
          if (on !== "snow") {
            cbs.current.onHint("แตะบนตัวตุ๊กตาเพื่อวางของ");
            return;
          }
          if (items.length >= ITEMS_MAX) {
            cbs.current.onHint(`วางของได้สูงสุด ${ITEMS_MAX} ชิ้น ลากของเก่าลงถังก่อนได้`);
            return;
          }
          const before = items.map((x) => ({ ...x }));
          items = [...items, makeItem(pending, hitP, hitN)];
          selected = items.length - 1;
          pending = null;
          setGhost(null);
          rebuildItems();
          push({ t: "i", before, after: items.map((x) => ({ ...x })) });
          cbs.current.onHint("วางแล้ว ลากเพื่อย้าย · ปรับขนาด หมุน เอียง ยก และสีได้ที่แผงด้านล่าง");
          return;
        }
        // แตะที่ว่าง = ยกเลิกการเลือก
        if (selected >= 0) {
          selected = -1;
          highlight();
          emit();
        }
        return;
      }

      if (selected >= 0) {
        selected = -1;
        highlight();
        emit();
      }

      if (tool === "cut") {
        const r = renderer.domElement.getBoundingClientRect();
        drag = { t: "saw", x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY };
        overlay.style.display = "block";
        sawLine.setAttribute("x1", String(e.clientX - r.left));
        sawLine.setAttribute("y1", String(e.clientY - r.top));
        sawLine.setAttribute("x2", String(e.clientX - r.left));
        sawLine.setAttribute("y2", String(e.clientY - r.top));
        renderer.domElement.setPointerCapture?.(e.pointerId);
        return;
      }

      const on = pick(e.clientX, e.clientY);
      if (!on) return;
      if (tool === "ball") {
        if (!room()) return;
        ball.carry = false;
        ball.keep = null;
        ball.moved = [];
        ball.pick = null;
        let start: "snow" | "ground" = on;
        if (on === "snow") {
          // แตะตรงไหนของก้อนก็ได้ (ข้าง บน ล่าง หรือรอยต่อ) = จับก้อนนั้น · ไม่มีการโปะก้อนเล็กเพิ่มอีก (เดิมกดค้างข้างก้อนแล้วเกิดก้อนจิ๋ว)
          const list = liveStrokes();
          let bi = ballAt(list, hitP);
          if (bi < 0) {
            let bestD = Infinity;
            list.forEach((st, i) => {
              if (!isBall(st)) return;
              const d = Math.hypot(hitP.x - st.x, hitP.y - st.y, hitP.z - st.z) / st.r;
              if (d < 1.6 && d < bestD) {
                bestD = d;
                bi = i;
              }
            });
          }
          if (bi >= 0) ball.pick = { idx: bi, downX: e.clientX, downY: e.clientY, at: performance.now() };
          else if (ray.ray.intersectPlane(groundPlane, hitP)) {
            // โดนหิมะที่ไม่ใช่ก้อน (เช่นที่เติมเอง): เริ่มกลิ้งก้อนใหม่จากพื้นใต้นิ้ว
            hitN.set(0, 1, 0);
            start = "ground";
          }
        }
        ball.noGrow = countBalls(liveStrokes()) >= MAX_BALLS;
        ball.snap = null;
        snapRing.visible = false;
        if (ball.noGrow && !ball.pick) {
          cbs.current.onHint(`ปั้นครบ ${MAX_BALLS} ก้อนแล้ว · แตะก้อนแล้วลากเพื่อย้าย หรือลากไปที่ถังขยะเพื่อลบ`);
          return;
        }
        ball.on = true;
        ball.r = BALL_START;
        ball.vr = BALL_START;
        ball.p.copy(hitP);
        ball.n.copy(hitN);
        ball.surface = start;
        ball.tp.copy(hitP);
        ball.tn.copy(hitN);
        ball.ts = start;
        ball.moving = 0;
        ball.rolled = 0;
        ballMesh.quaternion.identity();
        ballMesh.visible = true;
        trail.count = 0;
        lastTrail.set(1e9, 0, 0);
        drag = { t: "ball" };
        renderer.domElement.setPointerCapture?.(e.pointerId);
        // จับก้อนเดิม: ยังไม่โชว์ก้อนในมือจนกว่าจะเริ่มลาก
        if (ball.noGrow || ball.pick) ballMesh.visible = false;
        cbs.current.onHint(
          ball.pick
            ? "ลากเพื่อย้ายก้อนนี้ · ลากไปใกล้ยอดก้อนอื่นเพื่อซ้อน · ลากไปที่ถังขยะเพื่อลบ"
            : "ลากไปบนพื้นหิมะเพื่อกลิ้งให้ก้อนโต · ลากเข้าใกล้ยอดก้อนอื่นแล้วปล่อย ก้อนจะขึ้นไปซ้อนให้เอง",
        );
        return;
      }
      drag = { t: "sculpt", on };
      current = [];
      renderer.domElement.setPointerCapture?.(e.pointerId);
      strokeAt(on);
      lastAt.copy(hitP);
      lastTime = performance.now();
      // แม่พิมพ์ปั๊มทีละครั้ง ไม่ลากต่อ จะได้ไม่เป็นรูปซ้อนกันเป็นแถว
      if (tool === "stamp") {
        finishStroke();
        drag = null;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (pointers.size > 1) return;
      if (drag?.t === "saw") {
        const r = renderer.domElement.getBoundingClientRect();
        drag.x1 = e.clientX;
        drag.y1 = e.clientY;
        sawLine.setAttribute("x2", String(e.clientX - r.left));
        sawLine.setAttribute("y2", String(e.clientY - r.top));
        return;
      }
      if (drag?.t === "item") {
        if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
        drag.moved = true;
        const bin = inBin(e.clientX, e.clientY);
        if (bin !== overBin) {
          overBin = bin;
          emit();
        }
        const on = pick(e.clientX, e.clientY);
        if (on === "snow") {
          const it = items[drag.i];
          const next = makeItem(it.k, hitP, hitN);
          // ย้ายแล้วคงมุมหมุนและขนาดที่ปรับไว้ (ยกเว้นของรอบตัวที่ขนาดต้องตามความกว้างตรงนั้น)
          if (propSpec(it.k)?.align !== "axis") next.sc = it.sc;
          next.rot = it.rot;
          if (it.c !== undefined) next.c = it.c;
          if (it.tl) next.tl = it.tl;
          if (it.lf) next.lf = it.lf;
          items[drag.i] = next;
          const i = drag.i;
          const obj = itemGroup.children.find((c) => c.userData.item === i);
          if (obj) placeObj(obj, next);
          highlight();
        }
        return;
      }

      const on = pick(e.clientX, e.clientY);
      // มือตามจุดที่ชี้ (เฉพาะเครื่องมือปั้น) ซ่อนเคอร์เซอร์ของเครื่องแทน
      handOn = !!on && HAND_TOOLS.includes(tool) && (on === "snow" || tool === "ball" || tool === "add");
      if (on) {
        handP.copy(hitP);
        handN.copy(hitN);
      }
      renderer.domElement.style.cursor = handOn ? "none" : "";
      if (drag?.t === "ball") {
        // กดบนก้อนเดิมแล้วลากออก (ก่อนก้อนเล็กที่โปะจะโต) = หยิบก้อนนั้นขึ้นมาถือ
        if (ball.pick && !ball.carry) {
          const far = Math.hypot(e.clientX - ball.pick.downX, e.clientY - ball.pick.downY) > 6;
          if (far && liftBall(ball.pick.idx)) {
            ballMesh.quaternion.identity();
            ballMesh.visible = true;
            // ก้อนในมือเคลื่อนบนพื้น เริ่มจากใต้จุดกลางก้อน (ไม่ใช่จุดข้างก้อนที่แตะ) จะได้ไม่กระโดด
            ball.surface = "ground";
            ball.ts = "ground";
            ball.n.set(0, 1, 0);
            ball.tn.set(0, 1, 0);
            ball.p.set(ball.pickC.x, 0, ball.pickC.z);
            ball.tp.copy(ball.p);
            ball.grabOff.set(0, 0, 0);
            setRay(e.clientX, e.clientY);
            if (ray.ray.intersectPlane(groundPlane, tmp)) ball.grabOff.set(ball.pickC.x - tmp.x, 0, ball.pickC.z - tmp.z);
            emit();
            cbs.current.onHint("ถือก้อนอยู่ · ปล่อยบนพื้นเพื่อวาง · ลากไปใกล้ยอดก้อนอื่นจะขึ้นวงทอง ปล่อยแล้วซ้อนให้ตรงกลาง · ลากไปที่ถังขยะเพื่อลบ");
          }
          if (!ball.carry) return;
        }
        if (ball.carry) {
          const bin = inBin(e.clientX, e.clientY);
          if (bin !== overBin) {
            overBin = bin;
            emit();
          }
        }
        // ครบ 3 ก้อนและไม่ได้หยิบก้อนไหน: ไม่มีอะไรให้ทำต่อ
        if (ball.noGrow && !ball.carry) return;
        // ดูดซ้อน: ก้อนที่ถือหรือกลิ้งมา (ไม่ใช่ก้อนเล็กที่กำลังโปะบนก้อนเดิม) ลากเข้าใกล้ก้อนอื่น = ไปรอบนยอด
        if (ball.carry || (ball.surface === "ground" && !ball.pick)) setSnap(findSnap(e.clientX, e.clientY, on));
        let at = on;
        // กำลังกลิ้งก้อนใหม่แล้วลากผ่านก้อนเดิม: ก้อนยังกลิ้งอยู่บนพื้น (เดิมกระโดดขึ้นไปจมในก้อนเดิมจนเหมือนหายไป)
        // ถ้าอยากซ้อน ลากไปใกล้ยอดก้อนนั้น วงทองจะขึ้นแล้วปล่อยได้เลย
        if (at === "snow" && ball.surface === "ground" && ray.ray.intersectPlane(groundPlane, hitP)) {
          hitN.set(0, 1, 0);
          at = "ground";
        }
        if (at) {
          if (at === "ground" && ball.carry) {
            hitP.x += ball.grabOff.x;
            hitP.z += ball.grabOff.z;
          }
          if (at === "ground") {
            // ก้อนที่ถือย้ายต้องวางในพื้นที่ปั้น · ก้อนที่กลิ้งใหม่ไปได้ทั่วลาน
            const lim = (ball.carry ? FIELD_HALF : YARD) - ball.r;
            hitP.x = Math.max(-lim, Math.min(lim, hitP.x));
            hitP.z = Math.max(-lim, Math.min(lim, hitP.z));
          }
          // แค่บอกว่ามือไปทางไหน ตัวก้อนเคลื่อนตามแบบนุ่มในลูปวาดภาพ (stepRoll)
          ball.ts = at;
          ball.tp.copy(hitP);
          ball.tn.copy(hitN);
        }
        return;
      }
      if (tool === "deco") {
        ring.visible = false;
        if (ghost) {
          ghost.visible = on === "snow";
          if (on === "snow" && pending) placeObj(ghost, makeItem(pending, hitP, hitN));
        }
        return;
      }
      placeRing(on);
      if (drag?.t !== "sculpt" || !on) return;
      drag.on = on;
      // เว้นระยะระหว่างแปรงตามขนาดแปรง ลากเร็วหรือช้าก็ได้ผิวสม่ำเสมอเท่ากัน
      const gap = tool === "paint" ? brush * 0.25 : tool === "drill" ? brush * 0.3 : brush * 0.3;
      if (hitP.distanceTo(lastAt) < gap) return;
      strokeAt(on);
      lastAt.copy(hitP);
      lastTime = performance.now();
    };

    // เคลื่อนก้อนไปหาจุดที่มือชี้ทีละส่วน (alpha 0–1) บนพื้น = กลิ้งจริง: โตตามหิมะที่เก็บ หมุนตามระยะ ทิ้งรอย
    // ขึ้นไปบนก้อนเดิม = ยกขึ้นวาง (ไม่กลิ้ง ไม่โต)
    const stepRoll = (alpha: number) => {
      // รอซ้อนอยู่บนยอดก้อนอื่น: ไม่กลิ้ง ไม่โต
      if (ball.snap) return;
      if (ball.carry) {
        // ถือก้อนอยู่: ลอยตามมือนุ่ม ๆ ไม่กลิ้งไม่โต (สลับพื้น/ก้อน = ย้ายทันที)
        if (ball.ts !== ball.surface) {
          ball.p.copy(ball.tp);
          ball.n.copy(ball.tn);
          ball.surface = ball.ts;
        } else {
          ball.p.lerp(ball.tp, alpha);
          ball.n.lerp(ball.tn, alpha).normalize();
        }
        return;
      }
      if (ball.ts === "ground" && ball.surface === "ground") {
        rollDir.set(ball.tp.x - ball.p.x, 0, ball.tp.z - ball.p.z).multiplyScalar(alpha);
        const dist = rollDir.length();
        if (dist < 1e-5) return;
        // แบ่งเป็นช่วงสั้น ๆ ให้ก้อนโตต่อเนื่องเท่ากันไม่ว่าเฟรมจะช้าหรือเร็ว
        const steps = Math.max(1, Math.ceil(dist / 0.02));
        const seg = dist / steps;
        rollAxis.set(rollDir.z, 0, -rollDir.x).normalize();
        rollDir.normalize();
        for (let i = 0; i < steps; i++) {
          ball.p.addScaledVector(rollDir, seg);
          ball.r = Math.min(ballLimit(), Math.sqrt(ball.r * ball.r + 2 * ROLL_GATHER * seg));
          rollQ.setFromAxisAngle(rollAxis, seg / Math.max(ball.vr, 0.02));
          ballMesh.quaternion.premultiply(rollQ);
          addTrail(ball.p.x, ball.p.z, ball.vr);
        }
        // ก้อนต้องอยู่ในลานทั้งลูก และไม่จมเข้าไปในก้อนที่วางไว้แล้ว
        const lim = YARD - ball.r;
        ball.p.x = Math.max(-lim, Math.min(lim, ball.p.x));
        ball.p.z = Math.max(-lim, Math.min(lim, ball.p.z));
        pushOut(ball.p, ball.r, groundBalls());
        ball.n.set(0, 1, 0);
        ball.moving = 0.18;
        ball.rolled += dist;
        return;
      }
      if (ball.ts !== ball.surface) {
        // ยกขึ้น/ลงจากก้อนเดิม: ไปที่จุดใหม่ทันที
        ball.p.copy(ball.tp);
        ball.n.copy(ball.tn);
        ball.surface = ball.ts;
        return;
      }
      ball.p.lerp(ball.tp, alpha);
      ball.n.lerp(ball.tn, alpha).normalize();
    };

    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      const d = drag;
      drag = null;
      if (!d) return;
      if (d.t === "ball") {
        // ปล่อยมือ: ก้อนไปถึงจุดสุดท้ายก่อนแล้วค่อยวางจริง
        stepRoll(1);
        ball.r = Math.max(BALL_MIN, ball.r);
        ball.on = false;
        ballMesh.visible = false;
        snapRing.visible = false;
        // แตะก้อนเดิมเฉย ๆ ไม่ได้ลาก: ไม่ทำอะไร (เดิมจะเกิดก้อนจิ๋วติดข้างก้อน)
        if ((ball.noGrow || ball.pick) && !ball.carry) {
          if (ball.pick) cbs.current.onHint("แตะค้างที่ก้อนแล้วลากเพื่อย้าย · ลากไปใกล้ยอดก้อนอื่นเพื่อซ้อน · ลากไปที่ถังขยะเพื่อลบ");
          ball.pick = null;
          ball.snap = null;
          return;
        }
        // ลากก้อนที่ถือไปปล่อยที่ถังขยะ = ลบก้อนนั้น (พร้อมรายละเอียดบนก้อน)
        if (ball.carry && ball.keep && (overBin || inBin(e.clientX, e.clientY))) {
          const after = ball.keep;
          ball.carry = false;
          ball.keep = null;
          ball.moved = [];
          ball.pick = null;
          ball.snap = null;
          overBin = false;
          push({ t: "r", after });
          replayField();
          emit();
          cbs.current.onHint(`ลบก้อนแล้ว (เหลือ ${countBalls(liveStrokes())}/${MAX_BALLS} ก้อน) · กดย้อนกลับได้ถ้าเผลอลบ`);
          return;
        }
        // กลิ้งนิดเดียวก้อนยังจิ๋ว: ไม่วาง ไม่นับเป็นก้อน (เดิมแตะพื้นทีเดียวก็ได้ก้อนจิ๋วนับเป็น 1 ใน 3)
        if (!ball.carry && !ball.snap && ball.r < 0.07) {
          ball.snap = null;
          cbs.current.onHint("ก้อนยังเล็กไป · กดค้างแล้วลากกลิ้งบนพื้นให้ไกลขึ้นอีกหน่อย ก้อนจะโตขึ้นเอง");
          return;
        }
        ballCenter();
        if (ball.carry && ball.surface === "ground") ball.c.y = ball.r * 0.8; // วางบนพื้น: ฐานจมพื้นเท่าก้อนกลิ้ง
        if (ball.snap) {
          setSnap(ball.snap); // ขนาดก้อนอาจเปลี่ยนตั้งแต่ตอนเริ่มดูด คำนวณจุดวางใหม่
          snapRing.visible = false; // setSnap เปิดวงทองขึ้นมาอีก ปล่อยแล้วต้องซ่อน
          ball.c.copy(ball.snapC);
          ball.p.set(ball.snapC.x, ball.snapC.y - ball.r, ball.snapC.z);
          ball.n.set(0, 1, 0);
        }
        ball.snap = null;
        // กลิ้งมาไกลนอกพื้นที่ปั้น หรือวางทับก้อนอื่น: พากลับมาวางในพื้นที่ปั้น ข้างก้อนที่มีอยู่
        let broughtIn = false;
        if (ball.surface === "ground" && ball.c.y < ball.r * 1.2) {
          const others = ball.carry && ball.keep ? ball.keep.filter((st) => isBall(st) && st.y < st.r * 1.25) : groundBalls();
          const lim = FIELD_HALF - ball.r;
          const before = ball.c.clone();
          for (let pass = 0; pass < 4; pass++) {
            ball.c.x = Math.max(-lim, Math.min(lim, ball.c.x));
            ball.c.z = Math.max(-lim, Math.min(lim, ball.c.z));
            pushOut(ball.c, ball.r, others);
          }
          ball.c.x = Math.max(-lim, Math.min(lim, ball.c.x));
          ball.c.z = Math.max(-lim, Math.min(lim, ball.c.z));
          broughtIn = Math.hypot(ball.c.x - before.x, ball.c.z - before.z) > 0.12;
          ball.p.set(ball.c.x, 0, ball.c.z);
        }
        const st: Stroke = { k: "add", x: ball.c.x, y: ball.c.y, z: ball.c.z, r: ball.r, s: 1 };
        if (ball.carry && ball.keep) {
          // ย้ายก้อน: รายการใหม่ = ที่เหลือ + ก้อนที่จุดใหม่ + คอรอยต่อ + รายละเอียดที่ติดมากับก้อน
          const keep = ball.keep;
          const after = [...keep, st, ...necksFor(keep, st), ...ball.moved.map((m) => ({ ...m, x: m.x + st.x, y: m.y + st.y, z: m.z + st.z }))];
          ball.carry = false;
          ball.keep = null;
          ball.moved = [];
          push({ t: "r", after });
          replayField();
        } else {
          const list = [st, ...necksFor(liveStrokes(), st)];
          for (const x of list) doStroke(x);
          push({ t: "s", list });
        }
        ball.pick = null;
        overBin = false;
        emit();
        puffs.emit(ball.p, ball.n, 10);
        trailFade = 0.001;
        {
          const n = countBalls(liveStrokes());
          cbs.current.onHint(
            (broughtIn ? "พาก้อนกลับมาวางในพื้นที่ปั้นให้แล้ว · " : "") +
              (n >= MAX_BALLS
                ? `ครบ ${MAX_BALLS} ก้อนแล้ว · ลากก้อนไหนก็ได้เพื่อย้ายหรือสลับซ้อน แล้วไปแต่งหน้าตาต่อ`
                : `วางแล้ว (${n}/${MAX_BALLS} ก้อน) · กลิ้งก้อนใหม่ แล้วลากเข้าใกล้ยอดก้อนนี้ ก้อนจะขึ้นไปซ้อนให้เอง`),
          );
        }
        return;
      }
      if (d.t === "sculpt") {
        finishStroke();
        return;
      }
      if (d.t === "item") {
        const wasOverBin = overBin;
        overBin = false;
        if (wasOverBin || inBin(e.clientX, e.clientY)) {
          items = items.filter((_, i) => i !== d.i);
          selected = -1;
          rebuildItems();
          push({ t: "i", before: d.before, after: items.map((x) => ({ ...x })) });
          cbs.current.onHint("ทิ้งลงถังแล้ว กดย้อนกลับถ้าเผลอ");
          return;
        }
        if (d.moved) push({ t: "i", before: d.before, after: items.map((x) => ({ ...x })) });
        else emit();
        return;
      }
      if (d.t === "saw") {
        overlay.style.display = "none";
        saw(d.x0, d.y0, d.x1, d.y1);
      }
    };

    // เลื่อย: เส้นที่ลากบนจอกลายเป็นระนาบตัดที่ผ่านตากล้อง แล้วตัดฝั่งที่เนื้อน้อยกว่าทิ้ง
    const saw = (x0: number, y0: number, x1: number, y1: number) => {
      if (Math.hypot(x1 - x0, y1 - y0) < 24) {
        cbs.current.onHint("ลากเส้นให้ยาวผ่านส่วนที่จะตัด");
        return;
      }
      if (!room()) return;
      setRay(x0, y0);
      const d0 = ray.ray.direction.clone();
      setRay(x1, y1);
      const d1 = ray.ray.direction.clone();
      setRay((x0 + x1) / 2, (y0 + y1) / 2);
      let n = new THREE.Vector3().crossVectors(d0, d1).normalize();
      // จุดบนระนาบ: ตรงกลางเส้นที่ลาก ในระยะเท่ากับจุดหมุนกล้อง (ราวตัวตุ๊กตา)
      const p = ray.ray.at(camera.position.distanceTo(controls.target), new THREE.Vector3());
      if (straight) {
        // ตัดตรง: ดูดทิศเข้าแกนที่ใกล้ที่สุด ได้รอยตัดเรียบแนวนอนหรือแนวตั้งพอดี
        const ax = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
        const m = ax.indexOf(Math.max(...ax));
        n = new THREE.Vector3(m === 0 ? Math.sign(n.x) : 0, m === 1 ? Math.sign(n.y) : 0, m === 2 ? Math.sign(n.z) : 0);
      }
      const [a, b, c] = cutSide(field, p.x, p.y, p.z, n.x, n.y, n.z);
      const st: Stroke = { k: "cut", x: p.x, y: p.y, z: p.z, r: 0, s: 1, a, b, c };
      doStroke(st);
      push({ t: "s", list: [st] });
    };

    const el = renderer.domElement;
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    const onLeave = () => {
      ring.visible = false;
      handOn = false;
      if (ghost) ghost.visible = false;
    };
    el.addEventListener("pointerleave", onLeave);
    const noMenu = (e: Event) => e.preventDefault();
    el.addEventListener("contextmenu", noMenu);

    // ---------- รูปย่อของตกแต่งในถาด ----------
    // วาดครั้งเดียวด้วยเรนเดอร์เดิม ลงเป้าหมายนอกจอแล้วอ่านพิกเซลกลับ (Safari อ่านจากผ้าใบ WebGL ตรง ๆ ไม่ได้)
    let thumbCache: Record<string, string> | null = null;
    // รอโมเดลจริงโหลดครบก่อนค่อยวาดรูปย่อ ไม่งั้นช่องของโมเดลจริงจะว่าง
    const makeThumbs = async () => {
      if (thumbCache) return thumbCache;
      await preloadPropModels();
      // เรนเดอร์ใหญ่สองเท่าแล้วย่อลงผ้าใบ 2 มิติ ได้ขอบเนียนโดยไม่ต้องอ่านพิกเซลจากเป้าหมายแบบ MSAA
      const S = 192, OUT = 96;
      const rt = new THREE.WebGLRenderTarget(S, S);
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      const ts = new THREE.Scene();
      ts.environment = env;
      ts.environmentIntensity = 0.6;
      // เป้าหมายเรนเดอร์ไม่ผ่าน tone mapping แสงจึงต้องอ่อนกว่าในฉาก ไม่งั้นผ้าสีเข้มจะซีด
      ts.add(new THREE.HemisphereLight(0xffffff, 0xd8e4f0, 1.0));
      const kl = new THREE.DirectionalLight(0xfff4e0, 1.25);
      kl.position.set(1, 2, 3);
      ts.add(kl);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
      const buf = new Uint8Array(S * S * 4);
      const cv = document.createElement("canvas");
      cv.width = cv.height = S;
      const ctx = cv.getContext("2d");
      const small = document.createElement("canvas");
      small.width = small.height = OUT;
      const sctx = small.getContext("2d");
      const out: Record<string, string> = {};
      const box = new THREE.Box3();
      const size = new THREE.Vector3();
      const ctr = new THREE.Vector3();
      for (const p of PROPS) {
        // ทุกชิ้นวาดไว้หันหน้าทาง +Z อยู่แล้ว กล้องรูปย่ออยู่ด้านหน้าจึงเห็นหน้าตรง
        const o = buildProp(p.k);
        ts.add(o);
        box.setFromObject(o);
        box.getSize(size);
        box.getCenter(ctr);
        const rad = Math.max(size.x, size.y, size.z) * 0.62 || 0.2;
        const dist = rad / Math.tan((cam.fov * Math.PI) / 360);
        cam.position.set(ctr.x + dist * 0.35, ctr.y + dist * 0.3, ctr.z + dist);
        cam.lookAt(ctr);
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(ts, cam);
        renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
        ts.remove(o);
        disposeProp(o);
        if (!ctx || !sctx) continue;
        const img = ctx.createImageData(S, S);
        // พิกเซลจาก WebGL เรียงจากล่างขึ้นบน กลับหัวก่อนวาด
        for (let y = 0; y < S; y++) img.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
        ctx.putImageData(img, 0, 0);
        sctx.clearRect(0, 0, OUT, OUT);
        sctx.imageSmoothingQuality = "high";
        sctx.drawImage(cv, 0, 0, OUT, OUT);
        out[p.k] = small.toDataURL("image/png");
      }
      renderer.setRenderTarget(null);
      rt.dispose();
      thumbCache = out;
      return out;
    };

    // ---------- คำสั่งจากหน้าเว็บ ----------
    const api: SculptApi = {
      setTool: (t) => {
        tool = t;
        applyControls();
        ring.visible = false;
        if (t !== "deco") {
          pending = null;
          setGhost(null);
        }
      },
      setBrush: (r) => (brush = r),
      setColor: (hex) => (color = hex),
      setStamp: (i) => (stamp = i),
      setStraight: (on) => (straight = on),
      pickItem: (k) => {
        pending = k;
        setGhost(k);
        if (k) {
          selected = -1;
          highlight();
          emit();
          cbs.current.onHint(`แตะบนตัวตุ๊กตาตรงที่จะวาง${propSpec(k)?.label ?? "ของ"}`);
        }
      },
      itemAction: (a) => {
        const it = items[selected];
        if (!it) return;
        if (a === "done") {
          // ปรับเสร็จ: เลิกเลือก ถาดของแต่งกลับมาให้เลือกชิ้นต่อไป
          selected = -1;
          highlight();
          emit();
          cbs.current.onHint("เลือกของชิ้นต่อไปจากถาด แล้วแตะบนตัวตุ๊กตา");
          return;
        }
        const before = items.map((x) => ({ ...x }));
        if (a === "delete") {
          items = items.filter((_, i) => i !== selected);
          selected = -1;
        } else if (a === "duplicate") {
          if (items.length >= ITEMS_MAX) {
            cbs.current.onHint(`วางของได้สูงสุด ${ITEMS_MAX} ชิ้น`);
            return;
          }
          // สำเนาวางเยื้องข้างนิดหนึ่งบนผิวเดิม แล้วเลือกตัวใหม่ให้ลากไปวางต่อได้เลย
          const side = new THREE.Vector3(-it.nz, 0, it.nx).normalize().multiplyScalar(0.09);
          items = [...items, { ...it, x: it.x + side.x, z: it.z + side.z }];
          selected = items.length - 1;
        } else {
          const next = { ...it };
          if (a === "rotL") next.rot += Math.PI / 8;
          if (a === "rotR") next.rot -= Math.PI / 8;
          if (a === "bigger") next.sc = Math.min(it.sc * 1.15, 4);
          if (a === "smaller") next.sc = Math.max(it.sc / 1.15, 0.35);
          items = items.map((x, i) => (i === selected ? next : x));
        }
        rebuildItems();
        push({ t: "i", before, after: items.map((x) => ({ ...x })) });
      },
      itemLive: (patch) => {
        const it = items[selected];
        if (!it) return;
        if (!editBefore) editBefore = items.map((x) => ({ ...x }));
        const next: Item = { ...it, ...patch };
        if (patch.c !== undefined && !propSpec(it.k)?.tint) delete next.c;
        items = items.map((x, i) => (i === selected ? next : x));
        // เปลี่ยนสีต้องสร้างชิ้นใหม่ (วัสดุต่างกัน) ที่เหลือแค่ย้ายตำแหน่งชิ้นเดิม
        if (patch.c !== undefined) rebuildItems();
        else {
          const obj = itemGroup.children.find((c) => c.userData.item === selected);
          if (obj) placeObj(obj, next);
          highlight();
        }
        emit();
      },
      itemCommit: () => {
        if (!editBefore) return;
        push({ t: "i", before: editBefore, after: items.map((x) => ({ ...x })) });
        editBefore = null;
      },
      undo: () => {
        if (hp === 0) return;
        hp--;
        const e = hist[hp];
        if (e.t === "s" || e.t === "r") replayField();
        else {
          items = e.before.map((x) => ({ ...x }));
          if (selected >= items.length) selected = -1;
          rebuildItems();
        }
        emit();
      },
      redo: () => {
        if (hp >= hist.length) return;
        const e = hist[hp];
        hp++;
        if (e.t === "s") for (const st of e.list) doStroke(st);
        else if (e.t === "r") replayField();
        else {
          items = e.after.map((x) => ({ ...x }));
          if (selected >= items.length) selected = -1;
          rebuildItems();
        }
        emit();
      },
      reset: (seed) => {
        base = seed ? SEED.slice() : [];
        hist = [];
        hp = 0;
        items = [];
        selected = -1;
        warnedFull = false;
        replayField();
        rebuildItems();
        emit();
      },
      work: () => {
        return { strokes: liveStrokes(), items: items.map((x) => ({ ...x })) };
      },
      load: (w) => {
        const strokes = unpackStrokes(w.strokes);
        if (!strokes) return false;
        base = strokes;
        hist = [];
        hp = 0;
        items = (w.items ?? []).filter((it) => propSpec(it.k)).slice(0, ITEMS_MAX).map((x) => ({ ...x }));
        selected = -1;
        warnedFull = false;
        replayField();
        rebuildItems();
        emit();
        return true;
      },
      snapshot: (size = 200) => {
        // ซ่อนตัวช่วยบนจอ จัดกล้องหน้าตรงเฉียงนิด ๆ ให้เห็นทั้งตัว แล้ววาดลงผ้าใบหลักหนึ่งเฟรม
        // อ่านภาพจากผ้าใบทันทีในงานเดียวกัน (Safari ล้างผ้าใบ WebGL ข้ามเฟรม) แล้ววาดมุมเดิมกลับ
        // ถุงมือ ก้อนที่กำลังถือ รอยกลิ้ง และไอหิมะก็ไม่ควรติดไปในรูปประกวด
        const helpers: THREE.Object3D[] = [ring, selRing, snapRing, glove.group, ballMesh, trail, puffs.points, ...(ghost ? [ghost] : [])];
        const was = helpers.map((h) => h.visible);
        helpers.forEach((h) => (h.visible = false));
        const box = new THREE.Box3().setFromObject(sculpt).union(new THREE.Box3().setFromObject(itemGroup));
        const ctr = box.isEmpty() ? new THREE.Vector3(0, 0.9, 0) : box.getCenter(new THREE.Vector3());
        const sz = box.isEmpty() ? new THREE.Vector3(1, 1.8, 1) : box.getSize(new THREE.Vector3());
        const cam = camera.clone();
        const half = Math.max(sz.y, sz.x, sz.z) * 0.62;
        // ภาพตัดเป็นจัตุรัสกลางจอ จอแนวตั้ง (มือถือ) ด้านกว้างแคบกว่า ต้องจัดระยะตามด้านที่แคบกว่า ไม่งั้นหัวขาด
        const tanHalf = Math.tan((cam.fov * Math.PI) / 360) * Math.min(1, cam.aspect);
        const dist = half / tanHalf + Math.max(sz.x, sz.z) * 0.5;
        cam.position.copy(ctr).add(new THREE.Vector3(0.35, 0.22, 1).normalize().multiplyScalar(dist));
        cam.lookAt(ctr);
        cam.updateMatrixWorld();
        renderer.render(scene, cam);
        const src = renderer.domElement;
        const side = Math.min(src.width, src.height);
        const out = document.createElement("canvas");
        out.width = out.height = size;
        const ctx = out.getContext("2d");
        if (ctx) {
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, size, size);
        }
        helpers.forEach((h, i) => (h.visible = was[i]));
        renderer.render(scene, camera);
        return out.toDataURL("image/jpeg", 0.84);
      },
      thumbs: makeThumbs,
    };
    // เปิดมาเป็นลานว่าง ปั้นเองตั้งแต่ก้อนแรก (ตุ๊กตาพื้นฐานเลือกได้จากปุ่มเริ่มใหม่)
    api.reset(false);
    void preloadPropModels();
    cbs.current.onReady(api);

    // เปิดให้สคริปต์ทดสอบอ่านและสั่งได้ ไม่มีผลกับผู้ใช้
    (window as unknown as { __studio?: unknown }).__studio = {
      api,
      stroke: doStroke,
      items: () => items,
      // ตรวจวัสดุของของตกแต่งหนึ่งชิ้น (ไว้หาว่าพื้นผิวโหลดหรือหลุด)
      propInfo: (k: string) => {
        const o = buildProp(k);
        const out: unknown[] = [];
        o.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh) return;
          const mat = m.material as THREE.MeshStandardMaterial;
          out.push([mat.type, !!mat.map, (mat.map?.image as { width?: number } | undefined)?.width ?? null, !!m.geometry.attributes.uv, mat.color?.getHexString()]);
        });
        disposeProp(o);
        return out;
      },
      hand: () => ({ visible: glove.group.visible, ball: ball.on, r: ball.r, cursor: renderer.domElement.style.cursor, rolled: ball.rolled, trail: trail.count }),
      // ก้อนที่วางอยู่ตอนนี้ (ไว้ตรวจว่าก้อนที่สองไม่หายหรือหดเล็กลง)
      balls: () => liveStrokes().filter(isBall).map((b) => ({ x: +b.x.toFixed(3), y: +b.y.toFixed(3), z: +b.z.toFixed(3), r: +b.r.toFixed(3) })),
      ballNow: () => ({ x: ball.p.x, z: ball.p.z, r: ball.r, surface: ball.surface }),
      // จุดในฉากอยู่ตรงไหนบนจอ ให้สคริปต์ทดสอบเล็งแตะส่วนต่าง ๆ ของตัวได้แม่น
      project: (x: number, y: number, z: number) => {
        const v = new THREE.Vector3(x, y, z).project(camera);
        const r = renderer.domElement.getBoundingClientRect();
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      },
    };

    const resize = () => {
      const w = mount.clientWidth, h = mount.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      overlay.setAttribute("viewBox", `0 0 ${w} ${h}`);
      camera.aspect = w / Math.max(1, h);
      // มือถือแนวตั้ง: เลื่อนภาพฉากขึ้นให้ตัวตุ๊กตาทั้งตัวอยู่เหนือแถบเครื่องมือด้านล่าง (ไม่ถูกปุ่มบังครึ่งล่าง)
      if (w < 820 && h > w) camera.setViewOffset(w, h, 0, Math.round(h * 0.17), w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const t0 = performance.now();
    let prevNow = performance.now();
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevNow) / 1000);
      prevNow = now;
      // ปั้นก้อน: ก้อนโตขึ้นเรื่อย ๆ ระหว่างกด จนถึงขนาดที่ยังอยู่ในลาน ตบ ๆ ให้แน่นเป็นจังหวะ
      if (ball.on) {
        // บนก้อนเดิม (ยกมาวางหรือกดตรงนั้น): กดค้างให้โตช้า ๆ แบบโปะหิมะ · บนพื้น: โตจากการกลิ้งเท่านั้น
        stepRoll(1 - Math.exp(-dt * FOLLOW));
        // ก้อนที่ถือย้ายคงขนาดเดิมเสมอ (เดิมถูกบีบเล็กลงตามระยะจากขอบจนดูเหมือนหด/หาย)
        // ไม่มีการโปะก้อนเล็กบนก้อนเดิมแล้ว ก้อนโตจากการกลิ้งบนพื้นอย่างเดียว
        if (!ball.carry && !ball.pick) ball.r = Math.min(ballLimit(), ball.r);
        ball.vr += (ball.r - ball.vr) * (1 - Math.exp(-dt * GROW_VIS));
        ball.moving = Math.max(0, ball.moving - dt);
        // จุดศูนย์กลางที่แสดง: ใช้รัศมีที่แสดง (ไม่ใช่ขนาดจริงที่อาจนำหน้าอยู่นิดหนึ่ง)
        ball.c.copy(ball.p).addScaledVector(settleN(), ball.vr * (ball.surface === "snow" ? 0.84 : 0.8));
        // ถืออยู่: ยกลอยเหนือจุดวางนิดหนึ่ง ปล่อยแล้วค่อยลงไปนั่งพอดี
        if (ball.carry) ball.c.y += 0.05 + Math.sin(now / 260) * 0.008;
        // รอซ้อน: ลอยอยู่เหนือยอดก้อนเป้าหมายพอดี (เลื่อนเข้าหานุ่ม ๆ) วงทองกะพริบเบา ๆ
        if (ball.snap) {
          snapC2.copy(ball.snapC);
          snapC2.y += 0.06;
          ballShown.lerp(snapC2, 1 - Math.exp(-dt * 16));
          ball.c.copy(ballShown);
          (snapRing.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(now / 160) * 0.25;
        } else ballShown.copy(ball.c);
        // ตอนกลิ้งก้อนยุบลงนิด ๆ ตามน้ำหนัก กดค้างบนก้อนเดิมจะสั่นเบา ๆ เหมือนตบให้แน่น
        const wob = reduced || ball.carry ? 1 : ball.surface === "ground" ? (ball.moving > 0 ? 1.025 : 1) : 1 + Math.sin(now / 55) * 0.012;
        ballMesh.position.copy(ball.c);
        ballMesh.scale.set(ball.vr * wob, ball.vr * (2 - wob), ball.vr * wob);
        handP.copy(ball.c).addScaledVector(ball.n, ball.vr * 0.2);
        handN.copy(ball.n);
        handOn = true;
        if (ball.moving > 0 && now - lastPuff > 110) {
          puffs.emit(ball.p, ball.n, 2);
          lastPuff = now;
        }
      }
      // รอยกลิ้งค่อย ๆ จางหลังปล่อยก้อน
      if (trailFade > 0 && trail.count) {
        trailFade += dt;
        trailMat.opacity = Math.max(0, 0.7 * (1 - trailFade / 1.6));
        if (trailFade > 1.6) {
          trail.count = 0;
          trailFade = 0;
        }
      }
      // มือถุงมือ: ตบตอนเติม/ปั้นก้อน ถูตอนเกลี่ย ตักตอนขุด ลอยเฉย ๆ ตอนชี้
      const pressing = ball.on || drag?.t === "sculpt";
      // กลิ้งก้อนบนพื้น = มือดันถูไปตามทาง
      const mode: HandMode = !pressing ? "idle" : tool === "smooth" || (ball.on && ball.surface === "ground") ? "rub" : tool === "sub" ? "scoop" : "pat";
      glove.group.visible = handOn && HAND_TOOLS.includes(tool);
      if (glove.group.visible) {
        const at = ball.on ? tmp.copy(ball.c).addScaledVector(ball.n, ball.vr) : handP;
        glove.update(dt, at, handN, camera.position, mode, reduced);
        if (pressing && mode === "pat" && now - lastPuff > 190) {
          puffs.emit(at, handN, 3);
          lastPuff = now;
        }
      }
      puffs.update(dt);
      // กดค้างอยู่กับที่ = ค่อย ๆ โปะหิมะเพิ่มตรงนั้น เหมือนเอามือกดหิมะเข้าไปทีละกำ
      if (drag?.t === "sculpt" && tool === "add" && now - lastTime > 70) {
        strokeAt(drag.on);
        lastTime = now;
      }
      // กดสว่านค้างอยู่กับที่ = เจาะลึกลงไปอีก ทีละราวครึ่งเซนติเมตร
      if (drag?.t === "sculpt" && tool === "drill" && drillAt && now - lastTime > 90 && drillAt.l < 1.2 && room()) {
        drillAt.l += 0.03;
        record({ k: "drill", ...drillAt, r: brush * DRILL_R, s: 1 });
        lastTime = now;
      }
      backdrop.update((now - t0) / 1000, reduced);
      snowfall.update((now - t0) / 1000, snowAt.set(controls.target.x, 0, controls.target.z), renderer.domElement.height, camera.fov);
      controls.update();
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("contextmenu", noMenu);
      setGhost(null);
      glove.dispose();
      snowfall.dispose();
      puffs.dispose();
      ballMesh.geometry.dispose();
      trail.geometry.dispose();
      trailMat.dispose();
      ballMat.dispose();
      for (const c of itemGroup.children) disposeProp(c);
      for (const c of chunks) c?.geometry.dispose();
      snowMat.dispose();
      ghostMat.dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      selRing.geometry.dispose();
      (selRing.material as THREE.Material).dispose();
      backdrop.dispose();
      kit.dispose();
      env.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      overlay.remove();
      delete (window as unknown as { __studio?: unknown }).__studio;
    };
  }, [binRef]);

  if (lost) {
    return (
      <div className="xs-lost">
        <p>เครื่องนี้เปิดฉากสามมิติไม่ได้ ลองเปิดด้วย Chrome หรือ Safari รุ่นใหม่</p>
      </div>
    );
  }
  return <div className="xs-stage" ref={mountRef} />;
}
