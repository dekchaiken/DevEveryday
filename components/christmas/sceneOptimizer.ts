// ทำให้ฉากลื่นขึ้นโดยไม่ต้องแก้ทุกโมดูล:
// 1) คำนวณตำแหน่งในโลก (matrixWorld) เฉพาะชิ้นที่ขยับจริง ฉากมีของเกือบ 2,000 ชิ้นแต่ขยับจริงราว 100 ชิ้น
//    three.js ปกติคำนวณใหม่ทุกชิ้นทุกเฟรม ซึ่งเป็นงาน CPU ก้อนใหญ่บนมือถือ
// 2) รวมชิ้นที่นิ่งในกลุ่มของประกอบฉากเป็นก้อนใหญ่ วัสดุชนิดเดียวกันที่ต่างกันแค่สีจะรวมกันได้ด้วย
//    (เก็บสีลงในจุดยอดแทน) จำนวนครั้งที่สั่งวาดต่อเฟรมจึงลดลงมาก
//    ชิ้นเดิมยังอยู่ที่เดิม (ซ่อนไว้) ถ้าภายหลังโค้ดส่วนไหนขยับ ซ่อน/แสดง เปลี่ยนวัสดุ หรือเปลี่ยนสีของชิ้นเดิม
//    หรือของกลุ่มที่ครอบอยู่ ก้อนนั้นจะแยกกลับเป็นชิ้นเดิมทันที ฟีเจอร์เดิมจึงทำงานเหมือนเดิม
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Bucket = {
  root: THREE.Object3D;
  merged: THREE.Mesh;
  members: Tracked[];
  watch: { mat: THREE.Material; snap: string }[]; // วัสดุที่ถูกเก็บสีลงจุดยอด ต้องเฝ้าว่าสีไม่เปลี่ยน
  ownMaterial: boolean;
  active: boolean;
};
type Tracked = THREE.Object3D & { __tc?: Float64Array; __mc?: Float32Array; __nob?: boolean; __movedAt?: number; __bucket?: Bucket; __holds?: Set<Bucket>; __vis?: boolean };

export type SceneOptimizer = {
  watch: (roots: THREE.Object3D[]) => void;
  batch: (roots: THREE.Object3D[], exclude?: (o: THREE.Object3D) => boolean) => { queued: number; single: { exact: number; sig: number } };
  stats: () => { buckets: number; active: number; meshes: number; pending: number };
};

const VOLATILE = new Set(["uuid", "name", "id", "version", "userData", "color", "type", "isMaterial", "uniforms", "defines", "onBeforeCompile", "onBeforeRender", "customProgramCacheKey", "needsUpdate"]);

// ลายเซ็นของวัสดุ (ทุกค่ายกเว้นสีหลัก) วัสดุที่ลายเซ็นตรงกันวาดรวมกันได้เมื่อย้ายสีไปไว้ที่จุดยอด
function materialSig(m: THREE.Material) {
  const parts: string[] = [m.type];
  for (const k of Object.keys(m).sort()) {
    if (VOLATILE.has(k) || k.startsWith("_")) continue;
    const v = (m as unknown as Record<string, unknown>)[k];
    if (v === null || v === undefined) parts.push(`${k}:-`);
    else if (typeof v === "number" || typeof v === "boolean" || typeof v === "string") parts.push(`${k}:${v}`);
    else if ((v as THREE.Color).isColor) parts.push(`${k}:${(v as THREE.Color).getHexString()}`);
    else if ((v as THREE.Texture).isTexture) parts.push(`${k}:${(v as THREE.Texture).uuid}`);
    else if ((v as THREE.Vector2).isVector2) parts.push(`${k}:${(v as THREE.Vector2).x},${(v as THREE.Vector2).y}`);
    else if (typeof v === "function") continue;
    else parts.push(`${k}:?`);
  }
  return parts.join("|");
}
// ค่าที่โค้ดมักเปลี่ยนเพื่อทำแอนิเมชัน (สี ความทึบ แสงเรือง)
function liveSnap(m: THREE.Material) {
  const a = m as THREE.MeshStandardMaterial;
  return `${a.color?.getHexString() ?? ""}|${a.emissive?.getHexString() ?? ""}|${a.emissiveIntensity ?? ""}|${a.opacity}|${a.visible}|${a.map?.uuid ?? ""}|${a.transparent}`;
}
const usesUv = (m: THREE.Material) => Object.values(m).some((v) => (v as THREE.Texture)?.isTexture);

