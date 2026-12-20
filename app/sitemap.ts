import type { MetadataRoute } from "next";
import { ROOMS } from "@/lib/christmas/rooms";
import { SITE_URL } from "@/lib/site";

// แผนผังเว็บสำหรับเครื่องมือค้นหา: หน้าแรก ลานคริสต์มาส หมู่บ้านปั้นหิมะ และลานของทั้ง 77 จังหวัด
// (หมู่บ้านรายจังหวัดใช้หน้าหลักเดียวกันเป็น canonical จึงไม่ใส่แยก)
// (ลานแต่ละจังหวัดมีชื่อจังหวัดในหัวเรื่อง คนค้น "ต้นคริสต์มาส เชียงใหม่" จะเจอลานของจังหวัดนั้น)
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/Christmas`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/Christmas/village`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/shop`, lastModified: now, changeFrequency: "weekly", priority: 0.4 },
    ...ROOMS.map((r) => ({ url: `${SITE_URL}/Christmas?room=${r.id}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
  ];
}
