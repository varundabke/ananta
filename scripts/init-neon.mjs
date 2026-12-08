import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

// Load .env.local manually so no extra dotenv dep is required
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2];
    }
  }
}

const targetUrl = process.env.DATABASE_URL;
if (!targetUrl) {
  console.error("DATABASE_URL is missing in .env.local");
  process.exit(1);
}

// 1. Ensure database 'ananta' exists on the Neon cluster
const parsed = new URL(targetUrl);
const targetDbName = parsed.pathname.replace(/^\//, "");
const adminUrl = new URL(targetUrl);
adminUrl.pathname = "/neondb";

const adminSql = neon(adminUrl.toString());
const existing = await adminSql`
  SELECT 1 FROM pg_database WHERE datname = ${targetDbName}
`;

if (existing.length === 0) {
  console.log(`Creating Neon database "${targetDbName}"...`);
  // Neon allows CREATE DATABASE over SQL
  await adminSql.query(`CREATE DATABASE "${targetDbName}"`);
  console.log(`Created database "${targetDbName}".`);
} else {
  console.log(`Database "${targetDbName}" already exists.`);
}

// 2. Run schema statements on target DB
const sql = neon(targetUrl);

console.log("Applying Neon + pgvector schema...");
await sql.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
await sql.query(`CREATE EXTENSION IF NOT EXISTS vector`);

await sql.query(`
  CREATE TABLE IF NOT EXISTS public.workspaces (
    id                  text PRIMARY KEY,
    name                text NOT NULL,
    tracked_keywords    text[] NOT NULL DEFAULT '{}',
    competitor_keywords text[] NOT NULL DEFAULT '{}',
    custom_rss_urls     text[] NOT NULL DEFAULT '{}',
    slack_webhook_url   text NOT NULL DEFAULT '',
    created_at          timestamptz NOT NULL DEFAULT now()
  )
`);

await sql.query(`
  CREATE TABLE IF NOT EXISTS public.workspace_members (
    workspace_id text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id      text NOT NULL,
    role         text NOT NULL CHECK (role IN ('pr_comms', 'product_cx', 'executive', 'admin')),
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
  )
`);

await sql.query(`
  CREATE TABLE IF NOT EXISTS public.signals (
    id              text PRIMARY KEY,
    workspace_id    text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    source_type     text NOT NULL CHECK (source_type IN ('news_rss', 'reddit', 'youtube', 'gdelt')),
    external_id     text NOT NULL,
    title           text NOT NULL,
    content         text NOT NULL DEFAULT '',
    url             text NOT NULL,
    author          text NOT NULL DEFAULT '',
    estimated_reach integer NOT NULL DEFAULT 0 CHECK (estimated_reach >= 0),
    sentiment       text NOT NULL DEFAULT 'neutral' CHECK (sentiment IN ('positive', 'neutral', 'negative', 'mixed')),
    sentiment_score double precision NOT NULL DEFAULT 0.0 CHECK (sentiment_score >= -1.0 AND sentiment_score <= 1.0),
    intent          text NOT NULL DEFAULT 'general_mention',
    entities        text[] NOT NULL DEFAULT '{}',
    ai_summary      text NOT NULL DEFAULT '',
    routed_to       text[] NOT NULL DEFAULT '{}',
    embedding       vector(768),
    published_at    timestamptz NOT NULL DEFAULT now(),
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT signals_workspace_external_id_unique UNIQUE (workspace_id, external_id)
  )
`);

await sql.query(`
  CREATE INDEX IF NOT EXISTS idx_signals_workspace_published
  ON public.signals (workspace_id, published_at DESC)
`);

await sql.query(`
  CREATE INDEX IF NOT EXISTS idx_signals_embedding_hnsw
  ON public.signals
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64)
`);

await sql.query(`
  CREATE TABLE IF NOT EXISTS public.workflow_rules (
    id                  text PRIMARY KEY,
    workspace_id        text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    name                text NOT NULL,
    target_team         text NOT NULL CHECK (target_team IN ('pr_comms', 'product_cx', 'executive', 'all')),
    condition_intent    text NOT NULL,
    condition_sentiment text NOT NULL CHECK (condition_sentiment IN ('any', 'positive', 'neutral', 'negative', 'mixed')),
    min_reach           integer NOT NULL DEFAULT 0 CHECK (min_reach >= 0),
    action_type         text NOT NULL CHECK (action_type IN ('slack_alert', 'flag_crisis', 'daily_digest', 'route_product')),
    is_active           boolean NOT NULL DEFAULT true,
    created_at          timestamptz NOT NULL DEFAULT now()
  )
`);

await sql.query(`
  CREATE TABLE IF NOT EXISTS public.ai_briefings (
    id               text PRIMARY KEY,
    workspace_id     text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    role_focus       text NOT NULL CHECK (role_focus IN ('all', 'pr_comms', 'product_cx', 'executive')),
    summary_markdown text NOT NULL,
    top_narratives   jsonb NOT NULL DEFAULT '[]'::jsonb,
    generated_at     timestamptz NOT NULL DEFAULT now()
  )
`);

await sql.query(`
  CREATE OR REPLACE FUNCTION public.match_signals(
    query_embedding vector(768),
    match_threshold float,
    match_count int,
    p_workspace_id text
  )
  RETURNS TABLE (
    id text,
    workspace_id text,
    source_type text,
    external_id text,
    title text,
    content text,
    url text,
    author text,
    estimated_reach integer,
    sentiment text,
    sentiment_score double precision,
    intent text,
    entities text[],
    ai_summary text,
    routed_to text[],
    published_at timestamptz,
    created_at timestamptz,
    similarity float
  )
  LANGUAGE sql
  STABLE
  AS $$
    SELECT
      s.id,
      s.workspace_id,
      s.source_type,
      s.external_id,
      s.title,
      s.content,
      s.url,
      s.author,
      s.estimated_reach,
      s.sentiment,
      s.sentiment_score,
      s.intent,
      s.entities,
      s.ai_summary,
      s.routed_to,
      s.published_at,
      s.created_at,
      (1 - (s.embedding <=> query_embedding))::float AS similarity
    FROM public.signals s
    WHERE s.workspace_id = p_workspace_id
      AND s.embedding IS NOT NULL
      AND (1 - (s.embedding <=> query_embedding)) >= match_threshold
    ORDER BY s.embedding <=> query_embedding ASC
    LIMIT match_count;
  $$
`);

console.log("Schema applied. Seeding initial Ananta data...");

const now = Date.now();
const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();
const daysAgo = (d) => new Date(now - d * 24 * 3600 * 1000).toISOString();

await sql`
  INSERT INTO public.workspaces (id, name, tracked_keywords, competitor_keywords, custom_rss_urls, slack_webhook_url)
  VALUES
    (
      'ws-ananta-core',
      'Ananta Cloud (Global)',
      ARRAY['Ananta', 'Ananta AI', 'Ananta Signals', 'Signal Intelligence', 'Ananta API'],
      ARRAY['Brandwatch', 'Meltwater', 'Sprinklr', 'Cision'],
      ARRAY['https://techcrunch.com/feed/', 'https://www.theverge.com/rss/index.xml', 'https://feeds.feedburner.com/venturebeat/SZYF'],
      'https://hooks.slack.com/services/T00000000/B00000000/ananta-demo-hook'
    ),
    (
      'ws-ananta-eu',
      'Ananta EMEA Enterprise',
      ARRAY['Ananta EMEA', 'Ananta GDPR', 'European Media Intelligence'],
      ARRAY['Talkwalker', 'Meltwater EU', 'Onclusive'],
      ARRAY['https://sifted.eu/feed', 'https://tech.eu/feed/'],
      'https://hooks.slack.com/services/T00000000/B11111111/emea-alerts'
    )
  ON CONFLICT (id) DO NOTHING
`;

const seedSignals = [
  [
    "sig-01",
    "ws-ananta-core",
    "news_rss",
    "tc-2026-ananta-series-a",
    "TechCrunch: Ananta Unifies Media Monitoring and Social Listening with Gemini 2.5 Flash",
    "Enterprise PR and Product teams have long struggled with siloed media alerts and social sentiment dashboards. Ananta's new unified signal engine combines RSS, Reddit, YouTube, and GDELT into a single semantic workflow.",
    "https://techcrunch.com/2026/ananta-unified-signal-intelligence",
    "Sarah Perez",
    485000,
    "positive",
    0.86,
    "press_coverage",
    ["Ananta", "Gemini 2.5 Flash", "TechCrunch"],
    "Tier-1 launch feature praising Ananta's cross-team routing between PR, Product, and Executive leadership.",
    ["pr_comms", "executive"],
    hoursAgo(2),
  ],
  [
    "sig-02",
    "ws-ananta-core",
    "reddit",
    "reddit-saas-latency-thread",
    "r/SaaS: Anyone else seeing webhook delivery delays on Ananta Slack alerts during traffic spikes?",
    "We moved from Meltwater to Ananta last month and love the AI summaries, but during yesterday's product launch our Slack crisis channel got alerts ~12 minutes late.",
    "https://reddit.com/r/SaaS/comments/ananta_webhook_latency",
    "u/vp_growth_ops",
    124000,
    "negative",
    -0.68,
    "crisis_risk",
    ["Ananta", "Meltwater", "Slack"],
    "High-visibility Reddit thread reporting 12-minute Slack webhook delays during a customer launch; needs immediate CX & status update.",
    ["product_cx", "pr_comms"],
    hoursAgo(4),
  ],
  [
    "sig-03",
    "ws-ananta-core",
    "youtube",
    "yt-revops-comparison-2026",
    "Ananta vs Brandwatch vs Sprinklr: Honest 2026 Deep Dive for Lean Teams",
    "In this 18-minute teardown we test semantic search accuracy, share of voice tracking, and total cost of ownership across Ananta, Brandwatch, and Sprinklr.",
    "https://youtube.com/watch?v=ananta2026review",
    "SaaS Stack Weekly",
    215000,
    "positive",
    0.72,
    "competitor_comparison",
    ["Ananta", "Brandwatch", "Sprinklr"],
    "Influential YouTube reviewer names Ananta best value for cross-functional teams, noting faster setup than Sprinklr.",
    ["executive", "pr_comms"],
    hoursAgo(7),
  ],
  [
    "sig-04",
    "ws-ananta-core",
    "gdelt",
    "gdelt-global-ai-comms-report",
    "Global Enterprise AI Adoption Index Highlights Real-Time Signal Routing Leaders",
    "Syndicated across 42 financial and trade outlets, the Q4 Enterprise AI report highlights a 3.4x faster crisis containment rate for organizations uniting PR comms and product telemetry.",
    "https://gdeltproject.org/events/ananta-enterprise-ai-index",
    "Reuters / GDELT Wire",
    620000,
    "positive",
    0.64,
    "press_coverage",
    ["Ananta", "GDELT", "Reuters"],
    "Wide international wire syndication citing Ananta's unified media-to-product signal workflow as an emerging category benchmark.",
    ["executive", "pr_comms"],
    hoursAgo(11),
  ],
  [
    "sig-05",
    "ws-ananta-core",
    "reddit",
    "reddit-productmgmt-jira-sync",
    "r/ProductManagement: Feature request — native Linear & Jira ticket creation from Ananta Explore",
    "Our PMs live in Ananta's semantic search to cluster customer complaints. A 1-click 'Route to Linear' button next to Slack would save 3 hours/week.",
    "https://reddit.com/r/ProductManagement/comments/ananta_linear_sync",
    "u/staff_pm_claire",
    68000,
    "mixed",
    0.28,
    "feature_request",
    ["Ananta", "Linear", "Jira"],
    "Product leaders strongly endorse semantic clustering and request 1-click Linear/Jira ticket creation from signal cards.",
    ["product_cx"],
    hoursAgo(16),
  ],
  [
    "sig-06",
    "ws-ananta-core",
    "news_rss",
    "vb-pricing-enterprise-seats",
    "VentureBeat: Why Legacy PR Suites Are Losing Mid-Market Seats to AI-Native Platforms",
    "Analysts note that Cision and Meltwater face renewal pressure as buyers demand transparent pricing and pgvector semantic search without 6-month onboarding contracts.",
    "https://venturebeat.com/ai/legacy-pr-suites-ai-native-platforms",
    "Michael Nuñez",
    310000,
    "positive",
    0.79,
    "competitor_comparison",
    ["Ananta", "Cision", "Meltwater"],
    "Industry analysis positions Ananta favorably against legacy PR suites on onboarding speed and transparent pricing.",
    ["executive", "pr_comms"],
    daysAgo(2),
  ],
  [
    "sig-07",
    "ws-ananta-core",
    "youtube",
    "yt-pricing-tier-critique",
    "Is Ananta's Enterprise Tier Worth $1,200/mo? Breaking Down Seat Limits",
    "While the starter plan is generous, mid-sized agencies managing 10+ client workspaces hit keyword caps quickly unless they upgrade.",
    "https://youtube.com/watch?v=ananta_pricing_breakdown",
    "Agency Growth Lab",
    94000,
    "negative",
    -0.42,
    "pricing_feedback",
    ["Ananta", "Agency Pricing"],
    "Agency creator flags keyword cap friction for multi-client teams between Starter and Enterprise pricing tiers.",
    ["executive", "product_cx"],
    daysAgo(3),
  ],
  [
    "sig-eu-01",
    "ws-ananta-eu",
    "news_rss",
    "sifted-eu-ananta-gdpr",
    "Sifted: Ananta Expands EU Data Residency for Enterprise Media Intelligence",
    "European PR agencies cite strict GDPR compliance as decisive factors in switching to Ananta EMEA.",
    "https://sifted.eu/articles/ananta-eu-data-residency",
    "Amy Lewin",
    195000,
    "positive",
    0.81,
    "press_coverage",
    ["Ananta EMEA", "GDPR", "Sifted"],
    "Positive European tech press highlighting Ananta's EU data residency and GDPR-ready workspace isolation.",
    ["pr_comms", "executive"],
    hoursAgo(5),
  ],
];

for (const s of seedSignals) {
  await sql`
    INSERT INTO public.signals (
      id, workspace_id, source_type, external_id, title, content, url, author,
      estimated_reach, sentiment, sentiment_score, intent, entities, ai_summary,
      routed_to, published_at
    ) VALUES (
      ${s[0]}, ${s[1]}, ${s[2]}, ${s[3]}, ${s[4]}, ${s[5]}, ${s[6]}, ${s[7]},
      ${s[8]}, ${s[9]}, ${s[10]}, ${s[11]}, ${s[12]}, ${s[13]}, ${s[14]}, ${s[15]}
    )
    ON CONFLICT (workspace_id, external_id) DO NOTHING
  `;
}

await sql`
  INSERT INTO public.workflow_rules (id, workspace_id, name, target_team, condition_intent, condition_sentiment, min_reach, action_type, is_active)
  VALUES
    ('rule-01', 'ws-ananta-core', 'High-Reach Crisis Escalation', 'pr_comms', 'crisis_risk', 'negative', 50000, 'flag_crisis', true),
    ('rule-02', 'ws-ananta-core', 'Product Feedback & Bug Triage', 'product_cx', 'feature_request', 'any', 10000, 'route_product', true),
    ('rule-03', 'ws-ananta-core', 'Executive Competitor Watch', 'executive', 'competitor_comparison', 'any', 100000, 'daily_digest', true),
    ('rule-04', 'ws-ananta-core', 'Tier-1 Press Slack Broadcast', 'pr_comms', 'press_coverage', 'positive', 200000, 'slack_alert', true)
  ON CONFLICT (id) DO NOTHING
`;

const topNarratives = JSON.stringify([
  {
    title: "Unified Media + Social AI Positioning",
    sentiment: "positive",
    signal_count: 4,
    recommended_team: "pr_comms",
    summary:
      "Tech press and YouTube reviewers validate Ananta as a faster, AI-native alternative to legacy suites.",
  },
  {
    title: "Webhook Latency During Traffic Spikes",
    sentiment: "negative",
    signal_count: 2,
    recommended_team: "product_cx",
    summary:
      "Launch-day Slack alert delays sparked discussion on r/SaaS; engineering telemetry & proactive comms recommended.",
  },
  {
    title: "Agency Multi-Workspace Pricing & Linear Sync",
    sentiment: "mixed",
    signal_count: 2,
    recommended_team: "executive",
    summary:
      "Strong organic pull from agencies and PMs asking for Linear integration and mid-tier workspace packs.",
  },
]);

await sql`
  INSERT INTO public.ai_briefings (id, workspace_id, role_focus, summary_markdown, top_narratives)
  VALUES (
    'brief-01',
    'ws-ananta-core',
    'executive',
    ${`### Executive Signal Briefing — Ananta Cloud (Global)\n\n- **Share of Voice Surge (+6.4% WoW):** Tier-1 coverage from *TechCrunch*, *The Verge*, and *VentureBeat* pushed Ananta to **38.4% Share of Voice** against Brandwatch, Meltwater, and Sprinklr.\n- **Immediate Risk to Contain:** A high-reach \`r/SaaS\` thread (**124K est. reach**) flagged 12-minute Slack webhook delays during a customer launch.\n- **Product Roadmap Signal:** Multiple mid-market buyers requested 1-click **Linear/Jira routing** and flexible agency workspace tiers.`},
    ${topNarratives}::jsonb
  )
  ON CONFLICT (id) DO NOTHING
`;

const counts = await sql`
  SELECT
    (SELECT count(*)::int FROM public.workspaces) AS workspaces,
    (SELECT count(*)::int FROM public.signals) AS signals,
    (SELECT count(*)::int FROM public.workflow_rules) AS rules,
    (SELECT count(*)::int FROM public.ai_briefings) AS briefings
`;

console.log("Neon DB 'ananta' is ready:", counts[0]);
