import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import VillageClient from "@/components/christmas/VillageClient";
import { getRoom } from "@/lib/christmas/rooms";

export const metadata: Metadata = {
  title: "หมู่บ้านปั้นหิมะ · DevEveryday",
  description: "ปั้นตุ๊กตาหิมะเองทีละก้อน แล้วตกแต่งให้เป็นตัวของคุณ",
  icons: { icon: "/christmas-icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0b2535",
  // ฉากสามมิติเต็มจอ ไม่ให้ผู้ใช้ซูมหน้าเว็บจนแผงเพี้ยน (ซูมในฉากใช้นิ้วบนลานแทน)
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const dynamic = "force-dynamic";

// โซนแยกสำหรับปั้นตุ๊กตาหิมะเอง คนละคอลเลกชันกับตุ๊กตาในลานหลัก
export default async function VillagePage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams;
  const found = getRoom(room);
  if (!found) redirect("/Christmas?pick=1");
  return <VillageClient roomId={found.id} roomName={found.name} />;
}