export function createSceneOptimizer(scene: THREE.Scene): SceneOptimizer {
  const buckets: Bucket[] = [];
  const pending: (() => void)[] = [];
  const stat = { buckets: 0, meshes: 0 };
  const startSnap = new Map<THREE.Material, string>();
  let frame = 0;

  function unbatch(b: Bucket) {
    if (!b.active) return;
    b.active = false;
    b.merged.parent?.remove(b.merged);
    b.merged.geometry.dispose();
    if (b.ownMaterial) (b.merged.material as THREE.Material).dispose();
    for (const m of b.members) m.__nob = true; // ก้อนที่เคยแยกแล้วไม่รวมซ้ำอีก
  }

  // ---------- 1) อัปเดตตำแหน่งในโลกเฉพาะชิ้นที่เปลี่ยน ----------
  // ชิ้นที่ขยับ: จำเวลาล่าสุดไว้ ชิ้นที่ขยับครั้งเดียวตอนจัดฉากแล้วนิ่งยังรวมได้
  function moved(o: Tracked) {
    o.__movedAt = performance.now();
    if (o.__bucket) unbatch(o.__bucket);
    if (o.__holds) o.__holds.forEach(unbatch);
  }
  function update(o: Tracked, parentDirty: boolean) {
    // ชิ้นเดิมที่ซ่อนอยู่ในก้อนรวม ไม่ได้ถูกวาด ตรวจการขยับทุก 8 เฟรมพอ
    if (o.__bucket && o.__bucket.active && (frame & 7) !== 0) return;
    let dirty = parentDirty || o.matrixWorldNeedsUpdate;
    if (o.matrixAutoUpdate) {
      let c = o.__tc;
      const p = o.position;
      const q = o.quaternion;
      const s = o.scale;
      if (!c) {
        c = o.__tc = new Float64Array(10);
        c[0] = NaN;
      }
      if (c[0] !== p.x || c[1] !== p.y || c[2] !== p.z || c[3] !== q.x || c[4] !== q.y || c[5] !== q.z || c[6] !== q.w || c[7] !== s.x || c[8] !== s.y || c[9] !== s.z) {
        const first = c[0] !== c[0];
        c[0] = p.x;
        c[1] = p.y;
        c[2] = p.z;
        c[3] = q.x;
        c[4] = q.y;
        c[5] = q.z;
        c[6] = q.w;
        c[7] = s.x;
        c[8] = s.y;
        c[9] = s.z;
        o.matrix.compose(p, q, s);
        dirty = true;
        if (!first) moved(o);
      }
    } else {
      // ชิ้นที่โค้ดตั้ง matrix เอง: ตรวจว่าค่าเปลี่ยนไหม
      const e = o.matrix.elements;
      let c = o.__mc;
      if (!c) {
        c = o.__mc = new Float32Array(16);
        c[0] = NaN;
      }
      for (let i = 0; i < 16; i++)
        if (c[i] !== e[i]) {
          const first = c[0] !== c[0];
          c.set(e);
          dirty = true;
          if (!first) moved(o);
          break;
        }
    }
    if (dirty && o.matrixWorldAutoUpdate) {
      if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
      else o.matrixWorld.copy(o.matrix);
      o.matrixWorldNeedsUpdate = false;
    }
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) update(ch[i] as Tracked, dirty);
  }
  function guard() {
    frame++;
    if (pending.length) {
      const t0 = performance.now();
      while (pending.length && performance.now() - t0 < 3) pending.shift()!();
    }
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (!b.active) continue;
      // ชิ้นเดิมถูกถอดออกจากกลุ่ม (เช่น สร้างหมู่บ้านใหม่) หรือก้อนรวมหลุดจากฉาก
      if (!b.merged.parent) {
        unbatch(b);
        continue;
      }
      if ((frame + i) % 8 === 0) {
        for (let j = 0; j < b.members.length; j++) {
          let p: THREE.Object3D | null = b.members[j].parent;
          while (p && p !== b.root) p = p.parent;
          if (!p) {
            unbatch(b);
            break;
          }
        }
        // สีหรือความทึบของวัสดุที่ถูกเก็บลงจุดยอดเปลี่ยน
        if (b.active)
          for (const w of b.watch)
            if (liveSnap(w.mat) !== w.snap) {
              unbatch(b);
              break;
            }
      }
    }
  }
  // renderer เรียก scene.updateMatrixWorld() ก่อนวาดทุกครั้ง แทนที่ด้วยแบบตรวจการเปลี่ยนแปลง
  (scene as THREE.Object3D).updateMatrixWorld = function (force?: boolean) {
    guard();
    update(scene as Tracked, Boolean(force));
  };

  // ---------- 2) รวมชิ้นนิ่ง ----------
  const baseBeforeRender = THREE.Object3D.prototype.onBeforeRender;
  const inv = new THREE.Matrix4();
  const rel = new THREE.Matrix4();

  // เก็บค่าสีของวัสดุตอนเริ่ม ไว้เทียบว่าวัสดุไหนมีแอนิเมชันสี (จะไม่ย้ายสีไปไว้ที่จุดยอด)
  function watch(roots: THREE.Object3D[]) {
    for (const r of roots)
      r.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m && !Array.isArray(m) && !startSnap.has(m)) startSnap.set(m, liveSnap(m));
      });
  }

  // ทำให้ปิด/เปิดการแสดงผลของกลุ่มที่ครอบอยู่ยังทำงาน: ถ้าโค้ดเปลี่ยนค่า ให้แยกก้อนที่เกี่ยวข้อง
  function holdAncestor(a: Tracked, b: Bucket) {
    if (!a.__holds) {
      a.__holds = new Set();
      let want = a.visible;
      Object.defineProperty(a, "visible", {
        configurable: true,
        get: () => want,
        set: (v: boolean) => {
          if (v !== want) {
            want = v;
            a.__holds?.forEach(unbatch);
          }
        },
      });
    }
    a.__holds.add(b);
  }

  function prepGeometry(m: THREE.Mesh, bake: boolean, keepUv: boolean) {
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (bake) {
      const col = new Float32Array(n * 3);
      const src = mat.vertexColors && g.attributes.color ? g.attributes.color : null;
      const c = mat.color ?? new THREE.Color(1, 1, 1);
      for (let i = 0; i < n; i++) {
        col[i * 3] = c.r * (src ? src.getX(i) : 1);
        col[i * 3 + 1] = c.g * (src ? src.getY(i) : 1);
        col[i * 3 + 2] = c.b * (src ? src.getZ(i) : 1);
      }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k === "position" || k === "normal") continue;
      if (k === "uv" && keepUv) continue;
      if (k === "color" && (bake || mat.vertexColors)) continue;
      g.deleteAttribute(k);
    }
    g.morphAttributes = {};
    g.clearGroups();
    g = g.applyMatrix4(rel);
    return g;
  }

  function batch(roots: THREE.Object3D[], exclude?: (o: THREE.Object3D) => boolean) {
    type Cand = { m: THREE.Mesh & Tracked; ancestors: Tracked[]; sub: THREE.Object3D; bake: boolean };
    const groups = new Map<string, Cand[]>();
    const now = performance.now();
    for (const root of roots) {
      root.updateMatrixWorld(true);
      // sub = กลุ่มที่ก้อนรวมจะไปอยู่: ปกติคือกลุ่มราก แต่ถ้าเจอกลุ่มที่ขยับทั้งกลุ่ม (ตู้รถไฟ ชิงช้าสวรรค์)
      // ชิ้นข้างในที่นิ่งเมื่อเทียบกับกลุ่มนั้นจะรวมเป็นก้อนเดียวที่ขยับไปพร้อมกลุ่ม
      const walk = (o: THREE.Object3D, chain: Tracked[], sub: THREE.Object3D) => {
        for (const c of o.children) {
          const t = c as Tracked;
          if (t.__nob || !t.visible || t.userData.noBatch || exclude?.(t)) continue;
          const moving = t.__movedAt !== undefined && now - t.__movedAt < 3500;
          const m = t as THREE.Mesh & Tracked;
          if (m.isMesh && !m.children.length) {
            if (moving) continue;
            if ((m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) continue;
            if (m.__bucket || Array.isArray(m.material) || m.morphTargetInfluences || m.onBeforeRender !== baseBeforeRender) continue;
            const g = m.geometry;
            if (!g?.attributes?.position || g.drawRange.count !== Infinity) continue; // กลุ่มย่อยของ geometry (เช่น กล่อง 6 หน้า) ไม่มีผลเมื่อใช้วัสดุเดียว
            const mat = m.material as THREE.Material;
            const uv = usesUv(mat);
            if (uv && !g.attributes.uv) continue;
            // ย้ายสีไปไว้ที่จุดยอดได้เฉพาะวัสดุที่สีไม่เปลี่ยนตั้งแต่เริ่ม
            const stable = startSnap.get(mat) === liveSnap(mat);
            const bake = stable && "color" in mat && !(mat as unknown as THREE.ShaderMaterial).isShaderMaterial;
            const sig = bake ? materialSig(mat) : `exact:${mat.uuid}`;
            const key = [sub.uuid, sig, m.castShadow, m.receiveShadow, m.renderOrder, m.layers.mask, m.frustumCulled, uv ? "uv" : ""].join("#");
            const arr = groups.get(key);
            const cand = { m, ancestors: chain, sub, bake };
            if (arr) arr.push(cand);
            else groups.set(key, [cand]);
          } else if (!(t as THREE.Points).isPoints && !(t as THREE.Sprite).isSprite && !(t as unknown as THREE.InstancedMesh).isInstancedMesh) {
            if (moving) walk(t, [], t);
            else walk(t, [...chain, t], sub);
          }
        }
      };
      walk(root, [], root);
    }

    const single = { exact: 0, sig: 0 };
    const collected = now;
    // รวมทีละก้อนในแต่ละเฟรม (งบเวลา ~3ms) แทนการรวมทั้งหมดรวดเดียว จะได้ไม่สะดุดบนมือถือ
    for (const cands of groups.values()) {
      if (cands.length < 2) {
        if (cands[0].bake) single.sig++;
        else single.exact++;
        continue;
      }
      pending.push(() => {
        const root = cands[0].sub;
        inv.copy(root.matrixWorld).invert();
        const bake = cands[0].bake;
        const keepUv = usesUv(cands[0].m.material as THREE.Material);
        const geos: THREE.BufferGeometry[] = [];
        const ok: Cand[] = [];
        for (const c of cands) {
          // ระหว่างรอคิว ชิ้นนั้นอาจถูกขยับ ซ่อน หรือรวมไปแล้ว
          if (c.m.__bucket || c.m.__nob || !c.m.visible || (c.m.__movedAt ?? 0) > collected || c.ancestors.some((a) => (a.__movedAt ?? 0) > collected || !a.visible)) continue;
          rel.multiplyMatrices(inv, c.m.matrixWorld);
          if (rel.determinant() < 0) return; // กลับด้านแล้วหน้าตัดจะผิด
          geos.push(prepGeometry(c.m, bake, keepUv));
          ok.push(c);
        }
        if (ok.length < 2) return;
        let geo: THREE.BufferGeometry | null = null;
        try {
          geo = mergeGeometries(geos, false);
        } catch {
          geo = null;
        }
        geos.forEach((g) => g !== geo && g.dispose());
        if (!geo) return;
        geo.computeBoundingSphere();
        const first = ok[0].m;
        let material = first.material as THREE.Material;
        if (bake) {
          material = material.clone();
          (material as THREE.MeshStandardMaterial).color?.set(0xffffff);
          (material as THREE.MeshStandardMaterial).vertexColors = true;
        }
        const mesh = new THREE.Mesh(geo, material);
        mesh.name = "batched";
        mesh.castShadow = first.castShadow;
        mesh.receiveShadow = first.receiveShadow;
        mesh.renderOrder = first.renderOrder;
        mesh.layers.mask = first.layers.mask;
        mesh.frustumCulled = first.frustumCulled;
        mesh.userData.noBatch = true;
        const b: Bucket = {
          root,
          merged: mesh,
          members: ok.map((c) => c.m),
          watch: bake ? [...new Set(ok.map((c) => c.m.material as THREE.Material))].map((mat) => ({ mat, snap: liveSnap(mat) })) : [],
          ownMaterial: bake,
          active: true,
        };
        root.add(mesh);
        for (const c of ok) {
          const m = c.m;
          m.__bucket = b;
          for (const a of c.ancestors) holdAncestor(a, b);
          // ซ่อนชิ้นเดิมระหว่างที่ก้อนรวมทำงาน ถ้าโค้ดเปลี่ยนการแสดงผลหรือวัสดุ ให้แยกก้อนกลับ
          let want = m.visible;
          let mat = m.material;
          Object.defineProperty(m, "visible", {
            configurable: true,
            get: () => (b.active ? false : want),
            set: (v: boolean) => {
              if (v !== want) {
                want = v;
                unbatch(b);
              }
            },
          });
          Object.defineProperty(m, "material", {
            configurable: true,
            get: () => mat,
            set: (v) => {
              if (v !== mat) {
                mat = v;
                unbatch(b);
              }
            },
          });
        }
        buckets.push(b);
        stat.buckets++;
        stat.meshes += ok.length;
      });
    }
    return { queued: pending.length, single };
  }

  return {
    watch,
    batch,
    stats: () => ({ buckets: buckets.length, active: buckets.filter((b) => b.active).length, meshes: stat.meshes, pending: pending.length }),
  };
}
