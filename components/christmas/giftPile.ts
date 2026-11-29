// กองของขวัญจากผู้เล่นใต้ต้นคริสต์มาส: วางเป็นสองวงรอบผ้าคลุมโคน (ใหม่สุด 48 กล่อง)
// รวมชิ้นตามวัสดุ (กระดาษ 8 + ริบบิ้น 6) จึงวาดไม่กี่ครั้งแม้มีหลายสิบกล่อง กล่องใหม่ตกลงมาเด้งก่อนเข้ากอง
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GIFT_PAPERS, GIFT_RIBBONS, type GiftRecord } from "@/lib/christmas/giftSpec";
import { buildGift, BOX_DIM } from "./giftModel";
import { paperTexture } from "./giftPaper";

// ของขวัญที่มากับต้นไม้ (treeModel) ห้ามวางทับ
const BUILT_IN: [number, number, number][] = [
  [1.3, 0.55, 0.38],
  [-1.15, 1.0, 0.33],
  [0.35, 1.7, 0.28],
  [-1.55, -0.35, 0.36],
  [0.75, -1.4, 0.3],
  [1.7, -0.45, 0.26],
  [-0.55, -1.62, 0.26],
  [1.75, 0.2, 0.22],
  [-1.75, 0.45, 0.24],
  [-0.35, 1.85, 0.2],
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

// จุดวางทั้งหมด เรียงจากด้านหน้า (ฝั่งกล้องเริ่มต้น +z) ไล่ออกไปสองข้าง ของใหม่จึงเห็นก่อน
function buildSlots() {
  const out: { x: number; z: number }[] = [];
  for (const [r, n] of [
    [2.18, 22],
    [2.66, 28],
  ] as [number, number][]) {
    for (let k = 0; k < n; k++) {
      const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / n);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (BUILT_IN.some(([bx, bz, s]) => Math.hypot(x - bx, z - bz) < s / 2 + 0.24)) continue;
      out.push({ x, z });
    }
  }
  return out;
}
const SLOTS = buildSlots();

export type GiftPile = {
  group: THREE.Group;
  set: (gifts: GiftRecord[], dropId?: string) => void;
  pick: (raycaster: THREE.Raycaster) => GiftRecord | null;
  spotOf: (id: string) => THREE.Vector3 | null;
  update: (dt: number) => void;
  dispose: () => void;
};

