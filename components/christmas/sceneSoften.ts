// ทำให้ทั้งฉากดูนุ่มฟูแบบเดียวกับหมู่บ้านปั้นหิมะ (ไม่เป็นดินน้ำมันเรียบ ๆ)
// แก้วัสดุเดิมในที่ (ไม่สร้างวัสดุใหม่ โค้ดที่ถือวัสดุไว้เปลี่ยนสี/ไฟได้เหมือนเดิม) เพิ่มสามอย่างในเชดเดอร์:
//   1) ลายเส้นใยละเอียดบนผิว (ความชันของลายสุ่ม 3 มิติ) ไม่ขึ้นกับพิกัดพื้นผิวของรูปทรง
//   2) สีด่างอ่อน ๆ ตามเส้นใย ไม่เรียบเป็นพลาสติก
//   3) ขอบเรืองนวลแบบผ้าขนนุ่ม (แสงเลียขอบตามมุมมอง)
// ไม่แตะ: วัสดุที่มีภาพ (การ์ด ป้าย ลายพิมพ์) โปร่งใส เรืองแสง และวัสดุพิเศษที่มีเชดเดอร์ของตัวเอง
import * as THREE from "three";

const NOISE = `
float sfHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sfNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sfHash(i), sfHash(i + vec3(1,0,0)), f.x), mix(sfHash(i + vec3(0,1,0)), sfHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sfHash(i + vec3(0,0,1)), sfHash(i + vec3(1,0,1)), f.x), mix(sfHash(i + vec3(0,1,1)), sfHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

function soften(m: THREE.MeshStandardMaterial) {
  if (m.userData.softened) return;
  m.userData.softened = true;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    if (!sh.vertexShader.includes("#include <project_vertex>") || !sh.fragmentShader.includes("#include <opaque_fragment>")) return;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSoftW;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 sw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            sw = instanceMatrix * sw;
          #endif
          vSoftW = (modelMatrix * sw).xyz;
        }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSoftW;\n" + NOISE)
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 0.94 + 0.06 * sfNoise(vSoftW * 70.0);")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          const float e = 0.004;
          vec3 p = vSoftW * 160.0;
          float h0 = sfNoise(p);
          vec3 g = vec3(sfNoise(p + vec3(e * 160.0, 0.0, 0.0)) - h0, sfNoise(p + vec3(0.0, e * 160.0, 0.0)) - h0, sfNoise(p + vec3(0.0, 0.0, e * 160.0)) - h0) / e;
          vec3 gv = (viewMatrix * vec4(g, 0.0)).xyz;
          normal = normalize(normal - 0.0022 * (gv - dot(gv, normal) * normal));
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `{
          // ขอบเรืองนวลแบบผ้าขนนุ่ม
          float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.4);
          outgoingLight += diffuseColor.rgb * rim * 0.32;
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey() : ""}|soft`;
  m.needsUpdate = true;
}

function eligible(m: THREE.Material): m is THREE.MeshStandardMaterial {
  const s = m as THREE.MeshStandardMaterial;
  if (!s.isMeshStandardMaterial) return false;
  if (s.userData?.plush || s.userData?.noSoften) return false;
  if (s.map || s.transparent || s.alphaTest > 0) return false;
  if (s.emissive && s.emissiveIntensity >= 0.9 && s.emissive.getHex() !== 0) return false;
  if (s.metalness > 0.6) return false;
  return true;
}

// เดินทั้งฉาก (เรียกซ้ำได้ ของที่โหลดทีหลังจะถูกแปลงในรอบถัดไป)
export function softenScene(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.noSoften) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) if (m && eligible(m)) soften(m);
  });
}
