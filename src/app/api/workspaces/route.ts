import { NextRequest, NextResponse } from "next/server";
import { getNeonSql } from "@/lib/db";

export async function PATCH(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    tracked_keywords?: string[];
    competitor_keywords?: string[];
    custom_rss_urls?: string[];
    slack_webhook_url?: string;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Workspace id required" }, { status: 400 });
  }

  const sql = getNeonSql();
  if (!sql) {
    return NextResponse.json({ ok: true, persisted: false });
  }

  await sql`
    UPDATE public.workspaces
    SET
      name = COALESCE(${body.name ?? null}, name),
      tracked_keywords = COALESCE(${body.tracked_keywords ?? null}, tracked_keywords),
      competitor_keywords = COALESCE(${body.competitor_keywords ?? null}, competitor_keywords),
      custom_rss_urls = COALESCE(${body.custom_rss_urls ?? null}, custom_rss_urls),
      slack_webhook_url = COALESCE(${body.slack_webhook_url ?? null}, slack_webhook_url)
    WHERE id = ${body.id}
  `;

  return NextResponse.json({ ok: true, persisted: true });
}
