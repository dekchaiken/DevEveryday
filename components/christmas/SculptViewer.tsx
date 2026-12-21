"use client";

// หน้าต่างดูตุ๊กตาใกล้ ๆ: หมุนรอบตัวช้า ๆ ลากเพื่อหมุนเอง ซูมได้นิดหน่อย พร้อมชื่อ ถูกใจ และ IG ของคนปั้น
// เปิดจากการ์ดในหมู่บ้านและจากตารางอันดับ (ดูตัวจากจังหวัดอื่นได้โดยไม่ต้องย้ายหมู่บ้าน)
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { applyStroke, createField, sculptCenter, unpackStrokes } from "@/lib/christmas/sculpt";
import { meshAll } from "@/lib/christmas/sculptMesh";
import type { SavedWork } from "@/lib/christmas/villageWork";
import { buildProp, disposeProp, fabric } from "./villageProps";
import { placeProp } from "./sculptItems";
import { createRealKit, worldUV } from "./realScene";
import { buildGlove, createPuffs, sculptSnowMaterial, snowUV } from "./sculptSnow";
import { createSnowfall } from "./snowfall";
import { Icon } from "./Icon";

export type ViewTarget = { room: string; roomName?: string; id: string; v: number; name: string; likes: number; ig?: string; rank?: number };

