// สนามความหนาแน่นสามมิติสำหรับปั้นหิมะอิสระ
//
// ตารางลูกบาศก์เก็บค่า d ต่อจุด
//   d > 0  ข้างในเนื้อหิมะ
//   d < 0  อากาศ
//   d = 0  ผิวหิมะพอดี
// และเก็บสีต่อจุด (RGB) ไว้ในตารางคู่กัน ผิวตรงไหนก็เอาสีจากจุดรอบ ๆ ตรงนั้น
//
// ทุกเครื่องมือคือ "แปรง" ที่ไปแก้ค่าในบริเวณหนึ่ง แล้วค่อยแปลงเป็นผิวโมเดลทีหลัง
// ไฟล์นี้ไม่ใช้ three.js และไม่แตะหน้าจอเลย จึงเขียนเทสเรียกตรง ๆ ได้
// และเล่นแปรงซ้ำบนเซิร์ฟเวอร์ได้ถ้าวันหนึ่งต้องตรวจงานที่ส่งเข้าประกวด

// เลขรุ่นของสูตรแปรง ถ้าแก้สูตรเมื่อไรต้องขึ้นรุ่นใหม่ ไม่งั้นงานเก่าที่เก็บเป็นลำดับแปรงจะออกมาเพี้ยน
export const SCULPT_VERSION = 1;

export type Field = {
  nx: number;
  ny: number;
  nz: number;
  cell: number; // ขนาดช่องหนึ่งช่องในหน่วยโลก (เมตร)
  ox: number; // มุมล่างซ้ายหน้าของตาราง
  oy: number;
  oz: number;
  d: Float32Array;
  c: Uint8Array; // สี RGB ต่อจุด เรียงกัน 3 ไบต์
};

export type Box = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };

// แปรงทั้งเจ็ดแบบ
//   add     เติมหิมะทรงกลม
//   sub     ขุดออกทรงกลม
//   smooth  เกลี่ยให้เรียบ
//   drill   เจาะรูเป็นทรงแคปซูล จาก (x,y,z) ไปตามทิศ (a,b,c) ยาว l
//   cut     ตัดทิ้งทุกอย่างที่อยู่ฝั่ง (a,b,c) ของระนาบที่ผ่าน (x,y,z)
//   stamp   ปั๊มรูปนูนบนผิว หันหน้าตาม (a,b,c) รูปทรงตามเลข l (ดู STAMPS)
//   paint   ทาสี l (0xRRGGBB) ในรัศมี r
export type StrokeKind = "add" | "sub" | "smooth" | "drill" | "cut" | "stamp" | "paint";
export type Stroke = {
  k: StrokeKind;
  x: number; // จุดกลางแปรงในหน่วยโลก
  y: number;
  z: number;
  r: number; // รัศมีแปรง
  s: number; // ความแรง 0..1
  a?: number; // ทิศ (เจาะ ตัด ปั๊ม) เป็นเวกเตอร์หนึ่งหน่วย
  b?: number;
  c?: number;
  l?: number; // ความยาวรูเจาะ เลขรูปทรงแม่พิมพ์ หรือสีที่ทา
};

export const STAMPS = ["หัวใจ", "ดาว", "กล่อง", "วงกลม"] as const;

const EMPTY = -1;
const SNOW = 255;

export function createField(nx: number, ny: number, nz: number, cell: number, ox: number, oy: number, oz: number): Field {
  const d = new Float32Array(nx * ny * nz);
  d.fill(EMPTY);
  const c = new Uint8Array(nx * ny * nz * 3);
  c.fill(SNOW);
  return { nx, ny, nz, cell, ox, oy, oz, d, c };
}

export function idx(f: Field, x: number, y: number, z: number): number {
  return x + f.nx * (y + f.ny * z);
}

