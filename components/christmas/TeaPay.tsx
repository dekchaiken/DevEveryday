"use client";

// เลี้ยงชาไทยหลังส่งประกวด: เป็นสินน้ำใจล้วน ๆ ไม่มีราคาให้เลือก ใส่ยอดเองเท่าที่สะดวก หรือไม่ใส่เลยก็ได้
// จ่ายผ่านระบบเดียวกับปุ่มสนับสนุนบนลาน (paynoi ยืนยันอัตโนมัติ)
// คำสั่งเป็นประเภท "สนับสนุนทีม" ที่มาจากหน้าส่งประกวด (source: contest) แอดมินจึงแยกยอดได้ว่าเป็นค่าชาไทย
// ทำหน้าตาเองในไฟล์นี้แทน PaymentPanel เพราะต้องพอดีกล่องส่งประกวดโดยไม่ต้องเลื่อนหน้า
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { readJson } from "@/lib/christmas/apiJson";
import type { OrderPreview } from "@/lib/christmas/types";
import { useDonateConfig, type DonateCfg } from "./PaymentPanel";
import { Icon } from "./Icon";
import { rememberPending } from "./pendingOrders";
import { PayQrFrame, PaySuccess, WaitDots, receiptRows, usePaidPhase } from "./PayFx";

// ยอดที่ระบบรับได้: อยู่ในช่วงที่แอดมินตั้งไว้ (ยอดขั้นต่ำมาจากหน้าตั้งค่า และต้องไม่ต่ำกว่าขั้นต่ำของ paynoi)
function amountOk(cfg: DonateCfg, n: number) {
  return Number.isInteger(n) && ((n >= cfg.customMin && n <= cfg.customMax) || cfg.presetPrices.includes(n));
}

export type TeaState = "pick" | "paying" | "paid";

