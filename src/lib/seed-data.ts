import type {
  AiBriefing,
  DateRange,
  Signal,
  VolumePoint,
  WorkflowRule,
  Workspace,
} from "@/types/ananta";

const now = Date.now();
const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
const daysAgo = (d: number) => new Date(now - d * 24 * 3600 * 1000).toISOString();

export const SEED_WORKSPACES: Workspace[] = [
  {
    id: "ws-ananta-core",
    name: "Ananta Cloud (Global)",
    tracked_keywords: [
      "Ananta",
      "Ananta AI",
      "Ananta Signals",
      "Signal Intelligence",
      "Ananta API",
    ],
    competitor_keywords: ["Brandwatch", "Meltwater", "Sprinklr", "Cision"],
    custom_rss_urls: [
      "https://techcrunch.com/feed/",
      "https://www.theverge.com/rss/index.xml",
      "https://feeds.feedburner.com/venturebeat/SZYF",
    ],
    slack_webhook_url: "https://hooks.slack.com/services/T00000000/B00000000/ananta-demo-hook",
    created_at: daysAgo(45),
  },
  {
    id: "ws-ananta-eu",
    name: "Ananta EMEA Enterprise",
    tracked_keywords: [
      "Ananta EMEA",
      "Ananta GDPR",
      "European Media Intelligence",
    ],
    competitor_keywords: ["Talkwalker", "Meltwater EU", "Onclusive"],
    custom_rss_urls: [
      "https://sifted.eu/feed",
      "https://tech.eu/feed/",
    ],
    slack_webhook_url: "https://hooks.slack.com/services/T00000000/B11111111/emea-alerts",
    created_at: daysAgo(21),
  },
];