// ค่าที่ตำแหน่งจุด ถ้าหลุดนอกตารางถือว่าเป็นอากาศ ผิวจึงปิดเสมอไม่มีรูโหว่ที่ขอบ
export function sample(f: Field, x: number, y: number, z: number): number {
  if (x < 0 || y < 0 || z < 0 || x >= f.nx || y >= f.ny || z >= f.nz) return EMPTY;
  return f.d[idx(f, x, y, z)];
}

// ---------- รูปทรง 2 มิติของแม่พิมพ์ ----------
// คืนระยะถึงขอบรูป ลบ = อยู่ในรูป ขนาดรูปราวหนึ่งหน่วย (ครอบ -1..1)
// สูตรจาก Inigo Quilez (iquilezles.org) ปรับให้รูปอยู่กลางจุดกำเนิด
function sdHeart(x: number, y: number): number {
  // สูตรเดิมปลายหัวใจอยู่ที่ (0,0) ยอดอยู่ราว y = 1 เลื่อนลงให้อยู่กลาง แล้วขยายให้กว้างราว 2 หน่วย
  const s = 1.7;
  const px = Math.abs(x) / s;
  const py = y / s + 0.5;
  if (py + px > 1) return (Math.hypot(px - 0.25, py - 0.75) - Math.SQRT2 / 4) * s;
  const a = px * px + (py - 1) * (py - 1);
  const m = 0.5 * Math.max(px + py, 0);
  const b = (px - m) * (px - m) + (py - m) * (py - m);
  return Math.sqrt(Math.min(a, b)) * Math.sign(px - py) * s;
}
function sdStar(x: number, y: number): number {
  const r = 1, rf = 0.48;
  const k1x = 0.809016994375, k1y = -0.587785252292;
  const k2x = -k1x, k2y = k1y;
  let px = Math.abs(x), py = y;
  let d = 2 * Math.max(k1x * px + k1y * py, 0);
  px -= d * k1x; py -= d * k1y;
  d = 2 * Math.max(k2x * px + k2y * py, 0);
  px -= d * k2x; py -= d * k2y;
  px = Math.abs(px);
  py -= r;
  const bax = rf * -k1y, bay = rf * k1x - 1;
  const h = Math.max(0, Math.min(r, (px * bax + py * bay) / (bax * bax + bay * bay)));
  return Math.hypot(px - bax * h, py - bay * h) * Math.sign(py * bax - px * bay);
}
function sdBox(x: number, y: number): number {
  const rr = 0.15; // มุมมนนิดหนึ่ง หิมะไม่มีมุมคม
  const qx = Math.abs(x) - (0.8 - rr), qy = Math.abs(y) - (0.8 - rr);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
}
function sdCircle(x: number, y: number): number {
  return Math.hypot(x, y) - 0.85;
}
const SHAPES = [sdHeart, sdStar, sdBox, sdCircle];

// แกนอ้างอิงบนผิว: n = ทิศออกจากผิว, v = "ขึ้น" ของรูป (ฟ้าที่ฉายลงบนผิว), u = ขวาของรูป
// ปั๊มบนด้านข้างตัว รูปหัวใจจึงตั้งตรงเสมอ ไม่หมุนแปลก ๆ ตามมุมที่แตะ
export function surfaceFrame(nx: number, ny: number, nz: number) {
  let vx = -nx * ny, vy = 1 - ny * ny, vz = -nz * ny; // ฟ้า (0,1,0) ลบส่วนที่ขนานกับ n
  let len = Math.hypot(vx, vy, vz);
  if (len < 0.2) {
    // ผิวหันขึ้นฟ้าเกือบตรง ใช้ทิศ -z เป็น "ขึ้น" แทน
    vx = -nx * -nz; vy = -ny * -nz; vz = -1 - nz * -nz;
    len = Math.hypot(vx, vy, vz) || 1;
  }
  vx /= len; vy /= len; vz /= len;
  const ux = vy * nz - vz * ny, uy = vz * nx - vx * nz, uz = vx * ny - vy * nx;
  return { ux, uy, uz, vx, vy, vz };
}

