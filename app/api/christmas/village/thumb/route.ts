import { getRoom } from "@/lib/christmas/rooms";
import { getThumb } from "@/lib/christmas/villageStore";
import { parseThumb } from "@/lib/christmas/villageWork";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// รูปย่อของตุ๊กตาหนึ่งตัว ส่งเป็นไฟล์ JPEG จริง (ไม่ใช่ข้อความ base64) เบราว์เซอร์จะได้แคชเหมือนรูปปกติ
export async function GET(req: Request) {
  const url = new URL(req.url);
  const room = getRoom(url.searchParams.get("room"));
  const id = (url.searchParams.get("id") ?? "").slice(0, 64);
  if (!room || !id) return new Response("bad request", { status: 400 });
  // ตรวจซ้ำตอนส่งออก ถ้าข้อมูลในฐานถูกแก้มือมาก็จะไม่ส่งของแปลกออกไป
  const data = parseThumb(await getThumb(room.id, id));
  if (!data) return new Response("not found", { status: 404 });
  const bytes = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": url.searchParams.has("v") ? "public, max-age=86400" : "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
