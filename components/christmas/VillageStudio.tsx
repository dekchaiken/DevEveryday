"use client";

// หน้าปั้นตุ๊กตาหิมะ: กลิ้งก้อนหิมะบนลานให้โต ซ้อนเป็นตัว แล้วลากของมาแปะ
//
// แบ่งเป็นสองโหมดในหน้าเดียว
//   roll  กลิ้งก้อน: ลากนิ้วบนลาน ก้อนวิ่งตามและโตขึ้นตามระยะที่กลิ้ง ปล่อยแล้ววางซ้อน
//   deco  ตกแต่ง: เลือกของจากแผงข้างแล้วแตะบนตัวตุ๊กตาเพื่อแปะตรงจุดนั้น
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  BALL_MAX,
  BALL_MIN,
  BALLS_MAX,
  BALLS_MIN,
  ITEMS_MAX,
  ballCenterY,
  buildHeight,
  canStack,
  nextBallMax,
  type Build,
  type BuildItem,
} from "@/lib/christmas/village";
import { buildDoll, disposeDoll, placeItem, surfacePoint } from "./buildModel";
import { buildProp, disposeProp, propSpec, snapBall, snapPhi } from "./villageProps";

export type StudioApi = {
  build: () => Build;
  setMode: (m: "roll" | "deco") => void;
  addItem: (k: string) => void; // เลือกของไว้ แตะบนตัวเพื่อวาง
  undo: () => void;
  reset: () => void;
};

type Props = {
  onChange: (b: Build) => void; // ข้อมูลล่าสุด ใช้ปรับปุ่มในหน้าเว็บ
  onHint: (text: string) => void; // คำแนะนำสั้น ๆ ตามสถานการณ์
  onReady: (api: StudioApi) => void;
};

// ก้อนที่กำลังกลิ้งอยู่ตอนนี้
type Rolling = { mesh: THREE.Mesh; r: number; last: THREE.Vector3 };

