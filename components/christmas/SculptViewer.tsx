"use client";

// หน้าต่างดูตุ๊กตาใกล้ ๆ: หมุนรอบตัวช้า ๆ ลากเพื่อหมุนเอง ซูมได้นิดหน่อย พร้อมชื่อ ถูกใจ และ IG ของคนปั้น
// เปิดจากการ์ดในหมู่บ้านและจากตารางอันดับ (ดูตัวจากจังหวัดอื่นได้โดยไม่ต้องย้ายหมู่บ้าน)
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { applyStroke, createField, unpackStrokes } from "@/lib/christmas/sculpt";
import { meshAll } from "@/lib/christmas/sculptMesh";
import type { SavedWork } from "@/lib/christmas/villageWork";
import { buildProp, disposeProp } from "./villageProps";
import { placeProp } from "./sculptItems";
import { createRealKit, worldUV } from "./realScene";
import { sculptSnowMaterial, snowUV } from "./sculptSnow";
import { createSnowfall } from "./snowfall";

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
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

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
    let mesh: THREE.Mesh | null = null;
    let props: THREE.Group | null = null;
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
        for (const st of strokes) applyStroke(f, st);
        const m = meshAll(f);
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3));
        g.setAttribute("normal", new THREE.BufferAttribute(m.nrm, 3));
        g.setAttribute("color", new THREE.BufferAttribute(m.col, 3));
        g.setIndex(new THREE.BufferAttribute(m.idx, 1));
        snowUV(g);
        mesh = new THREE.Mesh(g, sculptMat);
        mesh.position.y = 0.16;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        props = new THREE.Group();
        props.position.y = 0.16;
        for (const it of w.items ?? []) {
          const o = buildProp(it.k, it.c);
          placeProp(o, it);
          o.traverse((c) => (c.castShadow = true));
          props.add(o);
        }
        scene.add(props);
        if (alive) setState("ready");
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
    renderer.setAnimationLoop(() => {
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
      mesh?.geometry.dispose();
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
          {state === "loading" && <p className="xw-note">กำลังปั้นให้ดู…</p>}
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
              ♥ {target.likes}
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
