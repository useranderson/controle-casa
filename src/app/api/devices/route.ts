import { loadDeviceCatalog } from "@/lib/tuya-catalog";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(await loadDeviceCatalog(false), { headers: { "Cache-Control": "no-store" } });
}

export async function POST() {
  return Response.json(await loadDeviceCatalog(true), { headers: { "Cache-Control": "no-store" } });
}
