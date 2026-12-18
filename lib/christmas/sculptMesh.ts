// แปลงสนามความหนาแน่นเป็นผิวโมเดลด้วยวิธี surface nets
//
// แต่ละช่องลูกบาศก์ที่ผิวตัดผ่าน ได้จุดยอดหนึ่งจุด (ค่าเฉลี่ยของจุดที่ผิวตัดขอบช่อง)
// แต่ละเส้นขอบตารางที่ผิวตัดผ่าน ได้สี่เหลี่ยมหนึ่งแผ่น เชื่อมจุดยอดของ 4 ช่องรอบเส้นนั้น
// ผลคือผิวเรียบกว่า marching cubes และไม่มีจุดยอดซ้ำ
//
// แปลงเป็นก้อนย่อยได้: จุดยอดของช่องเดียวกันคำนวณจากค่าชุดเดียวกันเสมอ
// สองก้อนที่ติดกันจึงได้ตำแหน่งตรงกันเป๊ะ ไม่มีรอยแยก
// ไฟล์นี้ไม่ใช้ three.js เขียนเทสตรง ๆ ได้

import { idx as at3, sample, type Field } from "./sculpt.ts";

// col เป็นสีแบบ linear (ที่ three.js ใช้กับสีต่อจุดยอด) ไม่ใช่ sRGB ตรง ๆ
export type Mesh = { pos: Float32Array; nrm: Float32Array; col: Float32Array; idx: Uint32Array };

// ตารางแปลงสี sRGB 0-255 เป็น linear คำนวณครั้งเดียว
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

// มุมทั้ง 8 ของช่อง และขอบ 12 เส้น (คู่มุม)
const CORNERS: [number, number, number][] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7], // ตามแกน x
  [0, 2], [1, 3], [4, 6], [5, 7], // ตามแกน y
  [0, 4], [1, 5], [2, 6], [3, 7], // ตามแกน z
];

// แปลงเฉพาะช่องในช่วง [c0, c1) ของแต่ละแกน
// ส่งช่วงทั้งตารางมาก็คือแปลงทั้งก้อน
export function meshRegion(
  f: Field,
  cx0: number, cy0: number, cz0: number,
  cx1: number, cy1: number, cz1: number,
): Mesh {
  const ncx = f.nx - 1, ncy = f.ny - 1, ncz = f.nz - 1;
  cx0 = Math.max(0, cx0); cy0 = Math.max(0, cy0); cz0 = Math.max(0, cz0);
  cx1 = Math.min(ncx, cx1); cy1 = Math.min(ncy, cy1); cz1 = Math.min(ncz, cz1);

  // ช่องที่ต้องมีจุดยอด: ช่วงของเรา บวกแถวด้านล่างอีกหนึ่ง เพราะสี่เหลี่ยมของเส้นขอบเราไปใช้ช่องข้างล่างด้วย
  const vx0 = Math.max(0, cx0 - 1), vy0 = Math.max(0, cy0 - 1), vz0 = Math.max(0, cz0 - 1);
  const w = cx1 - vx0, h = cy1 - vy0, dz = cz1 - vz0;
  if (w <= 0 || h <= 0 || dz <= 0) return { pos: new Float32Array(0), nrm: new Float32Array(0), col: new Float32Array(0), idx: new Uint32Array(0) };
  const vmap = new Int32Array(w * h * dz).fill(-1);
  const at = (x: number, y: number, z: number) => x - vx0 + w * (y - vy0 + h * (z - vz0));

  const pos: number[] = [];
  const nrm: number[] = [];
  const col: number[] = [];
  const v = new Float32Array(8);
  let nv = 0;

  for (let z = vz0; z < cz1; z++)
    for (let y = vy0; y < cy1; y++)
      for (let x = vx0; x < cx1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = CORNERS[c];
          v[c] = sample(f, x + ox, y + oy, z + oz);
          if (v[c] > 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of EDGES) {
          const va = v[a], vb = v[b];
          if ((va > 0) === (vb > 0)) continue;
          const t = va / (va - vb);
          const A = CORNERS[a], B = CORNERS[b];
          sx += A[0] + (B[0] - A[0]) * t;
          sy += A[1] + (B[1] - A[1]) * t;
          sz += A[2] + (B[2] - A[2]) * t;
          n++;
        }
        const px = x + sx / n, py = y + sy / n, pz = z + sz / n;
        pos.push(f.ox + px * f.cell, f.oy + py * f.cell, f.oz + pz * f.cell);

        // ทิศผิวจากความชันของค่าในช่อง ค่าเพิ่มเข้าด้านในเนื้อ ทิศออกจึงเป็นลบของความชัน
        const gx = (v[1] - v[0]) + (v[3] - v[2]) + (v[5] - v[4]) + (v[7] - v[6]);
        const gy = (v[2] - v[0]) + (v[3] - v[1]) + (v[6] - v[4]) + (v[7] - v[5]);
        const gz = (v[4] - v[0]) + (v[5] - v[1]) + (v[6] - v[2]) + (v[7] - v[3]);
        const len = Math.hypot(gx, gy, gz) || 1;
        nrm.push(-gx / len, -gy / len, -gz / len);

        // สีของผิวตรงนี้ = เฉลี่ยสีของมุมทั้ง 8 ให้น้ำหนักมุมที่อยู่ชิดผิวมากกว่า
        // มุมที่ลึกเข้าไปในเนื้อยังเป็นสีหิมะเดิม ถ้าเฉลี่ยเท่ากันหมดสีที่ทาจะซีดลง
        let cr = 0, cg = 0, cb = 0, cw = 0;
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = CORNERS[c];
          const wt = 1 / (Math.abs(v[c]) + 0.15);
          const ci = at3(f, x + ox, y + oy, z + oz) * 3;
          cr += f.c[ci] * wt; cg += f.c[ci + 1] * wt; cb += f.c[ci + 2] * wt; cw += wt;
        }
        col.push(LIN[Math.round(cr / cw)], LIN[Math.round(cg / cw)], LIN[Math.round(cb / cw)]);

        vmap[at(x, y, z)] = nv++;
      }

  // สี่เหลี่ยมของเส้นขอบที่จุดฐานอยู่ในช่วงของเรา
  // แกนหลัก a กับอีกสองแกน u v เรียงวนแบบ (x,y,z) (y,z,x) (z,x,y) เพื่อให้ทิศหน้าแผ่นคงที่
  const idx: number[] = [];
  const cell = (x: number, y: number, z: number) =>
    x < vx0 || y < vy0 || z < vz0 || x >= cx1 || y >= cy1 || z >= cz1 ? -1 : vmap[at(x, y, z)];
  for (let z = cz0; z < cz1; z++)
    for (let y = cy0; y < cy1; y++)
      for (let x = cx0; x < cx1; x++) {
        const inside = sample(f, x, y, z) > 0;
        for (let a = 0; a < 3; a++) {
          const ex = a === 0 ? 1 : 0, ey = a === 1 ? 1 : 0, ez = a === 2 ? 1 : 0;
          if ((sample(f, x + ex, y + ey, z + ez) > 0) === inside) continue;
          // u = แกนถัดไป v = แกนถัดจากนั้น
          const u = (a + 1) % 3, w2 = (a + 2) % 3;
          const ux = u === 0 ? 1 : 0, uy = u === 1 ? 1 : 0, uz = u === 2 ? 1 : 0;
          const vx = w2 === 0 ? 1 : 0, vy = w2 === 1 ? 1 : 0, vz = w2 === 2 ? 1 : 0;
          const q0 = cell(x, y, z);
          const q1 = cell(x - ux, y - uy, z - uz);
          const q2 = cell(x - ux - vx, y - uy - vy, z - uz - vz);
          const q3 = cell(x - vx, y - vy, z - vz);
          if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;
          // เนื้ออยู่ที่จุดฐาน = ผิวหันไปทาง +a ใช้ลำดับทวนเข็ม ไม่งั้นกลับลำดับ
          if (inside) idx.push(q0, q1, q2, q0, q2, q3);
          else idx.push(q0, q2, q1, q0, q3, q2);
        }
      }

  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), idx: new Uint32Array(idx) };
}

