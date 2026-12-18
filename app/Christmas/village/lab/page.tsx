import type { Metadata, Viewport } from "next";
import SculptLabClient from "@/components/christmas/SculptLabClient";

export const metadata: Metadata = {
  title: "ทดลองปั้นหิมะ · DevEveryday",
  // หน้าทดลองภายใน ไม่ให้ขึ้นในผลค้นหา
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#dfe8f2",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function SculptLabPage() {
  return <SculptLabClient />;
}
