import { NextRequest, NextResponse } from "next/server";
import { getNeonSql } from "@/lib/db";
import {
  ingestApifyDataset,
  triggerApifySocialRuns,
} from "@/lib/ingest/apify";
import type { Workspace } from "@/types/ananta";

export const maxDuration = 15;

/**
 * POST /api/apify/sync
 * - action: "trigger" -> starts an Apify Instagram Hashtag run (returns runId + datasetId immediately)
 * - action: "pull" + datasetId -> pulls a finished Apify dataset into Neon DB (posts + embedded comments)
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    action?: "trigger" | "pull";
    workspaceId?: string;
    datasetId?: string;
  };

  const workspaceId = body.workspaceId ?? "ws-ananta-core";
  const action = body.action ?? "trigger";

  if (action === "pull" && body.datasetId) {
    const res = await ingestApifyDataset({
      datasetId: body.datasetId,
      workspaceId,
    });
    return NextResponse.json({ ok: true, ...res });
  }

  const sql = getNeonSql();
  let keywords: string[] = ["artofliving"];
  if (sql) {
    const rows = (await sql`
      SELECT * FROM public.workspaces WHERE id = ${workspaceId} LIMIT 1
    `) as Workspace[];
    if (rows[0]?.tracked_keywords?.length) {
      keywords = rows[0].tracked_keywords;
    }
  }

  const { triggered } = await triggerApifySocialRuns({
    workspaceId,
    keywords,
    forceWithoutWebhook: true,
  });

  return NextResponse.json({ ok: true, triggered });
}
