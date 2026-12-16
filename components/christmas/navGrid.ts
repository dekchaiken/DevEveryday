// แผนที่พื้นที่เดินได้ของลาน (ตารางช่องละ 0.4 ม.) สร้างจากรูปทรงจริงของทุกอย่างในฉาก
// ทุกสามเหลี่ยมที่อยู่ในช่วงความสูงลำตัวคน (0.15–1.35 ม.) ถูกฉายลงพื้นแล้วปิดช่องที่ทับ
// จากนั้นขยายขอบออกเท่าความกว้างลำตัว คนจึงไม่เดินเฉียดหรือทะลุของ
// หาเส้นทางด้วย A* ที่ชอบเดินบนทางเดินจริง (ถนนไฟ วงรอบต้น ทางไปโซน) แล้วตัดมุมให้เส้นทางลื่น
import * as THREE from "three";

export const NAV_CELL = 0.4;
const HALF = 58;
const N = Math.ceil((HALF * 2) / NAV_CELL);
const Y_LO = 0.15;
const Y_HI = 1.35;

export type NavGrid = ReturnType<typeof createNavGrid>;

export function createNavGrid(opts: { walkLimit: number; preferred: (x: number, z: number) => boolean }) {
  const solid = new Uint8Array(N * N); // ของในฉากที่ไม่ขยับ
  const dynHard = new Uint8Array(N * N); // บ้าน Exclusive และต้นไม้ (สูงกว่าคน เดินทะลุไม่ได้แน่นอน)
  const dynSoft = new Uint8Array(N * N); // ตุ๊กตาหิมะที่ผู้เล่นวาง สูงแค่เข่า
  const block = new Uint8Array(N * N); // รวมแล้วขยายขอบ = คนในลานห้ามเดิน
  // ของที่ผู้เล่นเดินชนในโหมดเดินสำรวจ: ของใหญ่ขยายขอบเหมือนเดิม แต่ตุ๊กตาหิมะไม่ขยาย
  // ช่องตุ๊กตาห่างกัน 1.2 ม. ถ้าขยายขอบด้วย ตุ๊กตาสองตัวที่อยู่ติดกันจะปิดทางสนิท
  // ลานที่คนวางตุ๊กตาเต็มจะกลายเป็นเขาวงกตที่เดินไม่ได้เลย
  const walkBlock = new Uint8Array(N * N);
  const pref = new Uint8Array(N * N); // ทางเดินที่อยากให้เดิน
  const toI = (x: number) => Math.floor((x + HALF) / NAV_CELL);
  const cx = (i: number) => (i + 0.5) * NAV_CELL - HALF;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = cx(i);
      const z = cx(j);
      const r = Math.hypot(x, z);
      if (r > opts.walkLimit) solid[j * N + i] = 1;
      else if (opts.preferred(x, z)) pref[j * N + i] = 1;
    }

  const mark = (arr: Uint8Array, x: number, z: number) => {
    const i = toI(x);
    const j = toI(z);
    if (i >= 0 && j >= 0 && i < N && j < N) arr[j * N + i] = 1;
  };

  // ฉายสามเหลี่ยมหนึ่งรูปลงตาราง: ไล่ตามขอบ (ครอบคลุมผนังตั้งฉากที่ฉายแล้วเป็นเส้น) และเติมด้านใน
  function rasterTri(ax: number, az: number, bx: number, bz: number, qx: number, qz: number) {
    const edge = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.ceil(len / (NAV_CELL * 0.5)));
      for (let s = 0; s <= steps; s++) mark(solid, x0 + ((x1 - x0) * s) / steps, z0 + ((z1 - z0) * s) / steps);
    };
    edge(ax, az, bx, bz);
    edge(bx, bz, qx, qz);
    edge(qx, qz, ax, az);
    const minI = Math.max(0, toI(Math.min(ax, bx, qx)));
    const maxI = Math.min(N - 1, toI(Math.max(ax, bx, qx)));
    const minJ = Math.max(0, toI(Math.min(az, bz, qz)));
    const maxJ = Math.min(N - 1, toI(Math.max(az, bz, qz)));
    if ((maxI - minI) * (maxJ - minJ) > 4000) return;
    const d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz);
    if (Math.abs(d) < 1e-9) return;
    for (let j = minJ; j <= maxJ; j++)
      for (let i = minI; i <= maxI; i++) {
        const px = cx(i);
        const pz = cx(j);
        const l1 = ((bz - qz) * (px - qx) + (qx - bx) * (pz - qz)) / d;
        const l2 = ((qz - az) * (px - qx) + (ax - qx) * (pz - qz)) / d;
        if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) solid[j * N + i] = 1;
      }
  }

  // ไล่ทุก Mesh ใต้กลุ่มที่ส่งมา (รวม InstancedMesh ทุกชิ้น) ข้ามของที่ระบุว่าไม่ต้องนับ
  function rasterize(roots: THREE.Object3D[], skip: (o: THREE.Object3D) => boolean) {
    const m = new THREE.Matrix4();
    const im = new THREE.Matrix4();
    const e = m.elements;
    for (const root of roots) {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || skip(o)) return;
        const pos = mesh.geometry?.getAttribute("position") as THREE.BufferAttribute | undefined;
        if (!pos) return;
        const idx = mesh.geometry.index;
        const triCount = idx ? idx.count / 3 : pos.count / 3;
        const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
        const copies = inst ? inst.count : 1;
        const P = pos.array as ArrayLike<number>;
        const stride = (pos as THREE.BufferAttribute & { data?: { stride: number } }).data?.stride ?? 3;
        const off = (pos as THREE.BufferAttribute & { offset?: number }).offset ?? 0;
        const vx = new Float32Array(3);
        const vy = new Float32Array(3);
        const vz = new Float32Array(3);
        for (let c = 0; c < copies; c++) {
          if (inst) {
            inst.getMatrixAt(c, im);
            m.multiplyMatrices(mesh.matrixWorld, im);
          } else m.copy(mesh.matrixWorld);
          for (let t = 0; t < triCount; t++) {
            let lo = Infinity;
            let hi = -Infinity;
            for (let k = 0; k < 3; k++) {
              const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k;
              const a = off + vi * stride;
              const x = P[a];
              const y = P[a + 1];
              const z = P[a + 2];
              vx[k] = e[0] * x + e[4] * y + e[8] * z + e[12];
              vy[k] = e[1] * x + e[5] * y + e[9] * z + e[13];
              vz[k] = e[2] * x + e[6] * y + e[10] * z + e[14];
              if (vy[k] < lo) lo = vy[k];
              if (vy[k] > hi) hi = vy[k];
            }
            if (hi < Y_LO || lo > Y_HI) continue;
            rasterTri(vx[0], vz[0], vx[1], vz[1], vx[2], vz[2]);
          }
        }
      });
    }
  }

  function circle(arr: Uint8Array, x: number, z: number, r: number) {
    const i0 = Math.max(0, toI(x - r));
    const i1 = Math.min(N - 1, toI(x + r));
    const j0 = Math.max(0, toI(z - r));
    const j1 = Math.min(N - 1, toI(z + r));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(cx(i) - x, cx(j) - z) <= r) arr[j * N + i] = 1;
  }

  // รวมแล้วขยายขอบออก 1 ช่อง (≈ ครึ่งความกว้างไหล่) ทั้งแนวตรงและแนวทแยง
  // ขยายขอบออก 1 ช่อง (≈ ครึ่งความกว้างไหล่) ทั้งแนวตรงและแนวทแยง
  function grow(dst: Uint8Array, src: Uint8Array) {
    dst.set(src);
    for (let j = 1; j < N - 1; j++)
      for (let i = 1; i < N - 1; i++) {
        const k = j * N + i;
        if (src[k]) continue;
        if (src[k - 1] | src[k + 1] | src[k - N] | src[k + N] | src[k - N - 1] | src[k - N + 1] | src[k + N - 1] | src[k + N + 1]) dst[k] = 1;
      }
  }
  const scratch = new Uint8Array(N * N);
  function finalize() {
    for (let k = 0; k < N * N; k++) scratch[k] = solid[k] | dynHard[k] | dynSoft[k];
    grow(block, scratch);
    for (let k = 0; k < N * N; k++) scratch[k] = solid[k] | dynHard[k];
    grow(walkBlock, scratch);
    for (let k = 0; k < N * N; k++) if (dynSoft[k]) walkBlock[k] = 1;
  }

  const free = (x: number, z: number) => {
    const i = toI(x);
    const j = toI(z);
    return i >= 0 && j >= 0 && i < N && j < N && !block[j * N + i];
  };

  // ช่องว่างที่ใกล้ที่สุด (ค้นเป็นวงออกไปไม่เกิน maxR เมตร)
  function nearestIn(mask: Uint8Array, x: number, z: number, maxR: number): { x: number; z: number } | null {
    const i0 = toI(x);
    const j0 = toI(z);
    const R = Math.ceil(maxR / NAV_CELL);
    if (i0 >= 0 && j0 >= 0 && i0 < N && j0 < N && !mask[j0 * N + i0]) return { x, z };
    for (let r = 1; r <= R; r++) {
      let best: { x: number; z: number } | null = null;
      let bd = Infinity;
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = i0 + di;
          const j = j0 + dj;
          if (i < 0 || j < 0 || i >= N || j >= N || mask[j * N + i]) continue;
          const d = Math.hypot(cx(i) - x, cx(j) - z);
          if (d < bd) {
            bd = d;
            best = { x: cx(i), z: cx(j) };
          }
        }
      if (best) return best;
    }
    return null;
  }
  function nearestFree(x: number, z: number, maxR = 3): { x: number; z: number } | null {
    if (free(x, z)) return { x, z };
    const i0 = toI(x);
    const j0 = toI(z);
    const R = Math.ceil(maxR / NAV_CELL);
    for (let r = 1; r <= R; r++) {
      let best: { x: number; z: number } | null = null;
      let bd = Infinity;
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = i0 + di;
          const j = j0 + dj;
          if (i < 0 || j < 0 || i >= N || j >= N || block[j * N + i]) continue;
          const d = Math.hypot(cx(i) - x, cx(j) - z);
          if (d < bd) {
            bd = d;
            best = { x: cx(i), z: cx(j) };
          }
        }
      if (best) return best;
    }
    return null;
  }

  // มองเห็นกันโดยไม่มีของขวาง (ใช้ตัดมุมเส้นทาง)
  function clearLine(x0: number, z0: number, x1: number, z1: number) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(len / (NAV_CELL * 0.45)));
    for (let s = 1; s < steps; s++) if (!free(x0 + ((x1 - x0) * s) / steps, z0 + ((z1 - z0) * s) / steps)) return false;
    return true;
  }

  // ---------- A* (8 ทิศ) ใช้ตัวเลขรุ่นแทนการล้างอาเรย์ทุกครั้ง ----------
  const g = new Float32Array(N * N);
  const came = new Int32Array(N * N);
  const gen = new Uint32Array(N * N);
  const closedGen = new Uint32Array(N * N);
  let stamp = 0;
  const heapI: number[] = [];
  const heapF: number[] = [];
  const push = (i: number, f: number) => {
    heapI.push(i);
    heapF.push(f);
    let c = heapI.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heapF[p] <= heapF[c]) break;
      [heapI[p], heapI[c]] = [heapI[c], heapI[p]];
      [heapF[p], heapF[c]] = [heapF[c], heapF[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heapI[0];
    const li = heapI.pop()!;
    const lf = heapF.pop()!;
    if (heapI.length) {
      heapI[0] = li;
      heapF[0] = lf;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m2 = c;
        if (l < heapI.length && heapF[l] < heapF[m2]) m2 = l;
        if (r < heapI.length && heapF[r] < heapF[m2]) m2 = r;
        if (m2 === c) break;
        [heapI[m2], heapI[c]] = [heapI[c], heapI[m2]];
        [heapF[m2], heapF[c]] = [heapF[c], heapF[m2]];
        c = m2;
      }
    }
    return top;
  };
  const DIRS = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];
  const OFF_PATH = 1.45; // เดินนอกทางเดินแพงกว่า คนจึงเลือกเดินบนทางเมื่อทำได้

  function findPath(sx: number, sz: number, tx: number, tz: number, maxExpand = 30000): { x: number; z: number }[] | null {
    const s = nearestFree(sx, sz, 2);
    const t = nearestFree(tx, tz, 2);
    if (!s || !t) return null;
    const si = toI(s.x) + toI(s.z) * N;
    const ti = toI(t.x) + toI(t.z) * N;
    stamp++;
    heapI.length = 0;
    heapF.length = 0;
    const tI = ti % N;
    const tJ = Math.floor(ti / N);
    const h = (k: number) => {
      const dx = Math.abs((k % N) - tI);
      const dz = Math.abs(Math.floor(k / N) - tJ);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };
    g[si] = 0;
    gen[si] = stamp;
    came[si] = -1;
    push(si, h(si));
    let expanded = 0;
    let found = false;
    while (heapI.length) {
      const cur = pop();
      if (closedGen[cur] === stamp) continue;
      closedGen[cur] = stamp;
      if (cur === ti) {
        found = true;
        break;
      }
      if (++expanded > maxExpand) break;
      const ci = cur % N;
      const cj = Math.floor(cur / N);
      for (const [di, dj, w] of DIRS) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const nk = nj * N + ni;
        if (block[nk] || closedGen[nk] === stamp) continue;
        // ห้ามตัดมุมทแยงผ่านของ
        if (di && dj && (block[cj * N + ni] || block[nj * N + ci])) continue;
        const ng = g[cur] + w * (pref[nk] ? 1 : OFF_PATH);
        if (gen[nk] === stamp && ng >= g[nk]) continue;
        gen[nk] = stamp;
        g[nk] = ng;
        came[nk] = cur;
        push(nk, ng + h(nk));
      }
    }
    if (!found) return null;
    const cells: { x: number; z: number }[] = [];
    for (let k = ti; k !== -1; k = came[k]) cells.push({ x: cx(k % N), z: cx(Math.floor(k / N)) });
    cells.reverse();
    // ตัดมุม: ข้ามไปจุดไกลสุดที่ยังมองเห็นได้ (แต่ไม่ข้ามเกิน 24 ช่อง เส้นทางจึงยังโค้งตามทางเดิน)
    const out: { x: number; z: number }[] = [];
    let a = 0;
    while (a < cells.length - 1) {
      let b = Math.min(cells.length - 1, a + 24);
      while (b > a + 1 && !clearLine(cells[a].x, cells[a].z, cells[b].x, cells[b].z)) b--;
      out.push(cells[b]);
      a = b;
    }
    return out;
  }

  return {
    rasterize,
    stampSolid: (x: number, z: number, r: number) => circle(solid, x, z, r),
    setDynamic: (list: { x: number; z: number; r: number; soft?: boolean }[]) => {
      dynHard.fill(0);
      dynSoft.fill(0);
      for (const c of list) circle(c.soft ? dynSoft : dynHard, c.x, c.z, c.r);
      finalize();
    },
    finalize,
    free,
    // ผู้เล่นในโหมดเดินสำรวจ: ตุ๊กตาหิมะไม่ขยายขอบ จึงยังเบียดผ่านช่องระหว่างตัวได้
    freeWalk: (x: number, z: number) => {
      const i = toI(x);
      const j = toI(z);
      return i >= 0 && j >= 0 && i < N && j < N && !walkBlock[j * N + i];
    },
    nearestFree,
    nearestFreeWalk: (x: number, z: number, maxR = 6) => nearestIn(walkBlock, x, z, maxR),
    clearLine,
    findPath,
  };
}
