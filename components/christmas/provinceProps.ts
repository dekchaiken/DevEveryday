// ของประกอบฉากรอบลานทั้งวง ตามกลิ่นอายของแต่ละจังหวัด: บ้านล้านนา กระต่อบอีสาน ควาย ต้นตาล มะพร้าว เรือหางยาว
// เรือไฟปลาหมึก ตึกแถว ศาลเจ้า มัสยิด ร่มบ่อสร้าง ต้นคริสต์มาสประดับไฟ ฯลฯ
// แต่ละชนิดวาดด้วย InstancedMesh ครั้งเดียว ไม่ว่าจะวางกี่หลัง (1 ครั้งต่อเฟรมต่อชนิด) ไฟทั้งหมดรวมเป็นจุดแสงก้อนเดียวต่อสี
import * as THREE from "three";
import type { SceneKind } from "@/lib/christmas/rooms";
import type { PropKind } from "@/lib/christmas/provinceLandmarks";
import { BELL, BRICK, CREAM, DARKWOOD, FOREST, GOLD, Kit, LATERITE, PRANG, ROOF, WARM, WHITE, WOOD, rng, type Col } from "./provinceLandmarks";

type Light = { x: number; y: number; z: number; c: number };
type Proto = { kit: Kit; lights: Light[]; where: "land" | "water" | "shore" };

const TONE = {
  thatch: [0xc9a46a, 0x7a5a32] as Col,
  leaf: [0x2f6a3a, 0x1a3a22] as Col,
  palm: [0x3a7a3a, 0x1f4a26] as Col,
  trunk: [0x6a4a30, 0x4a3220] as Col,
  red: [0xd23a2a, 0x8a1a14] as Col,
  pastel: [[0xf6c9a0, 0xd89a70], [0xa8d8c8, 0x6aa898], [0xf6e08a, 0xd0b050], [0xc8b4e8, 0x9a84c0]] as Col[],
};

