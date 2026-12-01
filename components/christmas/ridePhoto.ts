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
