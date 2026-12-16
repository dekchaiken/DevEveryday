// พื้นลานเปียกหลังหิมะละลาย: สะท้อนไฟโคม ต้นคริสต์มาส และอาคารรอบลาน
//
// วิธีทำ: วางกล้องเสมือนที่เป็นภาพสะท้อนของกล้องจริงผ่านระนาบพื้น แล้วเรนเดอร์ฉากลงพื้นผิว
// จากนั้นเอาภาพนั้นมาฉายกลับบนแผ่นพื้นด้วยพิกัดแบบโปรเจกชัน (เหมือน Reflector ของ three)
// ต่างกันตรงที่ของเราไม่ได้เป็นกระจกเงาทั้งแผ่น แต่มี "แผนที่ความเปียก" คุมว่าตรงไหนสะท้อนชัดแค่ไหน
//   - แอ่งน้ำ: สะท้อนคม เห็นไฟเป็นดวง
//   - หินที่เริ่มแห้ง: สะท้อนเบลอและจางลงจนเกือบหาย
// ความเบลอได้มาจากการอ่านพื้นผิวที่ระดับ mip หยาบขึ้นตามความแห้ง ไม่ต้องเบลอเพิ่มอีกรอบ
//
// ของหนัก: หนึ่งเฟรมต้องเรนเดอร์ฉากสองรอบ จึงมีกติกาคุมไว้
//   - มือถือไม่สร้างเลย
//   - พื้นผิวสะท้อนใหญ่สุดครึ่งหนึ่งของจอและไม่เกิน 1024x576
//   - อัปเดตเว้นเฟรม (ภาพสะท้อนบนพื้นเปียกเบลออยู่แล้ว ตกเฟรมไม่ทันสังเกต)
//   - ซ่อนของที่ไม่ต้องสะท้อน (ตัวพื้นเอง พื้นหิมะ คนเดิน) ระหว่างเรนเดอร์
import * as THREE from "three";

export type WetFloor = {
  mesh: THREE.Mesh;
  update: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
  setEnabled: (on: boolean) => void;
  enabled: () => boolean;
  dispose: () => void;
};

