// เนื้อหิมะของตุ๊กตาที่ปั้น และมือถุงมือที่ใช้ปั้น (ใช้ร่วมกันทั้งลานปั้น หมู่บ้าน และหน้าต่างดูใกล้)
import * as THREE from "three";
import { worldUV } from "./realScene";

// ---------- เนื้อหิมะ ----------
// หิมะที่โกยมาโปะเป็นก้อน: ผิวไม่เรียบ เป็นก้อนปุยนูนบุ๋ม ร่องระหว่างก้อนเย็นสีฟ้าอ่อน มีเม็ดหิมะเล็ก ๆ
// (ลายนูนจากพื้นผิวหิมะจริงซ้อนกับลายสุ่มในเชดเดอร์) เหลือบฟ้าอ่อนตามขอบ
// และมีประกายเกล็ดน้ำแข็งเล็ก ๆ ที่วิบวับเมื่อมุมมองเปลี่ยน เหมือนหิมะโดนแดด
let snowNor: THREE.Texture | null = null;

// ลายสุ่ม 3 มิติแบบค่า (value noise) กับผลรวมหลายชั้น ใช้ทำก้อนนูนและร่องของหิมะ
const SNOW_NOISE = `
float snowHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float snowNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(snowHash(i), snowHash(i + vec3(1,0,0)), f.x), mix(snowHash(i + vec3(0,1,0)), snowHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(snowHash(i + vec3(0,0,1)), snowHash(i + vec3(1,0,1)), f.x), mix(snowHash(i + vec3(0,1,1)), snowHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float snowFbm(vec3 p) { return snowNoise(p) * 0.62 + snowNoise(p * 2.13 + 7.1) * 0.38; }
// ความสูงของก้อนนูนบนผิว: ก้อนใหญ่ระดับนิ้ว + เม็ดเล็ก
float snowBump(vec3 p) { return snowNoise(p * 14.0) * 0.7 + snowNoise(p * 38.0 + 3.7) * 0.3; }
`;
// สวิตช์รวมของผิวก้อนปุย (ใช้ร่วมทุกวัสดุหิมะ) ไว้วัดว่าเชดเดอร์กินแรงเท่าไร และลดคุณภาพบนเครื่องช้า
export const snowFluffy = { value: 1 };
export function sculptSnowMaterial(): THREE.MeshPhysicalMaterial {
  if (!snowNor && typeof document !== "undefined") {
    snowNor = new THREE.TextureLoader().load("/village/textures/snow_02_nor.jpg");
    snowNor.wrapS = snowNor.wrapT = THREE.RepeatWrapping;
  }
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    normalMap: snowNor,
    normalScale: new THREE.Vector2(0.55, 0.55),
    sheen: 0.8,
    sheenColor: new THREE.Color(0xd7e7ff),
    sheenRoughness: 0.55,
    clearcoat: 0.08,
    clearcoatRoughness: 0.6,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFluffy = snowFluffy;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSparkleW;\n" + SNOW_NOISE)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          // ผิวไม่กลมเนียนเกินไป: นูนบุ๋มช้า ๆ ระดับฝ่ามือ เหมือนหิมะที่โกยมาโปะทีละกำ (ขอบภาพจะไม่เป็นวงกลมเป๊ะ)
          vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
          transformed += objectNormal * (snowFbm(wp0 * 4.2) - 0.5) * 0.026;
        }
        vSparkleW = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSparkleW;\nuniform float uFluffy;\n" + SNOW_NOISE)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // ร่องระหว่างก้อนหิมะดูลึกและเย็นขึ้น (ฟ้าอ่อน) ยอดก้อนสว่าง ให้เห็นเป็นก้อนปุยไม่ใช่ผิวพลาสติก
        if (uFluffy > 0.5) {
        float snowLump = snowFbm(vSparkleW * 9.0);
        float snowGrain = snowNoise(vSparkleW * 34.0);
        diffuseColor.rgb *= mix(vec3(0.80, 0.86, 0.96), vec3(1.0), smoothstep(0.22, 0.68, snowLump * 0.8 + snowGrain * 0.2));
        }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        if (uFluffy > 0.5) {
          // ก้อนนูนเล็ก ๆ ทั่วผิว (ระดับนิ้วมือกับเม็ดหิมะ) คิดจากความชันของลายสุ่ม 3 มิติ ไม่ขึ้นกับความละเอียดของตาข่าย
          const float e = 0.006;
          vec3 p = vSparkleW;
          float h0 = snowBump(p);
          vec3 g = vec3(snowBump(p + vec3(e, 0.0, 0.0)) - h0, snowBump(p + vec3(0.0, e, 0.0)) - h0, snowBump(p + vec3(0.0, 0.0, e)) - h0) / e;
          vec3 gv = (viewMatrix * vec4(g, 0.0)).xyz;
          normal = normalize(normal - 0.011 * (gv - dot(gv, normal) * normal));
        }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          vec3 cellP = floor(vSparkleW * 95.0);
          float h = fract(sin(dot(cellP, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          vec3 vd = normalize(vViewPosition);
          float tw = fract(h * 7.31 + dot(vd, vec3(3.1, 1.7, 2.3)) * 1.6);
          float spark = step(0.987, h) * smoothstep(0.72, 1.0, tw);
          totalEmissiveRadiance += vec3(0.95, 0.98, 1.0) * spark * 1.5;
        }`,
      );
  };
  m.customProgramCacheKey = () => "sculpt-snow-fluffy";
  return m;
}
// ตุ๊กตาที่ปั้นไม่มีพิกัดพื้นผิว ฉายตามแกน (ตารางละ 60 ซม.) ให้ลายเม็ดหิมะใช้ได้
export const snowUV = (g: THREE.BufferGeometry) => worldUV(g, 0.6);

// ---------- มือถุงมือ ----------
// ถุงมือถักไหมพรม ลอยอยู่ตรงจุดที่จะปั้น ฝ่ามือหันเข้าหาผิว
//   ชี้อยู่เฉย ๆ   ลอยขึ้นลงเบา ๆ
//   เติม/ปั้นก้อน  ตบ ๆ ลงไปเป็นจังหวะ ก้อนหิมะฟุ้งเล็กน้อย
//   เกลี่ย        ถูไปมาซ้ายขวา
//   ขุด          ตักออกแล้วยกขึ้น
export type HandMode = "idle" | "pat" | "rub" | "scoop";
export function buildGlove(knit: THREE.Material, cuff: THREE.Material) {
  const g = new THREE.Group();
  const inner = new THREE.Group(); // หมุนทั้งมือรอบจุดกดตามท่า
  g.add(inner);
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.1, 8, 18), knit);
  palm.scale.set(1, 1, 0.55);
  palm.position.set(0, 0.11, 0);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.06, 6, 12), knit);
  thumb.position.set(0.085, 0.085, 0.01);
  thumb.rotation.z = -0.7;
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.08, 22), cuff);
  wrist.position.set(0, 0.235, 0);
  for (const m of [palm, thumb, wrist]) {
    m.castShadow = true;
    inner.add(m);
  }
  // มือนอนคว่ำแนบผิว: ปลายนิ้วอยู่ที่จุดกด ข้อมือยื่นออกไปทาง -z ของกลุ่ม (จะหันให้ชี้มาทางกล้อง)
  let t = 0;
  const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  return {
    group: g,
    // วางมือที่จุด p บนผิว n ข้อมือชี้มาทางกล้อง ทำท่าตามโหมด
    update: (dt: number, p: THREE.Vector3, n: THREE.Vector3, cam: THREE.Vector3, mode: HandMode, reduced: boolean) => {
      t += dt;
      g.position.copy(p);
      by.copy(n).normalize();
      // ทิศไปหากล้องบนระนาบผิว ถ้ากล้องอยู่ตรงแนวตั้งฉากพอดี ใช้ทิศใดก็ได้ที่ตั้งฉาก
      bz.copy(cam).sub(p);
      bz.addScaledVector(by, -bz.dot(by));
      if (bz.lengthSq() < 1e-6) bz.set(1, 0, 0).addScaledVector(by, -by.x);
      bz.normalize().negate(); // ข้อมืออยู่ฝั่ง -z จึงให้ -z ชี้ไปหากล้อง
      bx.crossVectors(by, bz).normalize();
      basis.makeBasis(bx, by, bz);
      g.quaternion.setFromRotationMatrix(basis);
      let off = 0.07 + (reduced ? 0 : Math.sin(t * 2.4) * 0.012); // ลอยห่างผิวนิดหนึ่ง
      let side = 0;
      let tilt = 0;
      if (mode === "pat") off = reduced ? 0.02 : 0.012 + Math.abs(Math.sin(t * 11)) * 0.06;
      if (mode === "rub") {
        off = 0.012;
        side = reduced ? 0 : Math.sin(t * 9) * 0.06;
      }
      if (mode === "scoop") {
        const ph = reduced ? 0.5 : (t * 2.2) % 1;
        off = 0.015 + ph * 0.08;
        tilt = 0.15 + ph * 0.6;
      }
      inner.position.set(side, off, 0);
      inner.rotation.set(-Math.PI / 2 + tilt, 0, 0);
      // บีบตัวนิดหนึ่งตอนตบลงสุด เหมือนมือกดหิมะ
      const squash = mode === "pat" && !reduced ? 1 - Math.max(0, 0.03 - off) * 3 : 1;
      inner.scale.set(1, 1, squash);
    },
    dispose: () => {
      for (const m of [palm, thumb, wrist]) m.geometry.dispose();
    },
  };
}

// ---------- หิมะฟุ้งตอนตบ ----------
export function createPuffs(glow: THREE.Texture | null) {
  const N = 40;
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.035, map: glow ?? undefined, transparent: true, depthWrite: false, opacity: 0.9 });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let next = 0;
  return {
    points,
    emit: (p: THREE.Vector3, n: THREE.Vector3, count = 5) => {
      for (let k = 0; k < count; k++) {
        const i = next++ % N;
        pos.set([p.x, p.y, p.z], i * 3);
        vel.set([n.x * 0.6 + (Math.random() - 0.5) * 0.9, n.y * 0.6 + Math.random() * 0.7, n.z * 0.6 + (Math.random() - 0.5) * 0.9], i * 3);
        life[i] = 0.5 + Math.random() * 0.3;
      }
    },
    update: (dt: number) => {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) {
          pos[i * 3 + 1] = -100;
          continue;
        }
        life[i] -= dt;
        vel[i * 3 + 1] -= 2.4 * dt;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose: () => (geo.dispose(), mat.dispose()),
  };
}
