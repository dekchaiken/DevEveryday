// แจ้งเตือนแอดมินผ่าน Webhook (ตั้งค่า XMAS_ALERT_WEBHOOK_URL) รูปแบบ JSON ใช้ได้กับ Discord และ Slack
// ไม่ทำให้การทำรายการหลักล้มเหลว: หมดเวลาหรือส่งไม่ได้ก็แค่ข้ามไป
export function alertsConfigured(): boolean {
  return Boolean(process.env.XMAS_ALERT_WEBHOOK_URL);
}

export async function notifyAdmin(text: string): Promise<boolean> {
  const url = process.env.XMAS_ALERT_WEBHOOK_URL;
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text, text }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// การ์ดสวย ๆ สำหรับ Discord (embed) ถ้าปลายทางไม่ใช่ Discord ส่งเป็นข้อความธรรมดาแทน (เช่น Slack)
export type AlertEmbed = {
  title: string;
  description?: string;
  color: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: string;
  timestamp?: number;
};
export async function notifyCard(summary: string, embed: AlertEmbed, plain: string): Promise<boolean> {
  const url = process.env.XMAS_ALERT_WEBHOOK_URL;
  if (!url) return false;
  const discord = /discord(app)?\.com\/api\/webhooks\//.test(url);
  const body = discord
    ? {
        content: summary,
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: embed.title.slice(0, 256),
            ...(embed.description ? { description: embed.description.slice(0, 4000) } : {}),
            color: embed.color,
            fields: (embed.fields ?? []).slice(0, 25).map((f) => ({ name: f.name.slice(0, 256), value: (f.value || "-").slice(0, 1024), inline: f.inline ?? false })),
            ...(embed.footer ? { footer: { text: embed.footer.slice(0, 2048) } } : {}),
            timestamp: new Date(embed.timestamp ?? Date.now()).toISOString(),
          },
        ],
      }
    : { text: plain, content: plain };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
