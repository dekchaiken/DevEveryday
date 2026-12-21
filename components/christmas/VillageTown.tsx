"use client";

// หมู่บ้านปั้นหิมะ: ถนนยาวเลื่อนข้าง ตุ๊กตาของทุกคนเรียงแถวเดียวตามลำดับที่ตั้ง
//
//   ด้านหน้า  ถนนหิมะมีรางรถไฟฝัง รถไฟคริสต์มาสวิ่งผ่านหน้าแถวตุ๊กตา
//   กลาง     แถวตุ๊กตาบนแท่นหิมะ ป้ายชื่อไม้หน้าตัว เสาไฟ ม้านั่ง
//   ด้านหลัง  บ้านไม้ไฟอุ่น ป่าสนมีหิมะเกาะ กองไฟ ภูเขาไกล หิมะตก
//
// กล้องเลื่อนซ้ายขวาอย่างเดียว ไม่หมุน (หมุนไปมาแล้วเวียนหัว) ลากนิ้วเพื่อเลื่อน ปล่อยแล้วจับเข้าตัวที่ใกล้ที่สุด
// ถนนยาวไม่จำกัด: ฉากสร้างเป็นช่วง ๆ ตามที่เลื่อนไปและทิ้งช่วงที่เลยมา รายชื่อดึงจากเซิร์ฟเวอร์ทีละช่วง
// ตุ๊กตาเก็บเป็นลำดับแปรง เล่นแปรงซ้ำในเธรดแยก ใกล้ = ละเอียดเต็มพร้อมของตกแต่ง ไกลออกไป = แบบหยาบ
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { applyStroke, createField, sculptCenter, unpackStrokes, type Stroke } from "@/lib/christmas/sculpt";
import { meshAll, type Mesh } from "@/lib/christmas/sculptMesh";
import { PROPS, type Item, type SavedWork } from "@/lib/christmas/villageWork";
import { buildProp, disposeProp } from "./villageProps";
import { placeProp } from "./sculptItems";
import { snowSurface } from "./zoneScenery";
import { createRealKit, mountainGeometry, worldUV, type HouseLook } from "./realScene";
import { createSnowfall } from "./snowfall";
import { sculptSnowMaterial, snowFluffy, snowUV } from "./sculptSnow";
import { buildXmasTrain } from "./xmasTrain";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NIGHT_SKY_FS, bulbPoints, fairyMaterial, fenceGeometry, stringLights, treeSpiral } from "./villageNight";

// รวมรูปทรงย่อยเป็นชิ้นเดียว (ถ้ารวมไม่ได้คืนชิ้นว่าง ฉากไม่พัง)
const mergeGeometriesSafe = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts) ?? new THREE.BufferGeometry();

export type TownEntry = { id: string; name: string; createdAt: number; likes: number; v: number; ig?: string };
export type TourState = { on: boolean; paused: boolean };
export type TownApi = {
  go: (i: number) => void;
  // ก่อนหน้า/ถัดไป นับต่อจากตัวที่กำลังเลื่อนไปหา (กดรัว ๆ สามครั้ง = ไปสามตัว ไม่ใช่ตัวเดียว)
  step: (dir: 1 | -1) => void;
  tour: (on: boolean) => void;
  tourPause: () => void;
  tourStep: (dir: 1 | -1) => void;
};

type Props = {
  room: string;
  total: number;
  initial: { offset: number; items: TownEntry[] };
  mine: string | null;
  start: number;
  onFocus: (i: number, e: TownEntry | null) => void;
  onReady: (api: TownApi) => void;
  onTour: (s: TourState) => void;
};

const S = 3.4; // ระยะห่างตุ๊กตาตามถนน
const RAIL_Z = 3.3; // กลางราง
const HOUSE_Z = -12;
const TILE = S * 4; // ฉากหนึ่งช่วง (บ้านหนึ่งหลัง ต้นไม้ เสาไฟ)
const SPAN = 2.24; // ขนาดลานปั้น ต้องตรงกับ SculptStudio
const PAGE = 100;
const PLINTH_H = 0.16;

type Slot = {
  i: number;
  group: THREE.Group;
  lod: 0 | 1 | 2;
  want: 0 | 1 | 2;
  pending: 0 | 1 | 2;
  state: "idle" | "loading" | "ready" | "failed";
  strokes: Stroke[] | null;
  off: { x: number; z: number }; // เลื่อนตุ๊กตาให้อยู่กลางฐาน (ปั้นเยื้องกลางลานปั้นได้)
  items: Item[];
  mesh: THREE.Mesh | null;
  props: THREE.Group | null;
  placeholder: THREE.Mesh;
  sign: THREE.Group | null;
  signFor: string;
};

// ตัวสุ่มแบบกำหนดผลได้ (ช่วงเดิมได้ฉากเดิมทุกครั้ง) ช่วงก่อนหัวถนนมีเลขติดลบ ต้องทำให้เป็นบวกก่อน
const rng = (seed: number) => {
  const M = 233280;
  let s = (((seed * 9301 + 49297) % M) + M) % M || 1;
  return () => (s = (s * 9301 + 49297) % M) / M;
};