export function buildGiftPile(): GiftPile {
  const group = new THREE.Group();
  group.name = "gift-pile";
  const paperMats = GIFT_PAPERS.map((_, i) => new THREE.MeshStandardMaterial({ map: paperTexture(i, 128), roughness: 0.5 }));
  const ribbonMats = GIFT_RIBBONS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.35 }));
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitGeo = new THREE.BoxGeometry(0.5, 0.55, 0.5).translate(0, 0.27, 0);
  let merged: THREE.Mesh[] = [];
  let hits: THREE.Mesh[] = [];
  let list: GiftRecord[] = [];
  let pos = new Map<string, THREE.Vector3>();
  let drop: { id: string; obj: THREE.Group; t: number; to: THREE.Vector3; rot: number } | null = null;

  function clear() {
    for (const m of merged) {
      group.remove(m);
      m.geometry.dispose();
    }
    for (const h of hits) group.remove(h);
    merged = [];
    hits = [];
  }

  function rebuild(skip?: string) {
    clear();
    const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const tmp = new THREE.Group();
    // จุดของแต่ละกล่องมาจาก id (ชนกันก็ขยับไปจุดว่างถัดไป) ไล่จากเก่าไปใหม่ กล่องเดิมจึงไม่ย้ายที่เมื่อมีกล่องใหม่
    const shown = list.slice(0, SLOTS.length).sort((a, b) => a.createdAt - b.createdAt);
    pos = new Map();
    const used = new Set<number>();
    shown.forEach((g) => {
      let i = Math.floor(hash(g.id) * SLOTS.length);
      while (used.has(i)) i = (i + 1) % SLOTS.length;
      used.add(i);
      const slot = SLOTS[i];
      const p = new THREE.Vector3(slot.x, 0.03, slot.z);
      pos.set(g.id, p);
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.copy(p);
      hit.userData.pileGiftId = g.id;
      group.add(hit);
      hits.push(hit);
      if (g.id === skip) return;
      const parts = buildGift(g, false, { paper: paperMats[g.paper] ?? paperMats[0], ribbon: ribbonMats[g.ribbon] ?? ribbonMats[0] });
      parts.root.position.copy(p);
      parts.root.rotation.y = hash(g.id) * Math.PI * 2;
      // กล่องแบนยาวหมุนให้ขนานกับวงโคนต้น ดูเป็นระเบียบ
      if (g.box === "flat") parts.root.rotation.y = Math.atan2(slot.x, slot.z) + Math.PI / 2;
      tmp.add(parts.root);
    });
    tmp.updateMatrixWorld(true);
    tmp.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
      const mat = m.material as THREE.Material;
      const arr = buckets.get(mat) ?? [];
      arr.push(g);
      buckets.set(mat, arr);
      if (m.geometry !== g) m.geometry.dispose();
    });
    for (const [mat, geos] of buckets) {
      const g = mergeGeometries(geos, false);
      geos.forEach((x) => x.dispose());
      if (!g) continue;
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      merged.push(mesh);
    }
  }

  return {
    group,
    set: (gifts, dropId) => {
      const same = gifts.length === list.length && gifts.every((g, i) => g.id === list[i]?.id);
      if (same && !dropId) return;
      list = gifts;
      if (dropId && gifts.some((g) => g.id === dropId)) {
        rebuild(dropId);
        const g = gifts.find((x) => x.id === dropId)!;
        const parts = buildGift(g, true);
        const to = pos.get(dropId)!.clone();
        parts.root.position.set(to.x, 3.4, to.z);
        if (drop) group.remove(drop.obj);
        drop = { id: dropId, obj: parts.root, t: 0, to, rot: hash(dropId) * Math.PI * 2 };
        group.add(parts.root);
      } else if (!drop) rebuild();
    },
    pick: (raycaster) => {
      const hit = raycaster.intersectObjects(hits, false)[0];
      const id = hit?.object.userData.pileGiftId as string | undefined;
      return id ? (list.find((g) => g.id === id) ?? null) : null;
    },
    spotOf: (id) => pos.get(id)?.clone() ?? null,
    update: (dt) => {
      if (!drop) return;
      // ตกลงมาหมุนช้า ๆ เด้งบนพื้นสองครั้ง แล้วรวมเข้ากอง
      drop.t += dt;
      const T = 0.9;
      const k = Math.min(1, drop.t / T);
      const bounce = k < 1 ? 3.4 * (1 - k) * (1 - k) : 0;
      const after = Math.max(0, drop.t - T);
      const hop = after < 0.5 ? Math.abs(Math.sin(after * Math.PI * 2)) * 0.18 * (1 - after / 0.5) : 0;
      drop.obj.position.set(drop.to.x, drop.to.y + bounce + hop, drop.to.z);
      drop.obj.rotation.y = drop.rot + (1 - k) * 4;
      const sq = after < 0.5 ? 1 - Math.sin(after * Math.PI * 4) * 0.08 * (1 - after / 0.5) : 1;
      drop.obj.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      if (drop.t > T + 0.7) {
        group.remove(drop.obj);
        drop.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        drop = null;
        rebuild();
      }
    },
    dispose: () => {
      clear();
      [...paperMats, ...ribbonMats, hitMat].forEach((m) => m.dispose());
      hitGeo.dispose();
    },
  };
}

export const giftBoxHeight = (g: GiftRecord) => BOX_DIM[g.box][1];
