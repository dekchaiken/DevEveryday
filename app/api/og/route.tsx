import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { getRoom, ROOMS } from "@/lib/christmas/rooms";
import { roomTotals } from "@/lib/christmas/store";
import { TREE_CAPACITY } from "@/lib/christmas/types";

// รูปพรีวิวตอนแชร์ลิงก์ (1200×630) ทำแยกรายจังหวัด
// ใช้ ImageResponse ซึ่งต้องการฟอนต์เป็นไฟล์ .ttf จึงแปลงจาก .woff2 ของ Kanit ที่มีอยู่แล้วมาเก็บไว้ข้าง ๆ
// Kanit มีทั้งชุดไทยและละตินแยกไฟล์ จึงประกาศเป็นสองตระกูลแล้วให้ไล่หาเอาตัวที่มีตัวอักษรนั้น
export const runtime = "nodejs";
export const revalidate = 300; // ตัวเลขบนรูปไม่ต้องสด ๆ ขอให้ไม่เก่าเกินห้านาที

const FONTS = ["KanitThai-Bold", "KanitLatin-Bold", "KanitThai-Regular", "KanitLatin-Regular"] as const;

// อ่านจากดิสก์ (fetch แบบ file:// ใช้ไม่ได้บน runtime ของ Node)
// next.config.mjs สั่งให้รวมโฟลเดอร์ฟอนต์นี้ไปกับฟังก์ชันตอน deploy ด้วย
const FONT_DIR = path.join(process.cwd(), "app", "api", "og", "fonts");
let cached: Awaited<ReturnType<typeof readAll>> | null = null;

async function readAll() {
  return Promise.all(FONTS.map((f) => readFile(path.join(FONT_DIR, `${f}.ttf`))));
}

async function loadFonts() {
  const files = (cached ??= await readAll());
  return FONTS.map((f, i) => ({
    name: f.startsWith("KanitThai") ? "KanitThai" : "KanitLatin",
    data: files[i] as unknown as Buffer,
    weight: (f.endsWith("Bold") ? 700 : 400) as 400 | 700,
    style: "normal" as const,
  }));
}

const FAMILY = "KanitThai, KanitLatin";

// ต้นคริสต์มาสอย่างง่าย: สามชั้นกับดาว ใช้ SVG เพราะ Satori รองรับ
function Tree() {
  return (
    <svg width="300" height="380" viewBox="0 0 120 150">
      <polygon points="60,6 70,16 60,26 50,16" fill="#f5c542" />
      <polygon points="60,20 86,62 34,62" fill="#1f7a4d" />
      <polygon points="60,46 94,96 26,96" fill="#1b6a43" />
      <polygon points="60,74 102,130 18,130" fill="#165c3a" />
      <rect x="53" y="128" width="14" height="16" rx="2" fill="#6b4128" />
      <circle cx="48" cy="56" r="4" fill="#f5c542" />
      <circle cx="74" cy="84" r="4" fill="#e8415f" />
      <circle cx="42" cy="110" r="4.5" fill="#7dd3fc" />
      <circle cx="80" cy="118" r="4" fill="#f5c542" />
      <circle cx="60" cy="98" r="3.5" fill="#fff1f2" />
    </svg>
  );
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("room") ?? "";
  const room = getRoom(id);

  let hung = 0;
  let rank: number | null = null;
  if (room) {
    try {
      const totals = await roomTotals();
      hung = totals[room.id]?.ornaments ?? 0;
      // ยังไม่มีใครแขวน อันดับไม่มีความหมาย (ทุกจังหวัดเท่ากันหมด) จึงไม่ต้องโชว์
      if (hung > 0) {
        const sorted = [...ROOMS].sort((a, b) => (totals[b.id]?.ornaments ?? 0) - (totals[a.id]?.ornaments ?? 0));
        rank = sorted.findIndex((r) => r.id === room.id) + 1;
      }
    } catch {
      /* อ่านฐานข้อมูลไม่ได้: แสดงรูปโดยไม่มีตัวเลข ดีกว่าไม่มีรูปเลย */
    }
  }

  const title = room ? `ต้นคริสต์มาส${room.name}` : "ต้นคริสต์มาสร่วมกัน";
  const sub = room ? `${room.region} · ${room.blurb}` : "แขวนคำอวยพรบนต้นเดียวกันกับคนทั้งจังหวัด";
  const pct = Math.min(100, Math.round((hung / TREE_CAPACITY) * 100));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          fontFamily: FAMILY,
          color: "#f7f2e6",
          background: "linear-gradient(135deg, #0a1f16 0%, #102d20 55%, #07160f 100%)",
        }}
      >
        {/* แสงออร่าหลังต้น */}
        <div
          style={{
            position: "absolute",
            right: 90,
            top: 90,
            width: 440,
            height: 440,
            borderRadius: 999,
            background: "radial-gradient(circle, rgba(245,197,66,0.3) 0%, rgba(245,197,66,0) 68%)",
            display: "flex",
          }}
        />
        {/* เนื้อหาด้านซ้าย */}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 56px", width: 760 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <div style={{ display: "flex", width: 10, height: 10, borderRadius: 999, background: "#f5c542" }} />
            <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, color: "#e8d19a", fontWeight: 400 }}>MERRY CHRISTMAS</div>
          </div>
          <div style={{ display: "flex", fontSize: room && room.name.length > 14 ? 68 : 84, fontWeight: 700, lineHeight: 1.1, color: "#fff6de" }}>{title}</div>
          <div style={{ display: "flex", fontSize: 28, marginTop: 14, color: "rgba(247,242,230,0.74)", fontWeight: 400 }}>{sub}</div>

          {room && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 38 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color: "#ffe9ae" }}>{hung.toLocaleString("th-TH")}</div>
                <div style={{ display: "flex", fontSize: 24, color: "rgba(247,242,230,0.6)", fontWeight: 400 }}>/ {TREE_CAPACITY.toLocaleString("th-TH")} ลูก</div>
                {rank !== null && (
                  <div
                    style={{
                      display: "flex",
                      marginLeft: 10,
                      padding: "5px 16px",
                      borderRadius: 999,
                      background: "rgba(245,197,66,0.16)",
                      border: "1px solid rgba(232,209,154,0.5)",
                      fontSize: 22,
                      color: "#ffe9ae",
                    }}
                  >
                    อันดับ {rank} จาก {ROOMS.length}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", width: 560, height: 14, borderRadius: 999, background: "rgba(255,255,255,0.12)", marginTop: 16 }}>
                <div style={{ display: "flex", width: Math.max(14, (560 * pct) / 100), height: 14, borderRadius: 999, background: "linear-gradient(90deg, #c9962f, #ffe9ae)" }} />
              </div>
            </div>
          )}

          <div style={{ display: "flex", marginTop: 44, alignItems: "center", gap: 14 }}>
            <div style={{ display: "flex", padding: "12px 26px", borderRadius: 999, background: "linear-gradient(180deg, #ffe9ae, #d9a74c)", color: "#3a2508", fontSize: 26, fontWeight: 700 }}>
              มาแขวนคำอวยพรด้วยกัน
            </div>
            <div style={{ display: "flex", fontSize: 22, color: "rgba(247,242,230,0.55)", fontWeight: 400 }}>DevEveryday</div>
          </div>
        </div>

        {/* ต้นคริสต์มาสด้านขวา */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1 }}>
          <Tree />
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts() },
  );
}
