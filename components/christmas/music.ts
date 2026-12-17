// เพลงคลอคริสต์มาสแบบสร้างเสียงเองด้วย Web Audio (ทำนองแต่งขึ้นเอง ไม่ใช้เพลงที่มีลิขสิทธิ์)
// วงประกอบด้วย กระดิ่งเลื่อนหิมะเป็นจังหวะ ระฆังราวกล็อกเกนชปีลเล่นทำนอง เบสดีดเบา ๆ และแพดคอร์ดอุ่น ๆ
// ทุกเสียงสังเคราะห์สด ระดับเสียงเบาพอให้เป็นพื้นหลัง และมีเสียงก้องเล็กน้อยให้ฟังนุ่ม
type Engine = {
  ctx: AudioContext;
  master: GainNode;
  reverb: GainNode;
  noise: AudioBuffer;
  timer: number;
  next: number;
  step: number;
};

let engine: Engine | null = null;

const BPM = 96;
const EIGHTH = 60 / BPM / 2;
const STEPS_PER_BAR = 8;
// สวิงเล็กน้อย ทำให้จังหวะกระดิ่งมีความกระโดดแบบเลื่อนหิมะ
const SWING = EIGHTH * 0.14;

// คอร์ดหนึ่งห้องต่อหนึ่งคอร์ด วน 8 ห้อง (เลขเป็นโน้ต MIDI)
const CHORDS = [
  [60, 64, 67], // C
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [55, 59, 62], // G
  [60, 64, 67], // C
  [53, 57, 60], // F
  [50, 53, 57], // Dm
  [55, 59, 62, 65], // G7
];

// ทำนองที่แต่งขึ้นเอง หนึ่งห้องแปดจังหวะ null คือเว้นว่าง
const MELODY: (number | null)[][] = [
  [72, null, 76, null, 79, null, 76, null],
  [74, null, 72, null, 69, null, 72, null],
  [77, null, 76, null, 72, null, 69, null],
  [74, null, 71, null, 74, null, 79, null],
  [72, null, 76, null, 79, 81, 79, null],
  [77, null, 76, null, 72, null, 76, null],
  [74, null, 72, null, 69, null, 74, null],
  [71, null, 74, null, 72, null, null, null],
];

function midiHz(n: number) {
  return 440 * Math.pow(2, (n - 69) / 12);
}