export function meshAll(f: Field): Mesh {
  return meshRegion(f, 0, 0, 0, f.nx - 1, f.ny - 1, f.nz - 1);
}

// ขนาดก้อนย่อย (จำนวนช่องต่อด้าน) แปรงหนึ่งครั้งมักแตะแค่ 1-8 ก้อน
export const CHUNK = 8;

export function chunkCount(f: Field): [number, number, number] {
  return [Math.ceil((f.nx - 1) / CHUNK), Math.ceil((f.ny - 1) / CHUNK), Math.ceil((f.nz - 1) / CHUNK)];
}

// ก้อนย่อยที่ต้องแปลงใหม่ เมื่อค่าในช่วงจุด [x0..x1] เปลี่ยน
// จุดหนึ่งจุดเป็นมุมของช่องรอบตัวมัน 8 ช่อง และช่องเหล่านั้นถูกใช้โดยก้อนข้างบนด้วย จึงขยายขอบอีกหนึ่ง
export function dirtyChunks(f: Field, b: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }): number[] {
  const [kx, ky, kz] = chunkCount(f);
  const lo = (p: number) => Math.max(0, Math.floor((p - 1) / CHUNK));
  const hi = (p: number, k: number) => Math.min(k - 1, Math.floor((p + 1) / CHUNK));
  const out: number[] = [];
  for (let z = lo(b.z0); z <= hi(b.z1, kz); z++)
    for (let y = lo(b.y0); y <= hi(b.y1, ky); y++)
      for (let x = lo(b.x0); x <= hi(b.x1, kx); x++) out.push(x + kx * (y + ky * z));
  return out;
}

export function meshChunk(f: Field, id: number): Mesh {
  const [kx, ky] = chunkCount(f);
  const x = id % kx, y = Math.floor(id / kx) % ky, z = Math.floor(id / (kx * ky));
  return meshRegion(f, x * CHUNK, y * CHUNK, z * CHUNK, (x + 1) * CHUNK, (y + 1) * CHUNK, (z + 1) * CHUNK);
}
