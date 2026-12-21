"use client";

// โรงงานห่อของขวัญของซานต้า: ฉาก 3 มิติเล็ก ๆ บนโต๊ะไม้ แท่นหมุนได้ (ลากเพื่อหมุนดูรอบกล่อง)
// 1 เลือกกล่อง → 2 เลือกกระดาษ (กระดาษห่อขึ้นจากล่างขึ้นบน) → 3 ผูกริบบิ้น (ลากนิ้วพันสองรอบ)
// → 4 ติดโบว์ (หล่นลงมาเด้ง) → 5 เขียนป้าย แล้ววางใต้ต้นคริสต์มาส
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GIFT_BOWS, GIFT_BOXES, GIFT_PAPERS, GIFT_RIBBONS, type GiftBow, type GiftBox, type GiftRecord } from "@/lib/christmas/giftSpec";
import { buildGift, BOX_LABEL, BOW_LABEL, type GiftParts } from "./giftModel";
import { paperCss, paperTexture } from "./giftPaper";
import { getClientId } from "./clientId";
import { Icon } from "./Icon";
import { readJson } from "@/lib/christmas/apiJson";

type Step = 0 | 1 | 2 | 3 | 4;
const STEP_LABEL = ["กล่อง", "กระดาษ", "ริบบิ้น", "โบว์", "ป้าย"];
const STEP_HINT = [
  "เลือกรูปทรงกล่องที่ชอบ ลากบนกล่องเพื่อหมุนดูรอบ ๆ",
  "เลือกกระดาษห่อ กระดาษจะห่อขึ้นมาจากด้านล่าง",
  "เลือกสีริบบิ้น แล้วลากนิ้วซ้าย-ขวาบนกล่องเพื่อพันรอบแรก จากนั้นลากขึ้น-ลงเพื่อพันรอบที่สอง",
  "เลือกโบว์มาติดบนกล่อง",
  "เขียนป้ายห้อยกล่อง แล้ววางใต้ต้นให้ทุกคนเห็น",
];

type Spec = { box: GiftBox; paper: number; ribbon: number; bow: GiftBow };