export const SEED_SIGNALS: Signal[] = [
  {
    id: "sig-01",
    workspace_id: "ws-ananta-core",
    source_type: "news_rss",
    external_id: "tc-2026-ananta-series-a",
    title: "TechCrunch: Ananta Unifies Media Monitoring and Social Listening with Gemini 2.5 Flash",
    content:
      "Enterprise PR and Product teams have long struggled with siloed media alerts and social sentiment dashboards. Ananta's new unified signal engine combines RSS, Reddit, YouTube, and GDELT into a single semantic workflow.",
    url: "https://techcrunch.com/2026/ananta-unified-signal-intelligence",
    author: "Sarah Perez",
    estimated_reach: 485000,
    sentiment: "positive",
    sentiment_score: 0.86,
    intent: "press_coverage",
    entities: ["Ananta", "Gemini 2.5 Flash", "TechCrunch"],
    ai_summary:
      "Tier-1 launch feature praising Ananta's cross-team routing between PR, Product, and Executive leadership.",
    published_at: hoursAgo(2),
    created_at: hoursAgo(2),
    routed_to: ["pr_comms", "executive"],
  },
  {
    id: "sig-02",
    workspace_id: "ws-ananta-core",
    source_type: "reddit",
    external_id: "reddit-saas-latency-thread",
    title: "r/SaaS: Anyone else seeing webhook delivery delays on Ananta Slack alerts during traffic spikes?",
    content:
      "We moved from Meltwater to Ananta last month and love the AI summaries, but during yesterday's product launch our Slack crisis channel got alerts ~12 minutes late. Support team hasn't posted a status page update yet.",
    url: "https://reddit.com/r/SaaS/comments/ananta_webhook_latency",
    author: "u/vp_growth_ops",
    estimated_reach: 124000,
    sentiment: "negative",
    sentiment_score: -0.68,
    intent: "crisis_risk",
    entities: ["Ananta", "Meltwater", "Slack"],
    ai_summary:
      "High-visibility Reddit thread reporting 12-minute Slack webhook delays during a customer launch; needs immediate CX & status update.",
    published_at: hoursAgo(4),
    created_at: hoursAgo(4),
    routed_to: ["product_cx", "pr_comms"],
  },
  {
    id: "sig-03",
    workspace_id: "ws-ananta-core",
    source_type: "youtube",
    external_id: "yt-revops-comparison-2026",
    title: "Ananta vs Brandwatch vs Sprinklr: Honest 2026 Deep Dive for Lean Teams",
    content:
      "In this 18-minute teardown we test semantic search accuracy, share of voice tracking, and total cost of ownership across Ananta, Brandwatch, and Sprinklr.",
    url: "https://youtube.com/watch?v=ananta2026review",
    author: "SaaS Stack Weekly",
    estimated_reach: 215000,
    sentiment: "positive",
    sentiment_score: 0.72,
    intent: "competitor_comparison",
    entities: ["Ananta", "Brandwatch", "Sprinklr"],
    ai_summary:
      "Influential YouTube reviewer names Ananta best value for cross-functional teams, noting faster setup than Sprinklr.",
    published_at: hoursAgo(7),
    created_at: hoursAgo(7),
    routed_to: ["executive", "pr_comms"],
  },
  {
    id: "sig-04",
    workspace_id: "ws-ananta-core",
    source_type: "gdelt",
    external_id: "gdelt-global-ai-comms-report",
    title: "Global Enterprise AI Adoption Index Highlights Real-Time Signal Routing Leaders",
    content:
      "Syndicated across 42 financial and trade outlets, the Q4 Enterprise AI report highlights a 3.4x faster crisis containment rate for organizations uniting PR comms and product telemetry.",
    url: "https://gdeltproject.org/events/ananta-enterprise-ai-index",
    author: "Reuters / GDELT Wire",
    estimated_reach: 620000,
    sentiment: "positive",
    sentiment_score: 0.64,
    intent: "press_coverage",
    entities: ["Ananta", "GDELT", "Reuters"],
    ai_summary:
      "Wide international wire syndication citing Ananta's unified media-to-product signal workflow as an emerging category benchmark.",
    published_at: hoursAgo(11),
    created_at: hoursAgo(11),
    routed_to: ["executive", "pr_comms"],
  },
  {
    id: "sig-05",
    workspace_id: "ws-ananta-core",
    source_type: "reddit",
    external_id: "reddit-productmgmt-jira-sync",
    title: "r/ProductManagement: Feature request — native Linear & Jira ticket creation from Ananta Explore",
    content:
      "Our PMs live in Ananta's semantic search to cluster customer complaints. Right now we copy-paste links into Linear. A 1-click 'Route to Linear' button next to Slack would save 3 hours/week.",
    url: "https://reddit.com/r/ProductManagement/comments/ananta_linear_sync",
    author: "u/staff_pm_claire",
    estimated_reach: 68000,
    sentiment: "mixed",
    sentiment_score: 0.28,
    intent: "feature_request",
    entities: ["Ananta", "Linear", "Jira"],
    ai_summary:
      "Product leaders strongly endorse semantic clustering and request 1-click Linear/Jira ticket creation from signal cards.",
    published_at: hoursAgo(16),
    created_at: hoursAgo(16),
    routed_to: ["product_cx"],
  },
  {
    id: "sig-06",
    workspace_id: "ws-ananta-core",
    source_type: "news_rss",
    external_id: "vb-pricing-enterprise-seats",
    title: "VentureBeat: Why Legacy PR Suites Are Losing Mid-Market Seats to AI-Native Platforms",
    content:
      "Analysts note that Cision and Meltwater face renewal pressure as buyers demand transparent pricing and pgvector semantic search without 6-month onboarding contracts.",
    url: "https://venturebeat.com/ai/legacy-pr-suites-ai-native-platforms",
    author: "Michael Nuñez",
    estimated_reach: 310000,
    sentiment: "positive",
    sentiment_score: 0.79,
    intent: "competitor_comparison",
    entities: ["Ananta", "Cision", "Meltwater"],
    ai_summary:
      "Industry analysis positions Ananta favorably against legacy PR suites on onboarding speed and transparent pricing.",
    published_at: daysAgo(2),
    created_at: daysAgo(2),
    routed_to: ["executive", "pr_comms"],
  },
  {
    id: "sig-07",
    workspace_id: "ws-ananta-core",
    source_type: "youtube",
    external_id: "yt-pricing-tier-critique",
    title: "Is Ananta's Enterprise Tier Worth $1,200/mo? Breaking Down Seat Limits",
    content:
      "While the starter plan is generous, mid-sized agencies managing 10+ client workspaces hit keyword caps quickly unless they upgrade to custom enterprise contracts.",
    url: "https://youtube.com/watch?v=ananta_pricing_breakdown",
    author: "Agency Growth Lab",
    estimated_reach: 94000,
    sentiment: "negative",
    sentiment_score: -0.42,
    intent: "pricing_feedback",
    entities: ["Ananta", "Agency Pricing"],
    ai_summary:
      "Agency creator flags keyword cap friction for multi-client teams between Starter and Enterprise pricing tiers.",
    published_at: daysAgo(3),
    created_at: daysAgo(3),
    routed_to: ["executive", "product_cx"],
  },
  {
    id: "sig-08",
    workspace_id: "ws-ananta-core",
    source_type: "gdelt",
    external_id: "gdelt-apac-compliance-note",
    title: "APAC FinTech Comms Summit Discusses Automated Misinformation Detection",
    content:
      "Panelists emphasized combining GDELT global news feeds with real-time Reddit monitoring to detect coordinated brand narratives before markets open.",
    url: "https://gdeltproject.org/events/apac-fintech-comms-summit",
    author: "Nikkei / GDELT Wire",
    estimated_reach: 178000,
    sentiment: "neutral",
    sentiment_score: 0.12,
    intent: "general_mention",
    entities: ["Ananta", "GDELT", "APAC FinTech"],
    ai_summary:
      "APAC communications leaders cite multi-source GDELT + Reddit monitoring as essential for pre-market risk detection.",
    published_at: daysAgo(5),
    created_at: daysAgo(5),
    routed_to: ["pr_comms"],
  },
  {
    id: "sig-09",
    workspace_id: "ws-ananta-core",
    source_type: "reddit",
    external_id: "reddit-devops-csv-export",
    title: "r/analytics: Export bug when filtering 30-day GDELT sentiment scores in Ananta",
    content:
      "Small bug report: when exporting filtered GDELT rows to CSV, negative sentiment scores sometimes render without the minus sign in Excel locales using semicolons.",
    url: "https://reddit.com/r/analytics/comments/ananta_csv_bug",
    author: "u/data_eng_marcus",
    estimated_reach: 41000,
    sentiment: "negative",
    sentiment_score: -0.35,
    intent: "bug_report",
    entities: ["Ananta", "GDELT", "Excel"],
    ai_summary:
      "Data engineer reports CSV locale formatting bug on negative GDELT sentiment scores; easy quick win for Product & CX.",
    published_at: daysAgo(9),
    created_at: daysAgo(9),
    routed_to: ["product_cx"],
  },
  {
    id: "sig-10",
    workspace_id: "ws-ananta-core",
    source_type: "news_rss",
    external_id: "verge-ai-briefings-exec",
    title: "The Verge: How Executive Teams Are Replacing 40-Page Weekly PR Decks with AI Briefings",
    content:
      "C-suite leaders increasingly prefer a 60-second role-filtered narrative digest over static clip books, with platforms like Ananta leading the shift.",
    url: "https://www.theverge.com/2026/ai-executive-pr-briefings",
    author: "Nilay Patel",
    estimated_reach: 540000,
    sentiment: "positive",
    sentiment_score: 0.84,
    intent: "brand_praise",
    entities: ["Ananta", "The Verge", "Executive Briefings"],
    ai_summary:
      "Major mainstream tech coverage spotlighting Ananta's role-focused Executive AI Briefings as a clip-book replacement.",
    published_at: daysAgo(14),
    created_at: daysAgo(14),
    routed_to: ["executive", "pr_comms"],
  },
  // EMEA workspace seed signals
  {
    id: "sig-eu-01",
    workspace_id: "ws-ananta-eu",
    source_type: "news_rss",
    external_id: "sifted-eu-ananta-gdpr",
    title: "Sifted: Ananta Expands EU Data Residency for Enterprise Media Intelligence",
    content:
      "European PR agencies cite strict GDPR compliance and Frankfurt Supabase hosting as decisive factors in switching to Ananta EMEA.",
    url: "https://sifted.eu/articles/ananta-eu-data-residency",
    author: "Amy Lewin",
    estimated_reach: 195000,
    sentiment: "positive",
    sentiment_score: 0.81,
    intent: "press_coverage",
    entities: ["Ananta EMEA", "GDPR", "Sifted"],
    ai_summary:
      "Positive European tech press highlighting Ananta's EU data residency and GDPR-ready workspace isolation.",
    published_at: hoursAgo(5),
    created_at: hoursAgo(5),
    routed_to: ["pr_comms", "executive"],
  },
  {
    id: "sig-eu-02",
    workspace_id: "ws-ananta-eu",
    source_type: "gdelt",
    external_id: "gdelt-eu-talkwalker-switch",
    title: "European Comms Directors Compare AI Signal Routing Across Talkwalker and Ananta",
    content:
      "Benchmark across 18 DACH and UK enterprises highlights faster multilingual entity extraction with Gemini 2.5 Flash.",
    url: "https://gdeltproject.org/events/eu-comms-benchmark",
    author: "Handelsblatt / GDELT",
    estimated_reach: 260000,
    sentiment: "positive",
    sentiment_score: 0.67,
    intent: "competitor_comparison",
    entities: ["Ananta EMEA", "Talkwalker", "Gemini 2.5 Flash"],
    ai_summary:
      "DACH/UK enterprise benchmark shows Ananta outperforming legacy suites on multilingual narrative extraction.",
    published_at: daysAgo(2),
    created_at: daysAgo(2),
    routed_to: ["executive"],
  },
];

