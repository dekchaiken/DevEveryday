// ทำงานกับรายการหลายชิ้นพร้อมกันแต่จำกัดจำนวน (77 ห้อง ถ้ายิงพร้อมกันทั้งหมดฐานข้อมูลจะตอบช้าหรือหมดเวลา)
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
