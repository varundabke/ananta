import { NextRequest, NextResponse } from "next/server";
import { getNeonSql } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    id: string;
    workspace_id: string;
    name: string;
    target_team: string;
    condition_intent: string;
    condition_sentiment: string;
    min_reach: number;
    action_type: string;
    is_active: boolean;
  };

  const sql = getNeonSql();
  if (!sql) {
    return NextResponse.json({ ok: true, persisted: false });
  }

  await sql`
    INSERT INTO public.workflow_rules (
      id, workspace_id, name, target_team, condition_intent,
      condition_sentiment, min_reach, action_type, is_active
    ) VALUES (
      ${body.id}, ${body.workspace_id}, ${body.name}, ${body.target_team},
      ${body.condition_intent}, ${body.condition_sentiment},
      ${body.min_reach}, ${body.action_type}, ${body.is_active}
    )
    ON CONFLICT (id) DO NOTHING
  `;

  return NextResponse.json({ ok: true, persisted: true });
}

export async function PATCH(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    is_active?: boolean;
  };
  if (!body.id || typeof body.is_active !== "boolean") {
    return NextResponse.json({ error: "id and is_active required" }, { status: 400 });
  }

  const sql = getNeonSql();
  if (sql) {
    await sql`
      UPDATE public.workflow_rules
      SET is_active = ${body.is_active}
      WHERE id = ${body.id}
    `;
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  const sql = getNeonSql();
  if (sql) {
    await sql`DELETE FROM public.workflow_rules WHERE id = ${id}`;
  }

  return NextResponse.json({ ok: true });
}
