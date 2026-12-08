-- =============================================================================
-- Ananta Migration 002: Comment & Multi-Platform Social Support
-- Adds content_kind ('post' | 'comment') and parent_signal_id for YouTube,
-- Instagram, Facebook, and X comment/reply analysis.
-- =============================================================================

ALTER TABLE public.signals
  ADD COLUMN IF NOT EXISTS content_kind text NOT NULL DEFAULT 'post'
    CHECK (content_kind IN ('post', 'comment'));

ALTER TABLE public.signals
  ADD COLUMN IF NOT EXISTS parent_signal_id text;

CREATE INDEX IF NOT EXISTS idx_signals_parent_id
  ON public.signals (parent_signal_id)
  WHERE parent_signal_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_signals_content_kind
  ON public.signals (workspace_id, content_kind);
