// ป้ายลอยและพื้นที่แตะของสถานที่ในลาน (บ้านซานต้า ลานสเก็ต หอดูดาว)
// ป้ายเป็นภาพเรืองแสงลอยขึ้นลงเบา ๆ มองเห็นจากไกล แตะที่ป้ายหรือตัวสถานที่เพื่อเข้าไป
import * as THREE from "three";
import { PLAZA_FEATURES } from "@/lib/christmas/layout";
import { OBS_POS, OBS_TOP } from "./observatory";

export type ZoneKind = "santa" | "rink" | "observatory" | "ferris" | "carousel" | "market";
export const ZONE_INFO: Record<ZoneKind, { title: string; sub: string; icon: string }> = {
  santa: { title: "บ้านซานต้า", sub: "ห่อของขวัญวางใต้ต้น", icon: "gift" },
  rink: { title: "ลานสเก็ต", sub: "ไถลเล่น เก็บดาว", icon: "skate" },
  observatory: { title: "หอดูดาว", sub: "นับถอยหลังคืนคริสต์มาส", icon: "scope" },
  ferris: { title: "ชิงช้าสวรรค์", sub: "ขึ้นไปชมวิวทั้งลาน", icon: "ferris" },
  carousel: { title: "ม้าหมุน", sub: "คว้าห่วงทองแลกเหรียญ", icon: "carousel" },
  market: { title: "ตลาดคริสต์มาส", sub: "แลกสิทธิ์แขวนด้วยเหรียญ", icon: "market" },
};

