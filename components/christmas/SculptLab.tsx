"use client";

// หน้าทดลองปั้นหิมะอิสระ (เฟส A)
//
// จุดประสงค์คือวัดว่าการแกะสลักแบบสนามความหนาแน่นลื่นพอบนมือถือจริงไหม
// ยังไม่มีของตกแต่ง ไม่มีบันทึก ไม่มีฉากเต็ม มีแค่ก้อนหิมะ แปรงสามแบบ และตัววัดความเร็ว
// ตัวเลขทั้งหมดเปิดไว้ที่ window.__sculpt ให้สคริปต์ทดสอบอ่านได้
import { useEffect, useRef, useState } from "react";
import "./sculpt-lab.css";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { applyStroke, createField, type Field, type Stroke, type StrokeKind } from "@/lib/christmas/sculpt";
import { dirtyChunks, meshChunk, chunkCount, type Mesh } from "@/lib/christmas/sculptMesh";
import { snowSurface } from "./zoneScenery";

type Tool = StrokeKind | "orbit";
const TOOLS: { k: Tool; label: string; hint: string }[] = [
  { k: "add", label: "เติม", hint: "กดค้างหรือลากบนก้อน เพื่อโปะหิมะเพิ่ม · กดบนพื้นเพื่อเริ่มก้อนใหม่" },
  { k: "sub", label: "ขุด", hint: "ลากบนก้อนเพื่อขุดออก ลากซ้ำที่เดิมจะลึกขึ้น" },
  { k: "smooth", label: "เกลี่ย", hint: "ลากบนผิวที่ขรุขระ ให้เรียบเนียน" },
  { k: "orbit", label: "หมุนกล้อง", hint: "ลากเพื่อหมุนรอบตัว · สองนิ้วเพื่อซูม" },
];

export type LabStats = {
  grid: number;
  strokes: number;
  lastMs: number; // ลงแปรงหนึ่งครั้ง รวมแปลงผิวใหม่
  worstMs: number;
  strokeMs: number[]; // ทุกครั้งที่ลงแปรง ไว้หาค่ากลางและเปอร์เซ็นไทล์
  frameMs: number[]; // ระยะห่างแต่ละเฟรมช่วงที่กำลังปั้น
  tris: number;
};

declare global {
  interface Window {
    __sculpt?: { stats: LabStats; stroke: (s: Stroke) => number; setTool: (t: Tool) => void; reset: (seed: boolean) => void };
  }
}