export default function SculptViewer({
  target,
  liked,
  isMine,
  onLike,
  onClose,
  onShowInVillage,
}: {
  target: ViewTarget;
  liked: boolean;
  isMine: boolean;
  onLike: () => void;
  onClose: () => void;
  onShowInVillage: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "building" | "ready" | "failed">("loading");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setState("failed");
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.touchAction = "none";
    mount.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const kit = createRealKit(renderer, { small: coarse });
    scene.environmentIntensity = 0.7;
    void kit.env.then((t) => t && (scene.environment = t));

    // แท่นหิมะกลม ๆ กับพื้นหิมะจาง ๆ รอบตัว ไฟสามดวงแบบถ่ายรูปสินค้า
    const disc = new THREE.Mesh(worldUV(new THREE.CircleGeometry(2.6, 48).rotateX(-Math.PI / 2), 2), kit.mats.snow);
    disc.receiveShadow = true;
    scene.add(disc);
    const plinth = new THREE.Mesh(worldUV(new THREE.CylinderGeometry(0.88, 0.95, 0.16, 40), 1.6), kit.mats.snow);
    plinth.position.y = 0.08;
    plinth.receiveShadow = true;
    scene.add(plinth);
    const key = new THREE.DirectionalLight(0xfff0dc, 2.2);
    key.position.set(2.5, 4, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 4;
    const ksc = key.shadow.camera;
    ksc.left = -2; ksc.right = 2; ksc.top = 3; ksc.bottom = -1;
    scene.add(key, new THREE.HemisphereLight(0xc6dcf4, 0xf2eadf, 0.6));
    const rim = new THREE.DirectionalLight(0xbfe0ff, 0.8);
    rim.position.set(-3, 2.5, -3);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
    camera.position.set(2.6, 1.7, 4.1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 6.5;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.5;
    controls.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controls.autoRotateSpeed = 1.4;
    controls.addEventListener("start", () => (controls.autoRotate = false));

    const sculptMat = sculptSnowMaterial();
    let snowMesh: THREE.Mesh | null = null;
    let props: THREE.Group | null = null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    type Build = { f: ReturnType<typeof createField>; strokes: NonNullable<ReturnType<typeof unpackStrokes>>; i: number; remesh: () => void; pieces: THREE.Object3D[]; t: number; popAt: number };
    let build: Build | null = null;
    // มือปั้นกับละอองหิมะระหว่างกำลังปั้นให้ดู
    const glove = buildGlove(fabric("knit", 0xb3162f, 3), fabric("fleece", 0xfbf8f2, 2));
    glove.group.visible = false;
    scene.add(glove.group);
    const puffs = createPuffs(null);
    scene.add(puffs.points);
    const handAt = new THREE.Vector3(), handN = new THREE.Vector3();
    let lastPuff = 0;
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`/api/christmas/village/work?room=${target.room}&id=${target.id}&v=${target.v}`);
        if (!r.ok) throw new Error(String(r.status));
        const w = (await r.json()) as SavedWork;
        const strokes = unpackStrokes(w.strokes);
        if (!strokes || !alive) throw new Error("bad");
        const N = coarse ? 48 : 56, SPAN = 2.24, cell = SPAN / N;
        const f = createField(N, N, N, cell, -SPAN / 2, -cell * 1.5, -SPAN / 2);
        const g = new THREE.BufferGeometry();
        snowMesh = new THREE.Mesh(g, sculptMat);
        // จัดให้อยู่กลางฐานเหมือนในหมู่บ้าน (ปั้นเยื้องกลางลานปั้นได้)
        const off = sculptCenter(strokes);
        snowMesh.position.set(-off.x, 0.16, -off.z);
        snowMesh.castShadow = true;
        snowMesh.receiveShadow = true;
        scene.add(snowMesh);
        const remesh = () => {
          const m = meshAll(f);
          g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3));
          g.setAttribute("normal", new THREE.BufferAttribute(m.nrm, 3));
          g.setAttribute("color", new THREE.BufferAttribute(m.col, 3));
          g.setIndex(new THREE.BufferAttribute(m.idx, 1));
          snowUV(g);
          g.computeBoundingSphere();
        };
        props = new THREE.Group();
        props.position.set(-off.x, 0.16, -off.z);
        const pieces = (w.items ?? []).map((it) => {
          const o = buildProp(it.k, it.c);
          placeProp(o, it);
          o.traverse((c) => (c.castShadow = true));
          return o;
        });
        scene.add(props);
        if (reduced) {
          // ไม่ขยับ: ปั้นเสร็จทันที
          for (const st of strokes) applyStroke(f, st);
          remesh();
          pieces.forEach((o) => props!.add(o));
        } else {
          // ปั้นให้ดูทีละแปรงราวสองวินาที มือถุงมือตบ ๆ ตรงจุดที่กำลังปั้น แล้วของตกแต่งเด้งติดทีละชิ้น
          build = { f, strokes, i: 0, remesh, pieces, t: 0, popAt: 0 };
          setState("building");
        }
        if (alive && !build) setState("ready");
      } catch {
        if (alive) setState("failed");
      }
    })();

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
    // หิมะโปรยเบา ๆ รอบตุ๊กตา
    const snow = createSnowfall({ count: 900, box: [7, 5, 7], size: 0.03, speed: 0.55 });
    scene.add(snow.points);
    const snowAt = new THREE.Vector3();
    const st0 = performance.now();
    let prevT = performance.now();
    const BUILD_SECS = 2.2;
    const stepBuild = (dt: number, now: number) => {
      const b = build;
      if (!b) return;
      b.t += dt;
      const n = b.strokes.length;
      if (b.i < n) {
        // ใส่แปรงตามเวลา (ไม่ผูกกับเฟรม) แล้วปั้นผิวใหม่ทุกเฟรมที่มีแปรงเพิ่ม
        const want = Math.min(n, Math.ceil((b.t / BUILD_SECS) * n));
        let last = b.strokes[Math.max(0, want - 1)];
        while (b.i < want) {
          last = b.strokes[b.i];
          applyStroke(b.f, last);
          b.i++;
        }
        b.remesh();
        // มือไปอยู่ตรงแปรงล่าสุด หันฝ่ามือเข้าหาตัวตุ๊กตา
        handAt.set(last.x, last.y + 0.16, last.z);
        handN.set(last.x, 0, last.z);
        if (handN.lengthSq() < 1e-4) handN.set(0, 0, 1);
        handN.normalize().multiplyScalar(0.6).add(new THREE.Vector3(0, 0.8, 0)).normalize();
        handAt.addScaledVector(handN, (last.r ?? 0.1) * 0.9);
        glove.group.visible = true;
        glove.update(dt, handAt, handN, camera.position, "pat", false);
        if (now - lastPuff > 120) {
          puffs.emit(handAt, handN, 4);
          lastPuff = now;
        }
        setProgress(Math.round((b.i / n) * 100));
        return;
      }
      glove.group.visible = false;
      // ของตกแต่งเด้งติดทีละชิ้น (เกินขนาดนิดแล้วหดกลับ)
      if (!b.popAt) b.popAt = b.t;
      const since = b.t - b.popAt;
      b.pieces.forEach((o, k) => {
        const lt = since - k * 0.09;
        if (lt < 0) return;
        if (!o.parent) {
          props!.add(o);
          o.userData.baseScale = o.scale.clone();
          const p = new THREE.Vector3();
          o.getWorldPosition(p);
          puffs.emit(p, new THREE.Vector3(0, 1, 0), 6);
        }
        const k2 = Math.min(1, lt / 0.32);
        const s = k2 < 1 ? 1 + Math.sin(k2 * Math.PI) * 0.25 - (1 - k2) * 1 : 1;
        o.scale.copy(o.userData.baseScale as THREE.Vector3).multiplyScalar(Math.max(0.01, s));
      });
      if (since > b.pieces.length * 0.09 + 0.35) {
        build = null;
        setState("ready");
      }
    };
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevT) / 1000);
      prevT = now;
      stepBuild(dt, now);
      puffs.update(dt);
      controls.update();
      snow.update((performance.now() - st0) / 1000, snowAt.set(controls.target.x, 0, controls.target.z), renderer.domElement.height, camera.fov);
      renderer.render(scene, camera);
    });
    return () => {
      alive = false;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      snow.dispose();
      snowMesh?.geometry.dispose();
      glove.dispose();
      puffs.dispose();
      if (props) disposeProp(props);
      sculptMat.dispose();
      disc.geometry.dispose();
      plinth.geometry.dispose();
      kit.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [target.room, target.id, target.v]);

  return (
    <div className="xw-back" role="presentation" onClick={onClose}>
      <section className="xw-panel" role="dialog" aria-modal="true" aria-label={`ตุ๊กตาหิมะของ ${target.name}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="xw-close" onClick={onClose} aria-label="ปิด">
          ×
        </button>
        <div className="xw-stage" ref={mountRef}>
          {state === "loading" && <p className="xw-note">กำลังโกยหิมะมาปั้น…</p>}
          {state === "building" && (
            <div className="xw-build" aria-live="polite">
              <span>กำลังปั้นให้ดู {progress}%</span>
              <i style={{ width: `${progress}%` }} />
            </div>
          )}
          {state === "failed" && <p className="xw-note">โหลดตุ๊กตาตัวนี้ไม่สำเร็จ</p>}
        </div>
        <div className="xw-info">
          <div className="xw-title">
            {target.rank ? <span className={`xw-rank r${Math.min(target.rank, 4)}`}>#{target.rank}</span> : null}
            <b>{target.name}</b>
            {target.roomName && <small>{target.roomName}</small>}
            {target.ig && (
              <a href={`https://instagram.com/${target.ig}`} target="_blank" rel="noopener noreferrer" className="xw-ig">
                @{target.ig}
              </a>
            )}
          </div>
          <div className="xw-actions">
            <button type="button" className={liked ? "xt-like is-on" : "xt-like"} onClick={onLike} disabled={isMine} title={isMine ? "ถูกใจตุ๊กตาของตัวเองไม่ได้" : "ถูกใจ"}>
              <Icon name="heart" size={15} /> {target.likes}
            </button>
            <button type="button" className="xv-btn" onClick={onShowInVillage}>
              ไปที่ตัวนี้ในหมู่บ้าน
            </button>
          </div>
          <p className="xw-hint">ลากเพื่อหมุนดูรอบตัว · หมุนล้อเมาส์หรือสองนิ้วเพื่อซูม</p>
        </div>
      </section>
    </div>
  );
}
