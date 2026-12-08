import { analyzeSignalsBatch, type RawIngestedItem } from "@/lib/gemini";
import { getNeonSql } from "@/lib/db";
import {
  dispatchSlackAlerts,
  evaluateWorkflowRules,
} from "@/lib/ingest/rule-engine";
import type { Signal, WorkflowRule, Workspace } from "@/types/ananta";

export interface ApifyDatasetRecord {
  id?: string;
  shortCode?: string;
  url?: string;
  postUrl?: string;
  inputUrl?: string;
  caption?: string;
  text?: string;
  full_text?: string;
  comment?: string;
  ownerUsername?: string;
  username?: string;
  author?: { userName?: string; name?: string } | string;
  likesCount?: number;
  favorite_count?: number;
  commentsCount?: number;
  timestamp?: string;
  createdAt?: string;
  parentUrl?: string;
  latestComments?: Array<{
    id?: string;
    text?: string;
    ownerUsername?: string;
    likesCount?: number;
    timestamp?: string;
  }>;
}

export function normalizeApifyRecords(
  records: ApifyDatasetRecord[]
): RawIngestedItem[] {
  const out: RawIngestedItem[] = [];

  records.forEach((raw, index) => {
    const url =
      raw.url ??
      raw.postUrl ??
      (raw.shortCode ? `https://www.instagram.com/p/${raw.shortCode}/` : "");
    const text = (
      raw.comment ??
      raw.caption ??
      raw.full_text ??
      raw.text ??
      ""
    ).trim();

    if (!text || !url) return;

    const lowerUrl = url.toLowerCase();
    const platform = lowerUrl.includes("instagram.com")
      ? "Instagram"
      : lowerUrl.includes("facebook.com")
      ? "Facebook"
      : lowerUrl.includes("x.com") || lowerUrl.includes("twitter.com")
      ? "X"
      : lowerUrl.includes("youtube.com")
      ? "YouTube"
      : "Social";

    const isComment = Boolean(raw.comment || raw.parentUrl);
    const authorName =
      typeof raw.author === "string"
        ? raw.author
        : raw.author?.userName ??
          raw.author?.name ??
          raw.ownerUsername ??
          raw.username ??
          platform;

    const likes = raw.likesCount ?? raw.favorite_count ?? 0;
    const comments = raw.commentsCount ?? 0;
    const reach = Math.max(
      5000,
      Math.min(500000, (likes + comments * 4 + 1) * 150)
    );

    const postExtId = `apify-${platform.toLowerCase()}-${
      raw.id ?? raw.shortCode ?? index
    }-${url.slice(-14).replace(/[^a-zA-Z0-9]/g, "")}`;

    out.push({
      external_id: postExtId,
      source_type: platform === "YouTube" ? "youtube" : "reddit",
      title: `${platform}${isComment ? " Comment" : ""} (@${authorName}): ${text.slice(
        0,
        100
      )}${text.length > 100 ? "..." : ""}`,
      content: text.slice(0, 800),
      url,
      author: `@${authorName}`,
      estimated_reach: reach,
      published_at: raw.timestamp ?? raw.createdAt ?? new Date().toISOString(),
      content_kind: isComment ? "comment" : "post",
      parent_signal_id: raw.parentUrl ?? raw.inputUrl ?? null,
    });

    // Instagram Hashtag Scraper also embeds latestComments right on each post!
    for (const c of (raw.latestComments ?? []).slice(0, 3)) {
      const cText = c.text?.trim();
      if (!cText) continue;
      out.push({
        external_id: `apify-ig-comment-${c.id ?? `${postExtId}-${Math.random().toString(36).slice(2, 6)}`}`,
        source_type: "reddit",
        title: `Instagram Comment (@${c.ownerUsername ?? "user"}): ${cText.slice(
          0,
          100
        )}${cText.length > 100 ? "..." : ""}`,
        content: cText.slice(0, 800),
        url,
        author: `@${c.ownerUsername ?? "ig_user"}`,
        estimated_reach: Math.max(2500, (c.likesCount ?? 0) * 400),
        published_at: c.timestamp ?? raw.timestamp ?? new Date().toISOString(),
        content_kind: "comment",
        parent_signal_id: postExtId,
      });
    }
  });

  return out;
}

/**
 * Fetches an Apify dataset by ID, enriches all items (posts + embedded comments)
 * in ONE batch call, evaluates workflow rules, and upserts into Neon PostgreSQL.
 */
