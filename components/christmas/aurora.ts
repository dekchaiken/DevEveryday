import * as THREE from "three";

// แสงเหนือบนขอบฟ้า
//
// เป็นผนังทรงกระบอกใบเดียวครอบฉากไว้ แล้ววาดม่านแสงด้วยเชเดอร์ทั้งหมด
// ไม่มีพื้นผิวรูปภาพ ไม่มีอนุภาค จึงเป็นของชิ้นเดียวและ draw call เดียว
//
// วาดแบบบวกแสง (additive) ล้วน ไม่มีการบัง ไม่ลดความสว่างของดาวหรือตึกที่อยู่หลัง
// และปิดหมอกไว้ เพราะอยู่ไกลกว่าระยะหมอกมาก ถ้าเปิดจะโดนกลืนไปทั้งผืน

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision mediump float;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uLow;   // สีขอบล่างของม่าน (เขียวอมฟ้า)
  uniform vec3 uHigh;  // สีปลายม่านที่จางขึ้นฟ้า (ม่วงอมชมพู)
  uniform float uAt; // ตำแหน่งรอบวงที่ให้แสงเข้มที่สุด (0..1 ตาม uv ของผนัง)
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float x = vUv.x;
    float y = vUv.y;

    // ม่านแสงสามผืนซ้อนกัน แต่ละผืนลอยคนละจังหวะและคนละความสูง
    // จึงไม่เห็นเป็นแถบเดียวที่เลื่อนไปมา
    float v = 0.0;
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float off = fk * 2.3;
      float t = uTime * (0.030 + fk * 0.011);

      // ขอบล่างของม่านเป็นคลื่นช้า ๆ ไม่ใช่เส้นตรง
      float base = 0.26 + 0.11 * fk + 0.10 * noise(vec2(x * 6.0 + off, t * 3.0)) + 0.045 * sin(x * 21.0 + off + t * 5.0);
      float h = 0.24 + 0.11 * noise(vec2(x * 4.0 - off, t * 2.0));

      // สว่างสุดที่ขอบล่างแล้วไล่จางขึ้นไป เหมือนม่านแสงจริง
      float band = smoothstep(base, base + h * 0.3, y) * (1.0 - smoothstep(base + h * 0.35, base + h, y));

      // ริ้วแนวตั้งถี่ ๆ คือลายที่ทำให้ดูเป็นม่านไม่ใช่แถบสีเรียบ
      float streak = 0.42 + 0.58 * noise(vec2(x * 38.0 + off * 9.0, t * 4.0));

      v += band * streak * (0.78 - fk * 0.17);
    }

    // จางหายที่ขอบบนและขอบล่างของผนัง ไม่ให้เห็นรอยตัดเป็นเส้นตรง
    v *= smoothstep(0.0, 0.16, y) * (1.0 - smoothstep(0.74, 1.0, y));

    // เข้มที่สุดด้านหลังต้น แล้วค่อยจางลงเมื่อหมุนกล้องไปอีกฝั่ง
    float d = abs(fract(x - uAt + 0.5) - 0.5) * 2.0;
    v *= mix(1.0, 0.18, smoothstep(0.25, 0.95, d));

    vec3 col = mix(uLow, uHigh, clamp(y * 1.5 - 0.2, 0.0, 1.0));
    gl_FragColor = vec4(col * v * uOpacity, 1.0);
  }
`;

// setDim: หรี่ม่านแสงชั่วคราว (0 = เท่าเดิม, 1 = หรี่สุด) ใช้ตอนส่องกล้องดูดาว
export type Aurora = {
  mesh: THREE.Mesh;
  update: (t: number, reduced: boolean) => void;
  setDim: (k: number) => void;
  dispose: () => void;
};

// atU: ตำแหน่งรอบวงที่ม่านแสงเข้มที่สุด เทียบกับ uv ของผนัง (0..1)
// 0.5 คือด้านหลังต้น ซึ่งเป็นทิศที่กล้องเริ่มต้นหันไป หาค่านี้จากการดูของจริง
// ไม่ใช่จากการแปลงมุมเป็น uv เพราะ uv ของ CylinderGeometry เริ่มนับคนละที่กับมุมในฉาก
export function createAurora(opts: { small: boolean; atU?: number; radius?: number }): Aurora {
  const R = opts.radius ?? 212;
  // ช่วงที่ม่านสว่างที่สุดอยู่ราว 26-60 หน่วยเหนือพื้น คิดเป็นมุมเงย 7-16 องศาที่ระยะนี้
  // ซึ่งคือแถบฟ้าที่พอมองเห็นเหนือเส้นตึก ถ้าวางสูงกว่านี้จะพ้นขอบบนของจอไปเลย
  const H = 100;
  const BASE_Y = 0;

  const geo = new THREE.CylinderGeometry(R, R, H, opts.small ? 48 : 80, 1, true);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      // มือถือเบาลงหน่อย ม่านแสงกินพื้นที่จอมาก ค่าเต็มจะแย่งแรงจากฉากหลัก
      uOpacity: { value: opts.small ? 1.6 : 2.4 },
      uLow: { value: new THREE.Color(0x5ff0b8) },
      uHigh: { value: new THREE.Color(0x8f6ad8) },
      uAt: { value: opts.atU ?? 0.5 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide, // กล้องอยู่ข้างในทรงกระบอก
    fog: false,
  });

  const FULL = mat.uniforms.uOpacity.value as number;
  let dim = 0; // ค่าที่ต้องการ
  let dimNow = 0; // ค่าปัจจุบัน ค่อย ๆ ไล่ตามเพื่อไม่ให้แสงกระพริบ

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "aurora";
  mesh.position.y = BASE_Y + H / 2;
  mesh.renderOrder = -2; // หลังทุกอย่าง วาดก่อนฉากหลัก
  mesh.frustumCulled = false;

  return {
    mesh,
    // ลดการเคลื่อนไหว = หยุดม่านไว้เฉย ๆ แต่ยังเห็นแสง
    update: (t, reduced) => {
      if (!reduced) mat.uniforms.uTime.value = t;
      if (dimNow !== dim) {
        dimNow += Math.sign(dim - dimNow) * Math.min(Math.abs(dim - dimNow), 0.035);
        if (Math.abs(dim - dimNow) < 0.004) dimNow = dim;
        mat.uniforms.uOpacity.value = FULL * (1 - dimNow);
        mesh.visible = dimNow < 0.999;
      }
    },
    setDim: (k) => {
      dim = Math.min(1, Math.max(0, k));
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