export function GiftWrap({
  roomId,
  defaultName,
  onClose,
  onPlaced,
  onSending,
}: {
  roomId: string;
  defaultName: string;
  onClose: () => void;
  onPlaced: (g: GiftRecord, left: number) => void;
  onSending?: (phase: "start" | "fail") => void; // ให้หน้าลานโชว์การ์ด "กำลังทำรายการ" เหมือนตอนแขวน/วางตุ๊กตา
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<Step>(0);
  const [spec, setSpec] = useState<Spec>({ box: "cube", paper: 0, ribbon: 0, bow: "classic" });
  const [wrapped, setWrapped] = useState(false); // เลือกกระดาษแล้วอย่างน้อยหนึ่งครั้ง
  const [tie, setTie] = useState<[number, number]>([0, 0]); // ความคืบหน้าพันริบบิ้นสองรอบ (0..1)
  const [bowOn, setBowOn] = useState(false);
  const [name, setName] = useState(defaultName);
  const [to, setTo] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const api = useRef<{ setSpec: (s: Spec, anim: "box" | "paper" | "bow" | null) => void; setTie: (a: number, b: number) => void; showBow: (on: boolean) => void; showPaper: (on: boolean) => void; celebrate: () => void } | null>(null);
  const tieRef = useRef(tie);
  tieRef.current = tie;
  const stepRef = useRef(step);
  stepRef.current = step;

  // ---------- ฉาก 3 มิติ ----------
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 30);
    camera.position.set(0, 0.62, 1.55);
    camera.lookAt(0, 0.2, 0);
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2414, 0.9));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.2);
    key.position.set(1.2, 2.2, 1.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 6;
    key.shadow.radius = 4;
    scene.add(key);
    const rim = new THREE.PointLight(0xff9a4a, 2.4, 4);
    rim.position.set(-1.1, 0.8, -0.6);
    scene.add(rim);
    // โต๊ะไม้ + แท่นหมุน
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.7 });
    const table = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.08, 48), wood);
    table.position.y = -0.04;
    table.receiveShadow = true;
    scene.add(table);
    const plateMat = new THREE.MeshPhysicalMaterial({ color: 0xc8243b, roughness: 0.4, clearcoat: 0.6 });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.035, 48), plateMat);
    plate.position.y = 0.0175;
    plate.receiveShadow = true;
    scene.add(plate);
    const plateRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.012, 8, 48), new THREE.MeshStandardMaterial({ color: 0xf2c25a, metalness: 0.9, roughness: 0.25 }));
    plateRim.rotation.x = Math.PI / 2;
    plateRim.position.y = 0.035;
    scene.add(plateRim);
    // ของบนโต๊ะ: ม้วนกระดาษ กรรไกร ม้วนริบบิ้น (ให้ดูเป็นโต๊ะทำงานจริง)
    const props = new THREE.Group();
    scene.add(props);
    GIFT_PAPERS.slice(0, 4).forEach((_, i) => {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 18), new THREE.MeshStandardMaterial({ map: paperTexture(i * 2, 128), roughness: 0.5 }));
      roll.rotation.z = Math.PI / 2;
      roll.rotation.y = 0.5 + i * 0.12;
      roll.position.set(-0.85 + i * 0.03, 0.035 + i * 0.07, -0.55 + i * 0.05);
      roll.castShadow = true;
      props.add(roll);
    });
    GIFT_RIBBONS.slice(0, 3).forEach((c, i) => {
      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 20), new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.3 }));
      spool.position.set(0.75 + i * 0.13, 0.02, -0.45 + i * 0.1);
      spool.castShadow = true;
      props.add(spool);
    });
    // ประกายเมื่อห่อเสร็จ
    const sparkGeo = new THREE.BufferGeometry();
    const SP = 70;
    const spPos = new Float32Array(SP * 3);
    const spVel = new Float32Array(SP * 3);
    let spT = 9;
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3));
    const dot = document.createElement("canvas");
    dot.width = dot.height = 32;
    {
      const g = dot.getContext("2d")!;
      const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, "rgba(255,255,255,1)");
      grd.addColorStop(0.4, "rgba(255,240,200,0.8)");
      grd.addColorStop(1, "rgba(255,220,150,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 32, 32);
    }
    const dotTex = new THREE.CanvasTexture(dot);
    const sparkMat = new THREE.PointsMaterial({ map: dotTex, color: 0xffe08a, size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    scene.add(new THREE.Points(sparkGeo, sparkMat));

    // ---------- กล่อง ----------
    const holder = new THREE.Group();
    holder.position.y = 0.035;
    scene.add(holder);
    let parts: GiftParts | null = null;
    let shell: THREE.Mesh | null = null; // กระดาษใหม่ที่กำลังห่อขึ้น
    let anim: { kind: "box" | "paper" | "bow"; t: number } | null = null;
    let cur: Spec = { box: "cube", paper: 0, ribbon: 0, bow: "classic" };
    let paperOn = false;
    let bowShown = false;
    const plain = new THREE.MeshStandardMaterial({ color: 0xd9c3a0, roughness: 0.9 }); // กล่องกระดาษลูกฟูกก่อนห่อ
    function rebuild(s: Spec) {
      if (parts) {
        holder.remove(parts.root);
        parts.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      }
      parts = buildGift(s, true);
      if (!paperOn) {
        parts.body.material = plain;
        parts.lid.material = plain;
      }
      parts.bow.visible = bowShown;
      holder.add(parts.root);
      applyTie(tieRef.current[0], tieRef.current[1]);
    }
    function applyTie(a: number, b: number) {
      if (!parts) return;
      parts.bandX.visible = a > 0.01;
      parts.bandZ.visible = b > 0.01;
      parts.bandX.scale.set(Math.max(0.001, a), 1, 1);
      parts.bandZ.scale.set(1, 1, Math.max(0.001, b));
    }
    function sparkle() {
      spT = 0;
      for (let i = 0; i < SP; i++) {
        spPos[i * 3] = (Math.random() - 0.5) * 0.2;
        spPos[i * 3 + 1] = (parts?.height ?? 0.3) + 0.05;
        spPos[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
        const a = Math.random() * Math.PI * 2;
        const sp = 0.3 + Math.random() * 0.6;
        spVel[i * 3] = Math.cos(a) * sp;
        spVel[i * 3 + 1] = 0.6 + Math.random() * 0.9;
        spVel[i * 3 + 2] = Math.sin(a) * sp;
      }
    }
    rebuild(cur);
    api.current = {
      setSpec: (s, kind) => {
        const paperChanged = s.paper !== cur.paper;
        cur = s;
        if (kind === "paper" && parts) {
          // กระดาษใหม่เป็นเปลือกบาง ๆ ห่อขึ้นจากล่างขึ้นบน แล้วค่อยแทนที่ผิวกล่อง
          if (shell) holder.remove(shell);
          const g = (parts.body.geometry as THREE.BufferGeometry).clone();
          shell = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: paperTexture(s.paper, 512), roughness: 0.48, clearcoat: 0.35 }));
          shell.scale.set(1.012, 0.001, 1.012);
          holder.add(shell);
          anim = { kind: "paper", t: 0 };
          return;
        }
        void paperChanged;
        rebuild(s);
        if (kind) anim = { kind, t: 0 };
      },
      setTie: (a, b) => applyTie(a, b),
      showBow: (on) => {
        bowShown = on;
        if (parts) parts.bow.visible = on;
      },
      showPaper: (on) => {
        paperOn = on;
      },
      celebrate: sparkle,
    };

    // ---------- หมุนดูกล่อง ----------
    let yaw = -0.5;
    let spin = 0.25;
    let drag: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY };
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ไม่รองรับ */
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag = { x: e.clientX, y: e.clientY };
      if (stepRef.current === 2) {
        // ผูกริบบิ้น: ลากซ้ายขวาพันรอบแรก ลากขึ้นลงพันรอบที่สอง
        const [a, b] = tieRef.current;
        const w = renderer.domElement.clientWidth;
        if (a < 1) {
          const na = Math.min(1, a + Math.abs(dx) / (w * 0.9));
          setTie([na, b]);
          applyTie(na, b);
          if (na >= 1) sparkle();
        } else if (b < 1) {
          const nb = Math.min(1, b + Math.abs(dy) / (renderer.domElement.clientHeight * 0.8));
          setTie([a, nb]);
          applyTie(a, nb);
          if (nb >= 1) sparkle();
        } else yaw += dx * 0.01;
        return;
      }
      yaw += dx * 0.01;
      spin = 0;
    };
    const onUp = () => {
      drag = null;
      window.setTimeout(() => (spin = 0.25), 1600);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    renderer.domElement.style.touchAction = "none";

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      // จอแคบถอยกล้องให้กล่องพอดี
      const asp = w / h;
      const dist = asp < 0.75 ? 2.05 : asp < 1.1 ? 1.95 : 1.8;
      camera.position.set(0, 0.78, dist);
      camera.lookAt(0, 0.17, 0);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    let raf = 0;
    let last = performance.now();
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!drag) yaw += spin * dt;
      holder.rotation.y = yaw;
      plate.rotation.y = yaw;
      if (anim) {
        anim.t += dt;
        const k = Math.min(1, anim.t / (anim.kind === "paper" ? 0.75 : 0.5));
        if (anim.kind === "box" && parts) {
          const s = 1 + Math.sin(k * Math.PI) * 0.18;
          parts.root.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
          parts.root.position.y = Math.sin(k * Math.PI) * 0.08;
        } else if (anim.kind === "paper" && shell && parts) {
          shell.scale.y = Math.max(0.001, 1 - Math.pow(1 - k, 3));
          if (k >= 1) {
            parts.body.material = shell.material as THREE.Material;
            parts.lid.material = shell.material as THREE.Material;
            holder.remove(shell);
            shell = null;
            sparkle();
          }
        } else if (anim.kind === "bow" && parts) {
          const fall = 1 - k;
          parts.bow.position.y = parts.height + 0.004 + fall * fall * 0.6;
          parts.bow.rotation.y = fall * 4;
          const sq = k > 0.8 ? 1 - Math.sin(((k - 0.8) / 0.2) * Math.PI) * 0.25 : 1;
          const base = parts.bow.scale.x;
          parts.bow.scale.y = base * sq;
          if (k >= 1) sparkle();
        }
        if (k >= 1) {
          if (parts) {
            parts.root.scale.set(1, 1, 1);
            parts.root.position.y = 0;
          }
          anim = null;
        }
      }
      if (spT < 1.4) {
        spT += dt;
        for (let i = 0; i < SP; i++) {
          spVel[i * 3 + 1] -= 2.2 * dt;
          spPos[i * 3] += spVel[i * 3] * dt;
          spPos[i * 3 + 1] += spVel[i * 3 + 1] * dt;
          spPos[i * 3 + 2] += spVel[i * 3 + 2] * dt;
        }
        sparkGeo.attributes.position.needsUpdate = true;
        sparkMat.opacity = Math.max(0, 1 - spT / 1.4);
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointercancel", onUp);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
      });
      dotTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  const pick = (next: Partial<Spec>, kind: "box" | "paper" | "bow") => {
    const s = { ...spec, ...next };
    setSpec(s);
    if (kind === "paper") {
      setWrapped(true);
      api.current?.showPaper(true);
    }
    if (kind === "bow") {
      setBowOn(true);
      api.current?.showBow(true);
    }
    api.current?.setSpec(s, kind);
  };
  const ribbonDone = tie[0] >= 1 && tie[1] >= 1;
  const canNext = step === 0 || (step === 1 && wrapped) || (step === 2 && ribbonDone) || (step === 3 && bowOn);

  async function place() {
    if (!name.trim()) return setErr("กรุณาใส่ชื่อผู้ให้บนป้าย");
    setBusy(true);
    setErr("");
    onSending?.("start");
    try {
      const res = await fetch("/api/christmas/gift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...spec, name, to, msg, room: roomId, clientId: getClientId() }),
      });
      const d = await readJson<{ error?: string; gift?: GiftRecord; left?: number }>(res);
      if (!res.ok || !d.gift) throw new Error(d.error ?? "วางของขวัญไม่สำเร็จ");
      api.current?.celebrate();
      onPlaced(d.gift, d.left ?? 0);
    } catch (e) {
      onSending?.("fail");
      setErr(e instanceof Error ? e.message : "วางของขวัญไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="xgw" role="dialog" aria-modal="true" aria-labelledby="xgw-title">
      <div className="xgw-card">
        <header className="xgw-head">
          <div>
            <span className="xmas-mission-kicker">บ้านซานต้า</span>
            <h2 id="xgw-title">โรงงานห่อของขวัญ</h2>
          </div>
          <button type="button" className="xgw-x" aria-label="ปิดโรงงานห่อของขวัญ" onClick={onClose}>
            ×
          </button>
        </header>
        <ol className="xgw-steps" aria-label="ขั้นตอน">
          {STEP_LABEL.map((l, i) => (
            <li key={l} className={i === step ? "is-on" : i < step ? "is-done" : ""} aria-current={i === step ? "step" : undefined}>
              <i>{i < step ? <Icon name="check" size={12} /> : i + 1}</i>
              <span>{l}</span>
            </li>
          ))}
        </ol>
        <div className="xgw-stage" ref={mountRef}>
          {step === 2 && !ribbonDone && (
            <div className={`xgw-guide ${tie[0] >= 1 ? "is-v" : "is-h"}`} aria-hidden>
              <span className="xgw-guide-hand" />
              <b>{tie[0] < 1 ? "ลากซ้าย-ขวาบนกล่อง" : "ลากขึ้น-ลงบนกล่อง"}</b>
              <em className="xgw-guide-bar">
                <i style={{ width: `${Math.round((tie[0] < 1 ? tie[0] : tie[1]) * 100)}%` }} />
              </em>
            </div>
          )}
          {step === 4 && (
            <div className="xgw-tag" aria-hidden>
              <span className="xgw-tag-hole" />
              <small>จาก</small>
              <b>{name || "ชื่อของคุณ"}</b>
              {to && <small>ถึง {to}</small>}
              <p>{msg || "สุขสันต์วันคริสต์มาส"}</p>
            </div>
          )}
        </div>
        <div className="xgw-panel">
          <p className="xgw-hint">{STEP_HINT[step]}</p>
          {step === 0 && (
            <div className="xgw-opts is-box">
              {GIFT_BOXES.map((b) => (
                <button key={b} type="button" className={spec.box === b ? "is-on" : ""} aria-pressed={spec.box === b} onClick={() => pick({ box: b }, "box")}>
                  <BoxIcon box={b} />
                  <span>{BOX_LABEL[b]}</span>
                </button>
              ))}
            </div>
          )}
          {step === 1 && (
            <div className="xgw-opts is-paper">
              {GIFT_PAPERS.map((p, i) => (
                <button key={p.name} type="button" className={wrapped && spec.paper === i ? "is-on" : ""} aria-pressed={wrapped && spec.paper === i} aria-label={p.name} onClick={() => pick({ paper: i }, "paper")}>
                  <span className="xgw-sw" style={{ background: paperCss(i) }}>
                    <PaperMotif pattern={p.pattern} ink={p.ink} />
                  </span>
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          )}
          {step === 2 && (
            <div className="xgw-opts is-ribbon">
              {GIFT_RIBBONS.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  className={spec.ribbon === i ? "is-on" : ""}
                  aria-pressed={spec.ribbon === i}
                  aria-label={`ริบบิ้นสีที่ ${i + 1}`}
                  onClick={() => {
                    const s = { ...spec, ribbon: i };
                    setSpec(s);
                    api.current?.setSpec(s, null);
                  }}
                >
                  <span className="xgw-rib" style={{ background: c }} />
                </button>
              ))}
              {ribbonDone && <span className="xgw-ok">ผูกริบบิ้นเรียบร้อย</span>}
            </div>
          )}
          {step === 3 && (
            <div className="xgw-opts is-bow">
              {GIFT_BOWS.map((b) => (
                <button key={b} type="button" className={bowOn && spec.bow === b ? "is-on" : ""} aria-pressed={bowOn && spec.bow === b} onClick={() => pick({ bow: b }, "bow")}>
                  <BowIcon bow={b} color={GIFT_RIBBONS[spec.ribbon]} />
                  <span>{BOW_LABEL[b]}</span>
                </button>
              ))}
            </div>
          )}
          {step === 4 && (
            <div className="xgw-form">
              <label>
                <span>จาก (ชื่อผู้ให้)</span>
                <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="ชื่อของคุณ" />
              </label>
              <label>
                <span>ถึง (ไม่ใส่ก็ได้)</span>
                <input value={to} maxLength={20} onChange={(e) => setTo(e.target.value)} placeholder="เช่น ทุกคนในลาน" />
              </label>
              <label className="is-wide">
                <span>คำอวยพรบนป้าย</span>
                <input value={msg} maxLength={60} onChange={(e) => setMsg(e.target.value)} placeholder="ขอให้ปีใหม่มีแต่เรื่องดี ๆ" />
              </label>
            </div>
          )}
          {err && <p className="xmas-msg err">{err}</p>}
          <div className="xgw-foot">
            {step > 0 && (
              <button type="button" className="xgw-back" onClick={() => setStep((step - 1) as Step)}>
                ย้อนกลับ
              </button>
            )}
            {step < 4 ? (
              <button type="button" className="xgw-next" disabled={!canNext} onClick={() => setStep((step + 1) as Step)}>
                {step === 1 && !wrapped ? "เลือกกระดาษก่อน" : step === 2 && !ribbonDone ? "พันริบบิ้นให้ครบก่อน" : step === 3 && !bowOn ? "เลือกโบว์ก่อน" : "ถัดไป"}
              </button>
            ) : (
              <button type="button" className="xgw-next is-gold" disabled={busy} onClick={place}>
                {busy ? "กำลังวาง…" : "วางใต้ต้นคริสต์มาส"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function BoxIcon({ box }: { box: GiftBox }) {
  const d: Record<GiftBox, string> = {
    cube: "M10 16h28v22H10zM8 11h32v6H8zM24 11v27",
    tall: "M15 12h18v28H15zM13 8h22v5H13zM24 8v32",
    flat: "M6 22h36v14H6zM4 18h40v5H4zM24 18v18",
    round: "M10 16a14 4 0 0 0 28 0v20a14 4 0 0 1-28 0zM10 16a14 4 0 0 1 28 0M24 20v20",
  };
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      <path d={d[box]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}
function BowIcon({ bow, color }: { bow: GiftBow; color: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      {bow === "classic" && <path d="M24 26c-8-10-18-6-14 2 3 5 10 0 14-2zm0 0c8-10 18-6 14 2-3 5-10 0-14-2zM22 28l-5 12M26 28l5 12" fill={color} stroke="#2a1d10" strokeWidth="1.6" strokeLinejoin="round" />}
      {bow === "star" && <path d="M24 8l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill={color} stroke="#2a1d10" strokeWidth="1.6" strokeLinejoin="round" />}
      {bow === "pom" && [0, 1, 2, 3, 4, 5, 6].map((i) => <ellipse key={i} cx={24 + Math.cos(i * 0.9) * 8} cy={26 + Math.sin(i * 0.9) * 6} rx="7" ry="4" transform={`rotate(${i * 52} ${24 + Math.cos(i * 0.9) * 8} ${26 + Math.sin(i * 0.9) * 6})`} fill={color} stroke="#2a1d10" strokeWidth="1.2" />)}
    </svg>
  );
}
function PaperMotif({ pattern, ink }: { pattern: string; ink: string }) {
  if (pattern === "dots") return <svg viewBox="0 0 20 20"><circle cx="5" cy="5" r="2" fill={ink} /><circle cx="15" cy="15" r="2" fill={ink} /></svg>;
  if (pattern === "stars") return <svg viewBox="0 0 20 20"><path d="M10 3l2 5 5 .5-4 3.5 1 5-4-2.5L6 17l1-5-4-3.5L8 8z" fill={ink} /></svg>;
  if (pattern === "flakes") return <svg viewBox="0 0 20 20"><path d="M10 2v16M3 6l14 8M3 14l14-8" stroke={ink} strokeWidth="1.6" /></svg>;
  if (pattern === "stripes" || pattern === "candy") return <svg viewBox="0 0 20 20"><path d="M-2 8 8-2M2 22 22 2M12 22l10-10" stroke={ink} strokeWidth="3" /></svg>;
  if (pattern === "plaid") return <svg viewBox="0 0 20 20"><path d="M0 7h20M0 15h20M7 0v20M15 0v20" stroke={ink} strokeWidth="3" opacity="0.7" /></svg>;
  if (pattern === "kraft") return <svg viewBox="0 0 20 20"><path d="M0 10h20" stroke={ink} strokeWidth="1.4" strokeDasharray="3 2" /></svg>;
  return null;
}
