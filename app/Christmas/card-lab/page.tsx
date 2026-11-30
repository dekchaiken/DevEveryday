import type { Metadata } from "next";
import CardLabClient from "./CardLabClient";

export const metadata: Metadata = {
  title: "ห้องทดลองการ์ดอวยพร",
  robots: { index: false, follow: false },
};

// หน้าเทียบการ์ดจริง (HTML) กับการ์ดที่วาดลง canvas สำหรับรูปแชร์
// ใช้ตรวจว่าทั้งสองฝั่งหน้าตาตรงกัน ไม่ลิงก์จากหน้าอื่นและไม่ให้เครื่องมือค้นหาเก็บ
export default function CardLabPage() {
  return <CardLabClient />;
}
