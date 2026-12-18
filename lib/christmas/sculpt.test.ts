import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyStroke, createField, cutSide, packStrokes, unpackStrokes, volume, type Field, type Stroke,
} from "./sculpt.ts";
import { chunkCount, dirtyChunks, meshAll, meshChunk, type Mesh } from "./sculptMesh.ts";

// ตารางเดียวกับที่หน้าปั้นใช้บนคอม: 56 ช่อง ช่องละ 4 ซม. ครอบ 2.2 เมตร
function field(): Field {
  return createField(56, 56, 56, 0.04, -1.1, 0, -1.1);
}

test("เติมทรงกลมแล้วได้ปริมาตรใกล้สูตร 4/3πr³", () => {
  const f = field();
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0, r: 0.4, s: 1 });
  const want = (4 / 3) * Math.PI * 0.4 ** 3;
  const got = volume(f);
  assert.ok(Math.abs(got - want) / want < 0.08, `ได้ ${got} ควรใกล้ ${want}`);
});

test("ขุดตรงกลางแล้วปริมาตรลด ขุดซ้ำที่เดิมไม่ลดเพิ่ม", () => {
  const f = field();
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0, r: 0.5, s: 1 });
  const full = volume(f);
  applyStroke(f, { k: "sub", x: 0.4, y: 1, z: 0, r: 0.2, s: 1 });
  const once = volume(f);
  applyStroke(f, { k: "sub", x: 0.4, y: 1, z: 0, r: 0.2, s: 1 });
  assert.ok(once < full);
  assert.equal(volume(f), once);
});

test("เกลี่ยไม่ทำให้เนื้อหายหรืองอกมากผิดปกติ", () => {
  const f = field();
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0, r: 0.4, s: 1 });
  const before = volume(f);
  for (let i = 0; i < 5; i++) applyStroke(f, { k: "smooth", x: 0.3, y: 1.2, z: 0, r: 0.25, s: 1 });
  const after = volume(f);
  assert.ok(Math.abs(after - before) / before < 0.1, `ก่อน ${before} หลัง ${after}`);
});

test("แปรงหลุดนอกตารางไม่พัง และแถวนอกสุดยังเป็นอากาศ", () => {
  const f = field();
  applyStroke(f, { k: "add", x: 5, y: 5, z: 5, r: 0.3, s: 1 });
  assert.equal(volume(f), 0);
  applyStroke(f, { k: "add", x: -1.1, y: 0, z: -1.1, r: 0.5, s: 1 });
  assert.ok(f.d[0] < 0, "มุมตารางต้องยังเป็นอากาศ");
});

// ทุกเส้นขอบของผิวปิดต้องถูกใช้ไปทางหนึ่งกี่ครั้ง ก็ต้องถูกใช้ทางกลับเท่านั้นครั้ง
// ถ้าผ่าน แปลว่าไม่มีรูและทุกแผ่นหันหน้าทางเดียวกัน
// ตรงที่ผนังบางกว่าหนึ่งช่อง surface nets จะบีบสองผิวเป็นจุดเดียว เส้นขอบจึงใช้ได้ 2 ครั้งต่อทาง
// นั่นเป็นจุดบีบ ไม่ใช่รู ข้อ strict จึงใช้เฉพาะกับทรงตันธรรมดา
function assertClosed(m: Mesh, strict = true) {
  const seen = new Map<string, number>();
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    for (let e = 0; e < 3; e++) {
      const k = `${t[e]}>${t[(e + 1) % 3]}`;
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
  }
  for (const [k, n] of seen) {
    if (strict) assert.equal(n, 1, `ขอบ ${k} ซ้ำ ${n} ครั้ง`);
    const [a, b] = k.split(">");
    assert.equal(seen.get(`${b}>${a}`), n, `ขอบ ${k} ไม่มีคู่ครบ = ผิวมีรูหรือหันผิดทาง`);
  }
}

test("ผิวของทรงกลมปิดสนิทและทุกแผ่นหันออกด้านนอก", () => {
  const f = field();
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0, r: 0.4, s: 1 });
  const m = meshAll(f);
  assert.ok(m.idx.length > 300);
  assertClosed(m);
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [m.idx[i] * 3, m.idx[i + 1] * 3, m.idx[i + 2] * 3];
    const p = m.pos;
    const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const out = [p[a], p[a + 1] - 1, p[a + 2]];
    assert.ok(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0, "มีแผ่นหันเข้าข้างใน");
  }
  for (let i = 0; i < m.pos.length; i += 3) {
    const d = m.nrm[i] * m.pos[i] + m.nrm[i + 1] * (m.pos[i + 1] - 1) + m.nrm[i + 2] * m.pos[i + 2];
    assert.ok(d > 0, "ทิศผิวของจุดยอดชี้เข้าข้างใน");
  }
});

