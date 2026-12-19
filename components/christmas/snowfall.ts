// หิมะโปรย: เกล็ดนุ่มหลายขนาด ตกช้า ๆ ปลิวตามลม หมุนวนเบา ๆ อยู่รอบกล้องเสมอ
// ตำแหน่งทุกเกล็ดคิดในการ์ดจอจากเวลา (ไม่ต้องวนอัปเดตทีละเกล็ดใน JavaScript) จึงใส่ได้หลายพันเกล็ดบนมือถือ
// เกล็ดใกล้กล้องใหญ่และเบลอนิด ๆ เหมือนหลุดโฟกัส เกล็ดไกลเล็กคม ให้ภาพมีความลึก
import * as THREE from "three";

export type SnowfallOpts = {
  count: number;
  box: [number, number, number]; // กว้าง สูง ลึก ของกล่องหิมะรอบกล้อง (เมตร)
  size?: number; // ขนาดเกล็ดโดยประมาณ (เมตร)
  speed?: number; // ความเร็วตก (เมตรต่อวินาที)
  opacity?: number;
};

export function createSnowfall(opts: SnowfallOpts) {
  const { count, box } = opts;
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seed[i * 4] = Math.random();
    seed[i * 4 + 1] = Math.random();
    seed[i * 4 + 2] = Math.random();
    seed[i * 4 + 3] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  // ตำแหน่งจริงคิดในเชดเดอร์ ใส่ไว้แค่ให้ three รู้จำนวนจุด
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uBox: { value: new THREE.Vector3(...box) },
      uSize: { value: (opts.size ?? 0.05) * 1.0 },
      uSpeed: { value: opts.speed ?? 0.7 },
      uOpacity: { value: opts.opacity ?? 0.95 },
      uScale: { value: 400 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uTime, uSize, uSpeed, uScale;
      uniform vec3 uCenter, uBox;
      varying float vAlpha;
      varying float vSoft;
      void main() {
        float sp = uSpeed * (0.55 + seed.w * 0.8);
        vec3 p = seed.xyz * uBox;
        p.y -= uTime * sp;
        // ปลิวตามลมช้า ๆ กับส่ายเป็นวงเล็ก ๆ ตามน้ำหนักเกล็ด
        float ph = seed.w * 6.2831;
        p.x += uTime * 0.18 + sin(uTime * 0.7 + ph) * 0.35 + sin(uTime * 0.23) * 0.6;
        p.z += cos(uTime * 0.55 + ph * 1.3) * 0.25;
        // วนกลับเข้ากล่องรอบกล้อง
        vec3 origin = uCenter - vec3(uBox.x * 0.5, 0.0, uBox.z * 0.5);
        origin.y = 0.0;
        p = origin + mod(p - origin, uBox);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = max(0.2, -mv.z);
        float sz = uSize * (0.6 + seed.z * 0.9);
        gl_PointSize = clamp(sz * uScale / d, 1.0, 46.0);
        // ใกล้มากเบลอและจางลง ไกลมากจางหาย
        vSoft = smoothstep(4.0, 0.6, d);
        vAlpha = smoothstep(0.25, 1.1, d) * (1.0 - smoothstep(uBox.z * 0.45, uBox.z * 0.6, d));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vAlpha;
      varying float vSoft;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float edge = mix(0.55, 0.05, vSoft);
        float a = 1.0 - smoothstep(1.0 - edge - 0.25, 1.0, r);
        a *= mix(1.0, 0.55, vSoft) * vAlpha * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 1.0, 1.0), a);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;
  return {
    points,
    // t = วินาทีตั้งแต่เริ่ม, center = จุดที่ให้หิมะล้อมรอบ (มักเป็นตำแหน่งกล้อง), h = ความสูงจอเป็นพิกเซล, fov = มุมกล้องแนวตั้ง
    update(t: number, center: THREE.Vector3, h: number, fov: number) {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uCenter.value.copy(center);
      // แปลงขนาดเกล็ด (เมตร) เป็นพิกเซลตามขนาดจอกับมุมกล้อง
      mat.uniforms.uScale.value = h / (2 * Math.tan((fov * Math.PI) / 360));
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
