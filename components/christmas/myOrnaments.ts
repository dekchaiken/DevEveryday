// ลูกบอลที่เครื่องนี้เป็นคนแขวน (เก็บไว้ในเครื่อง) ใช้แยกของเราออกจากของคนอื่น:
// แชร์เป็นการ์ดได้เฉพาะของตัวเอง และมีป้ายชี้ว่าลูกบอลของเราอยู่ตรงไหนบนต้น
const KEY = "xmas-my-ornaments";

export function myOrnamentIds(): Set<string> {
  try {
    const raw = localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function rememberMyOrnament(id: string) {
  try {
    const ids = [...myOrnamentIds(), id].slice(-300);
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* โหมดส่วนตัวหรือพื้นที่เต็ม: ใช้ได้เฉพาะรอบนี้ */
  }
}
