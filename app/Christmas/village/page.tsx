import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import TownClient from "@/components/christmas/TownClient";
import { getRoom } from "@/lib/christmas/rooms";

export const metadata: Metadata = {
  title: "หมู่บ้านปั้นหิมะ · ปั้นตุ๊กตาหิมะ 3 มิติ ประกวดชิงรางวัล ฿1,500",
  description: "ปั้นตุ๊กตาหิมะ 3 มิติด้วยมือคุณเอง กลิ้งก้อน ซ้อนก้อน แต่งหมวกผ้าพันคอ แล้วตั้งในหมู่บ้านของจังหวัด ตัวที่ได้ยอดถูกใจสูงสุดรับรางวัลรวม 1,500 บาท ส่งฟรี",
  keywords: ["ปั้นตุ๊กตาหิมะ", "ตุ๊กตาหิมะ 3 มิติ", "ประกวดชิงรางวัล", "เกมคริสต์มาส", "คริสต์มาส 2569"],
  alternates: { canonical: "/Christmas/village" },
  icons: { icon: "/christmas-icon.svg" },
  openGraph: {
    title: "ปั้นตุ๊กตาหิมะ 3 มิติ ชิงรางวัลรวม ฿1,500 · ส่งฟรี",
    description: "กลิ้งก้อน ซ้อนก้อน แต่งตัว แล้วตั้งในหมู่บ้านของจังหวัด ยอดถูกใจสูงสุดรับรางวัล",
    type: "website",
    locale: "th_TH",
    siteName: "DevEveryday",
    images: [{ url: "/api/og", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#f8f2e6",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const dynamic = "force-dynamic";

// หมู่บ้านของจังหวัด: ตุ๊กตาของทุกคนตั้งเรียงริมถนนวงแหวน ปั้นของตัวเองที่ /Christmas/village/studio
export default async function VillagePage({ searchParams }: { searchParams: Promise<{ room?: string; focus?: string; ride?: string; rank?: string }> }) {
  const { room, focus, ride, rank } = await searchParams;
  const found = getRoom(room);
  if (!found) redirect("/Christmas?pick=1");
  return <TownClient roomId={found.id} roomName={found.name} focusId={typeof focus === "string" ? focus.slice(0, 64) : null} ride={ride === "1"} rank={rank === "1"} />;
}