// บริเวณจุดที่แปรงหนึ่งครั้งแตะ ใช้บอกว่าต้องแปลงผิวใหม่ตรงไหนบ้าง
export function strokeBox(f: Field, st: Stroke): Box {
  let lo = [st.x - st.r, st.y - st.r, st.z - st.r];
  let hi = [st.x + st.r, st.y + st.r, st.z + st.r];
  if (st.k === "drill") {
    const l = st.l ?? 0;
    const ex = st.x + (st.a ?? 0) * l, ey = st.y + (st.b ?? 0) * l, ez = st.z + (st.c ?? 0) * l;
    lo = [Math.min(st.x, ex) - st.r, Math.min(st.y, ey) - st.r, Math.min(st.z, ez) - st.r];
    hi = [Math.max(st.x, ex) + st.r, Math.max(st.y, ey) + st.r, Math.max(st.z, ez) + st.r];
  } else if (st.k === "cut") {
    // ระนาบยาวไม่สิ้นสุด ครอบทั้งตาราง
    lo = [-Infinity, -Infinity, -Infinity];
    hi = [Infinity, Infinity, Infinity];
  } else if (st.k === "stamp") {
    // รูปดาวกับหัวใจกว้างกว่ารัศมีนิดหนึ่ง
    lo = lo.map((v) => v - st.r * 0.3);
    hi = hi.map((v) => v + st.r * 0.3);
  }
  const pad = 2;
  const ix = (v: number, o: number) => (v - o) / f.cell;
  // ไม่แตะจุดแถวนอกสุด ให้เป็นอากาศเสมอ ผิวจึงปิดสนิทไม่มีรูที่ขอบตาราง
  return {
    x0: Math.max(1, Math.floor(ix(lo[0], f.ox) - pad)),
    y0: Math.max(1, Math.floor(ix(lo[1], f.oy) - pad)),
    z0: Math.max(1, Math.floor(ix(lo[2], f.oz) - pad)),
    x1: Math.min(f.nx - 2, Math.ceil(ix(hi[0], f.ox) + pad)),
    y1: Math.min(f.ny - 2, Math.ceil(ix(hi[1], f.oy) + pad)),
    z1: Math.min(f.nz - 2, Math.ceil(ix(hi[2], f.oz) + pad)),
  };
}

// ความนุ่มของขอบแปรง หน่วยเป็นจำนวนช่อง ยิ่งมากผิวยิ่งเนียน
const SOFT = 1.5;
const clamp1 = (v: number) => (v > 1 ? 1 : v < -1 ? -1 : v);

