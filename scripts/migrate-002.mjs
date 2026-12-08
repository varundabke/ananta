import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2];
    }
  }
}

const sql = neon(process.env.DATABASE_URL);
await sql.query(`
  ALTER TABLE public.signals
  ADD COLUMN IF NOT EXISTS content_kind text NOT NULL DEFAULT 'post'
  CHECK (content_kind IN ('post', 'comment'))
`);
await sql.query(`
  ALTER TABLE public.signals
  ADD COLUMN IF NOT EXISTS parent_signal_id text
`);
await sql.query(`
  CREATE INDEX IF NOT EXISTS idx_signals_parent_id
  ON public.signals (parent_signal_id)
  WHERE parent_signal_id IS NOT NULL
`);
await sql.query(`
  CREATE INDEX IF NOT EXISTS idx_signals_content_kind
  ON public.signals (workspace_id, content_kind)
`);

console.log("Applied migration 002 (content_kind + parent_signal_id) to Neon 'ananta'.");
