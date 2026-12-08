import { NextRequest, NextResponse } from "next/server";
import { ingestApifyDataset } from "@/lib/ingest/apify";

export const maxDuration = 15;

export async function POST(request: NextRequest) {
  const secret = request.nextUrl.searchParams.get("secret") ?? "";
  const expectedSecret = process.env.CRON_SECRET ?? "";
  if (expectedSecret && secret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaceId =
    request.nextUrl.searchParams.get("workspaceId") ?? "ws-ananta-core";

  const payload = (await request.json().catch(() => ({}))) as {
    resource?: { defaultDatasetId?: string };
  };
  const datasetId = payload.resource?.defaultDatasetId;
  if (!datasetId) {
    return NextResponse.json({ ok: true, ingested: 0, note: "No datasetId" });
  }

  const result = await ingestApifyDataset({ datasetId, workspaceId });
  return NextResponse.json({ ok: true, ...result });
}