// ลงแปรงหนึ่งครั้ง คืนบริเวณที่เปลี่ยน
export function applyStroke(f: Field, st: Stroke): Box {
  const b = strokeBox(f, st);
  const soft = SOFT * f.cell;
  const s = Math.min(1, Math.max(0, st.s));

  if (st.k === "smooth") {
    smooth(f, st, b, s);
    return b;
  }
  if (st.k === "paint") {
    paint(f, st, b, s);
    return b;
  }

  // แปรงที่เหลือคือ "รูปทรง" หนึ่งรูป ที่จะเอาไปรวม (เติม) หรือหักออก (ขุด)
  // inside(px,py,pz) คืนระยะเข้าไปในรูป บวก = อยู่ในรูป ลบ = อยู่นอก หน่วยเมตร
  const a = st.a ?? 0, bb = st.b ?? 0, c = st.c ?? 0, l = st.l ?? 0;
  let inside: (px: number, py: number, pz: number) => number;
  let carve: boolean;
  if (st.k === "add" || st.k === "sub") {
    carve = st.k === "sub";
    inside = (px, py, pz) => st.r - Math.sqrt(px * px + py * py + pz * pz);
  } else if (st.k === "drill") {
    carve = true;
    inside = (px, py, pz) => {
      const t = Math.max(0, Math.min(l, px * a + py * bb + pz * c));
      const qx = px - a * t, qy = py - bb * t, qz = pz - c * t;
      return st.r - Math.sqrt(qx * qx + qy * qy + qz * qz);
    };
  } else if (st.k === "cut") {
    carve = true;
    inside = (px, py, pz) => px * a + py * bb + pz * c;
  } else {
    // stamp: รูป 2 มิติยกนูนจากผิว ฝังลงไปในเนื้อนิดหนึ่งให้ติดแน่น ไม่ลอย
    carve = false;
    const fr = surfaceFrame(a, bb, c);
    const shape = SHAPES[Math.max(0, Math.min(SHAPES.length - 1, Math.round(l)))];
    const back = st.r * 0.45, front = st.r * 0.28;
    inside = (px, py, pz) => {
      const lx = (px * fr.ux + py * fr.uy + pz * fr.uz) / st.r;
      const ly = (px * fr.vx + py * fr.vy + pz * fr.vz) / st.r;
      const lz = px * a + py * bb + pz * c;
      const d2 = shape(lx, ly) * st.r; // ระยะถึงขอบรูปในแนวผิว
      const dz = Math.abs(lz - (front - back) / 2) - (front + back) / 2; // ระยะถึงหน้าหรือหลังของแผ่น
      const ox = Math.max(d2, 0), oz = Math.max(dz, 0);
      return -(Math.hypot(ox, oz) + Math.min(Math.max(d2, dz), 0));
    };
  }

  const ci = f.c;
  for (let z = b.z0; z <= b.z1; z++)
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        const px = f.ox + x * f.cell - st.x;
        const py = f.oy + y * f.cell - st.y;
        const pz = f.oz + z * f.cell - st.z;
        const v = clamp1(inside(px, py, pz) / soft);
        // ไกลจากรูปทรงจนไม่มีผล ข้ามไปเลย (ค่าในตารางไม่เคยต่ำกว่า -1 หรือเกิน 1 จึงไม่เปลี่ยนแน่นอน)
        // ตัดทั้งตารางจึงเร็วขึ้นมาก เพราะครึ่งที่ไม่โดนตัดถูกข้ามหมด
        if (v <= -1) continue;
        const i = idx(f, x, y, z);
        const cur = f.d[i];
        // เติม: เอาค่าที่มากกว่าระหว่างของเดิมกับรูป (ไม่ไปลบเนื้อที่มีอยู่แล้ว)
        // ขุด: เอาค่าที่น้อยกว่าระหว่างของเดิมกับรูปกลับด้าน
        const target = carve ? Math.min(cur, -v) : Math.max(cur, v);
        // ความแรงน้อย = ค่อย ๆ เปลี่ยน ลากซ้ำหลายรอบถึงจะเต็ม เหมือนค่อย ๆ โปะหิมะ
        const next = cur + (target - cur) * s;
        f.d[i] = next;
        // หิมะที่เพิ่งโปะเข้าไปใหม่เป็นสีขาวเสมอ ไม่ไปรับสีที่เคยทาไว้ในอากาศตรงนั้น
        if (!carve && cur <= 0 && next > 0) {
          ci[i * 3] = SNOW;
          ci[i * 3 + 1] = SNOW;
          ci[i * 3 + 2] = SNOW;
        }
      }
  return b;
}

