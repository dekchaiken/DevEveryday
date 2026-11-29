// เก็บรายชื่อผู้สนใจ (leads) ในฐานข้อมูลกลาง (Supabase หรือ Upstash ดู lib/redis.ts)
// ไม่เก็บข้อมูลลูกค้าลงใน GitHub เพราะ repo เป็นสาธารณะและจะ deploy ใหม่ทุกครั้งที่มีการส่งฟอร์ม

import { cmd, storeConfigured } from "@/lib/redis";

export const LEAD_STATUSES = ["new", "contacted", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type Lead = {
  id: string;
  createdAt: string;
  name: string;
  email: string;
  phone: string;
  type: string;
  brief: string;
  status: LeadStatus;
  notes: string;
  updatedAt: string;
};

const INDEX = "leads:index";

export const leadsConfigured = storeConfigured;

export async function addLead(lead: Lead) {
  await cmd("SET", `lead:${lead.id}`, JSON.stringify(lead));
  await cmd("LPUSH", INDEX, lead.id);
}

export async function listLeads(limit = 200): Promise<Lead[]> {
  const ids = (await cmd<string[]>("LRANGE", INDEX, 0, limit - 1)) ?? [];
  const rows = await Promise.all(ids.map((id) => cmd<string | null>("GET", `lead:${id}`)));
  return rows.flatMap((r) => (r ? [JSON.parse(r) as Lead] : []));
}

export async function updateLead(id: string, patch: Partial<Pick<Lead, "status" | "notes">>) {
  const raw = await cmd<string | null>("GET", `lead:${id}`);
  if (!raw) throw new Error("ไม่พบรายการนี้");
  const next: Lead = { ...(JSON.parse(raw) as Lead), ...patch, updatedAt: new Date().toISOString() };
  await cmd("SET", `lead:${id}`, JSON.stringify(next));
  return next;
}

// จำกัดการส่งฟอร์มจาก IP เดียวกัน (ทำงานได้ระดับ instance ของ serverless จึงเป็นการป้องกันเบื้องต้น)
const hits = new Map<string, number[]>();
export function tooMany(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  if (recent.length >= 5) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}
