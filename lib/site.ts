// ที่อยู่หลักของเว็บ ใช้ทำลิงก์เต็ม (sitemap, ลิงก์หลักของหน้า, รูปพรีวิวตอนแชร์)
// ตั้ง NEXT_PUBLIC_SITE_URL ได้ ถ้าไม่ตั้งใช้โดเมนจริงของเว็บ (ไม่ใช้โดเมนชั่วคราวของ Vercel
// เพราะ Google จะเก็บลิงก์ผิดโดเมนไปแสดง)
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://dev-everyday.space").replace(/\/+$/, "");
