// รูปวิวจากชิงช้าสวรรค์: เอาภาพหน้าจอฉากสามมิติมาใส่กรอบโปสการ์ด แล้วดาวน์โหลดเก็บไว้
//
// ภาพที่ได้จาก renderer เป็นสัดส่วนของจอผู้เล่น จึงครอบให้เป็น 4:3 ก่อน แล้ววางบนกระดาษ
// มีหัวกระดาษบอกจังหวัด ความสูงที่ถ่าย และวันที่ เหมือนโปสการ์ดที่ระลึก
function thaiFont(px: number, weight = 700) {
  const css = typeof window !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue("--font-thai").trim() : "";
  return `${weight} ${px}px ${css || '"IBM Plex Sans Thai"'}, "Noto Sans Thai", system-ui, sans-serif`;
}

export type RidePhoto = { roomName: string; height: number; hung: number; shot: string };

export async function drawRidePhoto(p: RidePhoto): Promise<string> {
  const img = await new Promise<HTMLImageElement | null>((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = p.shot;
  });
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  // กระดาษครีมมีขอบทอง
  g.fillStyle = "#0d1f18";
  g.fillRect(0, 0, W, H);
  const pad = 44;
  g.fillStyle = "#fbf4e4";
  g.fillRect(pad, pad, W - pad * 2, H - pad * 2);
  g.strokeStyle = "rgba(201,150,47,0.75)";
  g.lineWidth = 3;
  g.strokeRect(pad + 14, pad + 14, W - pad * 2 - 28, H - pad * 2 - 28);

  // ภาพวิว ครอบเป็น 4:3 จากกลางภาพ
  const bx = pad + 40;
  const by = pad + 150;
  const bw = W - (pad + 40) * 2;
  const bh = Math.round((bw * 3) / 4);
  g.save();
  g.beginPath();
  g.rect(bx, by, bw, bh);
  g.clip();
  g.fillStyle = "#0a1a14";
  g.fillRect(bx, by, bw, bh);
  if (img) {
    const sr = img.width / img.height;
    const dr = bw / bh;
    let sw = img.width;
    let sh = img.height;
    if (sr > dr) sw = img.height * dr;
    else sh = img.width / dr;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, bx, by, bw, bh);
  }
  g.restore();
  g.strokeStyle = "rgba(42,29,16,0.3)";
  g.lineWidth = 2;
  g.strokeRect(bx, by, bw, bh);

  // หัวกระดาษ
  g.textAlign = "center";
  g.fillStyle = "#b8903f";
  g.font = thaiFont(26, 600);
  g.fillText("วิวจากชิงช้าสวรรค์", W / 2, pad + 72);
  g.fillStyle = "#2a1d10";
  g.font = thaiFont(54);
  g.fillText(p.roomName, W / 2, pad + 126);

  // ท้ายกระดาษ
  const fy = by + bh + 76;
  g.fillStyle = "#2a1d10";
  g.font = thaiFont(40);
  g.fillText(`สูงจากพื้น ${p.height.toFixed(1)} เมตร`, W / 2, fy);
  g.fillStyle = "rgba(42,29,16,0.66)";
  g.font = thaiFont(28, 500);
  g.fillText(`ต้นคริสต์มาสมีคำอวยพรแล้ว ${p.hung.toLocaleString("th-TH")} ลูก`, W / 2, fy + 48);
  g.fillText(new Date().toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" }), W / 2, fy + 92);
  g.fillStyle = "rgba(42,29,16,0.4)";
  g.font = thaiFont(24, 600);
  g.fillText("DevEveryday", W / 2, H - pad - 44);
  return c.toDataURL("image/png");
}

