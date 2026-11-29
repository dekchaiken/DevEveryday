// แบบจำลองกล่องของขวัญ: กล่อง 4 แบบ กระดาษห่อ ริบบิ้นไขว้ และโบว์ 3 แบบ
// ใช้ทั้งในโรงงานห่อของขวัญ (ชิ้นแยก ขยับได้) และกองใต้ต้น (รวมชิ้นตามวัสดุให้วาดน้อยครั้ง)
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GIFT_RIBBONS, type GiftBow, type GiftBox, type GiftSpec } from "@/lib/christmas/giftSpec";
import { paperTexture } from "./giftPaper";

// ขนาดกล่อง (เมตร) กว้าง สูง ลึก
export const BOX_DIM: Record<GiftBox, [number, number, number]> = {
  cube: [0.36, 0.32, 0.36],
  tall: [0.26, 0.46, 0.26],
  flat: [0.48, 0.18, 0.34],
  round: [0.36, 0.3, 0.36],
};
export const BOX_LABEL: Record<GiftBox, string> = { cube: "ลูกบาศก์", tall: "ทรงสูง", flat: "แบนยาว", round: "กล่องกลม" };
export const BOW_LABEL: Record<GiftBow, string> = { classic: "โบว์คลาสสิก", star: "โบว์ดาว", pom: "ปอมปอม" };

export type GiftParts = {
  root: THREE.Group;
  body: THREE.Mesh;
  lid: THREE.Mesh;
  bandX: THREE.Mesh; // ริบบิ้นแนวซ้ายขวา
  bandZ: THREE.Mesh; // ริบบิ้นแนวหน้าหลัง
  bow: THREE.Group;
  height: number;
};

const LID_H = 0.06;
function bodyGeo(box: GiftBox, w: number, h: number, d: number, fine: boolean) {
  if (box === "round") return new THREE.CylinderGeometry(w / 2, w / 2, h - LID_H * 0.5, fine ? 40 : 18).translate(0, (h - LID_H * 0.5) / 2, 0);
  return new RoundedBoxGeometry(w, h - LID_H * 0.5, d, fine ? 3 : 1, 0.012).translate(0, (h - LID_H * 0.5) / 2, 0);
}
function lidGeo(box: GiftBox, w: number, h: number, d: number, fine: boolean) {
  if (box === "round") return new THREE.CylinderGeometry(w / 2 + 0.014, w / 2 + 0.014, LID_H, fine ? 40 : 18).translate(0, h - LID_H / 2, 0);
  return new RoundedBoxGeometry(w + 0.026, LID_H, d + 0.026, fine ? 3 : 1, 0.012).translate(0, h - LID_H / 2, 0);
}
// แถบริบบิ้นพาดผ่านบน-ข้าง (หนาเล็กน้อยกว่ากล่องจึงไม่จม)
function bandGeo(box: GiftBox, w: number, h: number, d: number, axis: "x" | "z") {
  const t = 0.004;
  const bw = Math.min(w, d) * 0.16;
  const span = axis === "x" ? w : d;
  const other = axis === "x" ? d : w;
  void other;
  const parts: THREE.BufferGeometry[] = [];
  const lidW = (box === "round" ? w : span) + 0.034;
  // บนฝา
  parts.push(new THREE.BoxGeometry(axis === "x" ? lidW : bw, t, axis === "x" ? bw : lidW).translate(0, h + t / 2, 0));
  // สองข้าง
  for (const sgn of [-1, 1]) {
    const off = (lidW / 2 + t / 2) * sgn;
    parts.push(new THREE.BoxGeometry(axis === "x" ? t : bw, h, axis === "x" ? bw : t).translate(axis === "x" ? off : 0, h / 2, axis === "x" ? 0 : off));
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()), false)!;
}
function bowGroup(kind: GiftBow, mat: THREE.Material, scale: number, fine: boolean) {
  const g = new THREE.Group();
  const seg = fine ? 20 : 8;
  if (kind === "classic") {
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, fine ? 10 : 5, seg), mat);
      loop.scale.set(1.25, 0.8, 0.6);
      loop.position.set(s * 0.048, 0.032, 0);
      loop.rotation.set(0, 0, s * 0.45);
      g.add(loop);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.09), mat);
      tail.position.set(s * 0.03, 0.004, 0.05);
      tail.rotation.y = s * 0.5;
      g.add(tail);
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, seg, Math.max(4, seg / 2)), mat).translateY(0.02));
  } else if (kind === "star") {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 0.032 : 0.075;
      if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    sh.closePath();
    const st = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: fine, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }), mat);
    st.rotation.x = -Math.PI / 2;
    st.position.y = 0.006;
    g.add(st);
  } else {
    // ปอมปอม: ริบบิ้นม้วนหลายวงเรียงเป็นพุ่ม
    for (let i = 0; i < (fine ? 9 : 5); i++) {
      const a = (i / (fine ? 9 : 5)) * Math.PI * 2;
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, fine ? 8 : 4, seg), mat);
      curl.position.set(Math.cos(a) * 0.026, 0.03 + (i % 2) * 0.012, Math.sin(a) * 0.026);
      curl.rotation.set(Math.PI / 2 - 0.6, a, 0);
      g.add(curl);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

// สร้างของขวัญหนึ่งกล่อง (fine = รายละเอียดสูงสำหรับโรงงาน)
export function buildGift(spec: Pick<GiftSpec, "box" | "paper" | "ribbon" | "bow">, fine: boolean, mats?: { paper?: THREE.Material; ribbon?: THREE.Material }): GiftParts {
  const [w, h, d] = BOX_DIM[spec.box];
  const paper = mats?.paper ?? new THREE.MeshPhysicalMaterial({ map: paperTexture(spec.paper, fine ? 512 : 128), roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const ribbon = mats?.ribbon ?? new THREE.MeshStandardMaterial({ color: GIFT_RIBBONS[spec.ribbon] ?? GIFT_RIBBONS[0], roughness: 0.28, metalness: 0.35 });
  const root = new THREE.Group();
  const body = new THREE.Mesh(bodyGeo(spec.box, w, h, d, fine), paper);
  const lid = new THREE.Mesh(lidGeo(spec.box, w, h, d, fine), paper);
  const bandX = new THREE.Mesh(bandGeo(spec.box, w, h, d, "x"), ribbon);
  const bandZ = new THREE.Mesh(bandGeo(spec.box, w, h, d, "z"), ribbon);
  const bow = bowGroup(spec.bow, ribbon, Math.min(w, d) / 0.36, fine);
  bow.position.y = h + 0.004;
  for (const m of [body, lid, bandX, bandZ]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  root.add(body, lid, bandX, bandZ, bow);
  return { root, body, lid, bandX, bandZ, bow, height: h };
}