export const SEED_WORKFLOW_RULES: WorkflowRule[] = [
  {
    id: "rule-01",
    workspace_id: "ws-ananta-core",
    name: "High-Reach Crisis Escalation",
    target_team: "pr_comms",
    condition_intent: "crisis_risk",
    condition_sentiment: "negative",
    min_reach: 50000,
    action_type: "flag_crisis",
    is_active: true,
    created_at: daysAgo(20),
  },
  {
    id: "rule-02",
    workspace_id: "ws-ananta-core",
    name: "Product Feedback & Bug Triage",
    target_team: "product_cx",
    condition_intent: "feature_request",
    condition_sentiment: "any",
    min_reach: 10000,
    action_type: "route_product",
    is_active: true,
    created_at: daysAgo(15),
  },
  {
    id: "rule-03",
    workspace_id: "ws-ananta-core",
    name: "Executive Competitor Watch",
    target_team: "executive",
    condition_intent: "competitor_comparison",
    condition_sentiment: "any",
    min_reach: 100000,
    action_type: "daily_digest",
    is_active: true,
    created_at: daysAgo(10),
  },
  {
    id: "rule-04",
    workspace_id: "ws-ananta-core",
    name: "Tier-1 Press Slack Broadcast",
    target_team: "pr_comms",
    condition_intent: "press_coverage",
    condition_sentiment: "positive",
    min_reach: 200000,
    action_type: "slack_alert",
    is_active: true,
    created_at: daysAgo(8),
  },
];