export function downloadPhoto(dataUrl: string, name: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// โปสการ์ดของลานจังหวัดตัวเอง: ถ่ายฉากสามมิติตอนนี้แล้ววางลงกระดาษพร้อมคำอวยพรของเรา
export type PlazaPhoto = {
  roomName: string;
  hung: number;
  goal: number;
  rank: number | null; // อันดับของจังหวัดนี้
  wish?: string; // คำอวยพรล่าสุดของเราในห้องนี้ (ถ้ามี)
  by?: string; // ชื่อที่แสดง
  shot: string;
};

export async function drawPlazaPhoto(p: PlazaPhoto): Promise<string> {
  const img = await new Promise<HTMLImageElement | null>((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = p.shot;
  });
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;

  g.fillStyle = "#0d1f18";
  g.fillRect(0, 0, W, H);
  const pad = 44;
  g.fillStyle = "#fbf4e4";
  g.fillRect(pad, pad, W - pad * 2, H - pad * 2);
  g.strokeStyle = "rgba(201,150,47,0.75)";
  g.lineWidth = 3;
  g.strokeRect(pad + 14, pad + 14, W - pad * 2 - 28, H - pad * 2 - 28);

  // รูปฉากเป็นสี่เหลี่ยมจัตุรัส ครอบจากกลางภาพ
  const bx = pad + 40;
  const by = pad + 150;
  const bw = W - (pad + 40) * 2;
  // มีคำอวยพรด้วยต้องเหลือที่ให้ข้อความ ไม่งั้นบรรทัดล่างจะล้นออกนอกกระดาษ
  const bh = p.wish ? Math.round(bw * 0.78) : bw;
  g.save();
  g.beginPath();
  g.rect(bx, by, bw, bh);
  g.clip();
  g.fillStyle = "#0a1a14";
  g.fillRect(bx, by, bw, bh);
  if (img) {
    const sr = img.width / img.height;
    const dr = bw / bh;
    let sw = img.width;
    let sh = img.height;
    if (sr > dr) sw = img.height * dr;
    else sh = img.width / dr;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, bx, by, bw, bh);
  }
  g.restore();
  g.strokeStyle = "rgba(42,29,16,0.3)";
  g.lineWidth = 2;
  g.strokeRect(bx, by, bw, bh);

  g.textAlign = "center";
  g.fillStyle = "#b8903f";
  g.font = thaiFont(26, 600);
  g.fillText("ต้นคริสต์มาสของ", W / 2, pad + 72);
  g.fillStyle = "#2a1d10";
  g.font = thaiFont(54);
  g.fillText(p.roomName, W / 2, pad + 126);

  let y = by + bh + 68;
  // คำอวยพรของเรา ตัดบรรทัดให้พอดีกระดาษ
  if (p.wish) {
    g.fillStyle = "#2a1d10";
    g.font = thaiFont(34, 600);
    const max = W - (pad + 70) * 2;
    const words = p.wish.split(/(\s+)/);
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      const next = line + w;
      if (g.measureText(next).width > max && line) {
        lines.push(line.trim());
        line = w.trim();
      } else line = next;
      if (lines.length >= 2) break;
    }
    if (line && lines.length < 2) lines.push(line.trim());
    const show = lines.slice(0, 2);
    // คำอวยพรยาวเกินสองบรรทัด ใส่จุดไข่ปลาให้รู้ว่ายังมีต่อ
    if (show.length === 2 && (lines.length > 2 || line.trim())) show[1] = `${show[1]}…`;
    // ใส่อัญประกาศเปิดที่บรรทัดแรก ปิดที่บรรทัดสุดท้าย
    show.forEach((l, k) => g.fillText(`${k === 0 ? "\u201c" : ""}${l}${k === show.length - 1 ? "\u201d" : ""}`, W / 2, y + k * 46));
    y += show.length * 46 + 16;
    if (p.by) {
      g.fillStyle = "rgba(42,29,16,0.6)";
      g.font = thaiFont(26, 500);
      g.fillText(`โดย ${p.by}`, W / 2, y);
      y += 44;
    }
  }

  g.fillStyle = "rgba(42,29,16,0.72)";
  g.font = thaiFont(30, 600);
  const rank = p.rank ? ` · อันดับ ${p.rank} ของประเทศ` : "";
  g.fillText(`แขวนแล้ว ${p.hung.toLocaleString("th-TH")} / ${p.goal.toLocaleString("th-TH")} ลูก${rank}`, W / 2, y);
  g.fillStyle = "rgba(42,29,16,0.45)";
  g.font = thaiFont(24, 500);
  g.fillText(new Date().toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" }), W / 2, y + 42);

  g.fillStyle = "rgba(42,29,16,0.4)";
  g.font = thaiFont(24, 600);
  g.fillText("DevEveryday", W / 2, H - pad - 44);
  return c.toDataURL("image/png");
}

// ตอนพัฒนา: ลองวาดโปสการ์ดจากคอนโซลเพื่อตรวจการจัดวางข้อความ
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __xmasPhoto?: unknown }).__xmasPhoto = drawPlazaPhoto;
}
