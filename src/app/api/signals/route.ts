import { NextRequest, NextResponse } from "next/server";
import { getNeonSql } from "@/lib/db";

export async function PATCH(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    routed_to?: string[];
  };

  if (!body.id || !Array.isArray(body.routed_to)) {
    return NextResponse.json(
      { error: "id and routed_to required" },
      { status: 400 }
    );
  }

  const sql = getNeonSql();
  if (sql) {
    await sql`
      UPDATE public.signals
      SET routed_to = ${body.routed_to}
      WHERE id = ${body.id}
    `;
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!workspaceId) {
    return NextResponse.json(
      { error: "workspaceId required" },
      { status: 400 }
    );
  }

  const sql = getNeonSql();
  if (sql) {
    await sql`DELETE FROM public.signals WHERE workspace_id = ${workspaceId}`;
    await sql`DELETE FROM public.ai_briefings WHERE workspace_id = ${workspaceId}`;
  }

  return NextResponse.json({ ok: true, clearedWorkspaceId: workspaceId });
}
