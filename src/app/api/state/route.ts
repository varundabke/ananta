import { NextResponse } from "next/server";
import { getNeonSql } from "@/lib/db";

export async function GET() {
  const sql = getNeonSql();
  if (!sql) {
    return NextResponse.json(
      {
        source: "unconfigured",
        workspaces: [],
        signals: [],
        workflowRules: [],
        briefing: null,
      },
      { status: 200 }
    );
  }

  try {
    const [workspaces, signals, workflowRules, briefings] = await Promise.all([
      sql`SELECT * FROM public.workspaces ORDER BY created_at ASC`,
      sql`SELECT id, workspace_id, source_type, external_id, title, content, url, author,
                 estimated_reach, sentiment, sentiment_score, intent, entities,
                 ai_summary, routed_to, content_kind, parent_signal_id, published_at, created_at
          FROM public.signals
          ORDER BY published_at DESC
          LIMIT 300`,
      sql`SELECT * FROM public.workflow_rules ORDER BY created_at DESC`,
      sql`SELECT * FROM public.ai_briefings ORDER BY generated_at DESC LIMIT 1`,
    ]);

    return NextResponse.json({
      source: "neon",
      workspaces,
      signals,
      workflowRules,
      briefing: briefings[0] ?? null,
    });
  } catch (err) {
    console.error("Neon /api/state error:", err);
    return NextResponse.json(
      { error: "Failed to load state from Neon DB" },
      { status: 500 }
    );
  }
}
