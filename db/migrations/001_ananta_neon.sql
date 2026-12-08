-- =============================================================================
-- Ananta: Unified Media, Social & AI Signal Intelligence Platform
-- Migration: 001_ananta_neon.sql (Neon PostgreSQL + pgvector)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. workspaces
CREATE TABLE IF NOT EXISTS public.workspaces (
  id                  text PRIMARY KEY,
  name                text NOT NULL,
  tracked_keywords    text[] NOT NULL DEFAULT '{}',
  competitor_keywords text[] NOT NULL DEFAULT '{}',
  custom_rss_urls     text[] NOT NULL DEFAULT '{}',
  slack_webhook_url   text NOT NULL DEFAULT '',
  created_at          timestamptz NOT NULL DEFAULT now()
);

-- 2. workspace_members
CREATE TABLE IF NOT EXISTS public.workspace_members (
  workspace_id text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id      text NOT NULL,
  role         text NOT NULL CHECK (role IN ('pr_comms', 'product_cx', 'executive', 'admin')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id
  ON public.workspace_members (user_id);

-- 3. signals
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
);

CREATE INDEX IF NOT EXISTS idx_signals_workspace_published
  ON public.signals (workspace_id, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_signals_workspace_source
  ON public.signals (workspace_id, source_type);

CREATE INDEX IF NOT EXISTS idx_signals_embedding_hnsw
  ON public.signals
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 4. workflow_rules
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
);

CREATE INDEX IF NOT EXISTS idx_workflow_rules_workspace
  ON public.workflow_rules (workspace_id, is_active);

-- 5. ai_briefings
CREATE TABLE IF NOT EXISTS public.ai_briefings (
  id               text PRIMARY KEY,
  workspace_id     text NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  role_focus       text NOT NULL CHECK (role_focus IN ('all', 'pr_comms', 'product_cx', 'executive')),
  summary_markdown text NOT NULL,
  top_narratives   jsonb NOT NULL DEFAULT '[]'::jsonb,
  generated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_briefings_workspace_generated
  ON public.ai_briefings (workspace_id, generated_at DESC);

-- 6. Semantic Search Function: match_signals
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
$$;
