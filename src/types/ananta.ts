export type SourceType = "news_rss" | "reddit" | "youtube" | "gdelt";
export type SentimentType = "positive" | "neutral" | "negative" | "mixed";
export type TeamLens = "all" | "pr_comms" | "product_cx" | "executive";
export type DateRange = "24h" | "7d" | "30d";

export type SignalIntent =
  | "crisis_risk"
  | "feature_request"
  | "bug_report"
  | "competitor_comparison"
  | "brand_praise"
  | "press_coverage"
  | "pricing_feedback"
  | "general_mention";

export type WorkflowActionType =
  | "slack_alert"
  | "flag_crisis"
  | "daily_digest"
  | "route_product";

export interface Workspace {
  id: string;
  name: string;
  tracked_keywords: string[];
  competitor_keywords: string[];
  custom_rss_urls: string[];
  slack_webhook_url: string;
  created_at: string;
}

export interface Signal {
  id: string;
  workspace_id: string;
  source_type: SourceType;
  external_id: string;
  title: string;
  content: string;
  url: string;
  author: string;
  estimated_reach: number;
  sentiment: SentimentType;
  sentiment_score: number; // -1.0 to 1.0
  intent: SignalIntent;
  entities: string[];
  ai_summary: string;
  published_at: string;
  created_at: string;
  similarity?: number;
  routed_to?: TeamLens[];
  content_kind?: "post" | "comment";
  parent_signal_id?: string | null;
}

export interface WorkflowRule {
  id: string;
  workspace_id: string;
  name: string;
  target_team: TeamLens;
  condition_intent: SignalIntent | "any";
  condition_sentiment: SentimentType | "any";
  min_reach: number;
  action_type: WorkflowActionType;
  is_active: boolean;
  created_at: string;
}

export interface TopNarrative {
  title: string;
  sentiment: SentimentType;
  signal_count: number;
  recommended_team: TeamLens;
  summary: string;
}

export interface AiBriefing {
  id: string;
  workspace_id: string;
  role_focus: TeamLens;
  summary_markdown: string;
  top_narratives: TopNarrative[];
  generated_at: string;
}

export interface VolumePoint {
  label: string;
  news_rss: number;
  reddit: number;
  youtube: number;
  gdelt: number;
}
