// หมู่บ้านคริสต์มาสยามค่ำคืน: ไฟประดับดวงเล็กกะพริบ ราวรั้วหิมะริมทาง และแถวบ้านฝั่งตรงข้ามราง
// ทุกอย่างสร้างเป็นช่วงตามฉาก (tile) ใช้รูปทรงและวัสดุร่วมกันให้คำสั่งวาดน้อย
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ---------- ไฟดวงเล็ก (fairy lights) ----------
// จุดเรืองแสงหนึ่งจุดต่อดวง แต่ละดวงกะพริบคนละจังหวะ (phase) สว่างขึ้นลงนุ่ม ๆ ไม่วูบวาบ
export function fairyMaterial(glow: THREE.Texture, small: boolean, pixelRatio: number) {
  // ขนาดดวง (รวมแสงฟุ้งรอบดวง) เป็นพิกเซลจอที่ระยะหนึ่งเมตร ต้องคูณความละเอียดจอ ไม่งั้นจอ Retina เห็นเป็นจุดจิ๋ว
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMap: { value: glow }, uSize: { value: (small ? 95 : 120) * pixelRatio } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float phase;
      uniform float uTime;
      uniform float uSize;
      varying vec3 vColor;
      varying float vLit;
      void main() {
        vColor = color;
        float tw = 0.55 + 0.45 * sin(uTime * (1.3 + fract(phase * 7.13) * 1.6) + phase * 6.2831);
        vLit = tw;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uSize * (0.7 + 0.3 * tw) / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vLit;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        // แกนกลางขาวอมสี ขอบเป็นสีของดวง
        vec3 c = mix(vColor, vec3(1.0), smoothstep(0.55, 1.0, t.a) * 0.6);
        gl_FragColor = vec4(c * (0.6 + vLit * 1.2), t.a * (0.45 + vLit * 0.55));
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const BULB_COLS = [0xffc46b, 0xff4d5e, 0x6fe08a, 0x6fb8ff, 0xfff1c9, 0xffd23a];
const WARM_COLS = [0xffd9a0, 0xffc46b, 0xfff1c9];

// สายไฟห้อยโค้งระหว่างจุด (catenary แบบง่าย) วางดวงไฟเป็นระยะ
export function stringLights(out: { p: number[]; c: number[]; ph: number[] }, a: THREE.Vector3, b: THREE.Vector3, sag: number, gap: number, warm: boolean, seed: number) {
  const n = Math.max(2, Math.round(a.distanceTo(b) / gap));
  const col = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * sag;
    out.p.push(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t);
    const list = warm ? WARM_COLS : BULB_COLS;
    col.setHex(list[(i + seed) % list.length]);
    out.c.push(col.r, col.g, col.b);
    out.ph.push(((i * 0.618 + seed * 0.37) % 1 + 1) % 1);
  }
}

// ไฟพันต้นสน: เกลียวรอบกรวยจากโคนถึงยอด
export function treeSpiral(out: { p: number[]; c: number[]; ph: number[] }, x: number, z: number, h: number, base: number, seed: number) {
  const col = new THREE.Color();
  const N = Math.round(h * 26);
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const a = t * Math.PI * 2 * 5.5 + seed;
    const rr = base * (1 - t) * 0.98 + 0.05;
    out.p.push(x + Math.cos(a) * rr, 0.5 + t * (h - 0.6), z + Math.sin(a) * rr);
    col.setHex(BULB_COLS[(i + seed) % BULB_COLS.length]);
    out.c.push(col.r, col.g, col.b);
    out.ph.push(((i * 0.381 + seed) % 1 + 1) % 1);
  }
}

export function bulbPoints(out: { p: number[]; c: number[]; ph: number[] }, mat: THREE.ShaderMaterial): THREE.Points {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(out.p, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(out.c, 3));
  g.setAttribute("phase", new THREE.Float32BufferAttribute(out.ph, 1));
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

// ---------- รั้วไม้หิมะริมทาง (ฝั่งตรงข้ามราง) ----------
// เสาไม้และราวสองเส้น หมวกหิมะบนเสา ยาวเท่าหนึ่งช่วงฉาก
export function fenceGeometry(len: number, step: number) {
  const wood: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  for (let x = 0; x <= len + 1e-6; x += step) {
    wood.push(new THREE.BoxGeometry(0.12, 1.0, 0.12).translate(x, 0.5, 0));
    snow.push(new THREE.SphereGeometry(0.1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1).translate(x, 1.0, 0));
  }
  for (const y of [0.42, 0.78]) wood.push(new THREE.BoxGeometry(len, 0.08, 0.06).translate(len / 2, y, 0));
  snow.push(new THREE.BoxGeometry(len, 0.05, 0.1).translate(len / 2, 0.84, 0));
  return { wood: mergeGeometries(wood)!, snow: mergeGeometries(snow)! };
}

// ---------- ท้องฟ้ากลางคืน ----------
// ไล่สีน้ำเงินเข้มลงม่วงอมส้มที่ขอบฟ้า ดาวระยิบ และดวงจันทร์นวล
export const NIGHT_SKY_FS = /* glsl */ `
  varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 warm; uniform float uTime;
  float h1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void main(){
    vec3 d = normalize(vP);
    float h = max(d.y, 0.0);
    vec3 c = mix(mid, top, pow(h, 0.45));
    // แสงเมืองอุ่นเรือง ๆ ใต้ขอบฟ้า
    c = mix(c, warm, pow(1.0 - h, 9.0) * 0.55);
    // ดาว: แบ่งฟ้าเป็นช่องเล็ก สุ่มดาวบางช่อง กะพริบช้า ๆ
    vec3 q = floor(d * 260.0);
    float s = h1(q);
    if (s > 0.9965 && d.y > 0.06) {
      vec3 f = fract(d * 260.0) - 0.5;
      float r = 1.0 - smoothstep(0.0, 0.32, length(f));
      c += vec3(0.85, 0.9, 1.0) * r * (0.55 + 0.45 * sin(uTime * (0.8 + s * 3.0) + s * 40.0)) * smoothstep(0.06, 0.3, d.y);
    }
    // ดวงจันทร์และรัศมี (ขวาบน ฝั่งเดียวกับแสงจันทร์)
    vec3 m = normalize(vec3(0.42, 0.5, -0.76));
    float md = dot(d, m);
    c += vec3(0.95, 0.97, 1.0) * smoothstep(0.99935, 0.9996, md);
    c += vec3(0.35, 0.45, 0.7) * pow(max(md, 0.0), 220.0) * 0.6;
    gl_FragColor = vec4(c, 1.0);
  }`;
