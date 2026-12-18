// เล่นแปรงซ้ำเป็นผิวโมเดลในเธรดแยก หน้าเว็บจึงวาดต่อได้ลื่นระหว่างที่ตุ๊กตาตัวใหม่กำลังถูกสร้าง
// (ตุ๊กตาละเอียดเต็มหนึ่งตัวใช้เวลา 15-40 ms ถ้าทำบนเธรดหลัก ภาพจะกระตุกทุกครั้งที่รถไฟเข้าใกล้ตัวใหม่)
import { applyStroke, createField, type Stroke } from "@/lib/christmas/sculpt";
import { meshAll } from "@/lib/christmas/sculptMesh";

const SPAN = 2.24; // ต้องตรงกับลานปั้น

type Job = { id: number; strokes: Stroke[]; N: number };

self.onmessage = (e: MessageEvent<Job>) => {
  const { id, strokes, N } = e.data;
  const cell = SPAN / N;
  const f = createField(N, N, N, cell, -SPAN / 2, -cell * 1.5, -SPAN / 2);
  for (const st of strokes) applyStroke(f, st);
  const m = meshAll(f);
  // ส่งบัฟเฟอร์แบบโอนความเป็นเจ้าของ ไม่ต้องคัดลอก
  (self as unknown as Worker).postMessage({ id, pos: m.pos, nrm: m.nrm, col: m.col, idx: m.idx }, [m.pos.buffer, m.nrm.buffer, m.col.buffer, m.idx.buffer]);
};
