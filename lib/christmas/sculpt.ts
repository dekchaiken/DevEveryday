// สนามความหนาแน่นสามมิติสำหรับปั้นหิมะอิสระ
//
// ตารางลูกบาศก์เก็บค่า d ต่อช่อง
//   d > 0  ข้างในเนื้อหิมะ
//   d < 0  อากาศ
//   d = 0  ผิวหิมะพอดี
// ทุกเครื่องมือคือ "แปรง" ที่ไปแก้ค่า d ในบริเวณหนึ่ง แล้วค่อยแปลงเป็นผิวโมเดลทีหลัง
//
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
};

export type Box = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };

export type StrokeKind = "add" | "sub" | "smooth";
export type Stroke = {
  k: StrokeKind;
  x: number; // จุดกลางแปรงในหน่วยโลก
  y: number;
  z: number;
  r: number; // รัศมีแปรง
  s: number; // ความแรง 0..1
};

const EMPTY = -1;

export function createField(nx: number, ny: number, nz: number, cell: number, ox: number, oy: number, oz: number): Field {
  const d = new Float32Array(nx * ny * nz);
  d.fill(EMPTY);
  return { nx, ny, nz, cell, ox, oy, oz, d };
}

export function idx(f: Field, x: number, y: number, z: number): number {
  return x + f.nx * (y + f.ny * z);
}

// ค่าที่ตำแหน่งช่อง ถ้าหลุดนอกตารางถือว่าเป็นอากาศ ผิวจึงปิดเสมอไม่มีรูโหว่ที่ขอบ
export function sample(f: Field, x: number, y: number, z: number): number {
  if (x < 0 || y < 0 || z < 0 || x >= f.nx || y >= f.ny || z >= f.nz) return EMPTY;
  return f.d[idx(f, x, y, z)];
}

// บริเวณช่องที่แปรงหนึ่งครั้งแตะ ใช้บอกว่าต้องแปลงผิวใหม่ตรงไหนบ้าง
export function strokeBox(f: Field, st: Stroke): Box {
  const pad = st.r / f.cell + 2;
  const cx = (st.x - f.ox) / f.cell;
  const cy = (st.y - f.oy) / f.cell;
  const cz = (st.z - f.oz) / f.cell;
  // ไม่แตะช่องแถวนอกสุด ให้เป็นอากาศเสมอ ผิวจึงปิดสนิทไม่มีรูที่ขอบตาราง
  return {
    x0: Math.max(1, Math.floor(cx - pad)),
    y0: Math.max(1, Math.floor(cy - pad)),
    z0: Math.max(1, Math.floor(cz - pad)),
    x1: Math.min(f.nx - 2, Math.ceil(cx + pad)),
    y1: Math.min(f.ny - 2, Math.ceil(cy + pad)),
    z1: Math.min(f.nz - 2, Math.ceil(cz + pad)),
  };
}

// ความนุ่มของขอบแปรง หน่วยเป็นจำนวนช่อง ยิ่งมากผิวยิ่งเนียน
const SOFT = 1.5;

// ลงแปรงหนึ่งครั้ง คืนบริเวณที่เปลี่ยน
export function applyStroke(f: Field, st: Stroke): Box {
  const b = strokeBox(f, st);
  const soft = SOFT * f.cell;
  const s = Math.min(1, Math.max(0, st.s));

  if (st.k === "smooth") {
    // เฉลี่ยกับเพื่อนบ้าน 6 ทิศ อ่านจากสำเนาเพื่อไม่ให้ค่าที่เพิ่งแก้ไปปนกับค่าที่กำลังอ่าน
    const copy = new Float32Array((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) * (b.z1 - b.z0 + 1));
    const w = b.x1 - b.x0 + 1;
    const h = b.y1 - b.y0 + 1;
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
    return b;
  }

  // เติมหรือขุดเป็นทรงกลมขอบนุ่ม
  // เติม: เอาค่าที่มากกว่าระหว่างของเดิมกับทรงกลม (ไม่ไปลบเนื้อที่มีอยู่แล้ว)
  // ขุด: เอาค่าที่น้อยกว่าระหว่างของเดิมกับทรงกลมกลับด้าน
  for (let z = b.z0; z <= b.z1; z++)
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        const px = f.ox + x * f.cell - st.x;
        const py = f.oy + y * f.cell - st.y;
        const pz = f.oz + z * f.cell - st.z;
        const dist = Math.sqrt(px * px + py * py + pz * pz);
        const sphere = Math.max(-1, Math.min(1, (st.r - dist) / soft));
        const i = idx(f, x, y, z);
        const cur = f.d[i];
        const target = st.k === "add" ? Math.max(cur, sphere) : Math.min(cur, -sphere);
        // ความแรงน้อย = ค่อย ๆ เปลี่ยน ลากซ้ำหลายรอบถึงจะเต็ม เหมือนค่อย ๆ โปะหิมะ
        f.d[i] = cur + (target - cur) * s;
      }
  return b;
}

// ปริมาตรหิมะโดยประมาณ (นับช่องที่อยู่ข้างใน) ใช้ในเทสและบอกผู้เล่นว่าใช้หิมะไปเท่าไร
export function volume(f: Field): number {
  let n = 0;
  for (let i = 0; i < f.d.length; i++) if (f.d[i] > 0) n++;
  return n * f.cell * f.cell * f.cell;
}

// ---------- เก็บและอ่านลำดับแปรง ----------
// เก็บเป็นตัวเลขเรียงกันแทน JSON ทีละอ็อบเจกต์ ขนาดเล็กลงราว 3 เท่า
// ทศนิยม 3 ตำแหน่ง (หนึ่งมิลลิเมตร) ละเอียดพอสำหรับงานปั้น
const KINDS: StrokeKind[] = ["add", "sub", "smooth"];
export type Packed = { v: number; s: number[] };

export function packStrokes(list: Stroke[]): Packed {
  const s: number[] = [];
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  for (const st of list) s.push(KINDS.indexOf(st.k), r3(st.x), r3(st.y), r3(st.z), r3(st.r), r3(st.s));
  return { v: SCULPT_VERSION, s };
}

export function unpackStrokes(p: Packed): Stroke[] | null {
  if (!p || p.v !== SCULPT_VERSION || !Array.isArray(p.s) || p.s.length % 6 !== 0) return null;
  const out: Stroke[] = [];
  for (let i = 0; i < p.s.length; i += 6) {
    const k = KINDS[p.s[i]];
    if (!k) return null;
    const [x, y, z, r, s] = p.s.slice(i + 1, i + 6);
    if (![x, y, z, r, s].every(Number.isFinite)) return null;
    out.push({ k, x, y, z, r, s });
  }
  return out;
}