// เสียงก้องที่สร้างจากสัญญาณรบกวนที่ค่อย ๆ จาง
function makeImpulse(ctx: AudioContext) {
  const len = Math.floor(ctx.sampleRate * 2.2);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

// สัญญาณรบกวนสั้น ๆ ใช้ทำเสียงกระดิ่ง
function makeNoise(ctx: AudioContext) {
  const len = Math.floor(ctx.sampleRate * 0.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// กระดิ่งเลื่อนหิมะ: สัญญาณรบกวนผ่านฟิลเตอร์ย่านสูงสองตัว ให้ได้เสียงโลหะกรุ๊งกริ๊ง
function sleigh(e: Engine, when: number, vel: number) {
  const { ctx } = e;
  const src = ctx.createBufferSource();
  src.buffer = e.noise;
  src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.08;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(vel, when + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
  // กรองสองย่านแบบขนาน ได้ยอดโลหะสองยอดชัด ๆ ถ้าต่อกันเป็นทอดจะเหลือแต่เสียงลมซ่า
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 3000;
  src.connect(hp);
  for (const [f, q, amp] of [
    [5200 + Math.random() * 700, 11, 1],
    [8600 + Math.random() * 900, 14, 0.6],
  ] as const) {
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f;
    bp.Q.value = q;
    const a = ctx.createGain();
    a.gain.value = amp;
    hp.connect(bp);
    bp.connect(a);
    a.connect(g);
  }
  g.connect(e.master);
  g.connect(e.reverb);
  src.start(when);
  src.stop(when + 0.25);
}

// ระฆังราว (กล็อกเกนชปีล): คลื่นไซน์กับฮาร์โมนิกที่ไม่เป็นจำนวนเต็ม จางเร็วกว่าระฆังโบสถ์
function glock(e: Engine, freq: number, when: number, vel: number) {
  const { ctx } = e;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(vel, when + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 1.5);
  g.connect(e.master);
  g.connect(e.reverb);
  for (const [mul, amp, dur] of [
    [1, 1, 1.5],
    [2.76, 0.32, 0.55],
    [5.4, 0.12, 0.3],
  ] as const) {
    const sub = ctx.createGain();
    sub.gain.setValueAtTime(0, when);
    sub.gain.linearRampToValueAtTime(amp, when + 0.005);
    sub.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    sub.connect(g);
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = freq * mul;
    o.connect(sub);
    o.start(when);
    o.stop(when + dur + 0.05);
  }
}

// เบสดีด นุ่มและสั้น ให้เพลงมีจังหวะเดิน
function pluck(e: Engine, freq: number, when: number, vel: number) {
  const { ctx } = e;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(vel, when + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.7);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 900;
  g.connect(lp);
  lp.connect(e.master);
  const o = ctx.createOscillator();
  o.type = "triangle";
  o.frequency.value = freq;
  o.connect(g);
  o.start(when);
  o.stop(when + 0.75);
}

// แพดคอร์ดอุ่น ๆ คลออยู่ข้างหลัง
function pad(e: Engine, chord: number[], when: number, length: number) {
  const { ctx } = e;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(0.022, when + 0.5);
  g.gain.setValueAtTime(0.022, when + length - 0.3);
  g.gain.linearRampToValueAtTime(0, when + length);
  g.connect(e.master);
  g.connect(e.reverb);
  for (const n of chord) {
    for (const detune of [-4, 4]) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = midiHz(n - 12);
      o.detune.value = detune;
      o.connect(g);
      o.start(when);
      o.stop(when + length + 0.1);
    }
  }
}

// ตั้งเวลาโน้ตล่วงหน้าเป็นช่วง ๆ เพื่อให้จังหวะไม่สะดุดแม้เบราว์เซอร์ยุ่ง
function schedule(e: Engine) {
  const horizon = e.ctx.currentTime + 0.5;
  while (e.next < horizon) {
    const bar = Math.floor(e.step / STEPS_PER_BAR) % CHORDS.length;
    const pos = e.step % STEPS_PER_BAR;
    const chord = CHORDS[bar];
    // จังหวะคู่เลื่อนหลังนิดหน่อย ได้ความรู้สึกสวิง
    const at = e.next + (pos % 2 === 1 ? SWING : 0);

    if (pos === 0) {
      pad(e, chord, e.next, EIGHTH * STEPS_PER_BAR);
      pluck(e, midiHz(chord[0] - 24), e.next, 0.085);
    }
    if (pos === 4) pluck(e, midiHz(chord[0] - 24 + 7), e.next, 0.06);

    // กระดิ่งทุกจังหวะแปด เน้นหนักที่จังหวะตก
    sleigh(e, at, pos % 2 === 0 ? 0.16 : 0.095);

    const note = MELODY[bar][pos];
    if (note !== null) glock(e, midiHz(note), at, pos % 2 === 0 ? 0.075 : 0.055);

    e.next += EIGHTH;
    e.step++;
  }
}

export function isMusicPlaying() {
  return engine !== null;
}

// เริ่มเล่น ต้องเรียกจากการกดของผู้ใช้เท่านั้น (เบราว์เซอร์บังคับ)
export function startMusic() {
  if (engine) return;
  // สร้างเสียงได้เฉพาะตอนผู้ใช้เพิ่งแตะหรือกดคีย์ ไม่งั้นเบราว์เซอร์จะบล็อกและแจ้งเตือน
  const ua = (navigator as { userActivation?: { isActive: boolean } }).userActivation;
  if (ua && !ua.isActive) return;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(0.26, ctx.currentTime + 1.6);
  master.connect(ctx.destination);

  const conv = ctx.createConvolver();
  conv.buffer = makeImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.42;
  conv.connect(wet);
  wet.connect(master);
  const reverb = ctx.createGain();
  reverb.connect(conv);

  void ctx.resume();
  engine = { ctx, master, reverb, noise: makeNoise(ctx), timer: 0, next: ctx.currentTime + 0.25, step: 0 };
  const e = engine;
  e.timer = window.setInterval(() => schedule(e), 120);
  schedule(e);
}

// หยุดแบบค่อย ๆ เบาลง
export function stopMusic() {
  const e = engine;
  if (!e) return;
  engine = null;
  window.clearInterval(e.timer);
  const t = e.ctx.currentTime;
  e.master.gain.cancelScheduledValues(t);
  e.master.gain.setValueAtTime(e.master.gain.value, t);
  e.master.gain.linearRampToValueAtTime(0, t + 0.6);
  window.setTimeout(() => e.ctx.close(), 800);
}
