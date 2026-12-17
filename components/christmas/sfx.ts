// เสียงประกอบการกระทำ สังเคราะห์สดด้วย Web Audio เหมือนเพลงคลอ (ไม่มีไฟล์เสียง ไม่มีลิขสิทธิ์)
// ออกแบบให้สั้น เบา และไม่บังเพลง: ทุกเสียงยาวไม่เกินประมาณครึ่งวินาที
//
// เปิดเสียงได้หลังผู้ใช้แตะหน้าจอครั้งแรกเท่านั้น (เบราว์เซอร์บังคับ) จึงสร้าง AudioContext
// ตอนเรียกเสียงแรก ถ้าตอนนั้นยังแตะไม่ครบเงื่อนไขก็เงียบไปเฉย ๆ ไม่ใช่ข้อผิดพลาด

export type SfxName =
  | "hang" // แขวนลูกบอลสำเร็จ
  | "place" // วางตุ๊กตาหิมะหรือบ้านหิมะ
  | "hit" // ปาหิมะโดนเป้า
  | "miss" // ปาหิมะพลาด
  | "gift" // เก็บของขวัญได้
  | "drop" // ของขวัญจากซานตาร่อนลงพื้น
  | "star" // เก็บดาวตอนสเก็ต
  | "cheer"; // ฉลอง เช่น ต้นครบ หรือภารกิจสำเร็จ

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
let broken = false;
const KEY = "xmas-sfx-off";

function ready(): boolean {
  if (broken || muted) return false;
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return true;
  }
  // ต้องมีการแตะหรือกดของผู้ใช้ก่อน ไม่งั้นเบราว์เซอร์จะบล็อกและขึ้นคำเตือน
  const ua = (navigator as { userActivation?: { isActive: boolean } }).userActivation;
  if (ua && !ua.isActive) return false;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
  } catch {
    broken = true;
    return false;
  }
  // ลิมิตเตอร์กันเสียงแตกตอนหลายเสียงดังพร้อมกัน (เช่น ปาหิมะโดนติด ๆ กัน)
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  limiter.connect(ctx.destination);
  bus = ctx.createGain();
  bus.gain.value = 0.45;
  bus.connect(limiter);
  const len = Math.floor(ctx.sampleRate * 0.4);
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  void ctx.resume();
  return true;
}

export function isSfxMuted() {
  return muted;
}

export function loadSfxSetting() {
  try {
    muted = localStorage.getItem(KEY) === "1";
  } catch {
    /* ไม่เป็นไร */
  }
  return muted;
}

export function setSfxMuted(on: boolean) {
  muted = on;
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* ไม่เป็นไร */
  }
}

// ---------- ชิ้นส่วนเสียงพื้นฐาน ----------

// โน้ตสั้น ๆ หนึ่งตัว
function tone(freq: number, at: number, dur: number, vel: number, type: OscillatorType = "sine", glideTo?: number) {
  const c = ctx!;
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vel, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(bus!);
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, at + dur * 0.9);
  o.connect(g);
  o.start(at);
  o.stop(at + dur + 0.03);
}

// เสียงกระทบแบบมีเนื้อ (ใช้ทำเสียงหิมะโดน เสียงวางของ)
function thud(at: number, vel: number, cut: number, dur: number) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(cut, at);
  lp.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.25), at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vel, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(lp);
  lp.connect(g);
  g.connect(bus!);
  src.start(at);
  src.stop(at + dur + 0.05);
}

// เสียงกรุ๊งกริ๊งโลหะ (ระฆังเล็ก)
function ting(freq: number, at: number, vel: number, dur = 0.5) {
  const c = ctx!;
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vel, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(bus!);
  for (const [mul, amp] of [
    [1, 1],
    [2.76, 0.28],
    [5.4, 0.1],
  ] as const) {
    const sg = c.createGain();
    sg.gain.value = amp;
    sg.connect(g);
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = freq * mul;
    o.connect(sg);
    o.start(at);
    o.stop(at + dur + 0.03);
  }
}

// ---------- เสียงของแต่ละการกระทำ ----------

export function sfx(name: SfxName) {
  if (!ready() || !ctx) return;
  const t = ctx.currentTime + 0.001;
  switch (name) {
    case "hang":
      // แขวนสำเร็จ: ระฆังสองพยางค์ไล่ขึ้น
      ting(1046.5, t, 0.16, 0.6);
      ting(1568, t + 0.09, 0.12, 0.7);
      break;
    case "place":
      // วางของลงพื้นหิมะ: เสียงทุ้มสั้นกับระฆังเบา ๆ
      thud(t, 0.3, 900, 0.18);
      ting(784, t + 0.05, 0.08, 0.35);
      break;
    case "hit":
      // หิมะโดนเป้า: เสียงแตกเบา ๆ แล้วระฆังสั้น
      thud(t, 0.2, 2600, 0.14);
      ting(1318.5, t + 0.03, 0.1, 0.3);
      break;
    case "miss":
      // พลาด: เสียงหิมะกระทบพื้นเฉย ๆ
      thud(t, 0.22, 1200, 0.2);
      break;
    case "gift":
      // เก็บของขวัญ: สามพยางค์ไล่ขึ้นแบบสดใส
      ting(880, t, 0.14, 0.45);
      ting(1108.7, t + 0.07, 0.14, 0.45);
      ting(1318.5, t + 0.14, 0.16, 0.8);
      break;
    case "drop":
      // ของขวัญร่อนลงถึงพื้น: ลมพัดเบา ๆ แล้วเสียงวางลง
      thud(t, 0.1, 700, 0.3);
      tone(392, t + 0.16, 0.18, 0.05, "sine", 294);
      break;
    case "star":
      ting(1760, t, 0.12, 0.4);
      ting(2349.3, t + 0.06, 0.1, 0.5);
      break;
    case "cheer":
      // ฉลอง: อาร์เพจจิโอขึ้นแล้วค้างด้วยระฆังใหญ่
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => ting(f, t + i * 0.085, 0.15, 0.7));
      ting(1567.98, t + 0.36, 0.14, 1.4);
      break;
  }
}

// ตอนพัฒนา: เรียกเสียงจากคอนโซลเพื่อฟังทีละตัว เช่น __sfx("hang")
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __sfx?: unknown }).__sfx = sfx;
}