export function TeaPay({
  roomId,
  name,
  ig,
  onState,
  fallback,
}: {
  roomId: string;
  name: string;
  ig: string;
  onState: (s: TeaState) => void;
  fallback: React.ReactNode; // ยังรับเงินผ่านระบบไม่ได้ (ปิดรับหรือยังตั้งค่าไม่ครบ) ใช้ QR เดิมแทน
}) {
  const { cfg } = useDonateConfig();
  const [order, setOrder] = useState<OrderPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");
  const [seconds, setSeconds] = useState(0);
  const stateRef = useRef(onState);
  stateRef.current = onState;

  const paid = order?.status === "paid";
  const phase = usePaidPhase(paid);
  const [paidAt, setPaidAt] = useState(0);
  useEffect(() => {
    if (paid) setPaidAt(Date.now());
  }, [paid]);
  // กล่องส่งประกวดยังอยู่ในโหมดจ่ายจนกว่าแอนิเมชันเงินเข้าจะจบ แล้วค่อยกลับมาโชว์หัวข้อขอบคุณ
  useEffect(() => stateRef.current(phase === "done" && paid ? "paid" : order ? "paying" : "pick"), [order, paid, phase]);

  // โหมด manual ไม่มีรูป QR จากผู้ให้บริการ สร้างจากข้อความพร้อมเพย์เอง
  useEffect(() => {
    if (order?.mode === "manual" && order.qrPayload) {
      QRCode.toDataURL(order.qrPayload, { margin: 1, width: 240 }).then(setQr).catch(() => setQr(""));
    }
  }, [order?.mode, order?.qrPayload]);

  // ถามสถานะทุก 3 วินาทีจนกว่าจะจ่ายสำเร็จ (เซิร์ฟเวอร์ไปถาม paynoi ให้เอง)
  useEffect(() => {
    if (!order || paid) return;
    let stopped = false;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/christmas/donate/${order.id}`, { cache: "no-store" });
        const data = (await res.json()) as { order?: OrderPreview };
        if (!stopped && data.order) setOrder(data.order);
      } catch {
        /* ลองใหม่รอบถัดไป */
      }
    }, 3000);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      stopped = true;
      clearInterval(id);
      clearInterval(t);
    };
  }, [order?.id, paid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function start(amount: number) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/christmas/donate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room: roomId,
          kind: "support",
          source: "contest",
          amount,
          name: name.trim().slice(0, 20) || "ผู้ใจดี",
          message: "เลี้ยงชาไทยทีม Dev EveryDay",
          social: ig ? { ig } : {},
        }),
      });
      const data = await readJson<{ order?: OrderPreview; error?: string }>(res);
      if (!res.ok || !data.order) throw new Error(data.error ?? "สร้างรายการไม่สำเร็จ");
      rememberPending({ id: data.order.id, room: roomId, kind: "support", amount: data.order.payAmount ? Number(data.order.payAmount) : data.order.amount, name, at: Date.now() });
      setSeconds(0);
      setOrder(data.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  if (cfg && (!cfg.enabled || cfg.payReady === false)) return <>{fallback}</>;

  if (paid && order && phase === "done") {
    return (
      <div className="xtp is-paid">
        <PaySuccess tone="tea" compact title="ได้รับชาไทยแล้ว ขอบคุณมาก" amount={Number(order.payAmount ?? order.amount)} rows={receiptRows(order, paidAt || Date.now()).slice(0, 2)} />
      </div>
    );
  }

  if (order) {
    const img = order.mode === "manual" ? qr : order.qrImage;
    const pay = order.payAmount ?? String(order.amount);
    return (
      <div className="xtp is-paying">
        <div className="xtp-head">
          <span className="xtp-pulse" aria-hidden />
          {phase === "flip" ? (
            "ได้รับเงินแล้ว"
          ) : (
            <>
              รอเงินเข้า
              <WaitDots /> · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </>
          )}
        </div>
        {order.mode === "stripe" ? (
          order.payUrl ? (
            <a className="xtp-link" href={order.payUrl} target="_blank" rel="noopener noreferrer">
              ไปหน้าจ่ายเงิน
            </a>
          ) : (
            <span className="xtp-wait">กำลังเตรียมหน้าจ่ายเงิน…</span>
          )
        ) : img ? (
          <PayQrFrame src={img} alt={`QR พร้อมเพย์ ยอด ${pay} บาท`} flipping={phase === "flip"} size={190} />
        ) : (
          <span className="xtp-wait">กำลังสร้าง QR…</span>
        )}
        <p className="xtp-amount">
          โอน <b>฿{pay}</b>
        </p>
        <p className="xtp-note">{order.mode === "manual" ? "ทีมงานจะตรวจยอดและยืนยันให้หลังเงินเข้า" : "โอนให้ตรงทุกสตางค์ ระบบยืนยันให้เอง ไม่ต้องส่งสลิป เปิดหน้านี้ค้างไว้นะ"}</p>
        <button type="button" className="xtp-cancel" onClick={() => setOrder(null)}>
          เปลี่ยนแก้ว
        </button>
      </div>
    );
  }

  const n = Number(custom);
  const valid = cfg !== null && custom !== "" && amountOk(cfg, n);
  return (
    <form
      className="xtp"
      onSubmit={(e) => {
        e.preventDefault();
        if (!cfg) return;
        if (!valid) return setError(`ใส่ได้ตั้งแต่ ฿${cfg.customMin} ถึง ฿${cfg.customMax.toLocaleString("th-TH")}`);
        void start(n);
      }}
    >
      <div className="xtp-free">
        <label className="xtp-input">
          <b aria-hidden>฿</b>
          <input
            inputMode="numeric"
            value={custom}
            placeholder={cfg ? `ใส่เท่าที่สะดวก (ตั้งแต่ ${cfg.customMin})` : "ใส่เท่าที่สะดวก"}
            aria-label="ยอดที่อยากเลี้ยงชา"
            onChange={(e) => {
              setCustom(e.target.value.replace(/\D/g, "").slice(0, 6));
              setError("");
            }}
          />
        </label>
        <button type="submit" className="xtp-give" disabled={!cfg || busy || custom === ""}>
          {busy ? "กำลังเตรียม…" : (
            <>
              <Icon name="heart" size={15} /> เลี้ยงชา
            </>
          )}
        </button>
      </div>
      <p className="xtp-free-note">สินน้ำใจล้วน ๆ ใส่เท่าไหร่ก็ได้ หรือข้ามไปเลยก็ได้นะ</p>
      {error && (
        <p className="xtp-err" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
