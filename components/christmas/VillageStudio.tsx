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
import { buildCottage, candyCane, giftBox, miniPine, snowSurface } from "./zoneScenery";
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
    // ฟ้าไล่สีแบบเช้าหิมะตก ขอบฟ้าอุ่นนิดหนึ่ง ด้านบนเย็น ไม่ให้เป็นสีเดียวแบน ๆ
    scene.fog = new THREE.Fog(0xdfe8f2, 24, 86);
    const skyGeo = new THREE.SphereGeometry(120, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0x9ab8d4) }, mid: { value: new THREE.Color(0xdfe8f2) }, bot: { value: new THREE.Color(0xf6ead9) } },
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `
        varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
        void main(){
          float h = normalize(vP).y;
          vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.7)) : mix(mid, bot, pow(-h, 0.6));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    scene.add(sky);

    // มุมกว้างและต่ำกว่าเดิมนิดหนึ่ง ได้ความรู้สึกเหมือนนั่งยอง ๆ ปั้นอยู่ข้างตัว
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 300);
    camera.position.set(2.6, 2.7, 8.4);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.enablePan = false;

    // ---------- แสง ----------
    // แสงแดดอ่อนเฉียงต่ำ ให้เงาทอดยาวแบบบ่ายหน้าหนาว ไม่แรงจนหิมะไหม้
    const key = new THREE.DirectionalLight(0xfff0d6, 1.55);
    key.position.set(6, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const d = 10;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3; // ขอบเงานุ่ม
    scene.add(key);
    // ฟ้าสีเย็นจากบน หิมะสะท้อนขึ้นจากล่าง เป็นตัวทำให้ด้านมืดของก้อนไม่ดำทึบ
    scene.add(new THREE.HemisphereLight(0xc9ddf2, 0xfff6ea, 1.05));
    // ไฟขอบจากด้านหลัง ช่วยตัดตัวตุ๊กตาออกจากฉากหลัง
    const rim = new THREE.DirectionalLight(0xbfe0ff, 0.5);
    rim.position.set(-6, 4, -6);
    scene.add(rim);

    // ---------- ลานหิมะ ----------
    const GROUND_R = 9;
    // ลานปั้นเป็นหิมะเรียบ มีคลื่นเบา ๆ ไม่ให้แบนเหมือนกระดาษ
    const groundGeo = new THREE.CircleGeometry(GROUND_R, 96, 1);
    {
      const pos = groundGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const d = Math.hypot(x, y);
        // กลางลานเรียบไว้ให้กลิ้งก้อน ขอบนอกค่อยเป็นลูกคลื่น
        const w = Math.max(0, (d - 3.4) / (GROUND_R - 3.4));
        pos.setZ(i, (Math.sin(x * 0.9) * Math.cos(y * 1.1) * 0.1 + Math.sin(d * 1.7) * 0.05) * w * w);
      }
      groundGeo.computeVertexNormals();
    }
    const groundMat = snowSurface();
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // ทุ่งหิมะกว้างรอบนอก ให้ขอบลานไม่เป็นเส้นตัดชัด
    const far = new THREE.Mesh(new THREE.CircleGeometry(90, 56), new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.95 }));
    far.rotation.x = -Math.PI / 2;
    far.position.y = -0.03;
    scene.add(far);
    // เนินหิมะไกล ๆ ให้ขอบฟ้าไม่ว่างเปล่า
    const hills = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const r = 42 + (i % 3) * 7;
      const w = 16 + (i % 4) * 5;
      const h = new THREE.Mesh(
        new THREE.SphereGeometry(w, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xe9f1fb, roughness: 0.96 }),
      );
      h.scale.y = 0.26;
      h.position.set(Math.cos(a) * r, -1.2, Math.sin(a) * r);
      hills.add(h);
    }
    scene.add(hills);

    // ---------- ฉากหลังหมู่บ้าน (ต้นสนล้อมรอบ) ----------
    // ต้นสนมีหิมะเกาะยอด ใช้ตัวเดียวกับที่ใช้ในลานหลัก จึงเข้ากันทั้งเว็บ
    let seed = 20261218;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const trees = new THREE.Group();
    for (let i = 0; i < 54; i++) {
      const a = rnd() * Math.PI * 2;
      const r = GROUND_R + 0.4 + rnd() * 26;
      const h = 1.5 + rnd() * 2.6;
      const t = miniPine(h, 0.85 + rnd() * 0.5);
      t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      t.rotation.y = rnd() * Math.PI * 2;
      trees.add(t);
    }
    scene.add(trees);

    // บ้านไม้สองหลังไกล ๆ ให้รู้สึกว่าลานนี้อยู่ในหมู่บ้าน ไม่ใช่กลางทุ่งเปล่า
    const village = new THREE.Group();
    const cottages = [buildCottage({ body: "cream", lights: "warm" }), buildCottage({ body: "mint", lights: "warm" })];
    cottages.forEach((c, i) => {
      const a = -1.15 + i * 1.75;
      const r = 13 + i * 2;
      c.group.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      c.group.rotation.y = -a + Math.PI / 2;
      c.group.scale.setScalar(1.25);
      village.add(c.group);
    });
    scene.add(village);

    // ของเล็ก ๆ วางรอบลาน ให้สายตามีอะไรให้ดูระหว่างปั้น
    const dressing = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const r = GROUND_R - 1.6 - rnd() * 1.8;
      const g = rnd() < 0.55 ? giftBox(0.3 + rnd() * 0.2, [0xc8323f, 0x2f7a4a, 0x3f74b8][i % 3], 0xf5e6b8) : candyCane();
      g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      g.rotation.y = rnd() * Math.PI * 2;
      dressing.add(g);
    }
    scene.add(dressing);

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
      skyGeo.dispose();
      skyMat.dispose();
      hills.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      for (const c of cottages) c.group.traverse((o) => void o);
      groundGeo.dispose();
      groundMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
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