export async function ingestApifyDataset({
  datasetId,
  workspaceId,
}: {
  datasetId: string;
  workspaceId: string;
}): Promise<{ ingested: number; posts: number; comments: number; signals: Signal[] }> {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) {
    throw new Error("APIFY_API_TOKEN not configured");
  }

  const dsRes = await fetch(
    `https://api.apify.com/v2/datasets/${encodeURIComponent(
      datasetId
    )}/items?clean=true&limit=20&token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(5000) }
  );
  if (!dsRes.ok) {
    throw new Error(`Failed to fetch Apify dataset (${dsRes.status})`);
  }

  const rawRecords = (await dsRes.json()) as ApifyDatasetRecord[];
  const normalized = normalizeApifyRecords(rawRecords).slice(0, 30);

  if (normalized.length === 0) {
    return { ingested: 0, posts: 0, comments: 0, signals: [] };
  }

  const sql = getNeonSql();
  let workspace: Workspace | null = null;
  let activeRules: WorkflowRule[] = [];

  if (sql) {
    const [wsRows, ruleRows] = await Promise.all([
      sql`SELECT * FROM public.workspaces WHERE id = ${workspaceId} LIMIT 1`,
      sql`SELECT * FROM public.workflow_rules WHERE workspace_id = ${workspaceId} AND is_active = true`,
    ]);
    workspace = (wsRows[0] as Workspace) ?? null;
    activeRules = ruleRows as WorkflowRule[];
  }

  const enrichments = await analyzeSignalsBatch(
    normalized,
    workspace?.tracked_keywords ?? [],
    workspace?.competitor_keywords ?? []
  );
  const enrichById = new Map(enrichments.map((e) => [e.external_id, e]));

  const nowIso = new Date().toISOString();
  const slackQueue: Array<{ signal: Signal; rule: WorkflowRule }> = [];

  const signals: Signal[] = normalized.map((item) => {
    const ai = enrichById.get(item.external_id);
    const sig: Signal = {
      id: `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      workspace_id: workspaceId,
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

    const { routedTeams, matchedRules } = evaluateWorkflowRules(sig, activeRules);
    sig.routed_to = routedTeams;
    for (const rule of matchedRules) {
      if (
        rule.action_type === "slack_alert" ||
        rule.action_type === "flag_crisis"
      ) {
        slackQueue.push({ signal: sig, rule });
      }
    }
    return sig;
  });

  if (sql) {
    await Promise.all(
      signals.map(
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

  await dispatchSlackAlerts(workspace?.slack_webhook_url, slackQueue);

  const posts = signals.filter((s) => s.content_kind !== "comment").length;
  const comments = signals.filter((s) => s.content_kind === "comment").length;

  return { ingested: signals.length, posts, comments, signals };
}

/**
 * Lightweight async Apify trigger helper (Vercel Hobby-safe: returns in <500ms).
 * Uses webhooks automatically when NEXT_PUBLIC_APP_URL is set (Vercel prod).
 */
export async function triggerApifySocialRuns({
  workspaceId,
  keywords,
  forceWithoutWebhook = false,
}: {
  workspaceId: string;
  keywords: string[];
  forceWithoutWebhook?: boolean;
}): Promise<{ triggered: Array<{ name: string; runId: string; datasetId: string }> }> {
  const token = process.env.APIFY_API_TOKEN;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const cronSecret = process.env.CRON_SECRET ?? "";

  if (!token || keywords.length === 0) {
    return { triggered: [] };
  }
  if (!appUrl && !forceWithoutWebhook) {
    return { triggered: [] };
  }

  const primary = keywords[0];
  const hashtag = primary.toLowerCase().replace(/[^a-z0-9]/g, "");

  let webhookQuery = "";
  if (appUrl) {
    const webhookUrl = `${appUrl.replace(
      /\/$/,
      ""
    )}/api/webhooks/apify?workspaceId=${encodeURIComponent(
      workspaceId
    )}&secret=${encodeURIComponent(cronSecret)}`;
    const webhookParam = Buffer.from(
      JSON.stringify([
        {
          eventTypes: ["ACTOR.RUN.SUCCEEDED"],
          requestUrl: webhookUrl,
        },
      ])
    ).toString("base64");
    webhookQuery = `&webhooks=${encodeURIComponent(webhookParam)}`;
  }

  const jobs: Array<{
    name: string;
    actorId: string;
    input: Record<string, unknown>;
  }> = [
    {
      name: "instagram_hashtag",
      actorId: "apify~instagram-hashtag-scraper",
      input: {
        hashtags: [hashtag],
        resultsLimit: 8,
      },
    },
  ];

  const triggered: Array<{ name: string; runId: string; datasetId: string }> = [];

  await Promise.allSettled(
    jobs.map(async (job) => {
      try {
        const res = await fetch(
          `https://api.apify.com/v2/acts/${job.actorId}/runs?token=${encodeURIComponent(
            token
          )}${webhookQuery}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(job.input),
            signal: AbortSignal.timeout(4000),
          }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: { id?: string; defaultDatasetId?: string };
        };
        if (json.data?.id && json.data?.defaultDatasetId) {
          triggered.push({
            name: job.name,
            runId: json.data.id,
            datasetId: json.data.defaultDatasetId,
          });
        }
      } catch {
        // Non-blocking
      }
    })
  );

  return { triggered };
}