test("รูที่เจาะทะลุยังได้ผิวปิดสนิท", () => {
  const f = field();
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0, r: 0.5, s: 1 });
  for (let z = -0.6; z <= 0.6; z += 0.05) applyStroke(f, { k: "sub", x: 0, y: 1, z, r: 0.15, s: 1 });
  assertClosed(meshAll(f), false);
});

test("แปลงทีละก้อนย่อยได้สามเหลี่ยมเท่ากับแปลงทั้งก้อน", () => {
  const f = field();
  applyStroke(f, { k: "add", x: 0.1, y: 0.9, z: -0.05, r: 0.45, s: 1 });
  applyStroke(f, { k: "add", x: 0, y: 1.5, z: 0, r: 0.3, s: 1 });
  const whole = meshAll(f).idx.length;
  const [kx, ky, kz] = chunkCount(f);
  let sum = 0;
  for (let i = 0; i < kx * ky * kz; i++) sum += meshChunk(f, i).idx.length;
  assert.equal(sum, whole);
});

test("ก้อนย่อยที่ต้องแปลงใหม่ครอบทุกช่องที่แปรงแตะ", () => {
  const f = field();
  const base = meshAll(f).idx.length;
  assert.equal(base, 0);
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0, r: 0.4, s: 1 });
  const before = Array.from({ length: chunkCount(f).reduce((a, b) => a * b) }, (_, i) => meshChunk(f, i).idx.length);
  const st: Stroke = { k: "sub", x: 0.35, y: 1.05, z: 0.1, r: 0.12, s: 1 };
  const dirty = new Set(dirtyChunks(f, applyStroke(f, st)));
  for (let i = 0; i < before.length; i++) {
    if (dirty.has(i)) continue;
    assert.equal(meshChunk(f, i).idx.length, before[i], `ก้อน ${i} เปลี่ยนแต่ไม่ได้อยู่ในรายการแปลงใหม่`);
  }
});

test("เก็บแล้วอ่านลำดับแปรงคืน เล่นซ้ำได้ผลเหมือนเดิมทุกค่า รวมสี", () => {
  const list: Stroke[] = [
    { k: "add", x: 0, y: 0.6, z: 0, r: 0.45, s: 1 },
    { k: "add", x: 0, y: 1.25, z: 0, r: 0.32, s: 0.8 },
    { k: "sub", x: 0.12, y: 1.3, z: 0.28, r: 0.06, s: 1 },
    { k: "smooth", x: 0, y: 0.95, z: 0, r: 0.2, s: 0.6 },
    { k: "drill", x: 0, y: 0.6, z: 0.5, r: 0.05, s: 1, a: 0, b: 0, c: -1, l: 0.3 },
    { k: "cut", x: 0, y: 0.2, z: 0, r: 0, s: 1, a: 0, b: -1, c: 0 },
    { k: "stamp", x: 0.45, y: 0.6, z: 0, r: 0.1, s: 1, a: 1, b: 0, c: 0, l: 1 },
    { k: "paint", x: 0, y: 1.25, z: 0.32, r: 0.1, s: 1, l: 0xc0354c },
  ];
  const packed = packStrokes(list);
  const back = unpackStrokes(JSON.parse(JSON.stringify(packed)));
  assert.ok(back);
  const a = field(), b = field();
  for (const st of list) applyStroke(a, st);
  for (const st of back) applyStroke(b, st);
  assert.deepEqual(a.d, b.d);
  assert.deepEqual(a.c, b.c);
});

test("ข้อมูลแปรงเสียหรือผิดรุ่นถูกปฏิเสธ", () => {
  assert.equal(unpackStrokes({ v: 999, s: [] }), null);
  assert.equal(unpackStrokes({ v: 1, s: [0, 1, 2] }), null);
  assert.equal(unpackStrokes({ v: 1, s: [9, 0, 0, 0, 0.1, 1] }), null);
  assert.equal(unpackStrokes({ v: 1, s: [0, 0, 0, 0, Infinity, 1] }), null);
});

// ---------- แปรงเฟส B ----------

function ball(): Field {
  const f = field();
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0, r: 0.4, s: 1 });
  return f;
}

test("เจาะรูทะลุ: เนื้อหายราวปริมาตรทรงกระบอก และผิวยังปิดสนิท", () => {
  const f = ball();
  const before = volume(f);
  applyStroke(f, { k: "drill", x: -0.6, y: 1, z: 0, r: 0.08, s: 1, a: 1, b: 0, c: 0, l: 1.2 });
  const lost = before - volume(f);
  const want = Math.PI * 0.08 ** 2 * 0.8; // รูยาวเท่าเส้นผ่านศูนย์กลางลูกบอล
  assert.ok(lost > want * 0.6 && lost < want * 1.6, `หายไป ${lost} ควรใกล้ ${want}`);
  assertClosed(meshAll(f), false);
});