export default function VillageStudio({ onChange, onHint, onReady }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onChange, onHint, onReady });
  cbs.current = { onChange, onHint, onReady };
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: window.innerWidth >= 768, alpha: true, powerPreference: "high-performance" });
    } catch {
      setLost(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.6;
    scene.fog = new THREE.Fog(0x9fc0dd, 26, 78);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    camera.position.set(0, 2.6, 6.2);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.6;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.enablePan = false;

    // ---------- แสง ----------
    const key = new THREE.DirectionalLight(0xfff2dc, 2.1);
    key.position.set(5, 8, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const d = 9;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0006;
    scene.add(key);
    scene.add(new THREE.AmbientLight(0xbcd2ea, 0.55));
    const rim = new THREE.DirectionalLight(0x9fd8ff, 0.7);
    rim.position.set(-6, 3, -5);
    scene.add(rim);

    // ---------- ลานหิมะ ----------
    const GROUND_R = 9;
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(GROUND_R, 72),
      new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.92 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // ทุ่งหิมะกว้างรอบนอก ให้ขอบลานไม่เป็นเส้นตัดชัด
    const far = new THREE.Mesh(new THREE.CircleGeometry(70, 48), new THREE.MeshStandardMaterial({ color: 0xeef5ff, roughness: 0.95 }));
    far.rotation.x = -Math.PI / 2;
    far.position.y = -0.02;
    scene.add(far);

    // ---------- ฉากหลังหมู่บ้าน (ต้นสนล้อมรอบ) ----------
    const pineGeo = new THREE.ConeGeometry(1, 2.6, 9);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x27633f, roughness: 0.9 });
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.13, 0.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.95 });
    const trees = new THREE.Group();
    let seed = 20261218;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2;
      const r = GROUND_R + 2.5 + rnd() * 22;
      const s = 0.7 + rnd() * 1.1;
      const t = new THREE.Group();
      const body = new THREE.Mesh(pineGeo, pineMat);
      body.position.y = 1.5;
      body.castShadow = true;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.25;
      t.add(trunk, body);
      t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      t.scale.setScalar(s);
      trees.add(t);
    }
    scene.add(trees);

    // ---------- ตัวตุ๊กตาที่กำลังปั้น ----------
    const build: Build = { balls: [], items: [] };
    let doll = buildDoll(build);
    scene.add(doll);

    function rebuild() {
      scene.remove(doll);
      disposeDoll(doll);
      doll = buildDoll(build);
      scene.add(doll);
      cbs.current.onChange({ balls: [...build.balls], items: build.items.map((i) => ({ ...i })) });
    }

    // ---------- ก้อนที่กำลังกลิ้ง ----------
    const snowGeo = new THREE.SphereGeometry(1, 26, 18);
    const snowMat = new THREE.MeshPhysicalMaterial({ color: 0xfdfdff, roughness: 0.68, sheen: 0.5, sheenColor: new THREE.Color(0xdcecff) });
    let rolling: Rolling | null = null;
    // รอยกลิ้งบนหิมะ ให้รู้สึกว่าก้อนกินหิมะจริง ๆ
    const trail = new THREE.Group();
    scene.add(trail);
    const trailGeo = new THREE.CircleGeometry(1, 16);
    const trailMat = new THREE.MeshBasicMaterial({ color: 0xdfe8f5, transparent: true, opacity: 0.55 });
    function dropTrail(x: number, z: number, r: number) {
      if (trail.children.length > 90) {
        const old = trail.children[0];
        trail.remove(old);
      }
      const m = new THREE.Mesh(trailGeo, trailMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.012, z);
      m.scale.setScalar(r * 0.95);
      trail.add(m);
    }

    let mode: "roll" | "deco" = "roll";
    let pendingItem: string | null = null;

    // ---------- ตัวอย่างของที่กำลังจะวาง ----------
    let ghost: THREE.Group | null = null;
    function clearGhost() {
      if (!ghost) return;
      scene.remove(ghost);
      disposeProp(ghost);
      ghost = null;
    }

    // ---------- ยิงรังสีหาจุดบนพื้นหรือบนตัว ----------
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    function at(e: PointerEvent) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray;
    }
    function groundPoint(e: PointerEvent): THREE.Vector3 | null {
      const hit = at(e).intersectObject(ground, false)[0];
      if (!hit) return null;
      const p = hit.point.clone();
      const d = Math.hypot(p.x, p.z);
      if (d > GROUND_R - 0.4) p.multiplyScalar((GROUND_R - 0.4) / d);
      return p;
    }
    // แตะบนตัวตุ๊กตา: คืนก้อนที่โดนและมุมบนผิวก้อนนั้น
    function dollPoint(e: PointerEvent): { b: number; th: number; ph: number } | null {
      const meshes = doll.children.filter((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh[];
      const hit = at(e).intersectObjects(meshes, false)[0];
      if (!hit) return null;
      const b = meshes.indexOf(hit.object as THREE.Mesh);
      if (b < 0 || b >= build.balls.length) return null;
      const c = new THREE.Vector3(0, ballCenterY(build.balls, b), 0);
      const n = hit.point.clone().sub(c).normalize();
      return { b, th: Math.atan2(n.x, n.z), ph: Math.acos(Math.min(1, Math.max(-1, n.y))) };
    }

    function hint() {
      if (mode === "deco") {
        cbs.current.onHint(pendingItem ? "แตะบนตัวตุ๊กตาตรงที่อยากวาง" : "เลือกของจากแผงด้านข้างก่อน");
        return;
      }
      if (!build.balls.length) cbs.current.onHint("ลากนิ้วบนลานหิมะเพื่อกลิ้งก้อนให้โต");
      else if (canStack(build.balls)) cbs.current.onHint(`กลิ้งก้อนต่อไปแล้วปล่อย จะซ้อนขึ้นเป็นชั้นที่ ${build.balls.length + 1}`);
      else cbs.current.onHint("ตัวครบแล้ว ไปหน้าตกแต่งได้เลย");
    }

    // ---------- เริ่มกลิ้ง ----------
    function startRoll(p: THREE.Vector3) {
      const m = new THREE.Mesh(snowGeo, snowMat);
      const r = BALL_MIN;
      m.scale.setScalar(r);
      m.position.set(p.x, r, p.z);
      m.castShadow = true;
      scene.add(m);
      rolling = { mesh: m, r, last: p.clone() };
      controls.enabled = false;
    }
    function moveRoll(p: THREE.Vector3) {
      if (!rolling) return;
      const dist = p.distanceTo(rolling.last);
      if (dist < 0.001) return;
      // ยิ่งก้อนใหญ่ยิ่งโตช้าลง (ผิวสัมผัสเท่าเดิมแต่ปริมาตรโตเป็นกำลังสาม)
      const cap = Math.min(BALL_MAX, nextBallMax(build.balls));
      const grow = (dist * 0.055) / Math.max(0.2, rolling.r);
      rolling.r = Math.min(cap, rolling.r + grow);
      rolling.mesh.scale.setScalar(rolling.r);
      rolling.mesh.position.set(p.x, rolling.r, p.z);
      // หมุนก้อนตามทิศที่กลิ้ง
      const dir = p.clone().sub(rolling.last);
      const axis = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      if (axis.lengthSq() > 0) rolling.mesh.rotateOnWorldAxis(axis, dist / rolling.r);
      dropTrail(p.x, p.z, rolling.r);
      rolling.last.copy(p);
      cbs.current.onHint(`ก้อนโต ${Math.round((rolling.r / cap) * 100)}%${rolling.r >= cap - 0.002 ? " · ใหญ่สุดแล้ว ปล่อยได้เลย" : ""}`);
    }
    function endRoll() {
      if (!rolling) return;
      const r = rolling.r;
      scene.remove(rolling.mesh);
      rolling = null;
      controls.enabled = true;
      if (r < BALL_MIN + 0.015) {
        cbs.current.onHint("ก้อนเล็กไป ลากให้ไกลกว่านี้อีกนิด");
        return;
      }
      build.balls.push(Math.round(r * 1000) / 1000);
      rebuild();
      if (!canStack(build.balls)) {
        mode = "deco";
        cbs.current.onHint("ตัวครบแล้ว เลือกของจากแผงด้านข้างมาแต่งได้เลย");
      } else hint();
    }

    // ---------- รับการแตะ ----------
    let down = false;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (mode === "deco") {
        if (!pendingItem) return;
        const d = dollPoint(e);
        if (!d) return;
        if (build.items.length >= ITEMS_MAX) {
          cbs.current.onHint(`วางได้มากสุด ${ITEMS_MAX} ชิ้น ลบของเก่าออกก่อน`);
          return;
        }
        build.items.push({ k: pendingItem, b: snapBall(pendingItem, d.b, build.balls.length), th: d.th, ph: snapPhi(pendingItem, d.ph), rot: 0, sc: 1 });
        pendingItem = null;
        clearGhost();
        rebuild();
        hint();
        return;
      }
      if (!canStack(build.balls)) return;
      const p = groundPoint(e);
      if (!p) return;
      down = true;
      renderer.domElement.setPointerCapture?.(e.pointerId);
      startRoll(p);
    };
    const onMove = (e: PointerEvent) => {
      if (mode === "deco" && pendingItem) {
        const d = dollPoint(e);
        if (!ghost) {
          ghost = buildProp(pendingItem);
          ghost.traverse((c) => {
            const m = (c as THREE.Mesh).material as THREE.Material | undefined;
            if (m) (c as THREE.Mesh).material = m.clone();
          });
          ghost.traverse((c) => {
            const m = (c as THREE.Mesh).material as THREE.Material | undefined;
            if (m) {
              m.transparent = true;
              m.opacity = 0.55;
              m.depthWrite = false;
            }
          });
          scene.add(ghost);
        }
        if (d) {
          ghost.visible = true;
          placeItem(ghost, build.balls, { k: pendingItem, b: d.b, th: d.th, ph: d.ph, rot: 0, sc: 1 });
        } else ghost.visible = false;
        return;
      }
      if (!down) return;
      const p = groundPoint(e);
      if (p) moveRoll(p);
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      endRoll();
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    // ---------- คำสั่งจากหน้าเว็บ ----------
    cbs.current.onReady({
      build: () => ({ balls: [...build.balls], items: build.items.map((i) => ({ ...i })) }),
      setMode: (m) => {
        mode = m;
        pendingItem = null;
        clearGhost();
        hint();
      },
      addItem: (k) => {
        if (!propSpec(k)) return;
        if (!build.balls.length) {
          cbs.current.onHint("ปั้นตัวก่อนนะ ลากนิ้วบนลานหิมะ");
          return;
        }
        mode = "deco";
        pendingItem = k;
        clearGhost();
        hint();
      },
      undo: () => {
        if (build.items.length) build.items.pop();
        else if (build.balls.length) build.balls.pop();
        else return;
        rebuild();
        hint();
      },
      reset: () => {
        build.balls.length = 0;
        build.items.length = 0;
        trail.clear();
        mode = "roll";
        pendingItem = null;
        clearGhost();
        rebuild();
        hint();
      },
    });
    hint();
    rebuild();

    // ---------- วนวาดภาพ ----------
    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      controls.update();
      // กล้องตามความสูงของตัวที่ปั้นอยู่ ให้เห็นทั้งตัวเสมอ
      const want = Math.max(1, buildHeight(build.balls) * 0.55);
      controls.target.y += (want - controls.target.y) * Math.min(1, dt * 2.5);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      clearGhost();
      disposeDoll(doll);
      snowGeo.dispose();
      snowMat.dispose();
      pineGeo.dispose();
      pineMat.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      far.geometry.dispose();
      (far.material as THREE.Material).dispose();
      env.dispose();
      pm.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  const noop = useCallback(() => {}, []);
  void noop;
  if (lost) return <div className="xv-fallback">เครื่องนี้เปิดภาพสามมิติไม่ได้ ลองเปิดด้วยเบราว์เซอร์อื่นดูนะ</div>;
  return <div ref={mountRef} className="xv-canvas" />;
}

// ค่าที่หน้าเว็บใช้แสดงสถานะ
export { BALLS_MIN, BALLS_MAX, BALL_MIN, BALL_MAX, ITEMS_MAX };
export type { Build, BuildItem };