// ไอคอนเส้นเรียบ ๆ บนวงกลมทอง (ไม่ใช้อีโมจิ เพราะแต่ละเครื่องแสดงไม่เหมือนกัน)
function drawIcon(g: CanvasRenderingContext2D, kind: string, cx: number, cy: number) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = "#2a1d10";
  g.fillStyle = "#2a1d10";
  g.lineWidth = 6;
  g.lineJoin = "round";
  g.lineCap = "round";
  if (kind === "gift") {
    g.strokeRect(-20, -6, 40, 28);
    g.strokeRect(-24, -16, 48, 11);
    g.beginPath();
    g.moveTo(0, -16);
    g.lineTo(0, 22);
    g.stroke();
    g.beginPath();
    g.ellipse(-9, -22, 9, 6, -0.4, 0, Math.PI * 2);
    g.ellipse(9, -22, 9, 6, 0.4, 0, Math.PI * 2);
    g.stroke();
  } else if (kind === "market") {
    // กระโจมร้านค้า: หลังคาสามเหลี่ยมกับเคาน์เตอร์
    g.beginPath();
    g.moveTo(-24, -4);
    g.lineTo(0, -20);
    g.lineTo(24, -4);
    g.closePath();
    g.stroke();
    g.strokeRect(-18, -4, 36, 22);
    g.beginPath();
    g.moveTo(-18, 6);
    g.lineTo(18, 6);
    g.stroke();
  } else if (kind === "ferris") {
    g.beginPath();
    g.arc(0, -6, 19, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.moveTo(0, -6);
      g.lineTo(Math.cos(a) * 19, -6 + Math.sin(a) * 19);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-13, 24);
    g.lineTo(0, -6);
    g.lineTo(13, 24);
    g.stroke();
    g.beginPath();
    g.arc(0, -6, 4, 0, Math.PI * 2);
    g.fill();
  } else if (kind === "carousel") {
    // ไอคอนม้าหมุน: หลังคาทรงกรวย เสากลาง และห่วงทองที่คว้า
    g.beginPath();
    g.moveTo(-22, -4);
    g.lineTo(0, -26);
    g.lineTo(22, -4);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(-22, -4);
    g.lineTo(22, -4);
    g.moveTo(0, -26);
    g.lineTo(0, 22);
    g.moveTo(-16, 22);
    g.lineTo(16, 22);
    g.stroke();
    for (const x of [-11, 11]) {
      g.beginPath();
      g.moveTo(x, -4);
      g.lineTo(x, 16);
      g.stroke();
    }
    g.beginPath();
    g.arc(0, -30, 4, 0, Math.PI * 2);
    g.fill();
  } else if (kind === "skate") {
    g.beginPath();
    g.moveTo(-14, -24);
    g.lineTo(-14, 6);
    g.lineTo(16, 6);
    g.quadraticCurveTo(22, 6, 22, 0);
    g.lineTo(6, -6);
    g.lineTo(4, -24);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(-22, 18);
    g.lineTo(20, 18);
    g.quadraticCurveTo(28, 18, 26, 10);
    g.stroke();
    for (const x of [-8, 12]) {
      g.beginPath();
      g.moveTo(x, 6);
      g.lineTo(x, 18);
      g.stroke();
    }
  } else {
    g.rotate(-0.55);
    g.strokeRect(-24, -9, 40, 18);
    g.strokeRect(16, -11, 10, 22);
    g.rotate(0.55);
    g.beginPath();
    g.moveTo(-4, 8);
    g.lineTo(-14, 26);
    g.moveTo(-4, 8);
    g.lineTo(6, 26);
    g.stroke();
    g.beginPath();
    g.arc(18, -26, 4, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function labelTexture(title: string, sub: string, icon: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 176;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(14,28,22,0.82)";
  g.beginPath();
  g.roundRect(8, 8, 496, 124, 62);
  g.fill();
  g.strokeStyle = "rgba(242,210,122,0.9)";
  g.lineWidth = 4;
  g.stroke();
  // หางชี้ลง
  g.fillStyle = "rgba(14,28,22,0.82)";
  g.beginPath();
  g.moveTo(236, 130);
  g.lineTo(276, 130);
  g.lineTo(256, 166);
  g.closePath();
  g.fill();
  g.beginPath();
  g.arc(72, 70, 44, 0, Math.PI * 2);
  g.fillStyle = "#f2c25a";
  g.fill();
  drawIcon(g, icon, 72, 70);
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillStyle = "#fbf3dc";
  g.font = "700 46px 'Noto Sans Thai','Sarabun',sans-serif";
  g.fillText(title, 134, 56);
  g.fillStyle = "#f2d27a";
  g.font = "500 28px 'Noto Sans Thai','Sarabun',sans-serif";
  g.fillText(sub, 136, 102);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export type ZoneMarkers = {
  group: THREE.Group;
  hits: THREE.Object3D[];
  pick: (raycaster: THREE.Raycaster) => ZoneKind | null;
  setEnabled: (on: Record<ZoneKind, boolean>) => void;
  setHidden: (kind: ZoneKind | null) => void; // ซ่อนป้ายของที่กำลังอยู่ (ไม่บังจอ)
  center: (kind: ZoneKind) => THREE.Vector3;
  update: (t: number, camera: THREE.Camera) => void;
  dispose: () => void;
};

export function buildZoneMarkers(): ZoneMarkers {
  const group = new THREE.Group();
  group.name = "zone-markers";
  const stable = PLAZA_FEATURES.find((f) => f.kind === "stable")!;
  const rink = PLAZA_FEATURES.find((f) => f.kind === "rink")!;
  const ferris = PLAZA_FEATURES.find((f) => f.kind === "ferris")!;
  const carousel = PLAZA_FEATURES.find((f) => f.kind === "carousel")!;
  const market = PLAZA_FEATURES.find((f) => f.kind === "market")!;
  const centers: Record<ZoneKind, THREE.Vector3> = {
    santa: new THREE.Vector3(stable.x, 0, stable.z),
    rink: new THREE.Vector3(rink.x, 0, rink.z),
    observatory: OBS_POS.clone(),
    ferris: new THREE.Vector3(ferris.x, 0, ferris.z),
    carousel: new THREE.Vector3(carousel.x, 0, carousel.z),
    market: new THREE.Vector3(market.x, 0, market.z),
  };
  const labelY: Record<ZoneKind, number> = { santa: 5.2, rink: 5.2, observatory: OBS_TOP + 9.5, ferris: 18.6, carousel: 13.6, market: 5.0 }; // ลานสเก็ตใหญ่ขึ้น ป้ายต้องลอยสูงขึ้นตาม
  const scale: Record<ZoneKind, number> = { santa: 1, rink: 1, observatory: 3.2, ferris: 1.8, carousel: 1.7, market: 1 };
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const items = (Object.keys(centers) as ZoneKind[]).map((k) => {
    const info = ZONE_INFO[k];
    const tex = labelTexture(info.title, info.sub, info.icon);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    sp.scale.set(3.0 * scale[k], 1.03 * scale[k], 1);
    sp.position.copy(centers[k]).setY(labelY[k]);
    sp.userData.zoneKind = k;
    sp.renderOrder = 6;
    group.add(sp);
    // พื้นที่แตะ: ตัวสถานที่ (หอดูดาวมีของตัวเอง ส่งมาจากภายนอก)
    let vol: THREE.Mesh | null = null;
    if (k !== "observatory") {
      const vg =
        k === "santa"
          ? new THREE.CylinderGeometry(3.6, 3.6, 4.2, 16).translate(0, 2.1, 0)
          : k === "market"
            ? new THREE.CylinderGeometry(4.6, 4.6, 3.2, 16).translate(0, 1.6, 0)
            : k === "ferris"
            ? new THREE.CylinderGeometry(7.2, 7.2, 17, 16).translate(0, 8.5, 0) // ชิงช้าสูง ต้องแตะที่ตัวล้อได้ด้วย
            : k === "carousel"
            ? new THREE.CylinderGeometry(9.2, 9.2, 11.5, 16).translate(0, 5.7, 0)
            : new THREE.CylinderGeometry(5.3, 5.3, 1.4, 20).translate(0, 0.7, 0);
      vol = new THREE.Mesh(vg, hitMat);
      vol.position.copy(centers[k]);
      vol.userData.zoneKind = k;
      group.add(vol);
    }
    return { k, sp, vol, tex, on: true };
  });
  let hidden: ZoneKind | null = null;
  const hits: THREE.Object3D[] = [];
  const refreshHits = () => {
    hits.length = 0;
    for (const it of items) if (it.on) hits.push(it.sp, ...(it.vol ? [it.vol] : []));
  };
  refreshHits();
  return {
    group,
    hits,
    pick: (raycaster) => {
      const h = raycaster.intersectObjects(hits, false)[0];
      return (h?.object.userData.zoneKind as ZoneKind | undefined) ?? null;
    },
    setEnabled: (on) => {
      for (const it of items) {
        it.on = on[it.k];
        it.sp.visible = it.on && hidden !== it.k;
      }
      refreshHits();
    },
    setHidden: (kind) => {
      hidden = kind;
      for (const it of items) it.sp.visible = it.on && hidden !== it.k;
    },
    center: (k) => centers[k].clone(),
    update: (t, camera) => {
      for (const it of items) {
        if (!it.sp.visible) continue;
        it.sp.position.y = labelY[it.k] + Math.sin(t * 1.6 + it.k.length) * 0.12 * scale[it.k];
        // ใกล้มากจางลง ไม่บังสถานที่
        const d = camera.position.distanceTo(it.sp.position);
        (it.sp.material as THREE.SpriteMaterial).opacity = Math.min(1, Math.max(0, (d - 3.5) / 4));
      }
    },
    dispose: () => {
      for (const it of items) {
        it.tex.dispose();
        it.sp.material.dispose();
        it.vol?.geometry.dispose();
      }
      hitMat.dispose();
    },
  };
}
