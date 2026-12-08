import { NextRequest, NextResponse } from "next/server";
import { analyzeSignalsBatch } from "@/lib/gemini";
import { getNeonSql } from "@/lib/db";
import { fetchAllFreeSources } from "@/lib/ingest/sources";
import { triggerApifySocialRuns } from "@/lib/ingest/apify";
import {
  dispatchSlackAlerts,
  evaluateWorkflowRules,
} from "@/lib/ingest/rule-engine";
import type { DateRange, Signal, WorkflowRule, Workspace } from "@/types/ananta";

export const maxDuration = 15; // Vercel Hobby Tier guardrail (<15s)

async function ingestForWorkspace(
  workspace: Workspace,
  dateRange: DateRange = "7d"
) {
  const startedAt = Date.now();
  const sql = getNeonSql();

  // 1. Fetch concurrently from all free & optional universal sources (latest first)
  const [{ items: fetchedItems, sourceBreakdown }, apifyStatus] =
    await Promise.all([
      fetchAllFreeSources({
        trackedKeywords: workspace.tracked_keywords,
        competitorKeywords: workspace.competitor_keywords,
        customRssUrls: workspace.custom_rss_urls,
        dateRange,
      }),
      triggerApifySocialRuns({
        workspaceId: workspace.id,
        keywords: workspace.tracked_keywords,
      }),
    ]);

  // 2. Deduplicate against Neon DB before LLM enrichment
  let existingIds = new Set<string>();
  let activeRules: WorkflowRule[] = [];

  if (sql && fetchedItems.length > 0) {
    const extIds = fetchedItems.map((i) => i.external_id);
    const [existingRows, ruleRows] = await Promise.all([
      sql`
        SELECT external_id FROM public.signals
        WHERE workspace_id = ${workspace.id}
          AND external_id = ANY(${extIds})
      `,
      sql`
        SELECT * FROM public.workflow_rules
        WHERE workspace_id = ${workspace.id}
          AND is_active = true
      `,
    ]);
    existingIds = new Set(
      existingRows.map((r) => String((r as { external_id: string }).external_id))
    );
    activeRules = ruleRows as WorkflowRule[];
  }

  const newItems = fetchedItems.filter((i) => !existingIds.has(i.external_id));

  if (newItems.length === 0) {
    return {
      workspaceId: workspace.id,
      fetched: fetchedItems.length,
      ingested: 0,
      skippedDuplicates: fetchedItems.length,
      slackAlertsSent: 0,
      sourceBreakdown,
      signals: [] as Signal[],
      mode: process.env.GEMINI_API_KEY ? "gemini+neon" : "lexicon+neon",
      durationMs: Date.now() - startedAt,
    };
  }

  // 3. Single batch Gemini 2.5 Flash (or lexicon fallback) enrichment
  const enrichments = await analyzeSignalsBatch(
    newItems,
    workspace.tracked_keywords,
    workspace.competitor_keywords
  );
  const enrichById = new Map(enrichments.map((e) => [e.external_id, e]));

  const nowIso = new Date().toISOString();
  const slackQueue: Array<{ signal: Signal; rule: WorkflowRule }> = [];

  const enrichedSignals: Signal[] = newItems.map((item) => {
    const ai = enrichById.get(item.external_id);
    const baseSignal: Signal = {
      id: `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      workspace_id: workspace.id,
      source_type: item.source_type,
      external_id: item.external_id,
      title: item.title,
      content: item.content,
      url: item.url,
      author: item.author,
      estimated_reach: item.estimated_reach,
      sentiment: ai?.sentiment ?? "neutral",
      sentiment_score: ai?.sentiment_score ?? 0,
      intent: ai?.intent ?? "general_mention",
      entities: ai?.entities ?? [],
      ai_summary: ai?.ai_summary ?? item.title.slice(0, 150),
      published_at: item.published_at,
      created_at: nowIso,
      routed_to: [],
      content_kind: item.content_kind ?? "post",
      parent_signal_id: item.parent_signal_id ?? null,
    };

    const { routedTeams, matchedRules } = evaluateWorkflowRules(
      baseSignal,
      activeRules
    );
    baseSignal.routed_to = routedTeams;

    for (const rule of matchedRules) {
      if (rule.action_type === "slack_alert" || rule.action_type === "flag_crisis") {
        slackQueue.push({ signal: baseSignal, rule });
      }
    }

    return baseSignal;
  });

  // 4. Persist to Neon PostgreSQL
  if (sql) {
    await Promise.all(
      enrichedSignals.map(
        (s) => sql`
          INSERT INTO public.signals (
            id, workspace_id, source_type, external_id, title, content, url, author,
            estimated_reach, sentiment, sentiment_score, intent, entities, ai_summary,
            routed_to, content_kind, parent_signal_id, published_at
          ) VALUES (
            ${s.id}, ${s.workspace_id}, ${s.source_type}, ${s.external_id}, ${s.title},
            ${s.content}, ${s.url}, ${s.author}, ${s.estimated_reach}, ${s.sentiment},
            ${s.sentiment_score}, ${s.intent}, ${s.entities}, ${s.ai_summary},
            ${s.routed_to ?? []}, ${s.content_kind ?? "post"}, ${s.parent_signal_id ?? null},
            ${s.published_at}
          )
          ON CONFLICT (workspace_id, external_id) DO NOTHING
        `
      )
    );
  }

  // 5. Optional real Slack webhook notifications
  const slackAlertsSent = await dispatchSlackAlerts(
    workspace.slack_webhook_url,
    slackQueue
  );

  return {
    workspaceId: workspace.id,
    fetched: fetchedItems.length,
    ingested: enrichedSignals.length,
    skippedDuplicates: existingIds.size,
    slackAlertsSent,
    apifyTriggered: apifyStatus.triggered,
    sourceBreakdown,
    signals: enrichedSignals,
    mode: process.env.GEMINI_API_KEY ? "gemini+neon" : "lexicon+neon",
    durationMs: Date.now() - startedAt,
  };
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const sql = getNeonSql();
  let workspaces: Workspace[] = [];

  if (sql) {
    workspaces = (await sql`
      SELECT * FROM public.workspaces ORDER BY created_at ASC LIMIT 2
    `) as Workspace[];
  }

  if (workspaces.length === 0) {
    return NextResponse.json({
      ok: true,
      ingested: 0,
      message: "No workspaces configured in Neon DB.",
    });
  }

  const results = await Promise.all(
    workspaces.map((ws) => ingestForWorkspace(ws, "7d"))
  );
  const totalIngested = results.reduce((sum, r) => sum + r.ingested, 0);

  return NextResponse.json({
    ok: true,
    ingested: totalIngested,
    runs: results,
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    workspaceId?: string;
    keywords?: string[];
    competitorKeywords?: string[];
    customRssUrls?: string[];
    dateRange?: DateRange;
  };

  const sql = getNeonSql();
  let workspace: Workspace | null = null;

  if (sql && body.workspaceId) {
    const rows = (await sql`
      SELECT * FROM public.workspaces WHERE id = ${body.workspaceId} LIMIT 1
    `) as Workspace[];
    workspace = rows[0] ?? null;
  }

  if (!workspace) {
    workspace = {
      id: body.workspaceId ?? "ws-ananta-core",
      name: "Ananta Workspace",
      tracked_keywords: body.keywords ?? ["Vercel", "Next.js"],
      competitor_keywords: body.competitorKeywords ?? ["Netlify", "Cloudflare"],
      custom_rss_urls: body.customRssUrls ?? [],
      slack_webhook_url: "",
      created_at: new Date().toISOString(),
    };
  } else {
    if (body.keywords) workspace.tracked_keywords = body.keywords;
    if (body.competitorKeywords)
      workspace.competitor_keywords = body.competitorKeywords;
    if (body.customRssUrls) workspace.custom_rss_urls = body.customRssUrls;
  }

  const result = await ingestForWorkspace(workspace, body.dateRange ?? "7d");
  return NextResponse.json({ ok: true, ...result });
}
