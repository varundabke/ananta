-- =============================================================================
-- Ananta: Unified Media, Social & AI Signal Intelligence Platform
-- Migration: 001_ananta_init.sql
-- Description: Core schema, pgvector embeddings, RLS policies, and match_signals
-- =============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Custom Types (Check constraints keep schema migrations lightweight)

-- -----------------------------------------------------------------------------
-- Table: workspaces
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspaces (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                text NOT NULL,
  tracked_keywords    text[] NOT NULL DEFAULT '{}',
  competitor_keywords text[] NOT NULL DEFAULT '{}',
  custom_rss_urls     text[] NOT NULL DEFAULT '{}',
  slack_webhook_url   text,
  created_at          timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Table: workspace_members
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_members (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role         text NOT NULL CHECK (role IN ('pr_comms', 'product_cx', 'executive', 'admin')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id
  ON public.workspace_members (user_id);

-- -----------------------------------------------------------------------------
-- Table: signals
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.signals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  source_type     text NOT NULL CHECK (source_type IN ('news_rss', 'reddit', 'youtube', 'gdelt')),
  external_id     text NOT NULL,
  title           text NOT NULL,
  content         text NOT NULL DEFAULT '',
  url             text NOT NULL,
  author          text,
  estimated_reach integer NOT NULL DEFAULT 0 CHECK (estimated_reach >= 0),
  sentiment       text NOT NULL DEFAULT 'neutral' CHECK (sentiment IN ('positive', 'neutral', 'negative', 'mixed')),
  sentiment_score double precision NOT NULL DEFAULT 0.0 CHECK (sentiment_score >= -1.0 AND sentiment_score <= 1.0),
  intent          text NOT NULL DEFAULT 'general_mention',
  entities        text[] NOT NULL DEFAULT '{}',
  ai_summary      text,
  embedding       vector(768),
  published_at    timestamptz NOT NULL DEFAULT now(),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT signals_workspace_external_id_unique UNIQUE (workspace_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_signals_workspace_published
  ON public.signals (workspace_id, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_signals_workspace_source
  ON public.signals (workspace_id, source_type);

CREATE INDEX IF NOT EXISTS idx_signals_workspace_sentiment
  ON public.signals (workspace_id, sentiment);

CREATE INDEX IF NOT EXISTS idx_signals_workspace_intent
  ON public.signals (workspace_id, intent);

CREATE INDEX IF NOT EXISTS idx_signals_embedding_hnsw
  ON public.signals
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- -----------------------------------------------------------------------------
-- Table: workflow_rules
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_rules (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id        uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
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

-- -----------------------------------------------------------------------------
-- Table: ai_briefings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_briefings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  role_focus       text NOT NULL CHECK (role_focus IN ('all', 'pr_comms', 'product_cx', 'executive')),
  summary_markdown text NOT NULL,
  top_narratives   jsonb NOT NULL DEFAULT '[]'::jsonb,
  generated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_briefings_workspace_generated
  ON public.ai_briefings (workspace_id, generated_at DESC);

-- =============================================================================
-- 3. Row-Level Security (RLS) Helpers & Policies
-- =============================================================================

-- Security definer helper avoids recursive policy lookups on workspace_members.
CREATE OR REPLACE FUNCTION public.is_workspace_member(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_admin(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
      AND wm.role = 'admin'
  );
$$;

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_briefings ENABLE ROW LEVEL SECURITY;

-- workspaces policies
DROP POLICY IF EXISTS "Members can view their workspaces" ON public.workspaces;
CREATE POLICY "Members can view their workspaces"
  ON public.workspaces
  FOR SELECT
  USING (public.is_workspace_member(id));

DROP POLICY IF EXISTS "Authenticated users can create workspaces" ON public.workspaces;
CREATE POLICY "Authenticated users can create workspaces"
  ON public.workspaces
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Members can update their workspaces" ON public.workspaces;
CREATE POLICY "Members can update their workspaces"
  ON public.workspaces
  FOR UPDATE
  USING (public.is_workspace_member(id))
  WITH CHECK (public.is_workspace_member(id));

DROP POLICY IF EXISTS "Admins can delete their workspaces" ON public.workspaces;
CREATE POLICY "Admins can delete their workspaces"
  ON public.workspaces
  FOR DELETE
  USING (public.is_workspace_admin(id));

-- workspace_members policies
DROP POLICY IF EXISTS "Members can view workspace membership" ON public.workspace_members;
CREATE POLICY "Members can view workspace membership"
  ON public.workspace_members
  FOR SELECT
  USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Admins can insert workspace members" ON public.workspace_members;
CREATE POLICY "Admins can insert workspace members"
  ON public.workspace_members
  FOR INSERT
  WITH CHECK (
    public.is_workspace_admin(workspace_id)
    OR auth.uid() = user_id
  );

DROP POLICY IF EXISTS "Admins can update workspace members" ON public.workspace_members;
CREATE POLICY "Admins can update workspace members"
  ON public.workspace_members
  FOR UPDATE
  USING (public.is_workspace_admin(workspace_id))
  WITH CHECK (public.is_workspace_admin(workspace_id));

DROP POLICY IF EXISTS "Admins can remove workspace members" ON public.workspace_members;
CREATE POLICY "Admins can remove workspace members"
  ON public.workspace_members
  FOR DELETE
  USING (public.is_workspace_admin(workspace_id) OR auth.uid() = user_id);

-- signals policies
DROP POLICY IF EXISTS "Members can view workspace signals" ON public.signals;
CREATE POLICY "Members can view workspace signals"
  ON public.signals
  FOR SELECT
  USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can insert workspace signals" ON public.signals;
CREATE POLICY "Members can insert workspace signals"
  ON public.signals
  FOR INSERT
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can update workspace signals" ON public.signals;
CREATE POLICY "Members can update workspace signals"
  ON public.signals
  FOR UPDATE
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can delete workspace signals" ON public.signals;
CREATE POLICY "Members can delete workspace signals"
  ON public.signals
  FOR DELETE
  USING (public.is_workspace_member(workspace_id));

-- workflow_rules policies
DROP POLICY IF EXISTS "Members can view workflow rules" ON public.workflow_rules;
CREATE POLICY "Members can view workflow rules"
  ON public.workflow_rules
  FOR SELECT
  USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can insert workflow rules" ON public.workflow_rules;
CREATE POLICY "Members can insert workflow rules"
  ON public.workflow_rules
  FOR INSERT
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can update workflow rules" ON public.workflow_rules;
CREATE POLICY "Members can update workflow rules"
  ON public.workflow_rules
  FOR UPDATE
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can delete workflow rules" ON public.workflow_rules;
CREATE POLICY "Members can delete workflow rules"
  ON public.workflow_rules
  FOR DELETE
  USING (public.is_workspace_member(workspace_id));

-- ai_briefings policies
DROP POLICY IF EXISTS "Members can view ai briefings" ON public.ai_briefings;
CREATE POLICY "Members can view ai briefings"
  ON public.ai_briefings
  FOR SELECT
  USING (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can insert ai briefings" ON public.ai_briefings;
CREATE POLICY "Members can insert ai briefings"
  ON public.ai_briefings
  FOR INSERT
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can update ai briefings" ON public.ai_briefings;
CREATE POLICY "Members can update ai briefings"
  ON public.ai_briefings
  FOR UPDATE
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "Members can delete ai briefings" ON public.ai_briefings;
CREATE POLICY "Members can delete ai briefings"
  ON public.ai_briefings
  FOR DELETE
  USING (public.is_workspace_member(workspace_id));

-- =============================================================================
-- 4. Semantic Vector Search RPC: match_signals
-- =============================================================================

CREATE OR REPLACE FUNCTION public.match_signals(
  query_embedding vector(768),
  match_threshold float,
  match_count int,
  p_workspace_id uuid
)
RETURNS TABLE (
  id uuid,
  workspace_id uuid,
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
  published_at timestamptz,
  created_at timestamptz,
  similarity float
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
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

GRANT EXECUTE ON FUNCTION public.match_signals(vector(768), float, int, uuid)
  TO authenticated, service_role;
