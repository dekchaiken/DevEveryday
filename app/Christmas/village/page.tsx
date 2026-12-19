import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import TownClient from "@/components/christmas/TownClient";
import { getRoom } from "@/lib/christmas/rooms";

export const metadata: Metadata = {
  title: "หมู่บ้านปั้นหิมะ · DevEveryday",
  description: "เดินชมตุ๊กตาหิมะที่ทุกคนปั้นเอง ตั้งเรียงรอบต้นคริสต์มาสของจังหวัด แล้วมาปั้นของคุณเอง",
  icons: { icon: "/christmas-icon.svg" },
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