function smooth(f: Field, st: Stroke, b: Box, s: number) {
  // เฉลี่ยกับเพื่อนบ้าน 6 ทิศ อ่านจากสำเนาเพื่อไม่ให้ค่าที่เพิ่งแก้ไปปนกับค่าที่กำลังอ่าน
  const w = b.x1 - b.x0 + 1;
  const h = b.y1 - b.y0 + 1;
  if (w <= 0 || h <= 0 || b.z1 < b.z0) return;
  const copy = new Float32Array(w * h * (b.z1 - b.z0 + 1));
  let i = 0;
  for (let z = b.z0; z <= b.z1; z++)
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) copy[i++] = sample(f, x, y, z);
  const at = (x: number, y: number, z: number) => {
    if (x < b.x0 || y < b.y0 || z < b.z0 || x > b.x1 || y > b.y1 || z > b.z1) return sample(f, x, y, z);
    return copy[x - b.x0 + w * (y - b.y0 + h * (z - b.z0))];
  };
  for (let z = b.z0; z <= b.z1; z++)
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        const px = f.ox + x * f.cell - st.x;
        const py = f.oy + y * f.cell - st.y;
        const pz = f.oz + z * f.cell - st.z;
        const dist = Math.sqrt(px * px + py * py + pz * pz);
        if (dist > st.r) continue;
        const fall = 1 - dist / st.r; // กลางแปรงเกลี่ยแรง ขอบแปรงเกลี่ยเบา
        const avg = (at(x - 1, y, z) + at(x + 1, y, z) + at(x, y - 1, z) + at(x, y + 1, z) + at(x, y, z - 1) + at(x, y, z + 1)) / 6;
        const cur = at(x, y, z);
        f.d[idx(f, x, y, z)] = cur + (avg - cur) * s * fall;
      }
}

function paint(f: Field, st: Stroke, b: Box, s: number) {
  const col = Math.max(0, Math.min(0xffffff, Math.round(st.l ?? 0xffffff)));
  const R = (col >> 16) & 255, G = (col >> 8) & 255, B = col & 255;
  for (let z = b.z0; z <= b.z1; z++)
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        const px = f.ox + x * f.cell - st.x;
        const py = f.oy + y * f.cell - st.y;
        const pz = f.oz + z * f.cell - st.z;
        const dist = Math.sqrt(px * px + py * py + pz * pz);
        if (dist > st.r) continue;
        // ขอบแปรงจางลงนิดเดียว สีจึงคมแต่ไม่เป็นขั้นบันได
        const t = s * Math.min(1, (st.r - dist) / (f.cell * 1.2));
        const i = idx(f, x, y, z) * 3;
        f.c[i] = Math.round(f.c[i] + (R - f.c[i]) * t);
        f.c[i + 1] = Math.round(f.c[i + 1] + (G - f.c[i + 1]) * t);
        f.c[i + 2] = Math.round(f.c[i + 2] + (B - f.c[i + 2]) * t);
      }
}

// เลือกฝั่งที่จะตัดทิ้ง: ฝั่งที่เนื้อน้อยกว่า เหมือนเอาเลื่อยตัดปลายส่วนเกินออก
// คืนทิศระนาบที่ชี้ไปฝั่งที่จะทิ้ง เก็บทิศนี้ลงในแปรงเลย การเล่นซ้ำจึงได้ผลเดิมเสมอ
export function cutSide(f: Field, x: number, y: number, z: number, a: number, b: number, c: number): [number, number, number] {
  let pos = 0, neg = 0;
  for (let k = 0; k < f.nz; k++)
    for (let j = 0; j < f.ny; j++)
      for (let i = 0; i < f.nx; i++) {
        if (f.d[idx(f, i, j, k)] <= 0) continue;
        const s = (f.ox + i * f.cell - x) * a + (f.oy + j * f.cell - y) * b + (f.oz + k * f.cell - z) * c;
        if (s > 0) pos++;
        else neg++;
      }
  // 0 - 0 ได้ 0 ไม่ใช่ -0 เก็บลงข้อมูลแล้วจะได้ไม่มีค่าแปลก
  return pos <= neg ? [a, b, c] : [0 - a, 0 - b, 0 - c];
}