// ---------- ต้นแบบของแต่ละชนิด (หน่วยเดียวกับฉาก คนสูงราว 1.8) ----------
const MAKE: Record<PropKind, () => Proto> = {
  // บ้านไม้ล้านนา หลังคาจั่วชัน กาแลไขว้บนยอดจั่ว
  lannahouse: () => {
    const k = new Kit();
    const L: Light[] = [];
    for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) k.cyl(0.14, 0.14, 1.6, x, -0.6, z, DARKWOOD, 5);
    k.box(4, 2.6, 4, 0, 1, 0, WOOD);
    k.box(1, 1.2, 0.1, 0.8, 1.6, 2.02, WARM);
    k.gable(4.8, 5, 2.8, 0, 3.6, 0, DARKWOOD, Math.PI / 2);
    for (const s of [-1, 1]) k.add(new THREE.BoxGeometry(0.16, 1.6, 0.16).rotateZ(s * 0.5).translate(s * 0.35, 6.9, 2.4), GOLD);
    L.push({ x: 0.8, y: 2.2, z: 2.3, c: 0xffc46b });
    return { kit: k, lights: L, where: "land" };
  },
  // บ้านเรือนไทยภาคกลาง ใต้ถุนสูง หลังคาจั่วแหลม
  thaihouse: () => {
    const k = new Kit();
    for (const [x, z] of [[-2, -1.4], [2, -1.4], [-2, 1.4], [2, 1.4]]) k.cyl(0.14, 0.14, 2, x, -0.6, z, DARKWOOD, 5);
    k.box(4.8, 2.4, 3.6, 0, 1.4, 0, [0xb07a48, 0x7a5030]);
    k.box(1, 1.1, 0.1, -1, 1.9, 1.82, WARM);
    k.box(1, 1.1, 0.1, 1, 1.9, 1.82, WARM);
    k.gable(5.4, 4.6, 3, 0, 3.8, 0, [0x8a3a24, 0x5a2416]);
    return { kit: k, lights: [{ x: 0, y: 2.6, z: 2, c: 0xffc46b }], where: "land" };
  },
  // เถียงนา/เล้าข้าวอีสาน หลังคาหญ้าคา
  isanhut: () => {
    const k = new Kit();
    for (const [x, z] of [[-1.2, -1], [1.2, -1], [-1.2, 1], [1.2, 1]]) k.cyl(0.12, 0.12, 1.6, x, -0.6, z, DARKWOOD, 5);
    k.box(3, 0.2, 2.6, 0, 1, 0, WOOD);
    k.box(2.6, 1.4, 2.2, 0, 1.2, -0.1, [0x9a7048, 0x6a4a30]);
    k.gable(3.6, 3.4, 1.8, 0, 2.6, 0, TONE.thatch);
    return { kit: k, lights: [{ x: 0.6, y: 1.6, z: 1.4, c: 0xffb45c }], where: "land" };
  },
  // ตึกแถวสองชั้น หน้าต่างไฟสลับสีพาสเทล (ชิโน-โปรตุกีส)
  shophouse: () => {
    const k = new Kit();
    for (let i = 0; i < 3; i++) {
      const x = -4 + i * 4;
      k.box(4, 6, 4, x, -0.6, 0, TONE.pastel[i % 4]);
      k.box(4.2, 0.4, 4.4, x, 2.2, 0.1, [0xf4ecdc, 0xd8ccb8]);
      k.box(1.2, 1.4, 0.1, x - 0.8, 3, 2.02, WARM);
      k.box(1.2, 1.4, 0.1, x + 0.8, 3, 2.02, WARM);
      k.box(2.6, 1.8, 0.1, x, -0.4, 2.02, [0xffd88a, 0xffb85a]);
    }
    k.box(12.2, 0.8, 4.2, 0, 5.4, 0, [0x8a3a24, 0x6a2a1a]);
    return { kit: k, lights: [-4, 0, 4].map((x) => ({ x, y: 2.1, z: 2.5, c: 0xff6a5a })), where: "land" };
  },
  // เจดีย์ทององค์เล็ก
  minichedi: () => {
    const k = new Kit();
    k.box(3.6, 0.8, 3.6, 0, -0.6, 0, WHITE);
    k.lathe(BELL, 1.4, 5, 0, 0.2, 0, GOLD, 10);
    return { kit: k, lights: [{ x: 0, y: 2, z: 2, c: 0xffd27a }], where: "land" };
  },
  // เจดีย์ขาวองค์เล็ก (ธาตุอีสาน / เจดีย์ปักษ์ใต้)
  whitechedi: () => {
    const k = new Kit();
    k.box(3.4, 1, 3.4, 0, -0.6, 0, WHITE);
    k.lathe(BELL, 1.3, 5.4, 0, 0.4, 0, WHITE, 10);
    k.cone(0.2, 1.2, 0, 5.8, 0, GOLD, 6);
    return { kit: k, lights: [{ x: 0, y: 2.2, z: 2, c: 0xfff1c2 }], where: "land" };
  },
  // ปรางค์อิฐเก่าองค์เล็ก (เมืองเก่า)
  miniprang: () => {
    const k = new Kit();
    k.box(4, 1.2, 4, 0, -0.6, 0, LATERITE);
    k.lathe(PRANG, 1.6, 7, 0, 0.6, 0, LATERITE, 8, Math.PI / 8);
    return { kit: k, lights: [{ x: 0, y: 0.6, z: 2.4, c: 0xffa560 }], where: "land" };
  },
  // ศาลาทรงไทย เปิดโล่งสี่เสา
  sala: () => {
    const k = new Kit();
    k.box(4.4, 0.4, 3.4, 0, -0.6, 0, WHITE);
    for (const [x, z] of [[-1.8, -1.3], [1.8, -1.3], [-1.8, 1.3], [1.8, 1.3]]) k.cyl(0.14, 0.16, 2.4, x, -0.2, z, CREAM, 6);
    k.gable(4.8, 3.8, 1.8, 0, 2.2, 0, ROOF);
    k.gable(3.6, 2.8, 1.5, 0, 3.2, 0, [0x2f9a62, 0x1a5a3a]);
    return { kit: k, lights: [{ x: 0, y: 1.8, z: 0, c: 0xffc46b }], where: "land" };
  },
  // มะพร้าว ลำต้นโค้ง ใบแผ่
  coconut: () => {
    const k = new Kit();
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.22) * 1.4, i * 1.3 - 0.6, 0));
    for (let i = 0; i < 6; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = a.distanceTo(b);
      k.add(new THREE.CylinderGeometry(0.16, 0.2, len, 5).rotateZ(-Math.atan2(b.x - a.x, b.y - a.y)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, 0), TONE.trunk);
    }
    const top = pts[6];
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.ConeGeometry(0.4, 3.2, 3).translate(0, 1.6, 0).rotateZ(1.25).rotateY((i / 7) * Math.PI * 2).translate(top.x, top.y, top.z);
      k.add(leaf, TONE.palm);
    }
    k.ball(0.35, top.x, top.y - 0.3, 0.2, [0x6a5a2a, 0x6a5a2a], 1, 1, 1, 6);
    return { kit: k, lights: [], where: "shore" };
  },
  // ตาลโตนด ลำต้นตรงสูง พุ่มกลม
  sugarpalm: () => {
    const k = new Kit();
    k.cyl(0.18, 0.26, 8, 0, -0.6, 0, TONE.trunk, 5);
    for (let i = 0; i < 9; i++) k.add(new THREE.ConeGeometry(0.45, 2.4, 3).translate(0, 1.2, 0).rotateZ(1 + (i % 3) * 0.3).rotateY((i / 9) * Math.PI * 2).translate(0, 7.2, 0), [0x2a4a2a, 0x18301a]);
    return { kit: k, lights: [], where: "land" };
  },
  // สนสามใบบนดอย พันไฟคริสต์มาส
  pine: () => {
    const k = new Kit();
    k.cyl(0.2, 0.3, 1.6, 0, -0.6, 0, TONE.trunk, 5);
    for (let i = 0; i < 3; i++) k.cone(2.2 - i * 0.55, 2.8, 0, 0.6 + i * 1.6, 0, [0x1f5a3a, 0x0f3020], 7);
    return { kit: k, lights: [{ x: 0.9, y: 2.4, z: 0.9, c: 0xffd27a }, { x: -0.7, y: 3.8, z: 0.6, c: 0xff6a5a }, { x: 0.3, y: 5, z: 0.5, c: 0x9ad0ff }], where: "land" };
  },
  // ต้นไม้ผลทรงพุ่มกลม (สวนทุเรียน มังคุด ยางพารา)
  fruittree: () => {
    const k = new Kit();
    k.cyl(0.25, 0.35, 2.4, 0, -0.6, 0, TONE.trunk, 5);
    k.ball(1, 0, 3.2, 0, TONE.leaf, 2.2, 1.9, 2.2, 8);
    return { kit: k, lights: [], where: "land" };
  },
  // ควายนอนพักกลางทุ่ง
  buffalo: () => {
    const k = new Kit();
    const B: Col = [0x4a4a52, 0x2a2a30];
    k.ball(1, 0, 0.7, 0, B, 1.5, 0.75, 0.7, 8);
    k.ball(0.5, 1.5, 0.9, 0, B, 1, 0.9, 0.9, 8);
    for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.12, 0.9, 4).rotateX(s * 1.3).translate(1.6, 1.3, s * 0.45), [0xd8d0c0, 0xa8a090]);
    for (const [x, z] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) k.cyl(0.14, 0.12, 0.9, x, -0.6, z, B, 5);
    return { kit: k, lights: [], where: "land" };
  },
  // ช้าง
  elephant: () => {
    const k = new Kit();
    const E: Col = [0x8a94a4, 0x4a5262];
    k.ball(1, 0, 2.2, 0, E, 2, 1.4, 1.3, 8);
    k.ball(0.95, 2, 2.6, 0, E, 1, 1, 1, 8);
    k.add(new THREE.CylinderGeometry(0.18, 0.32, 2.2, 6).translate(0, -1.1, 0).rotateZ(-0.25).translate(2.7, 2.4, 0), E);
    for (const s of [-1, 1]) k.ball(1, 1.8, 2.6, s * 0.9, E, 0.12, 0.8, 0.65, 6);
    for (const [x, z] of [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.6], [1.1, 0.6]]) k.cyl(0.36, 0.4, 1.8, x, -0.6, z, E, 6);
    k.box(1.8, 0.12, 2.4, 0, 3.4, 0, [0xe2453a, 0xffd23a]);
    return { kit: k, lights: [], where: "land" };
  },
  // เรือหางยาวประดับพวงมาลัยและไฟหัวเรือ
  longtail: () => {
    const k = new Kit();
    k.add(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(3.4, 0.7, 0.7).translate(0, -0.3, 0), [0x3a2414, 0x8a5a30]);
    k.add(new THREE.ConeGeometry(0.25, 1.6, 5).rotateZ(-0.9).translate(3.3, 0.5, 0), [0xe2453a, 0x3a7ae2]);
    k.box(2, 0.6, 1, -0.4, -0.1, 0, [0x3a6ac8, 0x2a4a8a]);
    k.add(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 4).rotateZ(1.2).translate(-3.6, 0.1, 0), [0x9aa0a8, 0x9aa0a8]);
    return { kit: k, lights: [{ x: 3.6, y: 1, z: 0, c: 0xfff1c2 }], where: "water" };
  },
  // เรือประมงไฟปลาหมึก แถวหลอดไฟสว่างเหนือดาดฟ้า
  fishboat: () => {
    const k = new Kit();
    k.add(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(4.2, 1.1, 1.4).translate(0, -0.2, 0), [0x1a3a6a, 0xd8e0ea]);
    k.box(2, 1.6, 1.8, -1.4, -0.2, 0, [0xf4f4f0, 0xc8c8c4]);
    k.cyl(0.06, 0.06, 3, 0.8, -0.2, 0, [0x9aa0a8, 0x9aa0a8], 4);
    k.box(6, 0.06, 0.06, 0, 2.4, 0, [0x9aa0a8, 0x9aa0a8]);
    const L: Light[] = [];
    for (let i = 0; i < 6; i++) L.push({ x: -2.6 + i * 1.04, y: 2.2, z: 0, c: 0xdfffe6 });
    return { kit: k, lights: L, where: "water" };
  },
  // ร่มบ่อสร้างกางเป็นกลุ่ม
  umbrella: () => {
    const k = new Kit();
    const cols: Col[] = [[0xff7a5a, 0xc8402a], [0xffd23a, 0xd8a020], [0x6ac8a0, 0x3a8a6a], [0xe86aa8, 0xa83a7a]];
    [[0, 0], [2.4, 0.8], [-2.2, 0.6], [0.6, 2.2]].forEach(([x, z], i) => {
      k.cyl(0.05, 0.05, 2.2, x, -0.6, z, DARKWOOD, 4);
      k.add(new THREE.ConeGeometry(1.3, 0.6, 12).translate(x, 1.9, z), cols[i % cols.length]);
    });
    return { kit: k, lights: [{ x: 0, y: 1.2, z: 1, c: 0xffc46b }], where: "land" };
  },
  // เสาแขวนโคมล้านนา (ยี่เป็ง)
  lanternpole: () => {
    const k = new Kit();
    for (const x of [-3, 3]) k.cyl(0.1, 0.12, 4.4, x, -0.6, 0, DARKWOOD, 5);
    k.box(6.2, 0.1, 0.1, 0, 3.7, 0, DARKWOOD);
    const L: Light[] = [];
    for (let i = 0; i < 5; i++) {
      const x = -2.4 + i * 1.2;
      k.cyl(0.3, 0.3, 0.6, x, 2.8, 0, [0xffb45c, 0xe8742a], 8);
      L.push({ x, y: 3.1, z: 0, c: 0xffa94d });
    }
    return { kit: k, lights: L, where: "land" };
  },
  // ศาลเจ้าจีน หลังคาแดงปลายงอน โคมแดง
  shrine: () => {
    const k = new Kit();
    k.box(6, 0.6, 4, 0, -0.6, 0, [0xd8ccb8, 0xb8ac98]);
    k.box(5, 2.8, 3.2, 0, 0, 0, TONE.red);
    k.box(1.4, 1.8, 0.1, 0, 0, 1.62, [0xffd88a, 0xffb85a]);
    k.gable(6.2, 4.4, 1.4, 0, 2.8, 0, [0x2a8a5a, 0x1a5a3a]);
    for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.2, 1, 4).rotateZ(s * 1.1).translate(s * 3.1, 3.2, 0), GOLD);
    return { kit: k, lights: [-1.6, 1.6].map((x) => ({ x, y: 2.2, z: 1.9, c: 0xff4a3a })), where: "land" };
  },
  // มัสยิดหลังเล็ก โดมเขียวหอคอยเดียว
  minimosque: () => {
    const k = new Kit();
    k.box(5, 3, 4, 0, -0.6, 0, WHITE);
    k.dome(1.9, 0, 2.4, 0, [0x3fb87a, 0x1f7a4e], 1.2, 12);
    k.cyl(0.35, 0.4, 6, 2.8, -0.6, -1.4, WHITE, 8);
    k.dome(0.5, 2.8, 5.4, -1.4, [0x3fb87a, 0x1f7a4e], 1.3, 8);
    k.box(1.2, 1.6, 0.1, 0, -0.2, 2.02, WARM);
    return { kit: k, lights: [{ x: 0, y: 4.8, z: 0, c: 0xc8ffd8 }], where: "land" };
  },
  // ต้นคริสต์มาสเล็กประดับไฟ (ทุกจังหวัด ให้ทั้งลานเป็นเทศกาลเดียวกัน)
  xmastree: () => {
    const k = new Kit();
    k.cyl(0.2, 0.25, 0.8, 0, -0.6, 0, TONE.trunk, 5);
    for (let i = 0; i < 3; i++) k.cone(1.8 - i * 0.45, 2.2, 0, 0 + i * 1.3, 0, [0x2a8a4a, 0x14502a], 8);
    k.ball(0.3, 0, 4.7, 0, [0xffe08a, 0xffd23a], 1, 1, 1, 6);
    const L: Light[] = [];
    for (let i = 0; i < 8; i++) {
      const a = i * 2.3;
      const y = 0.4 + (i / 8) * 3.6;
      const r = 1.7 - (y / 4.2) * 1.4;
      L.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, c: [0xff4a3a, 0xffd27a, 0x6ac8ff, 0x8aff8a][i % 4] });
    }
    L.push({ x: 0, y: 4.8, z: 0, c: 0xfff1a0 });
    return { kit: k, lights: L, where: "land" };
  },
  // กังหันลมนาเกลือ และกองเกลือขาว
  windmill: () => {
    const k = new Kit();
    k.cyl(0.12, 0.25, 5, 0, -0.6, 0, DARKWOOD, 5);
    for (let b = 0; b < 4; b++) k.add(new THREE.BoxGeometry(0.4, 2.4, 0.06).translate(0, 1.2, 0).rotateZ((b * Math.PI) / 2 + 0.4).translate(0, 4.4, 0.3), [0xfffaf0, 0xe2453a]);
    for (const [x, z] of [[1.6, 1.4], [-1.4, 1.8], [0.4, 2.6]]) k.cone(0.7, 0.9, x, -0.6, z, WHITE, 8);
    return { kit: k, lights: [], where: "land" };
  },
  // เกาะหินปูนเล็กกลางทะเล
  karstmini: () => {
    const k = new Kit();
    k.rock(1.6, 2.6, 7, 0, -1, 0, [0x1e2c28, 0x3e5648], 3);
    k.ball(1, 0, 6.2, 0, FOREST, 1.8, 0.6, 1.8, 8);
    return { kit: k, lights: [], where: "water" };
  },
  // บ้านไม้บนเสาเหนือน้ำ (แพ / หมู่บ้านชาวประมง)
  stilthouse: () => {
    const k = new Kit();
    for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.2], [1.5, 1.2]]) k.cyl(0.12, 0.12, 2.2, x, -1, z, DARKWOOD, 5);
    k.box(3.6, 2, 3, 0, 1.2, 0, WOOD);
    k.box(1, 0.9, 0.1, 0.6, 1.8, 1.52, WARM);
    k.gable(4, 3.6, 1.4, 0, 3.2, 0, [0x3a6a8a, 0x2a4a5a]);
    return { kit: k, lights: [{ x: 0.6, y: 2.3, z: 1.8, c: 0xffc46b }], where: "water" };
  },
  // หัวพญานาคริมโขง
  nagapost: () => {
    const k = new Kit();
    const N: Col = [0x6fd08e, 0xe8c45a];
    k.box(1.6, 0.8, 1.6, 0, -0.6, 0, WHITE);
    for (let i = 0; i < 6; i++) k.ball(0.45 - i * 0.02, Math.sin(i * 0.5) * 0.4, 0.4 + i * 0.6, 0, N, 1, 1, 1, 6);
    k.ball(0.6, 0.5, 4, 0.3, N, 1.3, 1, 1, 8);
    for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.16, 1.2, 4).translate(0, 0.6, 0).rotateX(-0.7 + i * 0.35).translate(0.1, 4.3, 0), GOLD);
    return { kit: k, lights: [{ x: 1, y: 4.1, z: 0.4, c: 0xff6a6a }], where: "shore" };
  },
};

