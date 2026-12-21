import { NextResponse } from "next/server";
import { leadsConfigured, listLeads } from "@/lib/leads";
import { adminDenied } from "@/lib/adminGuard";

export const runtime = "nodejs";

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  if (!leadsConfigured()) return NextResponse.json({ configured: false, leads: [] });
  try {
    return NextResponse.json({ configured: true, leads: await listLeads() });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