export const SEED_BRIEFING: AiBriefing = {
  id: "brief-01",
  workspace_id: "ws-ananta-core",
  role_focus: "executive",
  summary_markdown: `### Executive Signal Briefing — Ananta Cloud (Global)

- **Share of Voice Surge (+6.4% WoW):** Tier-1 coverage from *TechCrunch*, *The Verge*, and *VentureBeat* pushed Ananta to **38.4% Share of Voice** against Brandwatch, Meltwater, and Sprinklr.
- **Immediate Risk to Contain:** A high-reach \`r/SaaS\` thread (**124K est. reach**) flagged 12-minute Slack webhook delays during a customer launch. **PR & Comms** should publish a status reassurance while **Product & CX** audits queue concurrency.
- **Product Roadmap Signal:** Multiple mid-market buyers requested 1-click **Linear/Jira routing** and flexible agency workspace tiers—addressing both could unlock Q1 expansion.`,
  top_narratives: [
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
  ],
  generated_at: hoursAgo(1),
};

export function getVolumeSeries(range: DateRange): VolumePoint[] {
  if (range === "24h") {
    return [
      { label: "00:00", news_rss: 8, reddit: 14, youtube: 5, gdelt: 11 },
      { label: "04:00", news_rss: 10, reddit: 19, youtube: 6, gdelt: 14 },
      { label: "08:00", news_rss: 22, reddit: 28, youtube: 12, gdelt: 19 },
      { label: "12:00", news_rss: 31, reddit: 42, youtube: 18, gdelt: 26 },
      { label: "16:00", news_rss: 27, reddit: 36, youtube: 21, gdelt: 23 },
      { label: "20:00", news_rss: 19, reddit: 31, youtube: 16, gdelt: 18 },
    ];
  }
  if (range === "7d") {
    return [
      { label: "Mon", news_rss: 42, reddit: 64, youtube: 24, gdelt: 38 },
      { label: "Tue", news_rss: 48, reddit: 71, youtube: 29, gdelt: 44 },
      { label: "Wed", news_rss: 65, reddit: 92, youtube: 35, gdelt: 51 },
      { label: "Thu", news_rss: 58, reddit: 85, youtube: 41, gdelt: 49 },
      { label: "Fri", news_rss: 74, reddit: 112, youtube: 46, gdelt: 62 },
      { label: "Sat", news_rss: 51, reddit: 88, youtube: 39, gdelt: 45 },
      { label: "Sun", news_rss: 69, reddit: 97, youtube: 43, gdelt: 57 },
    ];
  }
  return [
    { label: "Wk 1", news_rss: 210, reddit: 340, youtube: 130, gdelt: 190 },
    { label: "Wk 2", news_rss: 265, reddit: 410, youtube: 162, gdelt: 225 },
    { label: "Wk 3", news_rss: 318, reddit: 495, youtube: 198, gdelt: 274 },
    { label: "Wk 4", news_rss: 382, reddit: 560, youtube: 235, gdelt: 312 },
  ];
}
