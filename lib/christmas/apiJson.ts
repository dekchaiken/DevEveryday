// อ่านคำตอบของ API ให้ปลอดภัย
//
// ถ้าฟังก์ชันบนเซิร์ฟเวอร์ทำงานนานเกินเวลาที่ตั้งไว้ Vercel จะตอบเป็นหน้า HTML (504/FUNCTION_INVOCATION_TIMEOUT)
// ไม่ใช่ JSON การเรียก res.json() ตรง ๆ จะพังด้วยข้อความอย่าง "Unexpected token '<'" ซึ่งผู้ใช้อ่านไม่รู้เรื่อง
// ฟังก์ชันนี้แปลงกรณีเหล่านั้นเป็นข้อความไทยที่บอกได้ว่าควรทำอะไรต่อ
export async function readJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (data && typeof data === "object") return data as T;
  if (res.status === 504 || res.status === 502 || res.status === 503) {
    throw new Error("เซิร์ฟเวอร์ตอบช้าเกินไป (หมดเวลา) ลองกดอีกครั้งอีกสักครู่นะ");
  }
  // 500 แบบไม่มีเนื้อหา = ฟังก์ชันบนเซิร์ฟเวอร์ล้มกลางทาง (ส่วนใหญ่ฐานข้อมูลตอบช้าหรือขัดข้องชั่วคราว)
  // เดิมผู้ใช้เห็น "Unexpected end of JSON input"
  if (res.status >= 500 && !text) {
    throw new Error("ระบบขัดข้องชั่วคราว (ฐานข้อมูลตอบช้า) ข้อมูลยังไม่ถูกบันทึก ลองกดอีกครั้งนะ");
  }
  throw new Error(`เซิร์ฟเวอร์ตอบผิดรูปแบบ (${res.status}) ลองใหม่อีกครั้ง`);
}
