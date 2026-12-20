"use client";

// ขั้นตอนสอนใช้งานแบบการ์ดทีละขั้น: เปิดเองครั้งแรกที่เข้าหน้านั้น กดปุ่ม "วิธีเล่น" เพื่อเปิดดูใหม่ได้ตลอด
// ข้อความแยกคอม (เมาส์) กับมือถือ (นิ้ว) ตามชนิดหน้าจอที่ใช้อยู่
import { useEffect, useState } from "react";
import { Icon, type IconName } from "./Icon";
import "./coach.css";

export type CoachStep = { art: IconName; title: string; mouse: string; touch?: string };

const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export function useCoach(storageKey: string) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // อ่านหลังหน้าแสดงแล้ว (ฝั่งเซิร์ฟเวอร์ไม่มี localStorage) และรอนิดให้ฉากโหลดก่อนการ์ดเด้ง
    let seen = false;
    try {
      seen = localStorage.getItem(storageKey) === "1";
    } catch {
      seen = false;
    }
    // สคริปต์ทดสอบอัตโนมัติไม่ต้องเห็นการ์ดเด้งเอง (เว้นแต่ขอด้วย ?coach) กดปุ่ม "วิธีเล่น" ได้ตามปกติ
    const q = new URLSearchParams(location.search);
    if (!q.has("coach") && (seen || q.has("nocoach") || navigator.webdriver)) return;
    const id = window.setTimeout(() => setOpen(true), 900);
    return () => window.clearTimeout(id);
  }, [storageKey]);
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      /* โหมดส่วนตัวบางเบราว์เซอร์เขียนไม่ได้ ไม่เป็นไร */
    }
  };
  return { open, show: () => setOpen(true), close };
}

