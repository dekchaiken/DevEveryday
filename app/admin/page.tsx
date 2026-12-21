import { AdminEditor } from "@/app/admin/AdminEditor";
import { getContent } from "@/lib/content";
import { requireAdminPage } from "@/lib/adminGuard";

// หน้าแก้ไขข้อมูลเว็บ (ป้องกันด้วย middleware: ต้องล็อกอินก่อน)
export default async function AdminPage() {
  await requireAdminPage();
  return <AdminEditor initial={getContent()} />;
}
