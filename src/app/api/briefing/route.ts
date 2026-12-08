import { NextRequest, NextResponse } from "next/server";
import { generateExecutiveBriefing } from "@/lib/gemini";
import { getNeonSql } from "@/lib/db";
import { SEED_SIGNALS } from "@/lib/seed-data";
import type { Signal, TeamLens } from "@/types/ananta";

export const maxDuration = 15;

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    workspaceId?: string;
    workspaceName?: string;
    roleFocus?: TeamLens;
    signals?: Signal[];
  };

  const workspaceId = body.workspaceId ?? "ws-ananta-core";
  const workspaceName = body.workspaceName ?? "Ananta Cloud (Global)";
  const roleFocus: TeamLens = body.roleFocus ?? "executive";
  const signals =
    body.signals && body.signals.length > 0
      ? body.signals
      : SEED_SIGNALS.filter((s) => s.workspace_id === workspaceId);

  const briefing = await generateExecutiveBriefing(
    signals,
    roleFocus,
    workspaceName
  );

  const generatedAt = new Date().toISOString();
  const id = `brief-${Date.now()}`;

  const sql = getNeonSql();
  if (sql) {
    await sql`
      INSERT INTO public.ai_briefings (id, workspace_id, role_focus, summary_markdown, top_narratives, generated_at)
      VALUES (
        ${id},
        ${workspaceId},
        ${roleFocus},
        ${briefing.summary_markdown},
        ${JSON.stringify(briefing.top_narratives)}::jsonb,
        ${generatedAt}
      )
    `;
  }

  return NextResponse.json({
    id,
    ...briefing,
    generated_at: generatedAt,
  });
}