export default function SculptLab() {
  const mountRef = useRef<HTMLDivElement>(null);
  const toolRef = useRef<Tool>("add");
  const sizeRef = useRef(0.12);
  const [tool, setTool] = useState<Tool>("add");
  const [size, setSize] = useState(0.12);
  const [hud, setHud] = useState("");
  const [canUndo, setCanUndo] = useState(false);
  const apiRef = useRef<{ undo: () => void; reset: (seed: boolean) => void } | null>(null);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);
  useEffect(() => {
    sizeRef.current = size;
  }, [size]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // มือถือใช้ตารางหยาบลงนิดหนึ่ง ผิวยังเนียนแต่คำนวณน้อยลงเกือบครึ่ง
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const N = coarse ? 48 : 56;
    const SPAN = 2.24;
    const CELL = SPAN / N;
    // แถวล่างสุดของตารางเป็นอากาศเสมอ เลยวางต่ำกว่าพื้นนิดหนึ่ง ฐานตุ๊กตาจะถูกตัดเรียบพอดีพื้น
    const OY = -CELL * 1.5;
    const newField = () => createField(N, N, N, CELL, -SPAN / 2, OY, -SPAN / 2);
    let field: Field = newField();

    const renderer = new THREE.WebGLRenderer({ antialias: !coarse, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.75 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xdfe8f2);
    renderer.domElement.style.touchAction = "none";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // แสงสะท้อนรอบทิศชุดเดียวกับหน้าปั้น ไม่มีตัวนี้วัสดุหิมะจะดูเทาหม่นเหมือนปูน
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = env;
    // งานปั้นต้องเห็นเงาบนรูปทรงชัดกว่าฉากทั่วไป จึงลดแสงรอบทิศลงให้แดดเป็นตัวปั้นรูป
    scene.environmentIntensity = 0.32;
    scene.fog = new THREE.Fog(0xdfe8f2, 9, 30);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 80);
    camera.position.set(2.2, 1.9, 3.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = true;
    controls.minDistance = 1.4;
    controls.maxDistance = 7;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.enabled = false;

    // แสงชุดเดียวกับหน้าปั้น: แดดเฉียงอุ่น ไฟฟ้า-พื้นเก็บด้านมืด และไฟขอบอมฟ้า
    const sun = new THREE.DirectionalLight(0xfff0d6, 1.9);
    sun.position.set(3.5, 6, 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    sun.shadow.radius = 3;
    sun.shadow.normalBias = 0.02;
    const sc = sun.shadow.camera;
    sc.left = -2; sc.right = 2; sc.top = 3; sc.bottom = -1; sc.near = 1; sc.far = 14;
    // ฟ้าอมฟ้า ด้านมืดของหิมะจึงออกฟ้าเย็น ไม่ใช่เทา
    scene.add(sun, new THREE.HemisphereLight(0xb8d2ee, 0xf3e9da, 0.55));
    const rim = new THREE.DirectionalLight(0xbfe0ff, 0.5);
    rim.position.set(-3, 2.5, -4);
    scene.add(rim);

    const groundGeo = new THREE.CircleGeometry(14, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = snowSurface();
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    scene.add(ground);

    // วัสดุตัวหิมะใช้ชุดเดียวกับพื้น ทุกก้อนย่อยใช้วัสดุตัวเดียว ไม่ต้องคอมไพล์ shader ซ้ำ
    const snowMat = snowSurface();
    const sculpt = new THREE.Group();
    scene.add(sculpt);
    const [kx, ky, kz] = chunkCount(field);
    const chunks: (THREE.Mesh | null)[] = new Array(kx * ky * kz).fill(null);
    let tris = 0;

    const setChunk = (id: number, m: Mesh) => {
      const old = chunks[id];
      if (old) {
        tris -= old.geometry.index ? old.geometry.index.count / 3 : 0;
        old.geometry.dispose();
        sculpt.remove(old);
        chunks[id] = null;
      }
      if (m.idx.length === 0) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(m.nrm, 3));
      g.setIndex(new THREE.BufferAttribute(m.idx, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, snowMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.chunk = id;
      sculpt.add(mesh);
      chunks[id] = mesh;
      tris += m.idx.length / 3;
    };
    const remeshAll = () => {
      for (let i = 0; i < chunks.length; i++) setChunk(i, meshChunk(field, i));
    };

    const stats: LabStats = { grid: N, strokes: 0, lastMs: 0, worstMs: 0, strokeMs: [], frameMs: [], tris: 0 };

    // ลงแปรงหนึ่งครั้งแล้วแปลงเฉพาะก้อนย่อยที่โดน คืนเวลาที่ใช้
    const doStroke = (st: Stroke): number => {
      const t0 = performance.now();
      const box = applyStroke(field, st);
      for (const id of dirtyChunks(field, box)) setChunk(id, meshChunk(field, id));
      const ms = performance.now() - t0;
      stats.strokes++;
      stats.lastMs = ms;
      stats.worstMs = Math.max(stats.worstMs, ms);
      stats.strokeMs.push(ms);
      stats.tris = tris;
      return ms;
    };

    // ประวัติเก็บเป็นกลุ่มแปรงต่อการกดหนึ่งครั้ง ย้อนกลับ = ล้างแล้วเล่นทุกกลุ่มที่เหลือซ้ำ
    // วิธีนี้ใช้หน่วยความจำน้อยและได้ผลตรงกับตอนเก็บลงฐานข้อมูลจริง
    let history: Stroke[][] = [];
    let base = 0; // จำนวนกลุ่มที่เป็นตุ๊กตาตั้งต้น ย้อนกลับไม่ลบส่วนนี้
    let current: Stroke[] | null = null;
    const replay = () => {
      field = newField();
      for (const g of history) for (const st of g) applyStroke(field, st);
      remeshAll();
      stats.tris = tris;
    };
    const SEED: Stroke[] = [
      { k: "add", x: 0, y: 0.42, z: 0, r: 0.46, s: 1 },
      { k: "add", x: 0, y: 1.08, z: 0, r: 0.34, s: 1 },
      { k: "add", x: 0, y: 1.56, z: 0, r: 0.24, s: 1 },
      { k: "smooth", x: 0, y: 0.82, z: 0, r: 0.3, s: 0.7 },
      { k: "smooth", x: 0, y: 1.36, z: 0, r: 0.22, s: 0.7 },
    ];
    const reset = (seed: boolean) => {
      history = seed ? [SEED.slice()] : [];
      base = history.length;
      replay();
      setCanUndo(false);
    };
    reset(true);

    // วงแหวนบอกตำแหน่งและขนาดแปรง เห็นก่อนลงมือ
    const ringGeo = new THREE.RingGeometry(0.9, 1, 48);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xc0354c, transparent: true, opacity: 0.55, depthTest: false });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.renderOrder = 10;
    ring.visible = false;
    scene.add(ring);

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitP = new THREE.Vector3();
    const hitN = new THREE.Vector3();
    const tmp = new THREE.Vector3();

    // หาจุดที่นิ้วชี้: บนก้อนหิมะก่อน ถ้าไม่โดนค่อยดูพื้น
    const pick = (e: PointerEvent): "snow" | "ground" | null => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(sculpt.children, false)[0];
      if (hit && hit.face) {
        hitP.copy(hit.point);
        hitN.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        return "snow";
      }
      if (ray.ray.intersectPlane(groundPlane, hitP) && Math.abs(hitP.x) < 0.95 && Math.abs(hitP.z) < 0.95) {
        hitN.set(0, 1, 0);
        return "ground";
      }
      return null;
    };

    const strokeAt = (on: "snow" | "ground") => {
      const k = toolRef.current;
      if (k === "orbit") return;
      const r = sizeRef.current;
      let st: Stroke;
      if (on === "ground") {
        // บนพื้นใช้ได้แค่เติม = เริ่มก้อนใหม่ ตั้งศูนย์กลางให้ก้อนแตะพื้นพอดี
        if (k !== "add") return;
        st = { k, x: hitP.x, y: r * 0.9, z: hitP.z, r: r * 1.3, s: 1 };
      } else if (k === "add") {
        // ศูนย์กลางจมลงในผิวครึ่งแปรง ก้อนเลยนูนขึ้นทีละนิด ไม่ใช่โผล่เป็นลูกบอลติด
        tmp.copy(hitP).addScaledVector(hitN, -r * 0.45);
        st = { k, x: tmp.x, y: tmp.y, z: tmp.z, r, s: 0.55 };
      } else if (k === "sub") {
        tmp.copy(hitP).addScaledVector(hitN, r * 0.35);
        st = { k, x: tmp.x, y: tmp.y, z: tmp.z, r, s: 0.6 };
      } else {
        st = { k, x: hitP.x, y: hitP.y, z: hitP.z, r: r * 1.4, s: 0.8 };
      }
      doStroke(st);
      current?.push(st);
    };

    let down = false;
    let lastAt = new THREE.Vector3(1e9, 0, 0);
    let lastTime = 0;
    let holdOn: "snow" | "ground" | null = null;

    const placeRing = (on: "snow" | "ground" | null) => {
      if (!on || toolRef.current === "orbit") {
        ring.visible = false;
        return;
      }
      ring.visible = true;
      const r = sizeRef.current * (toolRef.current === "smooth" ? 1.4 : 1);
      ring.position.copy(hitP).addScaledVector(hitN, 0.01);
      ring.quaternion.setFromUnitVectors(tmp.set(0, 0, 1), hitN);
      ring.scale.setScalar(r);
    };

    const onDown = (e: PointerEvent) => {
      if (toolRef.current === "orbit" || e.button === 2) return;
      // นิ้วที่สองลงมา = กำลังจะซูม ปล่อยให้กล้องจัดการ ยกเลิกการปั้นของนิ้วแรก
      if (down) {
        down = false;
        return;
      }
      const on = pick(e);
      if (!on) return;
      down = true;
      current = [];
      renderer.domElement.setPointerCapture?.(e.pointerId);
      strokeAt(on);
      lastAt.copy(hitP);
      lastTime = performance.now();
      holdOn = on;
    };
    const onMove = (e: PointerEvent) => {
      const on = pick(e);
      placeRing(on);
      if (!down || !on) return;
      holdOn = on;
      // เว้นระยะระหว่างแปรงตามขนาดแปรง ลากเร็วหรือช้าก็ได้ผิวสม่ำเสมอเท่ากัน
      if (hitP.distanceTo(lastAt) < sizeRef.current * 0.3) return;
      strokeAt(on);
      lastAt.copy(hitP);
      lastTime = performance.now();
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      holdOn = null;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      if (current && current.length) {
        history.push(current);
        setCanUndo(true);
      }
      current = null;
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    renderer.domElement.addEventListener("pointerleave", () => (ring.visible = false));
    renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

    apiRef.current = {
      undo: () => {
        if (history.length <= base) return;
        history.pop();
        replay();
        setCanUndo(history.length > base);
      },
      reset,
    };
    window.__sculpt = {
      stats,
      stroke: doStroke,
      setTool: (t) => setTool(t),
      reset,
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

    let prev = performance.now();
    let hudAt = 0;
    let frames = 0;
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      const dt = now - prev;
      prev = now;
      if (down) stats.frameMs.push(dt);
      // กดค้างอยู่กับที่ = ค่อย ๆ โปะหิมะเพิ่มตรงนั้น เหมือนเอามือกดหิมะเข้าไปทีละกำ
      if (down && holdOn && toolRef.current === "add" && now - lastTime > 70) {
        strokeAt(holdOn);
        lastTime = now;
      }
      controls.enabled = toolRef.current === "orbit";
      controls.update();
      renderer.render(scene, camera);
      frames++;
      if (now - hudAt > 500) {
        const fps = (frames * 1000) / (now - hudAt);
        setHud(`${fps.toFixed(0)} fps · ตาราง ${N}³ · แปรงล่าสุด ${stats.lastMs.toFixed(1)} ms · ช้าสุด ${stats.worstMs.toFixed(1)} ms · ${(tris / 1000).toFixed(1)}k สามเหลี่ยม`);
        hudAt = now;
        frames = 0;
      }
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointercancel", onUp);
      for (const c of chunks) c?.geometry.dispose();
      snowMat.dispose();
      env.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      delete window.__sculpt;
    };
  }, []);

  const hint = TOOLS.find((t) => t.k === tool)?.hint ?? "";
  return (
    <div className="sl">
      <div className="sl-stage" ref={mountRef} />
      <div className="sl-top">
        <a className="sl-btn" href="/Christmas">← กลับ</a>
        <b>ทดลองปั้นหิมะอิสระ</b>
        <span className="sl-hud" data-testid="hud">{hud}</span>
      </div>
      <p className="sl-hint">{hint}</p>
      <div className="sl-bar">
        <div className="sl-tools" role="radiogroup" aria-label="เครื่องมือ">
          {TOOLS.map((t) => (
            <button
              key={t.k}
              type="button"
              role="radio"
              aria-checked={tool === t.k}
              className={tool === t.k ? "sl-btn is-on" : "sl-btn"}
              onClick={() => setTool(t.k)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="sl-size">
          ขนาดแปรง
          <input type="range" min={0.05} max={0.24} step={0.01} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
        <div className="sl-tools">
          <button type="button" className="sl-btn" disabled={!canUndo} onClick={() => apiRef.current?.undo()}>
            ย้อนกลับ
          </button>
          <button type="button" className="sl-btn" onClick={() => apiRef.current?.reset(true)}>
            ตุ๊กตาพื้นฐาน
          </button>
          <button type="button" className="sl-btn" onClick={() => apiRef.current?.reset(false)}>
            ล้างหมด
          </button>
        </div>
      </div>
    </div>
  );
}
