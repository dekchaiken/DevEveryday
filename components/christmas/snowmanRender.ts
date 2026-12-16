// วาดรูปตัวอย่างตุ๊กตาหิมะเป็นภาพนิ่ง (ใช้กับปุ่มตัวเลือกในหน้าตกแต่ง และการ์ดข้อมูลตุ๊กตา)
// ใช้ตัววาด WebGL ตัวเดียวร่วมกันทั้งหน้า และวาดรวมกันเป็นแผ่นใหญ่แผ่นเดียวก่อนค่อยดึงภาพออกมาทีเดียว
// (การดึงภาพออกจากการ์ดจอต้องรอให้งานวาดค้างท่อเสร็จก่อน ถ้าดึงทีละรูปจะรอซ้ำ ๆ รูปละ ~30 มิลลิวินาที)
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildSnowman, disposeSnowman } from "./snowmanModel";

export type SnowView = "full" | "head" | "face" | "body" | "feet";

type Job = { key: string; parts: Record<string, string>; view: SnowView; size: number };

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let broken = false;
const cache = new Map<string, string>();
const waiting = new Map<string, ((url: string) => void)[]>();
const queue: Job[] = []; // คิวที่ผู้ใช้กำลังรอเห็น
const idleQueue: Job[] = []; // คิวเตรียมล่วงหน้า วาดเมื่อคิวแรกหมดแล้ว
let scheduled = false;
let sheetNo = 0;

// ขนาดแผ่นรวมสูงสุด เครื่องเก่าบางรุ่นรับเฟรมบัฟเฟอร์ได้ไม่เกิน 2048 พิกเซล
const ATLAS_MAX = 2048;
// งบเวลาต่อเฟรม วาดเท่าที่ทันแล้วปล่อยให้หน้าจอได้หายใจ
const FRAME_BUDGET_MS = 10;
// จำนวนรูปต่อแผ่น แผ่นแรกเล็กเพื่อให้เห็นรูปไว แผ่นถัด ๆ ไปใหญ่ขึ้นเพื่อลดจำนวนครั้งที่ต้องดึงภาพ
const sheetCap = () => (sheetNo === 0 ? 8 : 24);

function setup() {
  if (renderer) return true;
  if (broken) return false;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    broken = true;
    return false;
  }
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  const key = new THREE.DirectionalLight(0xfff0d8, 1.7);
  key.position.set(2, 4, 5);
  scene.add(key, new THREE.AmbientLight(0xb8c8e0, 0.5));
  camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
  return true;
}

function frame(view: SnowView, a: { headY: number; headR: number; top: number }) {
  const cam = camera!;
  // มุมกล้องแต่ละแบบ: หัว (หมวก หน้า) ตัว (ผ้าพันคอ กระดุม) เท้า (ฐาน) หรือทั้งตัว
  if (view === "head") {
    const cy = a.headY + (a.top - a.headY) * 0.38;
    const d = Math.max(1.15, (a.top - a.headY + a.headR) * 2.6);
    cam.position.set(0.25, cy + 0.06, d);
    cam.lookAt(0, cy, 0);
  } else if (view === "face") {
    cam.position.set(0.12, a.headY + 0.04, 0.95);
    cam.lookAt(0, a.headY - 0.01, 0);
  } else if (view === "body") {
    cam.position.set(0.4, a.headY - 0.15, 2.4);
    cam.lookAt(0, a.headY - 0.32, 0);
  } else if (view === "feet") {
    cam.position.set(0.6, 0.75, 2.6);
    cam.lookAt(0, 0.32, 0);
  } else {
    const h = a.top;
    cam.position.set(0.7, h * 0.58, h * 1.62 + 0.35);
    cam.lookAt(0, h * 0.47, 0);
  }
}

// แผ่นรวมที่กำลังวาดอยู่
let sheet: { size: number; cols: number; rows: number; done: Job[] } | null = null;
let slicer: HTMLCanvasElement | null = null;

function finish(url: string, job: Job) {
  cache.set(job.key, url);
  const cbs = waiting.get(job.key);
  waiting.delete(job.key);
  cbs?.forEach((cb) => cb(url));
}

// ตัดแผ่นรวมออกเป็นรูปย่อย ๆ แล้วส่งให้คนที่รออยู่
async function cut() {
  const s = sheet;
  sheet = null;
  if (!s || !s.done.length) return;
  const r = renderer!;
  let bmp: ImageBitmap | null = null;
  try {
    bmp = await createImageBitmap(r.domElement);
  } catch {
    bmp = null;
  }
  if (!slicer) slicer = document.createElement("canvas");
  const c = slicer;
  c.width = s.size;
  c.height = s.size;
  const ctx = c.getContext("2d");
  s.done.forEach((job, i) => {
    let url = "";
    if (bmp && ctx) {
      ctx.clearRect(0, 0, s.size, s.size);
      ctx.drawImage(bmp, (i % s.cols) * s.size, Math.floor(i / s.cols) * s.size, s.size, s.size, 0, 0, s.size, s.size);
      url = c.toDataURL("image/png");
    }
    finish(url, job);
  });
  bmp?.close();
}