export function Coach({ title, steps, onClose }: { title: string; steps: CoachStep[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [touch, setTouch] = useState(false);
  useEffect(() => setTouch(isTouch()), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => Math.min(steps.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, steps.length]);
  const st = steps[i];
  const last = i === steps.length - 1;
  return (
    <div className="xc-coach-back" role="presentation" onClick={onClose}>
      <section className="xc-coach" role="dialog" aria-modal="true" aria-labelledby="xc-coach-title" onClick={(e) => e.stopPropagation()}>
        <span className="xc-coach-cap" aria-hidden />
        <header>
          <span className="xc-coach-kicker">
            {title} · {i + 1}/{steps.length}
          </span>
          <button type="button" className="xc-coach-skip" onClick={onClose}>
            ข้าม
          </button>
        </header>
        <div className="xc-coach-art" aria-hidden key={i}>
          <Icon name={st.art} size={44} />
        </div>
        <h3 id="xc-coach-title">{st.title}</h3>
        <p>{touch && st.touch ? st.touch : st.mouse}</p>
        <div className="xc-coach-dots" aria-hidden>
          {steps.map((_, k) => (
            <i key={k} className={k === i ? "is-on" : ""} />
          ))}
        </div>
        <footer>
          <button type="button" className="xc-coach-btn" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0}>
            ย้อนกลับ
          </button>
          <button type="button" className="xc-coach-btn is-main" onClick={() => (last ? onClose() : setI(i + 1))} autoFocus>
            {last ? "เริ่มเลย!" : "ถัดไป"}
          </button>
        </footer>
      </section>
    </div>
  );
}

// ---------- เนื้อหาแต่ละหน้า ----------
export const STUDIO_STEPS: CoachStep[] = [
  {
    art: "snowman",
    title: "ยินดีต้อนรับสู่ลานปั้นหิมะ",
    mouse: "ปั้นตุ๊กตาหิมะของคุณเองตั้งแต่ก้อนแรก แต่งตัวให้น่ารัก แล้วตั้งในหมู่บ้านเพื่อร่วมประกวด เล่นฟรี ไม่มีค่าใช้จ่าย",
  },
  {
    art: "snowball",
    title: "กลิ้งก้อนหิมะ",
    mouse: "เลือก \"ปั้นก้อน\" แล้วกดเมาส์ค้างบนพื้นหิมะ ลากไปมาให้ก้อนกลิ้ง ยิ่งกลิ้งไกลก้อนยิ่งโต ปล่อยเมื่อได้ขนาดที่ชอบ",
    touch: "เลือก \"ปั้นก้อน\" แล้วแตะค้างบนพื้นหิมะ ลากนิ้วไปมาให้ก้อนกลิ้ง ยิ่งกลิ้งไกลก้อนยิ่งโต ยกนิ้วเมื่อได้ขนาดที่ชอบ",
  },
  {
    art: "addSnow",
    title: "ยกไปซ้อนเป็นตัวตุ๊กตา",
    mouse: "กลิ้งก้อนใหม่ให้เล็กกว่าก้อนแรก แล้วลากขึ้นไปบนก้อนแรกก่อนปล่อย ก้อนจะซ้อนขึ้นไป ทำ 2–3 ก้อน หรือกดค้างบนก้อนเดิมเพื่อโปะก้อนเล็ก (หัว แขน)",
    touch: "กลิ้งก้อนใหม่ให้เล็กกว่าก้อนแรก แล้วลากขึ้นไปบนก้อนแรกก่อนยกนิ้ว ก้อนจะซ้อนขึ้นไป ทำ 2–3 ก้อน หรือแตะค้างบนก้อนเดิมเพื่อโปะก้อนเล็ก (หัว แขน)",
  },
  {
    art: "orbit",
    title: "หมุนดูรอบตัว",
    mouse: "เลือก \"หมุนดู\" แล้วลากเมาส์เพื่อหมุน หมุนล้อเมาส์เพื่อซูม พลาดตรงไหนกด \"ย้อนกลับ\" ได้เสมอ (Ctrl+Z)",
    touch: "เลือก \"หมุนดู\" แล้วลากนิ้วเพื่อหมุน ใช้สองนิ้วถ่างเพื่อซูม พลาดตรงไหนกด \"ย้อนกลับ\" ได้เสมอ",
  },
  {
    art: "hat",
    title: "แต่งตัว",
    mouse: "เลือก \"ของแต่ง\" เลือกชิ้นจากถาด แล้วคลิกบนตัวตรงที่จะวาง คลิกชิ้นที่วางแล้วเพื่อปรับขนาด หมุน เอียง หรือเปลี่ยนสี ลากลงถังขยะเพื่อลบ",
    touch: "เลือก \"ของแต่ง\" เลือกชิ้นจากถาด แล้วแตะบนตัวตรงที่จะวาง แตะชิ้นที่วางแล้วเพื่อปรับขนาด หมุน เอียง หรือเปลี่ยนสี กด \"เสร็จ\" เพื่อเลือกชิ้นต่อไป",
  },
  {
    art: "home",
    title: "ตั้งในหมู่บ้าน ร่วมประกวด",
    mouse: "กด \"ตั้งในหมู่บ้าน\" ใส่ชื่อตุ๊กตากับ IG (ไว้ติดต่อผู้ชนะ) หนึ่งคนตั้งได้จังหวัดละหนึ่งตัว กลับมาแก้ได้ตลอดจนปิดโหวต ชวนเพื่อนมากดหัวใจ ตัวที่ได้หัวใจมากสุด 3 อันดับรับเงินรางวัล",
  },
];

export const VILLAGE_STEPS: CoachStep[] = [
  {
    art: "village",
    title: "หมู่บ้านปั้นหิมะ",
    mouse: "ตุ๊กตาหิมะของทุกคนในจังหวัดนี้ตั้งเรียงอยู่ริมถนน ลากเมาส์ซ้ายขวา หรือกดปุ่ม ‹ › ที่การ์ดด้านล่างเพื่อเดินดูทีละตัว",
    touch: "ตุ๊กตาหิมะของทุกคนในจังหวัดนี้ตั้งเรียงอยู่ริมถนน ปัดนิ้วซ้ายขวา หรือแตะปุ่ม ‹ › ที่การ์ดด้านล่างเพื่อเดินดูทีละตัว",
  },
  {
    art: "heart",
    title: "กดหัวใจให้ตัวที่ชอบ",
    mouse: "กดปุ่มหัวใจบนการ์ดเพื่อให้หัวใจ หนึ่งเครื่องให้ได้ตัวละหนึ่งครั้ง กดรูปย่อบนการ์ดเพื่อเปิดดูใกล้ ๆ แบบหมุนได้",
    touch: "แตะปุ่มหัวใจบนการ์ดเพื่อให้หัวใจ หนึ่งเครื่องให้ได้ตัวละหนึ่งครั้ง แตะรูปย่อบนการ์ดเพื่อเปิดดูใกล้ ๆ แบบหมุนได้",
  },
  {
    art: "train",
    title: "นั่งรถไฟชมเมือง",
    mouse: "กด \"นั่งรถไฟชมเมือง\" แล้วนั่งดูเพลิน ๆ รถจะจอดให้ดูทีละตัว กดหยุดหรือลงจากรถได้ตลอด",
  },
  {
    art: "trophy",
    title: "ดูอันดับ และปั้นของคุณ",
    mouse: "กด \"อันดับ\" เพื่อดูตัวที่ได้หัวใจมากที่สุดทั้งจังหวัดและทั้งประเทศ แล้วกด \"ปั้นของฉัน\" เพื่อปั้นตัวของคุณเข้าประกวด เล่นฟรี!",
  },
];