export type PropPlan = { kind: PropKind; n: number }[];
type Slot = { x: number; z: number; r: number };

// แถบที่วางของได้ตามชนิดฉาก (เลยขอบเนินรอบลาน r ≈ 59)
function bands(kind: SceneKind, hasRiver: boolean) {
  switch (kind) {
    case "city":
      return { land: [64, 108], water: hasRiver ? [66, 90] : null, shore: [62, 70] };
    case "hills":
      return { land: [64, 86], water: null, shore: [62, 70] };
    case "rice":
      return { land: [63, 95], water: hasRiver ? [99.5, 102.5] : null, shore: [62, 70] };
    case "ancient":
      return { land: [78, 118], water: [64, 74], shore: [76, 80] };
    case "sea":
    default:
      return { land: [60.5, 68], water: [76, 150], shore: [60, 67] };
  }
}

export function buildProvinceProps(plan: PropPlan, kind: SceneKind, opts: { small: boolean; hasRiver: boolean; avoid: Slot[]; glowTex: THREE.Texture; seed: number }) {
  const group = new THREE.Group();
  group.name = "province-props";
  const r = rng(opts.seed * 97 + 13);
  const placed: { x: number; z: number; d: number }[] = [];
  const lightsByColor = new Map<number, number[]>();
  const B = bands(kind, opts.hasRiver);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  // ฉากดอย: ขยายของให้ใหญ่ขึ้นเล็กน้อย จะได้โผล่พ้นเนินรอบลาน
  const grow = kind === "hills" ? 1.35 : 1.15;

  for (const { kind: pk, n: want } of plan) {
    const proto = MAKE[pk]();
    const band = (proto.where === "water" ? B.water : proto.where === "shore" ? B.shore : B.land) ?? null;
    if (!band) continue;
    const n = Math.ceil(want * (opts.small ? 1.3 : 1.9)); // instance เพิ่มจำนวนได้แทบไม่เพิ่มภาระ
    const spots: THREE.Matrix4[] = [];
    let tries = 0;
    while (spots.length < n && tries < n * 40) {
      tries++;
      const a = r() * Math.PI * 2;
      const rad = band[0] + (band[1] - band[0]) * Math.sqrt(r());
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const size = pk === "shophouse" ? 7 : pk === "fishboat" ? 5 : pk === "sala" || pk === "shrine" || pk === "lanternpole" ? 4 : 3;
      if (opts.avoid.some((s) => Math.hypot(s.x - x, s.z - z) < s.r)) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < (p.d + size) * 0.75)) continue;
      placed.push({ x, z, d: size });
      const s = (0.85 + r() * 0.3) * grow;
      // หันหน้าเข้าหาลาน (เรือหันขวางให้เห็นด้านข้าง)
      const face = Math.atan2(-x, -z) + (proto.where === "water" ? Math.PI / 2 : (r() - 0.5) * 0.6);
      q.setFromAxisAngle(up, face);
      sc.set(s, s, s);
      v.set(x, proto.where === "water" ? -0.2 : 0, z);
      spots.push(new THREE.Matrix4().compose(v.clone(), q.clone(), sc.clone()));
      for (const L of proto.lights) {
        const p = new THREE.Vector3(L.x, L.y, L.z).applyMatrix4(spots[spots.length - 1]);
        const arr = lightsByColor.get(L.c) ?? [];
        arr.push(p.x, p.y, p.z);
        lightsByColor.set(L.c, arr);
      }
    }
    if (!spots.length) continue;
    const mesh = new THREE.InstancedMesh(proto.kit.build(), mat, spots.length);
    spots.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = `prop-${pk}`;
    group.add(mesh);
  }

  // ฉากทะเล: หาดทรายรอบลานให้บ้านและมะพร้าวมีที่ตั้ง ขอบนอกหยักเหมือนชายหาดจริง
  if (kind === "sea") {
    const g = new THREE.RingGeometry(58.5, 69, 120, 2);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const d = Math.hypot(x, y);
      if (d > 60) {
        const a = Math.atan2(y, x);
        const k = (69 + 2.2 * Math.sin(a * 7) + 1.4 * Math.sin(a * 17 + 1)) / d;
        p.setXY(i, x * k, y * k);
      }
    }
    g.rotateX(-Math.PI / 2);
    const sand = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8a7a5e, fog: false }));
    sand.position.y = -0.45;
    group.add(sand);
    const foam = new THREE.Mesh(new THREE.RingGeometry(69.5, 70.6, 120).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfe0f0, transparent: true, opacity: 0.35, fog: false }));
    foam.position.y = -0.5;
    group.add(foam);
  }

  // ไฟประดับทั้งหมด: หนึ่งก้อนต่อสี กะพริบช้า ๆ สลับกัน
  const twinkles: THREE.PointsMaterial[] = [];
  for (const [color, arr] of lightsByColor) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(arr), 3));
    const pm = new THREE.PointsMaterial({ color, size: opts.small ? 1.5 : 1.25, map: opts.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(geo, pm);
    pts.frustumCulled = false;
    group.add(pts);
    twinkles.push(pm);
  }
  return {
    group,
    update: (t: number, reduced: boolean) => {
      if (reduced) return;
      twinkles.forEach((m, i) => (m.opacity = 0.7 + 0.3 * Math.sin(t * 1.6 + i * 1.9)));
    },
  };
}
