import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import SculptClient from "@/components/christmas/SculptClient";
import { getRoom } from "@/lib/christmas/rooms";

export const metadata: Metadata = {
  title: "ปั้นตุ๊กตาหิมะ · หมู่บ้านปั้นหิมะ · DevEveryday",
  description: "ปั้นตุ๊กตาหิมะอิสระ เติม ขุด เจาะ ตัด ทาสี แต่งตัว แล้วตั้งไว้ในหมู่บ้านของจังหวัด",
  icons: { icon: "/christmas-icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#f8f2e6",
  // ฉากสามมิติเต็มจอ ไม่ให้ผู้ใช้ซูมหน้าเว็บจนแผงเพี้ยน (ซูมในฉากใช้นิ้วบนลานแทน)
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const dynamic = "force-dynamic";

// ลานปั้นของหมู่บ้านปั้นหิมะ ปั้นเสร็จแล้วตั้งไว้ในหมู่บ้าน (/Christmas/village)
export default async function StudioPage({ searchParams }: { searchParams: Promise<{ room?: string }> }) {
  const { room } = await searchParams;
  const found = getRoom(room);
  if (!found) redirect("/Christmas?pick=1");
  return <SculptClient roomId={found.id} roomName={found.name} />;
}
