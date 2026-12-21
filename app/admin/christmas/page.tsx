// หน้าหลังบ้านคริสต์มาส: ตัวควบคุมจริงอยู่ที่ AdminConsole (client) ตรวจล็อกอินที่ฝั่งเซิร์ฟเวอร์ก่อนส่งหน้า
import AdminConsole from "./AdminConsole";
import { requireAdminPage } from "@/lib/adminGuard";

export default async function AdminChristmasPage() {
  await requireAdminPage();
  return <AdminConsole />;
}