function pump() {
  if (scheduled || (!queue.length && !idleQueue.length)) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    step();
  });
}

function step() {
  if (!setup() || !renderer || !scene || !camera) {
    // ไม่มีการ์ดจอให้ใช้ คืนค่าว่างไปเลย ดีกว่าหมุนรอค้าง
    while (queue.length) finish("", queue.shift()!);
    while (idleQueue.length) finish("", idleQueue.shift()!);
    return;
  }
  const r = renderer;
  const t0 = performance.now();
  // คิวที่ผู้ใช้รออยู่มาก่อนเสมอ คิวเตรียมล่วงหน้าค่อยตามมาเมื่อว่าง
  const take = () => (queue.length ? queue : idleQueue.length ? idleQueue : null);
  for (;;) {
    const from = take();
    if (!from) break;
    const job = from[0];
    // เปลี่ยนขนาดรูป หรือแผ่นเต็ม ต้องปิดแผ่นเดิมก่อน
    if (sheet && (sheet.size !== job.size || sheet.done.length >= sheet.cols * sheet.rows)) break;
    if (!sheet) {
      const want = Math.min(sheetCap(), from.filter((j) => j.size === job.size).length);
      const cols = Math.max(1, Math.min(want, Math.floor(ATLAS_MAX / job.size)));
      const rows = Math.max(1, Math.min(Math.ceil(want / cols), Math.floor(ATLAS_MAX / job.size)));
      sheet = { size: job.size, cols, rows, done: [] };
      r.setSize(cols * job.size, rows * job.size, false);
      r.setScissorTest(false);
      r.clear(true, true, true);
      r.setScissorTest(true);
    }
    from.shift();
    const i = sheet.done.length;
    const col = i % sheet.cols;
    const row = Math.floor(i / sheet.cols);
    // แกน Y ของ WebGL นับจากล่างขึ้นบน แถวแรกจึงอยู่บนสุดของภาพ
    const vy = (sheet.rows - 1 - row) * sheet.size;
    const model = buildSnowman(job.parts, { contact: job.view === "full" || job.view === "feet" });
    // หันเฉียงเล็กน้อยให้เห็นมิติ
    model.rotation.y = job.view === "face" ? -0.15 : -0.35;
    scene.add(model);
    frame(job.view, model.userData.anchors);
    r.setViewport(col * sheet.size, vy, sheet.size, sheet.size);
    r.setScissor(col * sheet.size, vy, sheet.size, sheet.size);
    r.render(scene, camera);
    scene.remove(model);
    disposeSnowman(model);
    sheet.done.push(job);
    if (performance.now() - t0 > FRAME_BUDGET_MS) break;
  }
  const rest = queue.length ? queue : idleQueue;
  const full = sheet && sheet.done.length >= sheet.cols * sheet.rows;
  const sizeChanged = sheet && rest.length && rest[0].size !== sheet.size;
  if (sheet && (!rest.length || full || sizeChanged)) {
    sheetNo++;
    void cut();
  }
  if (queue.length || idleQueue.length) pump();
}

export function snowmanKey(parts: Record<string, string>, view: SnowView, size: number) {
  return `${view}|${size}|${Object.keys(parts)
    .sort()
    .map((k) => `${k}=${parts[k]}`)
    .join("&")}`;
}

// ขอรูปตัวอย่าง: ถ้ามีในที่จำแล้วคืนทันที ไม่งั้นเข้าคิวแล้วเรียก cb เมื่อวาดเสร็จ
// (cb จะไม่ถูกเรียกแบบทันทีในจังหวะเดียวกับที่ขอ ผู้เรียกจึงเอาค่าที่คืนไปใช้ได้อย่างปลอดภัย)
export function requestSnowmanImage(parts: Record<string, string>, view: SnowView, size: number, cb: (url: string) => void): string | null {
  const key = snowmanKey(parts, view, size);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const list = waiting.get(key);
  if (list) {
    list.push(cb);
    // ถ้าอยู่ในคิวเตรียมล่วงหน้า ย้ายมาคิวหน้าทันที ผู้ใช้กำลังรอดูอยู่
    const at = idleQueue.findIndex((j) => j.key === key);
    if (at >= 0) queue.push(idleQueue.splice(at, 1)[0]);
  } else {
    waiting.set(key, [cb]);
    queue.push({ key, parts, view, size });
    pump();
  }
  return null;
}

// เตรียมรูปไว้ล่วงหน้าแบบเงียบ ๆ (เช่นตอนเปิดหน้าตกแต่ง เตรียมของหมวดถัดไปไว้เลย)
export function prefetchSnowmanImages(list: { parts: Record<string, string>; view: SnowView; size: number }[]) {
  for (const it of list) {
    const key = snowmanKey(it.parts, it.view, it.size);
    if (cache.has(key) || waiting.has(key)) continue;
    waiting.set(key, []);
    idleQueue.push({ key, parts: it.parts, view: it.view, size: it.size });
  }
  pump();
}

// ตอนพัฒนา: เรียกวาดรูปตัวอย่างจากคอนโซลเพื่อตรวจมุมกล้อง
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __snowThumb?: unknown }).__snowThumb = requestSnowmanImage;
}