// ปริมาตรหิมะโดยประมาณ (นับจุดที่อยู่ข้างใน) ใช้ในเทสและบอกผู้เล่นว่าใช้หิมะไปเท่าไร
export function volume(f: Field): number {
  let n = 0;
  for (let i = 0; i < f.d.length; i++) if (f.d[i] > 0) n++;
  return n * f.cell * f.cell * f.cell;
}

// ---------- เก็บและอ่านลำดับแปรง ----------
// เก็บเป็นตัวเลขเรียงกันแทน JSON ทีละอ็อบเจกต์ ขนาดเล็กลงราว 3 เท่า
// แต่ละแบบมีจำนวนตัวเลขไม่เท่ากัน: เลขแบบ x y z r s แล้วตามด้วยค่าเพิ่มเฉพาะแบบนั้น
// ทศนิยม 3 ตำแหน่ง (หนึ่งมิลลิเมตร) ละเอียดพอสำหรับงานปั้น
const KINDS: StrokeKind[] = ["add", "sub", "smooth", "drill", "cut", "stamp", "paint"];
const EXTRA: Record<StrokeKind, ("a" | "b" | "c" | "l")[]> = {
  add: [],
  sub: [],
  smooth: [],
  drill: ["a", "b", "c", "l"],
  cut: ["a", "b", "c"],
  stamp: ["a", "b", "c", "l"],
  paint: ["l"],
};
export type Packed = { v: number; s: number[] };

export function packStrokes(list: Stroke[]): Packed {
  const out: number[] = [];
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  for (const st of list) {
    out.push(KINDS.indexOf(st.k), r3(st.x), r3(st.y), r3(st.z), r3(st.r), r3(st.s));
    for (const key of EXTRA[st.k]) {
      const v = st[key] ?? 0;
      // สีกับเลขแม่พิมพ์เป็นเลขเต็ม ปัดทศนิยมไม่ได้
      out.push(key === "l" && (st.k === "paint" || st.k === "stamp") ? Math.round(v) : r3(v));
    }
  }
  return { v: SCULPT_VERSION, s: out };
}

export function unpackStrokes(p: Packed): Stroke[] | null {
  if (!p || p.v !== SCULPT_VERSION || !Array.isArray(p.s)) return null;
  const out: Stroke[] = [];
  let i = 0;
  while (i < p.s.length) {
    const k = KINDS[p.s[i]];
    if (!k) return null;
    const extra = EXTRA[k];
    const n = 6 + extra.length;
    if (i + n > p.s.length) return null;
    const nums = p.s.slice(i + 1, i + n);
    if (!nums.every(Number.isFinite)) return null;
    const [x, y, z, r, s] = nums;
    const st: Stroke = { k, x, y, z, r, s };
    extra.forEach((key, j) => (st[key] = nums[5 + j]));
    out.push(st);
    i += n;
  }
  return out;
}

// งานหนึ่งชิ้นไม่ควรเกินนี้ 4000 แปรงคือลากปั้นต่อเนื่องราว 15-20 นาที
export const STROKES_MAX = 4000;

// จุดกึ่งกลางแนวนอนของตุ๊กตา (เฉลี่ยตามปริมาตรของก้อนที่เติมหิมะ) ใช้จัดตุ๊กตาให้อยู่กลางฐานในหมู่บ้าน
// ก้อนที่ปั้นห่างจากกลางลานปั้นจะได้ไม่ไปตั้งเยื้องข้างป้ายชื่อ (ไม่แก้ข้อมูลที่บันทึกไว้ จัดตอนแสดงผลเท่านั้น)
export function sculptCenter(strokes: readonly Stroke[]): { x: number; z: number } {
  let w = 0, x = 0, z = 0;
  for (const st of strokes) {
    if (st.k !== "add") continue;
    const v = st.r * st.r * st.r * Math.max(0.05, st.s);
    w += v;
    x += st.x * v;
    z += st.z * v;
  }
  if (w <= 0) return { x: 0, z: 0 };
  return { x: x / w, z: z / w };
}
