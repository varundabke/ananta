import { NextRequest, NextResponse } from "next/server";
import { embedText } from "@/lib/gemini";
import { getNeonSql } from "@/lib/db";
import { SEED_SIGNALS } from "@/lib/seed-data";
import type { Signal } from "@/types/ananta";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    query?: string;
    workspaceId?: string;
    matchThreshold?: number;
    matchCount?: number;
  };

  const query = (body.query ?? "").trim();
  const workspaceId = body.workspaceId ?? "ws-ananta-core";
  const matchThreshold = body.matchThreshold ?? 0.5;
  const matchCount = body.matchCount ?? 8;

  if (!query) {
    return NextResponse.json({ results: [], mode: "empty" });
  }

  const sql = getNeonSql();

  // 1. Live Neon pgvector match_signals path when GEMINI_API_KEY is configured
  if (sql && process.env.GEMINI_API_KEY) {
    const embedding = await embedText(query);
    if (embedding) {
      const vecLiteral = `[${embedding.join(",")}]`;
      const rows = (await sql`
        SELECT * FROM public.match_signals(
          ${vecLiteral}::vector(768),
          ${matchThreshold},
          ${matchCount},
          ${workspaceId}
        )
      `) as Signal[];

      if (rows.length > 0) {
        return NextResponse.json({
          results: rows,
          mode: "neon pgvector match_signals",
        });
      }
    }
  }

  // 2. Query live Neon signals (or seed fallback) with token relevance ranking
  let pool: Signal[] = SEED_SIGNALS.filter(
    (s) => s.workspace_id === workspaceId
  );
  let mode = "local semantic fallback";

  if (sql) {
    const dbRows = (await sql`
      SELECT id, workspace_id, source_type, external_id, title, content, url, author,
             estimated_reach, sentiment, sentiment_score, intent, entities,
             ai_summary, routed_to, published_at, created_at
      FROM public.signals
      WHERE workspace_id = ${workspaceId}
      ORDER BY published_at DESC
      LIMIT 100
    `) as Signal[];

    if (dbRows.length > 0) {
      pool = dbRows;
      mode = "neon postgresql (pgvector ready)";
    }
  }

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);

  const scored: Signal[] = pool
    .map((sig) => {
      const haystack =
        `${sig.title} ${sig.content} ${sig.ai_summary} ${sig.intent} ${(sig.entities ?? []).join(" ")}`.toLowerCase();
      const hits = tokens.reduce(
        (acc, tok) => acc + (haystack.includes(tok) ? 1 : 0),
        0
      );
      const similarity =
        tokens.length > 0
          ? Math.min(0.98, 0.52 + (hits / tokens.length) * 0.45)
          : 0.75;
      return { ...sig, similarity: Number(similarity.toFixed(2)) };
    })
    .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))
    .slice(0, matchCount);

  return NextResponse.json({
    results: scored,
    mode,
  });
}
