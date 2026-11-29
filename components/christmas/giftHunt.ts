// ล่าของขวัญประจำวัน: กล่องของขวัญเล็ก ๆ 5 กล่องซ่อนอยู่ทั่วลาน ตำแหน่งเปลี่ยนทุกวัน (และต่างกันในแต่ละห้อง)
// กล่องลอยหมุนช้า ๆ มีแสงเรืองจาง ๆ ให้สังเกตเห็นเมื่อมองดี ๆ แตะเพื่อเก็บ
import * as THREE from "three";
import { avenueDist, inZone, PLAZA_FEATURES } from "@/lib/christmas/layout";

const FEATURE_NAME: Record<string, string> = {
  ferris: "ชิงช้าสวรรค์",
  carousel: "ม้าหมุน",
  rink: "ลานสเก็ตน้ำแข็ง",
  market: "ตลาดคริสต์มาส",
  gifts: "กองของขวัญยักษ์",
  globe: "ลูกแก้วหิมะยักษ์",
  stable: "คอกกวางเรนเดียร์",
  garden: "สวนไฟ",
};
// ชื่อย่านในลาน ใช้บอกเบาะแสว่ากล่องของขวัญซ่อนอยู่แถวไหน
export function areaName(x: number, z: number): string {
  const r = Math.hypot(x, z);
  if (r < 12) return "รอบ ๆ ต้นคริสต์มาส";
  if (inZone(x, z, 3)) return "ในหมู่บ้านการ์ดอวยพร";
  let best: { kind: string; d: number } | null = null;
  for (const f of PLAZA_FEATURES) {
    const d = Math.hypot(x - f.x, z - f.z) - f.r;
    if (d < 9 && (!best || d < best.d)) best = { kind: f.kind, d };
  }
  if (best) return `ใกล้${FEATURE_NAME[best.kind] ?? "เครื่องเล่น"}`;
  if (avenueDist(x, z) < 4) return "ริมถนนไฟ";
  if (r > 46) return "ริมทางรถไฟรอบลาน";
  return "ลานหิมะระหว่างทาง";
}

const COLORS = [0xc8323f, 0x2f8a5a, 0x3f74b8, 0xd9a93a, 0x8b5cf6];
const RIBBON = [0xf5e6b8, 0xf6f1e6, 0xf5c542, 0xc8323f, 0xf6f1e6];

export type GiftHunt = {
  group: THREE.Group;
  place: (spots: { x: number; z: number }[], found: number[]) => void;
  pick: (raycaster: THREE.Raycaster) => number | null;
  collect: (i: number) => THREE.Vector3 | null; // คืนตำแหน่งไว้ทำประกาย
  positions: () => { x: number; z: number; found: boolean }[];
  update: (t: number, dt: number) => void;
  dispose: () => void;
};

export function buildGiftHunt(opts: { glowTex: THREE.Texture }): GiftHunt {
  const group = new THREE.Group();
  group.name = "gift-hunt";
  const box = new THREE.BoxGeometry(0.44, 0.38, 0.44);
  const lid = new THREE.BoxGeometry(0.5, 0.1, 0.5);
  const band1 = new THREE.BoxGeometry(0.46, 0.4, 0.09);
  const band2 = new THREE.BoxGeometry(0.09, 0.4, 0.46);
  const loop = new THREE.TorusGeometry(0.08, 0.026, 8, 16);
  const hitGeo = new THREE.SphereGeometry(0.75, 8, 6);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const mats: THREE.Material[] = [hitMat];
  type Gift = { root: THREE.Group; spin: THREE.Group; hit: THREE.Mesh; glow: THREE.Sprite; found: boolean; pop: number; x: number; z: number };
  let gifts: Gift[] = [];

  function clear() {
    for (const g of gifts) group.remove(g.root);
    gifts = [];
  }

  function make(i: number, x: number, z: number): Gift {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    const spin = new THREE.Group();
    root.add(spin);
    const bodyMat = new THREE.MeshStandardMaterial({ color: COLORS[i % COLORS.length], roughness: 0.45, metalness: 0.1, emissive: COLORS[i % COLORS.length], emissiveIntensity: 0.18 });
    const ribMat = new THREE.MeshStandardMaterial({ color: RIBBON[i % RIBBON.length], roughness: 0.35, metalness: 0.35 });
    mats.push(bodyMat, ribMat);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y: number, rx = 0, rz = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = y;
      mesh.rotation.set(rx, 0, rz);
      mesh.castShadow = true;
      spin.add(mesh);
      return mesh;
    };
    add(box, bodyMat, 0.19);
    add(lid, bodyMat, 0.41);
    add(band1, ribMat, 0.2);
    add(band2, ribMat, 0.2);
    const l1 = add(loop, ribMat, 0.5, 0, 0.6);
    l1.position.x = -0.07;
    const l2 = add(loop, ribMat, 0.5, 0, -0.6);
    l2.position.x = 0.07;
    const glowMat = new THREE.SpriteMaterial({ map: opts.glowTex, color: 0xffe2a0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    mats.push(glowMat);
    const glow = new THREE.Sprite(glowMat);
    glow.scale.setScalar(1.6);
    glow.position.y = 0.35;
    root.add(glow);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.y = 0.4;
    hit.userData.giftIndex = i;
    root.add(hit);
    group.add(root);
    return { root, spin, hit, glow, found: false, pop: 0, x, z };
  }

  return {
    group,
    place: (spots, found) => {
      clear();
      spots.forEach((p, i) => {
        const g = make(i, p.x, p.z);
        if (found.includes(i)) {
          g.found = true;
          g.root.visible = false;
        }
        gifts.push(g);
      });
    },
    pick: (raycaster) => {
      const live = gifts.filter((g) => !g.found).map((g) => g.hit);
      const hit = raycaster.intersectObjects(live, false)[0];
      return hit ? (hit.object.userData.giftIndex as number) : null;
    },
    collect: (i) => {
      const g = gifts[i];
      if (!g || g.found) return null;
      g.found = true;
      g.pop = 0.0001;
      return new THREE.Vector3(g.x, 0.5, g.z);
    },
    positions: () => gifts.map((g) => ({ x: g.x, z: g.z, found: g.found })),
    update: (t, dt) => {
      gifts.forEach((g, i) => {
        if (!g.root.visible) return;
        if (g.pop > 0) {
          // เก็บแล้ว: เด้งขึ้น หมุนเร็ว แล้วหดหายไป
          g.pop += dt;
          const k = g.pop / 0.7;
          g.spin.position.y = Math.sin(Math.min(1, k) * Math.PI) * 0.8;
          g.spin.rotation.y += dt * 14;
          g.root.scale.setScalar(Math.max(0.001, 1 - Math.max(0, k - 0.4) / 0.6));
          if (k >= 1) g.root.visible = false;
          return;
        }
        g.spin.position.y = 0.06 + Math.sin(t * 2 + i) * 0.05;
        g.spin.rotation.y = t * 0.6 + i;
        (g.glow.material as THREE.SpriteMaterial).opacity = 0.42 + Math.sin(t * 2.4 + i * 1.3) * 0.16;
      });
    },
    dispose: () => {
      clear();
      [box, lid, band1, band2, loop, hitGeo].forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