// แผนที่ความเปียก: noise หลายขนาดซ้อนกัน ให้เป็นแอ่งใหญ่ ๆ ปนรอยเปียกเล็ก ๆ
function wetnessTexture(size = 512): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  const d = img.data;
  // ค่า noise แบบตารางสุ่มแล้วไล่สีระหว่างจุด (ถูกกว่า perlin จริงและพอสำหรับลายพื้น)
  const grid = (n: number, seed: number) => {
    const v = new Float32Array((n + 1) * (n + 1));
    let a = seed >>> 0;
    for (let i = 0; i < v.length; i++) {
      a = (a * 1664525 + 1013904223) >>> 0;
      v[i] = a / 4294967296;
    }
    return (x: number, y: number) => {
      const fx = x * n;
      const fy = y * n;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const i00 = v[iy * (n + 1) + ix];
      const i10 = v[iy * (n + 1) + ix + 1];
      const i01 = v[(iy + 1) * (n + 1) + ix];
      const i11 = v[(iy + 1) * (n + 1) + ix + 1];
      return (i00 * (1 - sx) + i10 * sx) * (1 - sy) + (i01 * (1 - sx) + i11 * sx) * sy;
    };
  };
  const n1 = grid(4, 1337);
  const n2 = grid(11, 7331);
  const n3 = grid(27, 4242);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let w = n1(u, v) * 0.62 + n2(u, v) * 0.28 + n3(u, v) * 0.1;
      // ดันให้แยกเป็นแอ่งเปียกกับหินแห้งชัดขึ้น ไม่ใช่เทาเรียบทั้งแผ่น
      w = Math.max(0, Math.min(1, (w - 0.34) * 2.2));
      w = w * w * (3 - 2 * w);
      // พื้นทั้งลานยังชื้นอยู่บ้าง ไม่มีตรงไหนแห้งสนิทจนไม่สะท้อนอะไรเลย
      w = 0.32 + w * 0.68;
      const i = (y * size + x) * 4;
      const b = Math.round(w * 255);
      d[i] = b;
      d[i + 1] = b;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const VERT = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vProj;
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vProj = textureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D tReflect;
  uniform sampler2D tWet;
  uniform float uStrength;
  uniform float uRadius;   // รัศมีของแผ่นพื้น ใช้ไล่ให้ขอบจางหายไปกับหิมะ
  uniform float uScale;    // ขนาดลายความเปียกเทียบกับพื้นที่จริง
  uniform vec3 uTint;
  uniform float uCut; // ความสว่างขั้นต่ำที่จะถือว่าเป็น "แสง" ในภาพสะท้อน
  varying vec4 vProj;
  varying vec3 vWorld;

  void main() {
    float wet = texture2D(tWet, vWorld.xz / uScale + 0.37).r;

    // ยิ่งแห้งยิ่งอ่านภาพสะท้อนที่ระดับหยาบ (เบลอ) ยิ่งเปียกยิ่งคม
    float bias = (1.0 - wet) * 1.5;
    vec3 refl = texture2DProj(tReflect, vProj, bias).rgb;

    // มองเฉียงพื้นยิ่งสะท้อนแรง มองตั้งฉากยิ่งเห็นหิน (เฟรสเนล)
    vec3 viewDir = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 1.6);

    // ขอบลานจางหายไปกับพื้นหิมะ ไม่ให้เห็นเป็นเส้นตัด
    float edge = 1.0 - smoothstep(uRadius * 0.72, uRadius, length(vWorld.xz));

    // เอาเฉพาะส่วนที่ "สว่าง" ในภาพสะท้อนมาบวกเข้ากับพื้น (โคม ดาว ซุ้มไฟ)
    // ส่วนที่มืดอย่างท้องฟ้ากลางคืนไม่เพิ่มอะไรเลย
    // ถ้าเอาทั้งภาพมาทาบแบบปกติ ส่วนมืดจะกลายเป็นคราบเทาบนลานหินสีอ่อน
    // และยังไปกลบแอ่งไฟอุ่นใต้เสาโคมที่วาดอยู่ชั้นล่างด้วย
    float lum = dot(refl, vec3(0.299, 0.587, 0.114));
    float lit = smoothstep(uCut, uCut + 0.42, lum);

    vec3 col = refl * uTint * lit * wet * edge * mix(0.55, 1.0, fres) * uStrength;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createWetFloor(opts: {
  radius: number;
  y: number;
  small: boolean;
  // ของที่ไม่ควรโผล่ในภาพสะท้อน (พื้นหิมะ ตัวพื้นเปียกเอง คนเดิน ฯลฯ)
  hide: () => THREE.Object3D[];
}): WetFloor | null {
  // มือถือไม่ทำเลย: เรนเดอร์ฉากสองรอบหนักเกินไปสำหรับเครื่องเล็ก
  if (opts.small) return null;

  const size = (() => {
    const w = Math.min(896, Math.round(window.innerWidth * 0.45));
    const h = Math.min(504, Math.round(window.innerHeight * 0.45));
    return { w: Math.max(256, w), h: Math.max(144, h) };
  })();
  const target = new THREE.WebGLRenderTarget(size.w, size.h, {
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true, // ใช้ทำภาพเบลอตรงหินที่แห้ง
  });
  target.texture.name = "wet-floor";

  const wetTex = wetnessTexture();
  const textureMatrix = new THREE.Matrix4();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tReflect: { value: target.texture },
      tWet: { value: wetTex },
      textureMatrix: { value: textureMatrix },
      uStrength: { value: 1.15 },
      uRadius: { value: opts.radius },
      uScale: { value: 15 },
      uTint: { value: new THREE.Color(0xd7e4f2) },
      uCut: { value: 0.13 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    // บวกแสงเข้าไปอย่างเดียว ไม่ไปลดความสว่างของพื้นหรือของที่วาดไว้ก่อน
    blending: THREE.AdditiveBlending,
  });

  // จานกลมในระนาบ XY แล้วหมุนลงนอน ทิศตั้งฉากในพิกัดของตัวเองจึงเป็น +Z เหมือน Reflector
  const geo = new THREE.CircleGeometry(opts.radius, 72);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = opts.y;
  mesh.renderOrder = 2; // วาดทับพื้นลานหิน (renderOrder 1)
  mesh.name = "wet-floor";

  const vcam = new THREE.PerspectiveCamera();
  const reflectorPos = new THREE.Vector3();
  const cameraPos = new THREE.Vector3();
  const rot = new THREE.Matrix4();
  const normal = new THREE.Vector3();
  const view = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const look = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();

  let on = true;
  let frame = 0;

  function update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (!on || !mesh.visible) return;
    // อัปเดตเว้นเฟรม: ภาพสะท้อนบนพื้นเปียกเบลออยู่แล้ว ตกเฟรมไม่ทันสังเกต
    if (++frame % 2 === 0) return;

    mesh.updateMatrixWorld();
    reflectorPos.setFromMatrixPosition(mesh.matrixWorld);
    cameraPos.setFromMatrixPosition(camera.matrixWorld);
    rot.extractRotation(mesh.matrixWorld);
    normal.set(0, 0, 1).applyMatrix4(rot);
    view.subVectors(reflectorPos, cameraPos);
    if (view.dot(normal) > 0) return; // กล้องอยู่ใต้พื้น ไม่ต้องสะท้อน
    view.reflect(normal).negate().add(reflectorPos);

    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(cameraPos);
    lookAt.subVectors(reflectorPos, look).reflect(normal).negate().add(reflectorPos);

    vcam.position.copy(view);
    vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal);
    vcam.lookAt(lookAt);
    vcam.far = camera.far;
    vcam.near = camera.near;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);

    // เมทริกซ์แปลงพิกัดคลิปเป็นพิกัดพื้นผิว (0..1)
    textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    textureMatrix.multiply(vcam.projectionMatrix);
    textureMatrix.multiply(vcam.matrixWorldInverse);
    textureMatrix.multiply(mesh.matrixWorld);

    // เอียงระนาบใกล้ของกล้องเสมือนให้ตรงกับระนาบพื้น ของที่อยู่ใต้พื้นจึงไม่โผล่ในภาพสะท้อน
    plane.setFromNormalAndCoplanarPoint(normal, reflectorPos);
    plane.applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = vcam.projectionMatrix.elements;
    q.x = (Math.sign(clip.x) + p[8]) / p[0];
    q.y = (Math.sign(clip.y) + p[9]) / p[5];
    q.z = -1;
    q.w = (1 + p[10]) / p[14];
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1 - 0.003;
    p[14] = clip.w;

    const hidden = opts.hide();
    const was = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    mesh.visible = false;

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false; // เงาใช้ของเฟรมหลักไปเลย ไม่ต้องคำนวณซ้ำ
    renderer.setRenderTarget(target);
    renderer.state.buffers.depth.setMask(true);
    if (!renderer.autoClear) renderer.clear();
    renderer.render(scene, vcam);
    renderer.setRenderTarget(prevTarget);
    renderer.xr.enabled = prevXr;
    renderer.shadowMap.autoUpdate = prevShadow;

    hidden.forEach((o, i) => (o.visible = was[i]));
    mesh.visible = true;
  }

  return {
    mesh,
    update,
    setEnabled: (v: boolean) => {
      on = v;
      mesh.visible = v;
    },
    enabled: () => on,
    dispose: () => {
      target.dispose();
      wetTex.dispose();
      geo.dispose();
      material.dispose();
    },
  };
}
