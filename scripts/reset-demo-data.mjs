import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

// Load .env.local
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

console.log("Purging fake seed signals and briefings from Neon 'ananta'...");
await sql`DELETE FROM public.signals`;
await sql`DELETE FROM public.ai_briefings`;

// Update default workspace to real, live-searchable keywords (editable in /settings)
await sql`
  UPDATE public.workspaces
  SET
    name = 'Vercel & Next.js (Live)',
    tracked_keywords = ARRAY['Vercel', 'Next.js'],
    competitor_keywords = ARRAY['Netlify', 'Cloudflare', 'Supabase'],
    custom_rss_urls = ARRAY['https://techcrunch.com/feed/', 'https://www.theverge.com/rss/index.xml'],
    slack_webhook_url = ''
  WHERE id = 'ws-ananta-core'
`;

await sql`
  UPDATE public.workspaces
  SET
    name = 'OpenAI & AI Infra (Live)',
    tracked_keywords = ARRAY['OpenAI', 'Gemini'],
    competitor_keywords = ARRAY['Anthropic', 'Mistral', 'Perplexity'],
    custom_rss_urls = ARRAY['https://techcrunch.com/feed/'],
    slack_webhook_url = ''
  WHERE id = 'ws-ananta-eu'
`;

console.log("Demo rows purged and live workspaces updated.");