export default function VillageTown({ room, total, initial, mine, start, onFocus, onReady, onTour }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onFocus, onReady, onTour });
  cbs.current = { onFocus, onReady, onTour };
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // หมู่บ้านยามค่ำคืน: แสงจันทร์ฟ้าเย็น หน้าต่างและไฟประดับอุ่น ๆ
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const el = renderer.domElement;
    el.style.touchAction = "none";
    el.style.display = "block";
    mount.appendChild(el);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x1c2a48, 28, 110);
    const kit = createRealKit(renderer, { small: coarse });
    scene.environmentIntensity = 0.2;
    void kit.env.then((t) => t && (scene.environment = t));

    // ---------- ฟ้า ภูเขา พื้น ----------
    const owned: { dispose: () => void }[] = [];
    const keep = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x);
    const sky = new THREE.Mesh(
      keep(new THREE.SphereGeometry(320, 32, 16)),
      keep(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          uniforms: { top: { value: new THREE.Color(0x060d22) }, mid: { value: new THREE.Color(0x1b2d55) }, warm: { value: new THREE.Color(0x6a4a5e) }, uTime: { value: 0 } },
          vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
          fragmentShader: NIGHT_SKY_FS,
        }),
      ),
    );
    sky.frustumCulled = false;
    scene.add(sky);

    // ภูเขาหิมะไกล ๆ เลื่อนตามกล้องช้ากว่าฉาก (พารัลแลกซ์) ให้รู้สึกลึก
    const mountains = new THREE.Group();
    const mGeos = [11, 23, 37].map((sd) => keep(mountainGeometry(sd)));
    const mMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    for (let k = -4; k <= 4; k++) {
      const r = rng(k + 100);
      const m = new THREE.Mesh(mGeos[(k + 9) % 3], mMat);
      m.scale.set(130 + r() * 50, 38 + r() * 26, 60);
      m.position.set(k * 105 + r() * 30, -3, -165 - r() * 35);
      mountains.add(m);
    }
    scene.add(mountains);

    // พื้นหิมะกับถนน: ผืนใหญ่ผืนเดียว เลื่อนตามกล้องเป็นจังหวะเท่าขนาดลายพื้นผิว ลายจึงต่อกันไม่เห็นรอย
    const SNAP = 12;
    const ground = new THREE.Mesh(keep(worldUV(new THREE.PlaneGeometry(220, 140).rotateX(-Math.PI / 2), 3)), kit.mats.snow);
    ground.receiveShadow = true;
    ground.position.z = -40;
    scene.add(ground);
    const road = new THREE.Mesh(keep(worldUV(new THREE.PlaneGeometry(220, 3.3).rotateX(-Math.PI / 2), 3)), kit.mats.road);
    road.position.set(0, 0.012, RAIL_Z);
    road.receiveShadow = true;
    scene.add(road);
    const rails = new THREE.Group();
    const railGeo = keep(new THREE.BoxGeometry(220, 0.05, 0.07));
    const railMat = keep(new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.25, metalness: 1 }));
    for (const dz of [-0.52, 0.52]) {
      const r = new THREE.Mesh(railGeo, railMat);
      r.position.set(0, 0.035, RAIL_Z + dz);
      r.receiveShadow = true;
      rails.add(r);
    }
    scene.add(rails);
    // กองหิมะนุ่ม ๆ ริมถนนด้านหน้า (ขอบล่างของภาพ)
    const bank = new THREE.Mesh(keep(worldUV(new THREE.CylinderGeometry(0.9, 0.9, 220, 20, 1).rotateZ(Math.PI / 2), 3)), kit.mats.snow);
    bank.scale.set(1, 0.45, 1);
    bank.position.set(0, 0, RAIL_Z + 2.6);
    bank.receiveShadow = true;
    scene.add(bank);
    const followGround = (x: number) => {
      const gx = Math.round(x / SNAP) * SNAP;
      ground.position.x = gx;
      road.position.x = gx;
      rails.position.x = gx;
      bank.position.x = gx;
      mountains.position.x = x * 0.85;
      sky.position.x = x;
    };

    // ---------- แสง ----------
    // แดดบ่ายต่ำสีอุ่นจากซ้ายหน้า เงาทอดยาวไปทางขวาหลัง กล่องเงาเลื่อนตามกล้อง เงาจึงคมทุกที่
    // แสงจันทร์ (ใช้ชื่อเดิม sun) ฟ้าเย็นจากขวาหลัง เงาทอดมาทางกล้อง ขอบตุ๊กตาเป็นประกายเงิน
    const sun = new THREE.DirectionalLight(0xb4caff, 1.25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    sun.shadow.radius = 3;
    sun.shadow.normalBias = 0.03;
    sun.shadow.bias = -0.0004;
    const sc = sun.shadow.camera;
    sc.left = -18; sc.right = 18; sc.top = 14; sc.bottom = -10; sc.near = 1; sc.far = 70;
    scene.add(sun, sun.target);
    scene.add(new THREE.HemisphereLight(0x4a6aa8, 0x1b2233, 0.5));
    // แสงจันทร์เฉียงจากหน้าซ้าย หน้าตุ๊กตาสว่างพอโดยไม่ต้องพึ่งไฟดวงเล็กหลายดวง (ไฟจุดหนึ่งดวงหนักมากบนมือถือ)
    const SUN_OFF = new THREE.Vector3(-12, 16, 13);
    // ไฟส่องตุ๊กตา: ไฟอุ่นจำนวนคงที่ (เปลี่ยนจำนวนไฟระหว่างเล่นจะต้องคอมไพล์เชดเดอร์ใหม่)
    // เลื่อนไปอยู่หน้าตุ๊กตาตัวที่ใกล้กล้องที่สุดทุกเฟรม เหมือนมีโคมส่องแต่ละตัว
    // วัดด้วยการเรนเดอร์แบบซอฟต์แวร์: ไฟ 7 ดวงทำให้ทั้งฉากวาดช้าลงราว 5 เท่า
    // เหลือไฟอุ่นดวงเดียวส่องตัวที่กำลังดู (คอม) มือถือไม่มีเลย ใช้แอ่งแสงปลอมบนพื้นแทน
    const DOLL_LIGHTS = coarse ? 0 : 1;
    const dollLights = Array.from({ length: DOLL_LIGHTS }, () => {
      const l = new THREE.PointLight(0xffc98a, 5.5, 7, 1.6);
      scene.add(l);
      return l;
    });
    // ไฟดวงเล็กกะพริบ (ใช้วัสดุเดียวทั้งฉาก)
    const fairy = keep(fairyMaterial(kit.glowTexture, coarse, renderer.getPixelRatio()));
    // แอ่งแสงอุ่นบนพื้นหิมะหน้าตุ๊กตาและใต้เสาไฟ (แผ่นเรืองแสงบาง ๆ แทนไฟจริง ถูกกว่ามาก)
    const poolGeo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const poolMat = keep(new THREE.MeshBasicMaterial({ map: kit.glowTexture, color: 0xffb066, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
    // รั้วไม้ริมทางฝั่งตรงข้ามรางและเสาโคมเตี้ยริมราง: รูปทรงยาวเท่าหนึ่งช่วงฉาก ใช้ร่วมทุกช่วง
    const FENCE_Z = 7.4;
    const fenceGeo = fenceGeometry(TILE, 1.7);
    keep(fenceGeo.wood);
    keep(fenceGeo.snow);
    const fenceWood = keep(new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.85 }));
    const BOLLARD_Z = RAIL_Z - 0.95;
    // เสาโคมเตี้ยสีทองเหลืองหม่น (เดิมดำทึบ ดูเป็นแท่งดำตรงหน้ากล้อง)
    const bollardMat = keep(new THREE.MeshStandardMaterial({ color: 0xb08a4a, metalness: 0.8, roughness: 0.35 }));
    const bollardGeo = keep(
      mergeGeometries(
        Array.from({ length: 4 }, (_, j) => [
          new THREE.CylinderGeometry(0.022, 0.03, 0.36, 8).translate(S * (j + 0.5), 0.18, 0),
          new THREE.CylinderGeometry(0.05, 0.04, 0.05, 10).translate(S * (j + 0.5), 0.375, 0),
        ]).flat(),
      )!,
    );

    // ---------- ฉากเป็นช่วง ๆ ----------
    // สีทาบ้านไม้แบบหมู่บ้านหิมะทางเหนือ: แดงฟาลู ครีม เหลืองมัสตาร์ด ฟ้าเทา เขียวสน ขาวนวล
    const TINTS = [0xa8322a, 0xf0e2c4, 0xd9a63e, 0x6f8fae, 0x4f7a5c, 0xf4efe6];
    const DOORS = [0x7c1d24, 0x1f4d34, 0x23324f, 0x5a2d16];
    type Tile = { group: THREE.Group; trees: { kind: number; m: THREE.Matrix4 }[]; fire: THREE.Sprite | null; bulbs: THREE.Points | null };
    const tiles = new Map<number, Tile>();
    let models: Awaited<typeof kit.models> | null = null;
    // ต้นใกล้ราง (ทอดเงา รายละเอียดเต็ม) กับต้นไกลในป่า (รุ่นเบา ไม่ทอดเงา) แยกกันวาด
    const NEAR_Z0 = -16, NEAR_Z1 = 14;
    const isNear = (m: THREE.Matrix4) => {
      const z = m.elements[14];
      return z > NEAR_Z0 && z < NEAR_Z1;
    };
    const farMeshes = kit.trees.map((t) => {
      const m = new THREE.InstancedMesh(t.far, kit.treeMaterials, 520);
      m.castShadow = false;
      m.receiveShadow = false;
      m.count = 0;
      m.frustumCulled = false;
      scene.add(m);
      return keep(m);
    });
    const treeMeshes = kit.trees.map((t) => {
      const m = new THREE.InstancedMesh(t.geo, kit.treeMaterials, 260);
      m.castShadow = true;
      m.receiveShadow = true;
      m.count = 0;
      m.frustumCulled = false;
      scene.add(m);
      return keep(m);
    });
    const tmpQ = new THREE.Quaternion();
    const tmpS = new THREE.Vector3();
    const tmpP = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const buildTile = (k: number): Tile => {
      const r = rng(k * 7 + 3);
      const g = new THREE.Group();
      const x0 = k * TILE;
      // บ้านหนึ่งหลังต่อช่วง ขนาดสี และระยะถอยไม่ซ้ำกัน
      const look: HouseLook = {
        tint: TINTS[Math.floor(r() * TINTS.length)],
        door: DOORS[Math.floor(r() * DOORS.length)],
        width: 5.4 + r() * 1.4,
        depth: 4.6 + r() * 0.8,
        seed: k,
      };
      const h = kit.house(look);
      h.position.set(x0 + TILE * 0.5 + (r() - 0.5) * 2.5, 0, HOUSE_Z - r() * 1.6);
      h.rotation.y = (r() - 0.5) * 0.12;
      g.add(h);
      // ต้นสน: หลังบ้านเป็นป่า แซมข้างบ้านบ้าง
      const trees: Tile["trees"] = [];
      const plant = (x: number, z: number, scale: number) => {
        const kind = Math.floor(r() * kit.trees.length);
        tmpQ.setFromAxisAngle(up, r() * Math.PI * 2);
        tmpS.setScalar(scale);
        tmpP.set(x, 0, z);
        trees.push({ kind, m: new THREE.Matrix4().compose(tmpP.clone(), tmpQ.clone(), tmpS.clone()) });
      };
      // ต้นหนึ่งแซมข้างบ้าน ต้นเล็กหน้าบ้านบ้าง แล้วป่าทึบหลังบ้าน
      plant(x0 + r() * 2.2, HOUSE_Z + 0.5 + r() * 2.5, 0.75 + r() * 0.3);
      if (r() < 0.5) plant(x0 + TILE * (0.2 + r() * 0.6), -5.5 - r() * 1.5, 0.5 + r() * 0.2);
      for (let n = 0; n < 6; n++) plant(x0 + r() * TILE, HOUSE_Z - 6 - r() * 24, 0.85 + r() * 0.55);

      // ---------- ฝั่งตรงข้ามราง: รั้วไม้มีไฟประดับ บ้านอีกแถวหันหน้าเข้าราง ต้นสนพันไฟ ป่าด้านหลัง ----------
      // อยู่หลังกล้องตอนเดินดูปกติ (ไม่บังตุ๊กตา) เห็นตอนนั่งรถไฟแล้วหันมอง
      const bulbs = { p: [] as number[], c: [] as number[], ph: [] as number[] };
      const fw = new THREE.Mesh(fenceGeo.wood, fenceWood);
      fw.position.set(x0, 0, FENCE_Z);
      fw.castShadow = true;
      fw.receiveShadow = true;
      g.add(fw);
      const fs = new THREE.Mesh(fenceGeo.snow, kit.mats.core);
      fs.position.set(x0, 0, FENCE_Z);
      g.add(fs);
      for (let x = 0; x < TILE - 1e-6; x += 1.7) stringLights(bulbs, new THREE.Vector3(x0 + x, 0.98, FENCE_Z - 0.04), new THREE.Vector3(x0 + x + 1.7, 0.98, FENCE_Z - 0.04), 0.16, 0.24, false, k * 13 + Math.round(x * 3));
      const look2: HouseLook = {
        tint: TINTS[Math.floor(r() * TINTS.length)],
        door: DOORS[Math.floor(r() * DOORS.length)],
        width: 5.2 + r() * 1.6,
        depth: 4.4 + r() * 0.8,
        seed: k + 1000,
      };
      const h2 = kit.house(look2);
      h2.position.set(x0 + TILE * 0.5 + (r() - 0.5) * 2.5, 0, 15.5 + r() * 1.5);
      h2.rotation.y = Math.PI + (r() - 0.5) * 0.12;
      g.add(h2);
      // ต้นสนพันไฟหน้าบ้านฝั่งตรงข้าม (ต้นเล็ก) และป่าด้านหลัง
      const decoX = x0 + (r() < 0.5 ? TILE * 0.12 : TILE * 0.88), decoZ = 11.2 + r() * 1.2;
      const decoS = 0.55 + r() * 0.15;
      plant(decoX, decoZ, decoS);
      const kind = trees[trees.length - 1].kind;
      treeSpiral(bulbs, decoX, decoZ, kit.trees[kind].height * decoS, kit.trees[kind].height * decoS * 0.33, k * 7);
      for (let n = 0; n < 5; n++) plant(x0 + r() * TILE, 23 + r() * 18, 0.85 + r() * 0.55);
      // โคมเตี้ยริมราง ต่อกันด้วยสายไฟอุ่น ผ่านใกล้ ๆ ตอนรถไฟวิ่ง (ไม่สูงพอจะบังป้ายชื่อตุ๊กตา)
      const bol = new THREE.Mesh(bollardGeo, bollardMat);
      bol.position.set(x0, 0, BOLLARD_Z);
      g.add(bol);
      for (let j = 0; j < 4; j++) stringLights(bulbs, new THREE.Vector3(x0 + S * (j + 0.5), 0.37, BOLLARD_Z), new THREE.Vector3(x0 + S * (j + 1.5), 0.37, BOLLARD_Z), 0.1, 0.3, true, k * 5 + j);
      // เสาไฟจริงระหว่างตุ๊กตา ม้านั่งบ้าง ลังไม้กับกองไฟหน้าบ้านบ้าง
      let fire: THREE.Sprite | null = null;
      if (models) {
        const lamp = models.lamp.clone();
        lamp.position.set(x0 + S * 0.5, 0, -1.45);
        g.add(lamp);
        const lg = new THREE.Sprite(kit.mats.glow);
        lg.position.set(x0 + S * 0.5 + 0.2, 3.55, -1.45);
        lg.scale.setScalar(1.6);
        g.add(lg);
        if (k % 2 === 0) {
          const b = models.bench.clone();
          b.position.set(x0 + S * 2.5, 0, -1.9);
          g.add(b);
        }
        if (k % 3 === 1) {
          const c = models.crate.clone();
          c.position.set(h.position.x + look.width / 2 + 0.7, 0, h.position.z + look.depth / 2 - 0.3);
          c.rotation.y = 0.4;
          g.add(c);
          const c2 = models.crate.clone();
          c2.position.copy(c.position).add(new THREE.Vector3(0.1, 0.35, 0.05));
          c2.rotation.y = -0.2;
          g.add(c2);
        }
        if (k % 3 === 2) {
          const f = models.firepit.clone();
          f.position.set(h.position.x - look.width / 2 - 1.4, 0, h.position.z + look.depth / 2 + 1.2);
          g.add(f);
          fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.glowTexture, color: 0xff8a3a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          fire.position.copy(f.position).add(new THREE.Vector3(0, 0.55, 0));
          fire.scale.setScalar(1.6);
          g.add(fire);
        }
      }
      for (let j = 0; j < 4; j++) {
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.position.set(x0 + S * j, 0.03, 0.7);
        pool.scale.set(3.6, 1, 2.8);
        pool.renderOrder = 2;
        g.add(pool);
      }
      for (const [px, pz, ps] of [[x0 + S * 0.5, -1.45, 4.6], [x0 + S * 2.5, 9.4, 4.6]] as const) {
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.position.set(px, 0.03, pz);
        pool.scale.set(ps, 1, ps);
        pool.renderOrder = 2;
        g.add(pool);
      }
      // ดวงไฟของเสาโคมเตี้ย (หัวเสา) เป็นไฟอุ่นด้วย
      for (let j = 0; j < 4; j++) {
        bulbs.p.push(x0 + S * (j + 0.5), 0.42, BOLLARD_Z);
        bulbs.c.push(1, 0.78, 0.45);
        bulbs.ph.push(((k * 0.3 + j * 0.21) % 1 + 1) % 1);
      }
      const pts = bulbPoints(bulbs, fairy);
      g.add(pts);
      if (models) {
        // เสาไฟฝั่งตรงข้ามราง
        const lamp2 = models.lamp.clone();
        lamp2.position.set(x0 + S * 2.5, 0, 9.4);
        lamp2.rotation.y = Math.PI;
        g.add(lamp2);
        const lg2 = new THREE.Sprite(kit.mats.glow);
        lg2.position.set(x0 + S * 2.5 - 0.2, 3.55, 9.4);
        lg2.scale.setScalar(1.6);
        g.add(lg2);
      }
      scene.add(g);
      return { group: g, trees, fire, bulbs: pts };
    };
    const dropTile = (t: Tile) => {
      scene.remove(t.group);
      // รูปทรงกับวัสดุทั้งหมดใช้ร่วมกันในชุดเครื่องมือ คืนเฉพาะวัสดุไฟกองที่สร้างต่อช่วง
      if (t.fire) (t.fire.material as THREE.Material).dispose();
      t.bulbs?.geometry.dispose();
    };
    let tileLo = 0, tileHi = -1;
    const syncTiles = (x: number, force = false) => {
      const lo = Math.floor((x - 60) / TILE), hi = Math.floor((x + 60) / TILE);
      if (!force && lo === tileLo && hi === tileHi) return;
      tileLo = lo;
      tileHi = hi;
      for (const [k, t] of tiles) if (k < lo || k > hi || force) (dropTile(t), tiles.delete(k));
      for (let k = lo; k <= hi; k++) if (!tiles.has(k)) tiles.set(k, buildTile(k));
      const counts = treeMeshes.map(() => 0);
      const fcounts = farMeshes.map(() => 0);
      for (const t of tiles.values())
        for (const tr of t.trees) {
          if (isNear(tr.m)) treeMeshes[tr.kind].setMatrixAt(counts[tr.kind]++, tr.m);
          else farMeshes[tr.kind].setMatrixAt(fcounts[tr.kind]++, tr.m);
        }
      treeMeshes.forEach((m, i) => {
        m.count = counts[i];
        m.instanceMatrix.needsUpdate = true;
      });
      farMeshes.forEach((m, i) => {
        m.count = fcounts[i];
        m.instanceMatrix.needsUpdate = true;
      });
    };
    void kit.models.then((m) => {
      models = m;
      syncTiles(camX, true);
    });

    // ---------- รถไฟ ----------
    let train: ReturnType<typeof buildXmasTrain> | null = null;
    void kit.models.then((m) => {
      train = buildXmasTrain({ plank: null, lantern: m.lantern, glow: kit.glowTexture });
      train.group.visible = false;
      scene.add(train.group);
      // อัปโหลดภาพพื้นผิวของรถไฟขึ้นการ์ดจอไว้ก่อน (รถซ่อนอยู่จนกว่าจะขึ้นรถ ถ้ารอถึงตอนนั้นจะกระตุก)
      train.group.traverse((o) => {
        const mm = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        for (const x of mm ? (Array.isArray(mm) ? mm : [mm]) : []) {
          for (const v of Object.values(x)) if (v && (v as THREE.Texture).isTexture) renderer.initTexture(v as THREE.Texture);
        }
      });
    });

    // ---------- ตุ๊กตา ----------
    const entries = new Map<number, TownEntry>();
    initial.items.forEach((e, k) => entries.set(initial.offset + k, e));
    const loadingPages = new Set<number>();
    const ensurePage = (i: number) => {
      const p = Math.floor(i / PAGE);
      if (i < 0 || i >= total || loadingPages.has(p) || entries.has(i)) return;
      loadingPages.add(p);
      fetch(`/api/christmas/village?room=${room}&offset=${p * PAGE}&limit=${PAGE}`)
        .then((r) => r.json())
        .then((j: { offset: number; items: TownEntry[] }) => {
          j.items.forEach((e, k) => entries.set(j.offset + k, e));
          if (entries.has(focus)) cbs.current.onFocus(focus, entries.get(focus) ?? null);
        })
        .catch(() => loadingPages.delete(p));
    };

    const snowMat = keep(snowSurface());
    const sculptMat = keep(sculptSnowMaterial());
    const plinthGeo = keep(worldUV(new THREE.CylinderGeometry(0.88, 0.95, PLINTH_H, 32), 1.6));
    const phGeo = (() => {
      const parts = [
        new THREE.SphereGeometry(0.42, 18, 12).translate(0, 0.4, 0),
        new THREE.SphereGeometry(0.31, 18, 12).translate(0, 0.98, 0),
        new THREE.SphereGeometry(0.22, 18, 12).translate(0, 1.42, 0),
      ];
      const g = keep(mergeAll(parts));
      parts.forEach((p) => p.dispose());
      return g;
    })();
    // ---------- ป้ายชื่อไม้แกะสลักมีหิมะทับ ----------
    // แผ่นไม้หนามีลายเสี้ยน ตัวอักษรสลักลงเนื้อไม้ ใบฮอลลี่ที่มุม ด้านบนมีหิมะก้อนนุ่มทับ ใต้ขอบมีแท่งน้ำแข็งย้อย
    const SW = 1.2, SH = 0.36;
    const boardGeo = keep(new THREE.BoxGeometry(SW, SH, 0.06));
    const woodSide = keep(new THREE.MeshStandardMaterial({ color: 0x6a4124, roughness: 0.85 }));
    // หิมะบนป้าย: กองเดียวต่อเนื่องเนียน ๆ หนาตรงกลาง ปลายสองข้างมน ล้นขอบหน้าหลังเล็กน้อย
    // ผิวบนเป็นลอนนุ่ม ๆ (ไม่ใช่ก้อนกลมเรียงกัน) และย้อยลงที่มุมเหมือนหิมะไหลลงจากขอบ
    const snowCapGeo = (() => {
      const U = 96, V = 18;
      const pos: number[] = [], idx: number[] = [];
      const half = SW / 2 + 0.035, depth = 0.06 / 2 + 0.04;
      for (let i = 0; i <= U; i++) {
        const u = i / U;
        const x = -half + u * half * 2;
        // ปลายมน: ความหนาและความลึกลดลงแบบโค้งที่สองข้าง
        const end = Math.sin(Math.PI * Math.min(1, Math.min(u, 1 - u) * 6) * 0.5);
        const wave = 1 + 0.18 * Math.sin(u * 17.3 + 1.2) * Math.sin(u * 5.1) + 0.1 * Math.sin(u * 31.7);
        const h = (0.1 + 0.045 * Math.sin(u * Math.PI)) * wave * end;
        // หยดหิมะย้อยลงด้านหน้าป้ายเป็นช่วง ๆ
        const drip = 0.045 * Math.pow(Math.max(0, Math.sin(u * 21.0 + 0.7)), 10) * end;
        // ย้อยลงที่มุมสองข้าง
        const sag = 0.05 * Math.max(0, 1 - Math.min(u, 1 - u) * 9);
        for (let j = 0; j <= V; j++) {
          const a = (j / V) * Math.PI; // 0 = หน้า → π/2 = ยอด → π = หลัง
          // หน้าตัดป่องกลม (ยกกำลังให้บ่าโค้งเต็ม) ขอบล่างพับลงคลุมขอบป้าย
          const sa = Math.sin(a);
          const z = Math.cos(a) * depth * (0.6 + 0.4 * end);
          const front = Math.max(0, Math.cos(a)); // ด้านหน้าเท่านั้นที่ย้อย
          const y = sa * h - (1 - sa) * 0.022 - sag * (1 - sa) - drip * Math.pow(front, 3);
          pos.push(x, SH / 2 + y, z);
        }
      }
      for (let i = 0; i < U; i++)
        for (let j = 0; j < V; j++) {
          const a = i * (V + 1) + j, b = a + V + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      snowUV(g);
      return keep(g);
    })();
    const icicleGeo = (() => {
      const parts: THREE.BufferGeometry[] = [];
      const xs = [-0.46, -0.31, -0.12, 0.05, 0.2, 0.37, 0.5];
      xs.forEach((x, i) => {
        const len = 0.05 + ((i * 37) % 7) * 0.012;
        const g = new THREE.ConeGeometry(0.014 + (i % 3) * 0.004, len, 6).toNonIndexed();
        g.rotateX(Math.PI);
        g.translate(x, -SH / 2 - len / 2, 0.015);
        g.deleteAttribute("uv");
        parts.push(g);
      });
      const merged = mergeGeometriesSafe(parts);
      parts.forEach((g) => g.dispose());
      return keep(merged);
    })();
    // หิมะบนป้ายใช้เนื้อหิมะปุยเดียวกับตัวตุ๊กตา (ไม่มีสีทาจุดยอด)
    const signSnow = keep(sculptSnowMaterial());
    signSnow.vertexColors = false;
    const iceMat = keep(new THREE.MeshPhysicalMaterial({ color: 0xe2f3ff, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85 }));
    const logGeo = keep(new THREE.CylinderGeometry(0.045, 0.05, 0.62, 10));
    const logCapGeo = keep(new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const barkMat = keep(new THREE.MeshStandardMaterial({ color: 0x4a3221, roughness: 0.95 }));
    const font = getComputedStyle(document.body).fontFamily || "sans-serif";
    const drawSign = (name: string) => {
      const W = 768, H = 230;
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext("2d")!;
      // เนื้อไม้อุ่น ไล่เข้มที่ขอบ มีเสี้ยนไม้คดเคี้ยว
      const gr = ctx.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, "#a8723f");
      gr.addColorStop(0.5, "#93602f");
      gr.addColorStop(1, "#7a4d25");
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
      let seed = name.length * 97 + 13;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 26; i++) {
        const y = (i / 26) * H + rnd() * 6;
        ctx.strokeStyle = `rgba(60,32,12,${0.08 + rnd() * 0.12})`;
        ctx.lineWidth = 1 + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(W * 0.3, y + (rnd() - 0.5) * 14, W * 0.7, y + (rnd() - 0.5) * 14, W, y + (rnd() - 0.5) * 8);
        ctx.stroke();
      }
      // ตาไม้สองจุด
      for (let k = 0; k < 2; k++) {
        const x = 120 + rnd() * (W - 240), y = 40 + rnd() * (H - 80);
        ctx.strokeStyle = "rgba(60,32,12,0.25)";
        for (let r = 4; r < 22; r += 5) {
          ctx.beginPath();
          ctx.ellipse(x, y, r * 1.8, r * 0.7, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.6);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(30,14,4,0.35)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      // ร่องแกะขอบด้านใน (เงาเข้มกับแสงเรืองตัดกัน ให้ดูลึก)
      const groove = (inset: number, color: string, off: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") ctx.roundRect(inset + off, inset + off, W - inset * 2, H - inset * 2, 22);
        else ctx.rect(inset + off, inset + off, W - inset * 2, H - inset * 2);
        ctx.stroke();
      };
      groove(18, "rgba(40,20,6,0.55)", 0);
      groove(18, "rgba(255,225,180,0.22)", 3);
      // ใบฮอลลี่กับผลเบอร์รีที่มุมซ้ายบน
      const leaf = (x: number, y: number, a: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillStyle = "#1f5a33";
        ctx.beginPath();
        ctx.ellipse(0, 0, 30, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(160,220,170,0.5)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(26, 0);
        ctx.stroke();
        ctx.restore();
      };
      leaf(56, 52, -0.5);
      leaf(84, 40, 0.4);
      for (const [x, y] of [[62, 34], [74, 30], [70, 44]] as const) {
        const b = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, 9);
        b.addColorStop(0, "#ff7b7b");
        b.addColorStop(1, "#a8101e");
        ctx.fillStyle = b;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      // ชื่อ: สลักลงเนื้อไม้ (ร่องเข้มเยื้องลง แล้วตัวอักษรสีครีมทับ)
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let size = 82;
      ctx.font = `800 ${size}px ${font}`;
      while (ctx.measureText(name).width > W - 210 && size > 34) ctx.font = `800 ${(size -= 4)}px ${font}`;
      ctx.fillStyle = "rgba(35,16,4,0.75)";
      ctx.fillText(name, W / 2 + 3, H / 2 + 8);
      ctx.fillStyle = "#fff4dc";
      ctx.fillText(name, W / 2, H / 2 + 4);
      // เกล็ดหิมะเล็ก ๆ สองข้างชื่อ
      const flake = (x: number, y: number, r: number) => {
        ctx.strokeStyle = "rgba(255,248,235,0.9)";
        ctx.lineWidth = 3;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          ctx.stroke();
        }
      };
      const tw = Math.min(ctx.measureText(name).width, W - 210);
      flake(W / 2 - tw / 2 - 40, H / 2 + 4, 14);
      flake(W / 2 + tw / 2 + 40, H / 2 + 4, 14);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    };
    const makeSign = (s: Slot, name: string) => {
      if (s.sign) {
        s.group.remove(s.sign);
        const m = s.sign.userData.face as THREE.MeshStandardMaterial;
        m.map?.dispose();
        m.dispose();
      }
      const face = new THREE.MeshStandardMaterial({ map: drawSign(name), roughness: 0.8 });
      const g = new THREE.Group();
      g.userData.face = face;
      // ด้านหน้าเป็นภาพป้าย ด้านอื่นเป็นสีไม้
      const board = new THREE.Mesh(boardGeo, [woodSide, woodSide, woodSide, woodSide, face, woodSide]);
      board.position.y = 0.5;
      board.castShadow = true;
      board.receiveShadow = true;
      const cap = new THREE.Mesh(snowCapGeo, signSnow);
      cap.position.y = 0.5;
      cap.castShadow = true;
      const ice = new THREE.Mesh(icicleGeo, iceMat);
      ice.position.y = 0.5;
      g.add(board, cap, ice);
      for (const x of [-SW / 2 + 0.12, SW / 2 - 0.12]) {
        const log = new THREE.Mesh(logGeo, barkMat);
        log.position.set(x, 0.31, -0.05);
        log.castShadow = true;
        const top = new THREE.Mesh(logCapGeo, signSnow);
        top.position.set(x, 0.62, -0.05);
        top.scale.set(1, 0.6, 1);
        g.add(log, top);
      }
      g.position.set(-0.05, 0, 1.1);
      g.rotation.y = 0.12;
      g.scale.setScalar(0.92);
      s.group.add(g);
      s.sign = g;
      s.signFor = name;
    };

    const slots = new Map<number, Slot>();
    const makeSlot = (i: number): Slot => {
      const group = new THREE.Group();
      group.position.set(i * S, 0, 0);
      group.userData.slot = i;
      const plinth = new THREE.Mesh(plinthGeo, kit.mats.snow);
      plinth.position.y = PLINTH_H / 2;
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      plinth.userData.slot = i;
      const ph = new THREE.Mesh(phGeo, snowMat);
      ph.position.y = PLINTH_H;
      ph.castShadow = true;
      ph.userData.slot = i;
      group.add(plinth, ph);
      scene.add(group);
      return { i, group, lod: 0, want: 0, pending: 0, state: "idle", strokes: null, off: { x: 0, z: 0 }, items: [], mesh: null, props: null, placeholder: ph, sign: null, signFor: "" };
    };
    const dropSlot = (s: Slot) => {
      if (s.mesh) s.mesh.geometry.dispose();
      if (s.props) disposeProp(s.props);
      if (s.sign) {
        const m = s.sign.userData.face as THREE.MeshStandardMaterial;
        m.map?.dispose();
        m.dispose();
      }
      scene.remove(s.group);
    };
    const toGeo = (m: Mesh) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(m.nrm, 3));
      g.setAttribute("color", new THREE.BufferAttribute(m.col, 3));
      g.setIndex(new THREE.BufferAttribute(m.idx, 1));
      snowUV(g);
      g.computeBoundingSphere();
      return g;
    };
    // ตุ๊กตาที่เพิ่งโหลดเสร็จ ค่อย ๆ ผุดขึ้นจากกองหิมะ (ยืดขึ้นเกินนิดแล้วหดกลับ) ไม่โผล่พรวด
    const rising: { o: THREE.Object3D; t: number }[] = [];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const setMesh = (s: Slot, m: Mesh, lod: 1 | 2) => {
      const first = s.lod === 0;
      if (s.mesh) {
        s.group.remove(s.mesh);
        s.mesh.geometry.dispose();
      }
      const mesh = new THREE.Mesh(toGeo(m), sculptMat);
      mesh.castShadow = true;
      mesh.receiveShadow = lod === 2;
      mesh.position.set(-s.off.x, PLINTH_H, -s.off.z);
      mesh.userData.slot = s.i;
      s.group.add(mesh);
      s.mesh = mesh;
      s.lod = lod;
      s.placeholder.visible = false;
      if (first && !reducedMotion) {
        mesh.scale.set(0.8, 0.02, 0.8);
        rising.push({ o: mesh, t: 0 });
      }
    };
    const setProps = (s: Slot, on: boolean) => {
      if (on && !s.props && s.items.length) {
        const g = new THREE.Group();
        g.position.set(-s.off.x, PLINTH_H, -s.off.z);
        for (const it of s.items) {
          const o = buildProp(it.k, it.c);
          placeProp(o, it);
          o.traverse((c) => {
            c.castShadow = true;
            c.userData.slot = s.i;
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
    const replay = (strokes: Stroke[], N: number) => {
      const cell = SPAN / N;
      const f = createField(N, N, N, cell, -SPAN / 2, -cell * 1.5, -SPAN / 2);
      for (const st of strokes) applyStroke(f, st);
      return meshAll(f);
    };
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL("./replay.worker.ts", import.meta.url));
    } catch {
      worker = null;
    }
    let jobId = 0;
    const jobs = new Map<number, { i: number; lod: 1 | 2 }>();
    if (worker) {
      worker.onmessage = (e: MessageEvent<{ id: number } & Mesh>) => {
        const job = jobs.get(e.data.id);
        jobs.delete(e.data.id);
        if (!job) return;
        const s = slots.get(job.i);
        if (!s) return;
        s.pending = 0;
        if (s.want === 0) return;
        const tw = performance.now();
        setMesh(s, e.data, job.lod);
        setProps(s, job.lod === 2);
        mark("result", tw);
      };
      worker.onerror = () => {
        worker?.terminate();
        worker = null;
        jobs.clear();
        slots.forEach((s) => (s.pending = 0));
      };
    }
    const requestMesh = (s: Slot, lod: 1 | 2) => {
      if (!s.strokes) return;
      const N = lod === 2 ? (coarse ? 48 : 56) : 24;
      if (worker) {
        const id = ++jobId;
        jobs.set(id, { i: s.i, lod });
        s.pending = lod;
        worker.postMessage({ id, strokes: s.strokes, N });
        return;
      }
      setMesh(s, replay(s.strokes, N), lod);
      setProps(s, lod === 2);
    };
    let inflight = 0;
    const fetchWork = async (s: Slot, e: TownEntry) => {
      s.state = "loading";
      inflight++;
      try {
        const r = await fetch(`/api/christmas/village/work?room=${room}&id=${e.id}&v=${e.v}`);
        if (!r.ok) throw new Error(String(r.status));
        const w = (await r.json()) as SavedWork;
        s.strokes = unpackStrokes(w.strokes);
        s.off = s.strokes ? sculptCenter(s.strokes) : { x: 0, z: 0 };
        s.items = Array.isArray(w.items) ? w.items : [];
        s.state = s.strokes ? "ready" : "failed";
      } catch {
        s.state = "failed";
      } finally {
        inflight--;
      }
    };

    // ป้ายทองเหนือตุ๊กตาของเจ้าของเครื่อง หาตัวเองเจอง่าย
    const mineTag = new THREE.Mesh(
      keep(new THREE.OctahedronGeometry(0.16, 0)),
      keep(new THREE.MeshStandardMaterial({ color: 0xffd36a, emissive: 0xffb02e, emissiveIntensity: 1.1, metalness: 0.4, roughness: 0.3 })),
    );
    mineTag.visible = false;
    scene.add(mineTag);

    // ---------- กล้อง ----------
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600);
    let portrait = false;
    let camDist = 9.2;
    const maxX = Math.max(0, (total - 1) * S);
    let camX = Math.max(0, Math.min(maxX, start * S));
    let target = camX;
    let vel = 0;
    let focus = Math.round(camX / S);
    // มือถือ: ก้มลงหน่อย ตุ๊กตาจะอยู่สูงพ้นปุ่มกับการ์ดด้านล่าง · คอม: เงยขึ้นเห็นหลังคาบ้านกับฟ้า
    const browsePose = (x: number, pos: THREE.Vector3, look: THREE.Vector3) => {
      pos.set(x, portrait ? 2.0 : 2.3, camDist);
      look.set(x, portrait ? 0.62 : 1.3, 0);
    };
    // ยืนกลางตู้ชมวิว ตาสูงพ้นราวทอง มองลงไปหาแถวตุ๊กตา เห็นตั้งแต่หัวจรดฐาน
    // (เดิมนั่งฝั่งไกล ผนังตู้กับราวบังครึ่งล่างของตุ๊กตา) ขอบราวยังโผล่ที่ขอบล่างของภาพให้รู้ว่าอยู่บนรถ
    // คำนวณ: กล้องสูง 2.35 ห่างตุ๊กตา 3.4 เมตร เส้นสายตาถึงฐานผ่านผนังใกล้ (z 2.62) ที่สูง 1.8 สูงกว่าราว (1.45)
    const seatPose = (x: number, pos: THREE.Vector3, look: THREE.Vector3) => {
      pos.set(x, 2.35, RAIL_Z + 0.1);
      look.set(x, portrait ? 0.69 : 0.98, 0);
    };
    let baseFov = 38;
    const rideFov = () => (portrait ? 68 : 52);
    const camPos = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    browsePose(camX, camPos, camLook);
    // บอกหน้าเว็บว่าตอนเปิดกำลังดูตัวไหน (ไม่งั้นการ์ดจะว่างจนกว่าจะเลื่อน)
    cbs.current.onFocus(focus, entries.get(focus) ?? null);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    // ---------- รถไฟชมเมือง ----------
    type Tour = { phase: "board" | "move" | "dwell" | "exit"; t: number; dur: number; from: number; to: number; stop: number; paused: boolean; fromP: THREE.Vector3; fromL: THREE.Vector3 };
    let tour: Tour | null = null;
    let trainX = 0;
    const DWELL = 3.6;
    const SPEED = 2.8;
    const emitTour = () => cbs.current.onTour({ on: !!tour && tour.phase !== "exit", paused: !!tour?.paused });
    const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
    const legTo = (t: Tour, next: number) => {
      t.stop = Math.max(0, Math.min(total - 1, next));
      t.from = trainX;
      t.to = t.stop * S;
      t.dur = Math.max(1.1, Math.abs(t.to - t.from) / SPEED);
      t.t = 0;
      t.phase = "move";
    };
    // มองรอบตัวตอนนั่งรถไฟ: ลากเพื่อหันซ้ายขวาได้รอบทิศ (360°) และก้มเงยได้ ปล่อยแล้วค้างมุมนั้นไว้
    let lookYaw = 0;
    let lookPitch = 0;
    let lookDrag: { id: number; x: number; y: number } | null = null;
    const lookDir = new THREE.Vector3();
    const lookAxis = new THREE.Vector3();
    const UP = new THREE.Vector3(0, 1, 0);
    const applyLook = () => {
      if (Math.abs(lookYaw) < 1e-4 && Math.abs(lookPitch) < 1e-4) return;
      lookDir.subVectors(camLook, camPos).applyAxisAngle(UP, lookYaw);
      lookAxis.crossVectors(lookDir, UP).normalize();
      lookDir.applyAxisAngle(lookAxis, lookPitch);
      camLook.copy(camPos).add(lookDir);
    };
    const startTour = () => {
      if (tour || total === 0 || !train) return;
      lookYaw = lookPitch = 0;
      trainX = focus * S - S * 1.5;
      train.place(trainX, RAIL_Z);
      train.group.visible = true;
      tour = { phase: "board", t: 0, dur: reduced ? 0.01 : 1.3, from: trainX, to: trainX, stop: focus, paused: false, fromP: camera.position.clone(), fromL: camLook.clone() };
      emitTour();
    };
    const endTour = () => {
      if (!tour || tour.phase === "exit") return;
      const at = tour.phase === "dwell" ? tour.stop : Math.round(trainX / S);
      camX = target = Math.max(0, Math.min(maxX, at * S));
      tour = { ...tour, phase: "exit", t: 0, dur: reduced ? 0.01 : 1.0, fromP: camera.position.clone(), fromL: camLook.clone() };
      emitTour();
    };

    // ---------- การแตะ / ลาก ----------
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let drag: { x: number; lastX: number; lastT: number; moved: number; id: number } | null = null;
    const worldPerPx = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      const visH = 2 * camDist * Math.tan((camera.fov * Math.PI) / 360);
      return (visH * (w / h)) / w;
    };
    const onDown = (e: PointerEvent) => {
      if (tour) {
        if (tour.phase === "move" || tour.phase === "dwell") {
          lookDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
          el.setPointerCapture?.(e.pointerId);
        }
        return;
      }
      drag = { x: e.clientX, lastX: e.clientX, lastT: performance.now(), moved: 0, id: e.pointerId };
      vel = 0;
      el.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (lookDrag && e.pointerId === lookDrag.id) {
        const k = 3.2 / Math.max(320, el.clientWidth); // ลากเต็มจอ ≈ หันครึ่งรอบ
        lookYaw += (e.clientX - lookDrag.x) * k;
        lookYaw = Math.atan2(Math.sin(lookYaw), Math.cos(lookYaw));
        lookPitch = Math.max(-0.55, Math.min(0.6, lookPitch + (e.clientY - lookDrag.y) * k));
        lookDrag.x = e.clientX;
        lookDrag.y = e.clientY;
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.lastX;
      const now = performance.now();
      const dt = Math.max(1, now - drag.lastT) / 1000;
      drag.moved += Math.abs(dx);
      const wdx = -dx * worldPerPx();
      camX = Math.max(-S * 0.4, Math.min(maxX + S * 0.4, camX + wdx));
      target = camX;
      vel = vel * 0.6 + (wdx / dt) * 0.4;
      drag.lastX = e.clientX;
      drag.lastT = now;
    };
    const onUp = (e: PointerEvent) => {
      if (lookDrag && e.pointerId === lookDrag.id) {
        el.releasePointerCapture?.(e.pointerId);
        lookDrag = null;
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      el.releasePointerCapture?.(e.pointerId);
      const d = drag;
      drag = null;
      if (d.moved < 6) {
        // แตะเฉย ๆ = ไปที่ตุ๊กตาตัวที่แตะ
        const r = el.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects([...slots.values()].map((s) => s.group), true)[0];
        const i = hit ? (hit.object.userData.slot as number | undefined) : undefined;
        if (i !== undefined) go(i);
        return;
      }
      // ปล่อยแล้วไหลต่อตามแรงปัด แล้วจับเข้าตัวที่ใกล้ที่สุด
      const proj = camX + Math.max(-S * 6, Math.min(S * 6, vel * 0.3));
      target = Math.max(0, Math.min(maxX, Math.round(proj / S) * S));
    };
    let wheelTimer = 0;
    const onWheel = (e: WheelEvent) => {
      if (tour) return;
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      camX = Math.max(0, Math.min(maxX, camX + d * 0.012));
      target = camX;
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => (target = Math.round(camX / S) * S), 160);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    const go = (i: number) => {
      if (total === 0) return;
      i = Math.max(0, Math.min(total - 1, i));
      if (tour) {
        tour.paused = false;
        legTo(tour, i);
        tour.dur = Math.min(tour.dur, 2.4);
        emitTour();
        return;
      }
      const tx = i * S;
      // ไกลมาก (จากตารางอันดับ) กระโดดไปใกล้ ๆ ก่อนแล้วค่อยเลื่อนเข้า ไม่ต้องเลื่อนผ่านเป็นร้อยตัว
      if (Math.abs(tx - camX) > S * 12) camX = tx - Math.sign(tx - camX) * S * 3;
      target = tx;
    };
    cbs.current.onReady({
      go,
      step: (dir) => {
        if (tour) {
          tour.paused = false;
          legTo(tour, (tour.phase === "move" ? tour.stop : tour.phase === "dwell" ? tour.stop : Math.round(trainX / S)) + dir);
          tour.dur = Math.min(tour.dur, 2.2);
          emitTour();
          return;
        }
        go(Math.round(target / S) + dir);
      },
      tour: (on) => (on ? startTour() : endTour()),
      tourPause: () => {
        if (!tour) return;
        tour.paused = !tour.paused;
        emitTour();
      },
      tourStep: (dir) => {
        if (!tour) return;
        tour.paused = false;
        legTo(tour, (tour.phase === "dwell" ? tour.stop : Math.round(trainX / S)) + dir);
        tour.dur = Math.min(tour.dur, 2.2);
        emitTour();
      },
    });

    // คอมไพล์เชเดอร์ของทุกอย่างไว้ตั้งแต่ตอนโหลด ไม่ให้ไปค้างตอนเห็นครั้งแรก (Safari ค้างได้หลายร้อยมิลลิวินาที)
    void kit.models.then(() => {
      const warm = new THREE.Group();
      warm.position.y = -80;
      for (const p of PROPS) warm.add(buildProp(p.k));
      const tri = new THREE.BufferGeometry();
      tri.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], 3));
      tri.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      tri.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
      const sw = new THREE.Mesh(tri, sculptMat);
      sw.position.y = -80;
      const trainVisible = train?.group.visible;
      if (train) train.group.visible = true;
      scene.add(warm, sw);
      const done = () => {
        scene.remove(warm, sw);
        disposeProp(warm);
        tri.dispose();
        if (train && !tour) train.group.visible = !!trainVisible;
      };
      const r = renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> };
      if (typeof r.compileAsync === "function") r.compileAsync(scene, camera).then(done, done);
      else {
        renderer.compile(scene, camera);
        done();
      }
    });

    // หิมะโปรยรอบกล้อง: เกล็ดใกล้ใหญ่นุ่ม เกล็ดไกลเล็ก คิดในการ์ดจอทั้งหมด
    const snow = createSnowfall({ count: coarse ? 2400 : 5000, box: [30, 12, 26], size: 0.045, speed: 0.75 });
    const snowAt = new THREE.Vector3();
    const lookV = new THREE.Vector3();
    scene.add(snow.points);

    const resize = () => {
      const w = mount.clientWidth, h = mount.clientHeight;
      renderer.setSize(w, h, false);
      el.style.width = "100%";
      el.style.height = "100%";
      camera.aspect = w / Math.max(1, h);
      // จอแนวตั้ง (มือถือ) เห็นทีละตัว กล้องเข้าใกล้และมุมกว้างขึ้น ตุ๊กตาจะได้ไม่เล็ก
      portrait = camera.aspect < 0.9;
      camDist = portrait ? 6.6 : 9.2;
      baseFov = portrait ? 50 : 38;
      camera.fov = tour ? rideFov() : baseFov;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // ---------- วงจรต่อเฟรม ----------
    const FULL_W = coarse ? 1 : 2;
    const WIN = coarse ? 6 : 9;
    let prev = performance.now();
    const t0 = prev;
    let lastPlan = 0;
    // เวลาสูงสุดของแต่ละช่วงในเฟรม (อ่านผ่าน window.__town.prof) ไว้หาว่าอะไรทำให้กระตุก
    const prof: Record<string, number> = {};
    const mark = (k: string, t: number) => (prof[k] = Math.max(prof[k] ?? 0, performance.now() - t));
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const time = (now - t0) / 1000;

      if (tour) {
        const t = tour;
        if (!t.paused) t.t += dt;
        const k = Math.min(1, t.t / t.dur);
        if (t.phase === "board" || t.phase === "exit") {
          // ขึ้น/ลงรถ: กล้องเลื่อนลงไปที่นั่งหรือกลับขึ้นมุมปกติ ไม่หมุน แค่เลื่อนและก้มเงย
          if (t.phase === "board") seatPose(trainX, pos, look);
          else browsePose(camX, pos, look);
          camPos.lerpVectors(t.fromP, pos, ease(k));
          camLook.lerpVectors(t.fromL, look, ease(k));
          if (k >= 1) {
            if (t.phase === "board") legTo(t, t.stop);
            else {
              tour = null;
              lookYaw = lookPitch = 0;
              lookDrag = null;
              if (train) train.group.visible = false;
            }
          }
        } else {
          if (t.phase === "move") {
            trainX = t.from + (t.to - t.from) * ease(k);
            if (k >= 1) {
              t.phase = "dwell";
              t.t = 0;
              focus = t.stop;
              cbs.current.onFocus(focus, entries.get(focus) ?? null);
            }
          } else if (t.t >= DWELL) {
            if (t.stop >= total - 1) legTo(t, 0);
            else legTo(t, t.stop + 1);
            // ถึงปลายถนนแล้ววนกลับหัวถนน ขบวนวิ่งเร็วขึ้นช่วงกลับ
            if (t.to < t.from) t.dur = Math.min(t.dur, 6);
          }
          seatPose(trainX, camPos, camLook);
          applyLook();
          // รถกระเพื่อมเบา ๆ ตอนวิ่ง (ปิดเมื่อผู้ใช้ตั้งลดการเคลื่อนไหว)
          if (t.phase === "move" && !reduced && !t.paused) camPos.y += Math.sin(now / 85) * 0.01;
          camX = target = trainX;
        }
        if (train) {
          train.place(trainX, RAIL_Z);
          train.update(time, tour?.phase === "move" && !tour.paused ? 1 : 0);
        }
      } else {
        // เลื่อนเข้าเป้าแบบสปริงหน่วง ลื่นและหยุดนุ่ม
        if (!drag) camX += (target - camX) * (1 - Math.exp(-dt * 6.5));
        browsePose(camX, camPos, camLook);
      }
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      // มุมกว้างขึ้นตอนนั่งรถ เปลี่ยนนุ่ม ๆ ตอนขึ้นและลง
      const wantFov = tour && tour.phase !== "exit" ? rideFov() : baseFov;
      if (Math.abs(camera.fov - wantFov) > 0.05) {
        camera.fov += (wantFov - camera.fov) * (1 - Math.exp(-dt * 5));
        camera.updateProjectionMatrix();
      }

      const f = Math.max(0, Math.min(total - 1, Math.round(camX / S)));
      if (f !== focus && !(tour && tour.phase !== "exit")) {
        focus = f;
        cbs.current.onFocus(focus, entries.get(focus) ?? null);
      }

      const tG = performance.now();
      followGround(camX);
      syncTiles(camX);
      mark("tiles", tG);
      sun.position.set(camX, 0, 0).add(SUN_OFF);
      sun.target.position.set(camX, 0, -2);
      for (let k = rising.length - 1; k >= 0; k--) {
        const r = rising[k];
        r.t += dt / 0.7;
        const t = Math.min(1, r.t);
        // ยืดขึ้นแบบเด้ง (เกินนิดแล้วหดกลับ) กว้างหดตามนิด ๆ เหมือนหิมะถูกอัด
        const up = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
        r.o.scale.set(0.8 + 0.2 * t, Math.max(0.02, up), 0.8 + 0.2 * t);
        if (t >= 1) {
          r.o.scale.set(1, 1, 1);
          rising.splice(k, 1);
        }
      }
      // หิมะตกรอบจุดที่กล้องมองอยู่ (หันไปฝั่งตรงข้ามรางตอนนั่งรถไฟก็ยังเห็นหิมะ)
      lookV.subVectors(camLook, camPos).setY(0);
      if (lookV.lengthSq() > 1e-6) lookV.normalize();
      snow.update(time, snowAt.set(camera.position.x + lookV.x * 6, 0, camera.position.z + lookV.z * 6), renderer.domElement.height, camera.fov);
      fairy.uniforms.uTime.value = reduced ? 0 : time;
      (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
      // ไฟส่องตุ๊กตาตัวที่ใกล้กล้อง: ด้านหน้าเฉียงบน ไม่ส่องตัวที่ไกลจนมองไม่เห็นอยู่แล้ว
      {
        const c = Math.round(camX / S);
        const half = Math.floor(DOLL_LIGHTS / 2);
        for (let j = 0; j < DOLL_LIGHTS; j++) {
          const i = c - half + j;
          const l = dollLights[j];
          // ปิดด้วยความแรง 0 ไม่ใช้ visible (จำนวนไฟที่เปิดเปลี่ยน = คอมไพล์เชดเดอร์ใหม่ กระตุก)
          l.intensity = i >= 0 && i < total ? 5.5 : 0;
          l.position.set(camX + 0.4, 2.5, 1.7);
        }
      }
      for (const t of tiles.values()) if (t.fire) t.fire.scale.setScalar(1.4 + Math.sin(time * 9 + t.group.id) * 0.12 + Math.sin(time * 23) * 0.06);

      const tTiles = performance.now();
      // วางแผนทุก 250 ms: สร้าง/ทิ้งช่อง ตัดสินระดับความละเอียด ดึงรายชื่อและงานปั้น
      if (now - lastPlan > 250 && total > 0) {
        lastPlan = now;
        const c = Math.round(camX / S);
        for (let i = c - 60; i <= c + 60; i += PAGE / 2) ensurePage(i);
        const lo = Math.max(0, c - WIN), hi = Math.min(total - 1, c + WIN);
        for (const [i, s] of slots) if (i < lo - 2 || i > hi + 2) (dropSlot(s), slots.delete(i));
        for (let i = lo; i <= hi; i++) {
          let s = slots.get(i);
          if (!s) slots.set(i, (s = makeSlot(i)));
          const e = entries.get(i);
          if (e && s.signFor !== e.name) makeSign(s, e.name);
          if (e && s.state === "idle" && inflight < 3) void fetchWork(s, e);
          const d = Math.abs(i - c);
          s.want = d <= FULL_W ? 2 : 1;
          if (s.lod === 2 && s.want === 1 && d <= FULL_W + 1) s.want = 2; // ไม่สลับไปมาตอนอยู่ตรงขอบ
          if (s.lod === 2) setProps(s, s.want === 2);
        }
        const mi = mine ? [...entries.entries()].find(([, e]) => e.id === mine)?.[0] : undefined;
        mineTag.visible = mi !== undefined && slots.has(mi);
        if (mi !== undefined) mineTag.position.set(mi * S, 2.55, 0);
      }
      mark("plan", tTiles);
      if (mineTag.visible) {
        mineTag.position.y = 2.55 + Math.sin(time * 2.4) * 0.07;
        mineTag.rotation.y = time * 1.2;
      }
      const tReq = performance.now();
      // สั่งสร้างโมเดลทีละตัว ตัวที่ใกล้กลางจอก่อน
      if (!worker || jobs.size < 2) {
        const c = camX / S;
        const order = [...slots.values()].sort((a, b) => Math.abs(a.i - c) - Math.abs(b.i - c));
        for (const s of order) {
          if (s.state !== "ready" || s.pending || s.want === s.lod || s.want === 0) continue;
          requestMesh(s, s.want as 1 | 2);
          break;
        }
      }
      mark("request", tReq);
      const tR = performance.now();
      renderer.render(scene, camera);
      mark("render", tR);
      mark("frame", now);
    });

    // ตัวเลขสำหรับสคริปต์ทดสอบ
    (window as unknown as { __town?: unknown }).__town = {
      // สวิตช์วัดแรงเครื่อง: ปิดหิมะโปรย / ปิดผิวก้อนปุย
      perf: (o: { snow?: boolean; fluffy?: boolean }) => {
        if (o.snow !== undefined) snow.points.visible = o.snow;
        if (o.fluffy !== undefined) snowFluffy.value = o.fluffy ? 1 : 0;
      },
      info: () => ({
        calls: renderer.info.render.calls,
        tris: renderer.info.render.triangles,
        slots: slots.size,
        full: [...slots.values()].filter((s) => s.lod === 2).length,
        coarse: [...slots.values()].filter((s) => s.lod === 1).length,
        tiles: tiles.size,
        focus,
        camX,
        train: !!train,
        tour: tour?.phase ?? null,
      }),
      go,
      renderer,
      scene,
      prof: () => ({ ...prof }),
      resetProf: () => Object.keys(prof).forEach((k) => delete prof[k]),
    };

    return () => {
      renderer.setAnimationLoop(null);
      worker?.terminate();
      ro.disconnect();
      window.clearTimeout(wheelTimer);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      for (const s of slots.values()) dropSlot(s);
      for (const t of tiles.values()) dropTile(t);
      train?.dispose();
      snow.dispose();
      for (const o of owned) o.dispose();
      kit.dispose();
      renderer.dispose();
      el.remove();
      delete (window as unknown as { __town?: unknown }).__town;
    };
  }, [room, total, initial, mine, start]);

  if (lost) {
    return (
      <div className="xs-lost">
        <p>เครื่องนี้เปิดฉากสามมิติไม่ได้ ลองเปิดด้วย Chrome หรือ Safari รุ่นใหม่</p>
      </div>
    );
  }
  return <div className="xs-stage" ref={mountRef} />;
}

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  let off = 0;
  for (const g of parts) {
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nrm.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    const gi = g.index!;
    for (let i = 0; i < gi.count; i++) idx.push(gi.getX(i) + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  out.setIndex(idx);
  return out;
}
