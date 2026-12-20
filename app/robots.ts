import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// ไม่ให้เครื่องมือค้นหาเข้าหน้าแอดมิน API และหน้าทดลองภายใน
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/Christmas/tree-lab", "/Christmas/card-lab", "/Christmas/snowman-lab"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
