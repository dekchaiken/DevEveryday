// สไตล์เดียวกันทั้งชุดของแต่ง: "ผ้าสักหลาดทำมือ" นุ่มฟู ด้าน มีขนผ้าเรืองนวลตามขอบ (เหมือนผิวหิมะของตุ๊กตา)
// ของทุกชิ้นไม่ว่าจะปั้นด้วยโค้ดหรือเป็นโมเดลที่โหลดมา ถูกแปลงเป็นวัสดุนี้ จึงวางคู่กันแล้วกลมกลืน
//   - สีถูกปรับให้นุ่มตา (ลดความสดลงนิด ไม่ดำสนิท ไม่ขาวจ้า)
//   - โลหะกลายเป็นผ้าสีทองมัสตาร์ด แก้วเคลือบกลายเป็นผ้าสีเดียวกัน
//   - ลายขนผ้าละเอียดคิดจากตำแหน่งในโลก (ไม่ขึ้นกับพิกัดพื้นผิวของแต่ละรูปทรง) ทุกชิ้นจึงดูเป็นผ้าผืนเดียวกัน
// ที่ไม่แปลง: ของเรืองแสง (ไฟ เปลวเทียน วงแหวนนางฟ้า) แก้วใส (เลนส์ ลูกแก้ว) และลายพิมพ์โปร่งใส (ตัวหนังสือ แก้มชมพู)
import * as THREE from "three";

export type PlushKind = "felt" | "fleece";

const FUZZ = `
float plHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float plNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(plHash(i), plHash(i + vec3(1,0,0)), f.x), mix(plHash(i + vec3(0,1,0)), plHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(plHash(i + vec3(0,0,1)), plHash(i + vec3(1,0,1)), f.x), mix(plHash(i + vec3(0,1,1)), plHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const cache = new Map<string, THREE.MeshPhysicalMaterial>();

// สีนุ่มตา: ลดความสดเล็กน้อย กันดำสนิทกับขาวจ้า
export function softColor(c: THREE.Color): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return new THREE.Color().setHSL(hsl.h, Math.min(hsl.s * 0.88, 0.82), Math.min(0.9, Math.max(0.085, hsl.l)));
}

export function plushMat(color: number | THREE.Color, kind: PlushKind = "felt", opts: { map?: THREE.Texture | null; side?: THREE.Side } = {}): THREE.MeshPhysicalMaterial {
  const c = softColor(new THREE.Color(color));
  const key = `${c.getHexString()}|${kind}|${opts.map?.uuid ?? ""}|${opts.side ?? 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const fleece = kind === "fleece";
  // สีเข้มให้ขนเรืองน้อยลง ไม่งั้นดำกลายเป็นเทาซีด
  const l = c.getHSL({ h: 0, s: 0, l: 0 }).l;
  const glowMix = (fleece ? 0.3 : 0.2) * Math.min(1, 0.35 + l * 1.4);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    map: opts.map ?? null,
    roughness: 0.94,
    sheen: (fleece ? 0.9 : 0.7) * Math.min(1, 0.45 + l * 1.2),
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), glowMix),
    sheenRoughness: fleece ? 0.6 : 0.42,
    side: opts.side ?? THREE.FrontSide,
  });
  const freq = fleece ? "150.0" : "260.0";
  const amp = fleece ? "0.0045" : "0.002";
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPlushW;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlushW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPlushW;\n" + FUZZ)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // เส้นใยผ้าทำให้สีไม่เรียบเป็นพลาสติก ด่างอ่อน ๆ
        diffuseColor.rgb *= 0.93 + 0.07 * plNoise(vPlushW * ${freq} * 0.35);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          // ขนผ้าละเอียดทั่วผิว (ความชันของลายสุ่ม) ไม่ขึ้นกับพิกัดพื้นผิวของรูปทรง
          const float e = 0.0012;
          vec3 p = vPlushW * ${freq};
          float h0 = plNoise(p);
          vec3 g = vec3(plNoise(p + vec3(e * ${freq}, 0.0, 0.0)) - h0, plNoise(p + vec3(0.0, e * ${freq}, 0.0)) - h0, plNoise(p + vec3(0.0, 0.0, e * ${freq})) - h0) / e;
          vec3 gv = (viewMatrix * vec4(g, 0.0)).xyz;
          normal = normalize(normal - ${amp} * (gv - dot(gv, normal) * normal));
        }`,
      );
  };
  m.customProgramCacheKey = () => `plush-${kind}`;
  m.userData.shared = true;
  m.userData.plush = true;
  cache.set(key, m);
  return m;
}

// สีเฉลี่ยของภาพพื้นผิว (ใช้กับโมเดลที่โหลดมา ให้ได้สีหลักของแต่ละชิ้นส่วน)
const avgCache = new Map<string, THREE.Color>();
function averageColor(tex: THREE.Texture): THREE.Color | null {
  const hit = avgCache.get(tex.uuid);
  if (hit) return hit;
  const img = tex.image as CanvasImageSource | undefined;
  if (!img || typeof document === "undefined") return null;
  try {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 8;
    const ctx = cv.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, 8, 8);
    const d = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    const c = new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
    avgCache.set(tex.uuid, c);
    return c;
  } catch {
    return null;
  }
}

// แปลงวัสดุหนึ่งชิ้นเป็นผ้านุ่ม (หรือคืนตัวเดิมถ้าเป็นของที่ไม่ควรแปลง)
export function toPlush(mat: THREE.Material): THREE.Material {
  const m = mat as THREE.MeshPhysicalMaterial;
  if (m.userData?.plush || m.userData?.keep) return mat;
  if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial || !(m.isMeshStandardMaterial || (mat as THREE.MeshPhongMaterial).isMeshPhongMaterial)) return mat;
  // เรืองแสงจริง (ไฟ เปลวเทียน ดาวบนยอดต้น)
  if (m.emissive && m.emissiveIntensity >= 0.9 && m.emissive.getHex() !== 0) return mat;
  // แก้วใสกับลายพิมพ์โปร่งใส
  if (m.transparent && (m.opacity < 0.6 || m.map)) return mat;
  let color = m.color ? m.color.clone() : new THREE.Color(0xffffff);
  let map: THREE.Texture | null = null;
  if (m.map) {
    // ลายวาดเอง (ลูกกวาด) เก็บไว้ ลายภาพถ่าย (เปลือกไม้ ไม้ โมเดล) ใช้สีเฉลี่ยแทน
    if ((m.map as THREE.CanvasTexture).isCanvasTexture) map = m.map;
    else {
      const avg = averageColor(m.map);
      if (avg) color = color.multiply(avg);
    }
  }
  // โลหะ = ผ้าสีทองมัสตาร์ดหรือสีเดิมแบบนุ่ม
  if (m.metalness > 0.5) {
    const hsl = { h: 0, s: 0, l: 0 };
    color.getHSL(hsl);
    if (hsl.h > 0.08 && hsl.h < 0.17 && hsl.s > 0.3) color = new THREE.Color(0xe3b04b);
  }
  const fleecy = m.userData?.fleece || (m.sheen ?? 0) >= 0.95;
  return plushMat(color, fleecy ? "fleece" : "felt", { map, side: m.side });
}

// แปลงทั้งชิ้น (เรียกหลังสร้างของ และหลังโมเดลโหลดเสร็จ)
export function plushify(o: THREE.Object3D) {
  o.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(toPlush) : toPlush(mesh.material);
  });
}
