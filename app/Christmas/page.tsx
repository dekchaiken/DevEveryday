import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import ChristmasExperience from "@/components/christmas/ChristmasExperience";
import RoomPicker from "@/components/christmas/RoomPicker";
import GiftIntro from "@/components/christmas/GiftIntro";
import { getRoom, ROOM_CAPACITY } from "@/lib/christmas/rooms";
import { TREE_CAPACITY } from "@/lib/christmas/types";
import { roomCounts } from "@/lib/christmas/store";
import { getConfig } from "@/lib/christmas/config";
import { SITE_URL } from "@/lib/site";

// รูปพรีวิวตอนแชร์ลิงก์: ทำแยกรายจังหวัดที่ /api/og เพื่อให้ลิงก์ห้องแต่ละห้องมีรูปของตัวเอง
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ room?: string }> }): Promise<Metadata> {
  const { room } = await searchParams;
  const valid = getRoom(room);
  // หัวเรื่องและคำอธิบายใส่คำที่คนค้นจริง: ต้นคริสต์มาส + ชื่อจังหวัด, ปั้นตุ๊กตาหิมะ, ชิงรางวัล, เล่นฟรี
  const title = valid ? `ต้นคริสต์มาส${valid.name} · แขวนคำอวยพร ปั้นตุ๊กตาหิมะชิงรางวัล` : "ลานคริสต์มาสออนไลน์ 77 จังหวัด · ปั้นตุ๊กตาหิมะ 3 มิติ ชิงรางวัล ฿1,500";
  const description = valid
    ? `ลานคริสต์มาสสามมิติของ${valid.name} ช่วยกันแขวนคำอวยพรให้ครบ ${TREE_CAPACITY} ใบ นั่งชิงช้าสวรรค์ คุยรอบกองไฟ และปั้นตุ๊กตาหิมะ 3 มิติประกวดชิงรางวัลรวม 1,500 บาท เล่นฟรีบนมือถือ`
    : `ลานคริสต์มาสออนไลน์ครบ 77 จังหวัด แขวนคำอวยพรบนต้นเดียวกับคนทั้งจังหวัด ปั้นตุ๊กตาหิมะ 3 มิติประกวดชิงรางวัลรวม 1,500 บาท ส่งฟรี เล่นได้ทันทีบนมือถือและคอม`;
  const image = valid ? `/api/og?room=${valid.id}` : "/api/og";
  return {
    title,
    description,
    keywords: ["ต้นคริสต์มาส", "คริสต์มาส 2569", "คำอวยพรคริสต์มาส", "ปั้นตุ๊กตาหิมะ", "ตุ๊กตาหิมะ 3 มิติ", "ประกวดชิงรางวัล", "เกมคริสต์มาส", "กิจกรรมคริสต์มาส ออนไลน์", ...(valid ? [`คริสต์มาส${valid.name}`] : [])],
    alternates: { canonical: valid ? `/Christmas?room=${valid.id}` : "/Christmas" },
    icons: { icon: "/christmas-icon.svg" },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "th_TH",
      siteName: "DevEveryday",
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export const viewport: Viewport = {
  themeColor: "#06141c",
};

export const dynamic = "force-dynamic";

// ?room=<id> เข้าห้องนั้นโดยตรง
// ไม่มี room: ถ้าเคยเข้าห้องไหนไว้ และห้องนั้นยังไม่เต็ม จะพาไปห้องเดิมอัตโนมัติ
// ?pick=1 หรือ ?full=<id> แสดงหน้าเลือกห้องเสมอ
export default async function ChristmasPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string; full?: string; pick?: string }>;
}) {
  const { room, full, pick } = await searchParams;
  const valid = getRoom(room);

  if (!valid && !full && !pick) {
    const last = getRoom((await cookies()).get("xmas_room")?.value);
    if (last) {
      const counts = await roomCounts(Date.now());
      if ((counts[last.id] ?? 0) < ROOM_CAPACITY) redirect(`/Christmas?room=${last.id}`);
    }
  }

  // เปิดด้วยกล่องของขวัญทุกครั้งที่โหลดหน้า
  // ข้อมูลโครงสร้างให้ Google: เว็บไซต์ และกิจกรรมประกวดปั้นตุ๊กตาหิมะ (วันเวลา รางวัล เข้าร่วมฟรี ออนไลน์)
  const { contest } = await getConfig();
  const ld = [
    { "@context": "https://schema.org", "@type": "WebSite", name: "DevEveryday Christmas", url: `${SITE_URL}/Christmas`, inLanguage: "th" },
    {
      "@context": "https://schema.org",
      "@type": "Event",
      name: "ประกวดปั้นตุ๊กตาหิมะ 3 มิติ ชิงรางวัลรวม 1,500 บาท",
      description: "ปั้นตุ๊กตาหิมะ 3 มิติบนเว็บ ตั้งในหมู่บ้านของจังหวัด ตัวที่ได้ยอดถูกใจสูงสุดรับเงินรางวัล ส่งฟรี",
      startDate: "2026-12-01T00:00:00+07:00",
      endDate: new Date(contest.endsAt).toISOString(),
      eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
      eventStatus: "https://schema.org/EventScheduled",
      isAccessibleForFree: true,
      location: { "@type": "VirtualLocation", url: `${SITE_URL}/Christmas/village` },
      organizer: { "@type": "Organization", name: "DevEveryday", url: SITE_URL },
      image: [`${SITE_URL}/api/og`],
      offers: { "@type": "Offer", price: 0, priceCurrency: "THB", availability: "https://schema.org/InStock", url: `${SITE_URL}/Christmas/village` },
    },
  ];
  const content = valid ? (
    <ChristmasExperience key={valid.id} roomId={valid.id} />
  ) : (
    <RoomPicker fullRoom={getRoom(full)?.name ?? null} />
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <GiftIntro>{content}</GiftIntro>
    </>
  );
}
