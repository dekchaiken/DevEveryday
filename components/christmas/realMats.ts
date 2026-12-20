// วัสดุสมจริงชุดกลางสำหรับฉากต้นคริสต์มาสหลัก (ชิงช้า ม้าหมุน ตลาด คอกกวาง ซานต้า เสาไฟ ม้านั่ง)
// ใช้พื้นผิวจริงจาก Poly Haven (CC0) ที่มีอยู่แล้วใน /village/textures
//   ไม้   : ลายไม้กระดานจริง ฉายตามตำแหน่งในโลก (triplanar) ลายไม่ยืดไม่ว่ารูปทรงจะเป็นแบบไหน
//   โลหะ  : ทองเหลืองขัด เหล็กดัด มีรอยด่างของความหยาบ สะท้อนท้องฟ้าจริง
//   ขนสัตว์: ลายขนผ้าฟลีซ (กวางเรนเดียร์ ขอบขนชุดซานต้า) กำมะหยี่ (ชุดซานต้า เบาะเลื่อน)
import * as THREE from "three";

const loader = typeof document !== "undefined" ? new THREE.TextureLoader() : null;
const texCache = new Map<string, THREE.Texture>();
function tex(name: string, srgb = false, repeat = 1): THREE.Texture | null {
  if (!loader) return null;
  const key = `${name}|${repeat}`;
  let t = texCache.get(key);
  if (!t) {
    t = loader.load(`/village/textures/${name}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(key, t);
  }
  return t;
}

// ฉายภาพสีตามตำแหน่งในโลกสามทิศ (triplanar) แทนพิกัดพื้นผิวของรูปทรง
function triplanar(m: THREE.MeshStandardMaterial, map: THREE.Texture, scale: number) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tpMap = { value: map };
    sh.uniforms.tpScale = { value: scale };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTpW;\nvarying vec3 vTpN;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 tw = vec4(transformed, 1.0);
          vec3 tn = objectNormal;
          #ifdef USE_INSTANCING
            tw = instanceMatrix * tw;
            tn = mat3(instanceMatrix) * tn;
          #endif
          vTpW = (modelMatrix * tw).xyz;
          vTpN = normalize(mat3(modelMatrix) * tn);
        }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D tpMap;\nuniform float tpScale;\nvarying vec3 vTpW;\nvarying vec3 vTpN;")
      .replace(
        "#include <map_fragment>",
        `{
          vec3 bw = pow(abs(vTpN), vec3(4.0));
          bw /= (bw.x + bw.y + bw.z + 1e-4);
          vec3 p = vTpW * tpScale;
          // ลายไม้วิ่งตามแนวนอน (ด้านข้างใช้ yz/xy หมุนให้เสี้ยนนอน)
          vec4 cx = texture2D(tpMap, p.zy * vec2(1.0, 0.25));
          vec4 cy = texture2D(tpMap, p.xz);
          vec4 cz = texture2D(tpMap, p.xy * vec2(1.0, 0.25));
          vec4 c = cx * bw.x + cy * bw.y + cz * bw.z;
          diffuseColor *= c;
        }`,
      );
  };
  m.customProgramCacheKey = () => "triplanar-wood";
}

const cache = new Map<string, THREE.Material>();
const once = <T extends THREE.Material>(key: string, make: () => T): T => {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    m.userData.noSoften = true;
    cache.set(key, m);
  }
  return m;
};

// ไม้ทาสี/ไม้เคลือบ: ลายไม้จริงคูณสีที่ต้องการ
export const realWood = (tint = 0xffffff, scale = 0.55) =>
  once(`wood|${tint}|${scale}`, () => {
    const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.78 });
    const t = tex("weathered_plank_siding_diff", true);
    if (t) triplanar(m, t, scale);
    return m;
  });
// ทองเหลืองขัด: เงาแต่มีรอยด่างของความหยาบเล็กน้อย
export const realBrass = () =>
  once("brass", () => new THREE.MeshStandardMaterial({ color: 0xe8b960, metalness: 1, roughness: 0.3, roughnessMap: tex("dark_rock_02_arm", false, 3), envMapIntensity: 1.3 }));
// เหล็กดัดทาสีดำ: กึ่งด้าน มีลายผิวหยาบของสีพ่น
export const realIron = () =>
  once("iron", () => new THREE.MeshStandardMaterial({ color: 0x222327, metalness: 0.75, roughness: 0.55, roughnessMap: tex("dark_rock_02_arm", false, 4), normalMap: tex("dark_rock_02_nor", false, 4), normalScale: new THREE.Vector2(0.25, 0.25) }));
// ขนสัตว์นุ่ม (กวาง ขอบขนชุด): ลายขนฟลีซจริง ขอบเรืองนวล
export const realFur = (color: number, repeat = 3) =>
  once(`fur|${color}|${repeat}`, () => {
    const c = new THREE.Color(color);
    return new THREE.MeshPhysicalMaterial({
      color: c,
      roughness: 1,
      roughnessMap: tex("polar_fleece_arm", false, repeat),
      normalMap: tex("polar_fleece_nor", false, repeat),
      normalScale: new THREE.Vector2(1.3, 1.3),
      sheen: 1,
      sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.35),
      sheenRoughness: 0.55,
    });
  });
// กำมะหยี่ (ชุดซานต้า เบาะเลื่อน)
export const realVelvet = (color: number, repeat = 2) =>
  once(`velvet|${color}|${repeat}`, () => {
    const c = new THREE.Color(color);
    return new THREE.MeshPhysicalMaterial({
      color: c,
      roughness: 1,
      roughnessMap: tex("velour_velvet_arm", false, repeat),
      normalMap: tex("velour_velvet_nor", false, repeat),
      sheen: 0.9,
      sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.18),
      sheenRoughness: 0.35,
    });
  });
// สีเคลือบเงาบนโลหะ (ตัวชิงช้า เลื่อน) มีลายเปลือกส้มบาง ๆ ใต้ชั้นเคลือบ
export const realPaint = (color: number) =>
  once(`paint|${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08, normalMap: tex("crepe_satin_nor", false, 4), normalScale: new THREE.Vector2(0.08, 0.08) }));
// ผ้าใบ/ผ้าซาติน (หลังคาม้าหมุน ร้านตลาด)
export const realCanvas = (color: number) =>
  once(`canvas|${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.7, normalMap: tex("crepe_satin_nor", false, 6), normalScale: new THREE.Vector2(0.5, 0.5), sheen: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4), side: THREE.DoubleSide }));
// ฟาง (คอกกวาง)
export const realHay = () => once("hay", () => new THREE.MeshStandardMaterial({ color: 0xd8b45a, roughness: 1, normalMap: tex("bark_brown_02_nor", false, 3), normalScale: new THREE.Vector2(1.2, 1.2) }));
// เปลือกไม้จริง (ฟืน ขอนไม้นั่ง): ลายเปลือกไม้ห่อรอบท่อน นูนตามลายด้วย normal map
export const realBark = (tint = 0xffffff, repeat = 1) =>
  once(`bark|${tint}|${repeat}`, () => {
    const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, map: tex("bark_brown_02_diff", true, 1), normalMap: tex("bark_brown_02_nor", false, 1), roughnessMap: tex("bark_brown_02_arm", false, 1) });
    for (const t of [m.map, m.normalMap, m.roughnessMap]) t?.repeat.set(repeat, 1);
    return m;
  });