test("เลื่อยเลือกตัดฝั่งที่เล็กกว่าเสมอ ไม่ว่าลากเส้นจากทางไหน", () => {
  const f = ball();
  // ระนาบเหนือกลางลูกบอล ฝั่งบนเล็กกว่า ส่งทิศมาทางไหนก็ต้องได้ +y
  assert.deepEqual(cutSide(f, 0, 1.2, 0, 0, 1, 0), [0, 1, 0]);
  assert.deepEqual(cutSide(f, 0, 1.2, 0, 0, -1, 0), [0, 1, 0]);
  const before = volume(f);
  applyStroke(f, { k: "cut", x: 0, y: 1.2, z: 0, r: 0, s: 1, a: 0, b: 1, c: 0 });
  const after = volume(f);
  assert.ok(after < before && after > before * 0.6, `ก่อน ${before} หลัง ${after}`);
  // เหนือระนาบต้องไม่เหลือเนื้อเลย
  for (let i = 0; i < f.d.length; i++) {
    const y = Math.floor(i / f.nx) % f.ny;
    if (f.oy + y * f.cell > 1.2 + f.cell * 2) assert.ok(f.d[i] <= 0, "ยังมีเนื้อเหนือรอยตัด");
  }
  assertClosed(meshAll(f));
});

test("แม่พิมพ์ทุกแบบนูนออกจากผิวด้านที่ปั๊ม ไม่โผล่อีกด้าน", () => {
  for (let shape = 0; shape < 4; shape++) {
    const f = ball();
    const before = volume(f);
    applyStroke(f, { k: "stamp", x: 0.4, y: 1, z: 0, r: 0.14, s: 1, a: 1, b: 0, c: 0, l: shape });
    assert.ok(volume(f) > before, `แบบ ${shape} ไม่ได้เพิ่มเนื้อ`);
    // ด้านตรงข้ามต้องไม่เปลี่ยน
    let far = 0;
    const m = meshAll(f);
    for (let i = 0; i < m.pos.length; i += 3) if (m.pos[i] > far) far = m.pos[i];
    assert.ok(far > 0.43, `แบบ ${shape} นูนไม่ออกมา (ผิวไกลสุด ${far})`);
    assert.ok(far < 0.4 + 0.14 * 0.5, `แบบ ${shape} นูนเกินความหนาที่ตั้งไว้ (${far})`);
    assertClosed(m, false);
  }
});

test("ทาสีแล้วผิวตรงนั้นเปลี่ยนสี ที่อื่นยังขาว และโปะหิมะทับแล้วกลับเป็นสีขาว", () => {
  const f = ball();
  applyStroke(f, { k: "paint", x: 0, y: 1, z: 0.4, r: 0.12, s: 1, l: 0xc0354c });
  const m = meshAll(f);
  let red = 0, white = 0;
  for (let i = 0; i < m.pos.length; i += 3) {
    const near = Math.hypot(m.pos[i], m.pos[i + 1] - 1, m.pos[i + 2] - 0.4) < 0.08;
    const far = m.pos[i + 2] < -0.2;
    if (near && m.col[i] > m.col[i + 1] * 3) red++;
    if (far && m.col[i] > 0.95 && m.col[i + 1] > 0.95 && m.col[i + 2] > 0.95) white++;
    if (far) assert.ok(m.col[i + 1] > 0.95, "สีลามไปด้านหลัง");
  }
  assert.ok(red > 5, `ผิวที่ทาแดงมีแค่ ${red} จุด`);
  assert.ok(white > 50);
  // โปะหิมะใหม่ทับจุดที่ทา หิมะที่งอกออกมาต้องเป็นสีขาว
  applyStroke(f, { k: "add", x: 0, y: 1, z: 0.5, r: 0.1, s: 1 });
  const m2 = meshAll(f);
  for (let i = 0; i < m2.pos.length; i += 3) {
    if (m2.pos[i + 2] > 0.55) assert.ok(m2.col[i + 1] > 0.6, "หิมะที่โปะใหม่ติดสีเก่ามา");
  }
});

test("แปรงที่หลุดนอกตารางทุกแบบไม่พัง", () => {
  const f = ball();
  const kinds: Stroke[] = [
    { k: "drill", x: 9, y: 9, z: 9, r: 0.1, s: 1, a: 1, b: 0, c: 0, l: 1 },
    { k: "stamp", x: 9, y: 9, z: 9, r: 0.1, s: 1, a: 0, b: 1, c: 0, l: 0 },
    { k: "paint", x: 9, y: 9, z: 9, r: 0.1, s: 1, l: 0xff0000 },
    { k: "cut", x: 0, y: 99, z: 0, r: 0, s: 1, a: 0, b: 1, c: 0 },
  ];
  const before = volume(f);
  for (const st of kinds) applyStroke(f, st);
  assert.equal(volume(f), before);
});
