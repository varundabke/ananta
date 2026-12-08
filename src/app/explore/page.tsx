"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  Sparkles,
  FileText,
  ArrowUpRight,
  Loader2,
  Compass,
} from "lucide-react";
import { useAnanta } from "@/context/ananta-context";
import {
  IntentBadge,
  SentimentBadge,
  SourceBadge,
  TeamBadge,
  formatReach,
} from "@/components/SignalMeta";
import type { Signal, TopNarrative } from "@/types/ananta";

const SAMPLE_QUERIES = [
  "performance and latency issues",
  "pricing and enterprise plans",
  "new product launch or release",
  "competitor comparison and migration",
];

export default function ExplorePage() {
  const {
    activeWorkspace,
    teamLens,
    signals,
    briefing,
    setBriefing,
    pushToast,
  } = useAnanta();

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Signal[]>([]);
  const [searchMode, setSearchMode] = useState<string>("neon postgresql");
  const [generatingBriefing, setGeneratingBriefing] = useState(false);

  // Sync displayed signals when live Neon signals hydrate or workspace changes
  useEffect(() => {
    if (!query.trim()) {
      setResults(
        signals
          .filter((s) => s.workspace_id === activeWorkspace.id)
          .slice(0, 8)
      );
    }
  }, [signals, activeWorkspace.id, query]);

  const runSearch = async (searchQuery: string) => {
    const q = searchQuery.trim();
    if (!q) return;
    setQuery(q);
    setSearching(true);

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          workspaceId: activeWorkspace.id,
          matchThreshold: 0.5,
          matchCount: 10,
        }),
      });
      const data = (await res.json()) as {
        results: Signal[];
        mode: string;
      };
      setResults(data.results ?? []);
      setSearchMode(data.mode ?? "neon postgresql");
    } catch {
      pushToast({
        title: "Search error",
        description: "Unable to query Neon signals.",
        tone: "warning",
      });
    } finally {
      setSearching(false);
    }
  };

  const handleGenerateBriefing = async () => {
    setGeneratingBriefing(true);
    try {
      const res = await fetch("/api/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          workspaceName: activeWorkspace.name,
          roleFocus: teamLens,
          signals: signals.filter((s) => s.workspace_id === activeWorkspace.id),
        }),
      });
      const data = (await res.json()) as {
        id?: string;
        summary_markdown: string;
        top_narratives: TopNarrative[];
        generated_at: string;
      };
      setBriefing({
        id: data.id ?? `brief-${Date.now()}`,
        workspace_id: activeWorkspace.id,
        role_focus: teamLens,
        summary_markdown: data.summary_markdown,
        top_narratives: data.top_narratives ?? [],
        generated_at: data.generated_at ?? new Date().toISOString(),
      });
      pushToast({
        title: "Executive Briefing generated & saved",
        description: `Synthesized from live Neon signals for ${teamLens.replace("_", " ")}.`,
        tone: "success",
      });
    } catch {
      pushToast({
        title: "Could not refresh briefing",
        tone: "warning",
      });
    } finally {
      setGeneratingBriefing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          AI Narrative &amp; Semantic Search
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Query your live Neon signal graph in natural language via{" "}
          <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded text-[#4F46E5]">
            match_signals
          </code>{" "}
          (768d pgvector) and synthesize role-focused executive briefings.
        </p>
      </div>

      {/* Semantic Search Card */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="flex flex-wrap gap-2.5"
        >
          <div className="relative flex-1 min-w-[260px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask Ananta anything about your live ingested signals..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            {searching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Compass className="w-4 h-4" />
            )}
            Semantic Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400 font-medium">Try asking:</span>
          {SAMPLE_QUERIES.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => runSearch(sq)}
              className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-[#4F46E5] text-slate-600 transition-colors"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Semantic Search Results (3 cols) */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Matched Signals ({results.length})
            </h2>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 border border-cyan-200/70">
              {searchMode}
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {results.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No matching signals yet. Click &ldquo;Sync Signals Now&rdquo; in
                the top bar to ingest live sources.
              </div>
            ) : (
              results.map((sig) => (
                <div
                  key={sig.id}
                  className="p-4 hover:bg-slate-50/70 transition-colors space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SourceBadge source={sig.source_type} />
                      <IntentBadge intent={sig.intent} />
                      <SentimentBadge sentiment={sig.sentiment} />
                    </div>
                    {typeof sig.similarity === "number" && (
                      <span className="text-xs font-semibold text-[#4F46E5] bg-indigo-50 px-2 py-0.5 rounded-full">
                        {Math.round(sig.similarity * 100)}% match
                      </span>
                    )}
                  </div>

                  <a
                    href={sig.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold text-slate-900 hover:text-[#4F46E5] flex items-center gap-1"
                  >
                    {sig.title}
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </a>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {sig.ai_summary}
                  </p>

                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span>{sig.author}</span>
                    <span>•</span>
                    <span>{formatReach(sig.estimated_reach)} est. reach</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Generate Executive AI Briefing Card (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-5 bg-gradient-to-br from-[#0F172A] via-slate-900 to-indigo-950 text-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#06B6D4]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Gemini 2.5 Flash Synthesis
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-white/10 text-slate-200 capitalize">
                  Lens: {teamLens.replace("_", " ")}
                </span>
              </div>
              <h2 className="text-base font-semibold">
                Executive AI Briefing
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Condense live cross-channel narratives into board-ready
                highlights and team assignments.
              </p>
              <button
                type="button"
                onClick={handleGenerateBriefing}
                disabled={generatingBriefing}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#06B6D4] hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-colors disabled:opacity-60"
              >
                {generatingBriefing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                {generatingBriefing
                  ? "Synthesizing Briefing..."
                  : "Generate Executive AI Briefing"}
              </button>
            </div>

            <div className="p-5 space-y-4">
              {briefing ? (
                <>
                  <div className="space-y-2 text-xs text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50 border border-slate-200/70 rounded-xl p-4">
                    {briefing.summary_markdown}
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Top Narrative Clusters
                    </h3>
                    {(briefing.top_narratives ?? []).map((nar, idx) => (
                      <div
                        key={`${nar.title}-${idx}`}
                        className="p-3 rounded-lg border border-slate-200/80 bg-white space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {nar.title}
                          </span>
                          <SentimentBadge sentiment={nar.sentiment} />
                        </div>
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {nar.summary}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <TeamBadge team={nar.recommended_team} />
                          <span className="text-[11px] text-slate-400">
                            {nar.signal_count} linked signals
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  Click &ldquo;Generate Executive AI Briefing&rdquo; to
                  synthesize your live Neon signals.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
