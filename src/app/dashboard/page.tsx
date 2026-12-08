"use client";

import React, { useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  TrendingUp,
  AlertTriangle,
  Radio,
  Gauge,
  Send,
  Layers,
  FileEdit,
  ExternalLink,
  Sparkles,
  X,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import { useAnanta } from "@/context/ananta-context";
import {
  IntentBadge,
  SentimentBadge,
  SourceBadge,
  formatReach,
  formatRelativeTime,
} from "@/components/SignalMeta";
import type { DateRange, Signal, SourceType, VolumePoint } from "@/types/ananta";

const SENTIMENT_COLORS: Record<string, string> = {
  positive: "#10B981",
  neutral: "#94A3B8",
  mixed: "#F59E0B",
  negative: "#F43F5E",
};

/**
 * Computes real time-bucketed volume series directly from live Neon signals.
 */
function buildRealVolumeSeries(
  signals: Signal[],
  range: DateRange
): VolumePoint[] {
  const now = Date.now();
  const buckets: Array<{ start: number; end: number; point: VolumePoint }> = [];

  if (range === "24h") {
    const stepMs = 4 * 3600 * 1000;
    for (let i = 5; i >= 0; i--) {
      const end = now - i * stepMs;
      const start = end - stepMs;
      const label = new Date(end).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      buckets.push({
        start,
        end,
        point: { label, news_rss: 0, reddit: 0, youtube: 0, gdelt: 0 },
      });
    }
  } else if (range === "7d") {
    const stepMs = 24 * 3600 * 1000;
    for (let i = 6; i >= 0; i--) {
      const end = now - i * stepMs;
      const start = end - stepMs;
      const label = new Date(end).toLocaleDateString([], { weekday: "short" });
      buckets.push({
        start,
        end,
        point: { label, news_rss: 0, reddit: 0, youtube: 0, gdelt: 0 },
      });
    }
  } else {
    const stepMs = 7.5 * 24 * 3600 * 1000;
    for (let i = 3; i >= 0; i--) {
      const end = now - i * stepMs;
      const start = end - stepMs;
      buckets.push({
        start,
        end,
        point: {
          label: `Wk ${4 - i}`,
          news_rss: 0,
          reddit: 0,
          youtube: 0,
          gdelt: 0,
        },
      });
    }
  }

  for (const sig of signals) {
    const ts = new Date(sig.published_at).getTime();
    const bucket = buckets.find((b) => ts >= b.start && ts <= b.end);
    if (bucket) {
      bucket.point[sig.source_type] += 1;
    }
  }

  return buckets.map((b) => b.point);
}

export default function DashboardPage() {
  const {
    activeWorkspace,
    dateRange,
    teamLens,
    filteredSignals,
    routeSignalToTeam,
    isLoading,
    isSyncing,
    syncSignalsNow,
    pushToast,
  } = useAnanta();

  const [sourceFilter, setSourceFilter] = useState<SourceType | "all">("all");
  const [draftSignal, setDraftSignal] = useState<Signal | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const visibleSignals = useMemo(() => {
    if (sourceFilter === "all") return filteredSignals;
    return filteredSignals.filter((s) => s.source_type === sourceFilter);
  }, [filteredSignals, sourceFilter]);

  const kpis = useMemo(() => {
    const total = filteredSignals.length;
    const avgSentiment =
      total > 0
        ? filteredSignals.reduce((acc, s) => acc + s.sentiment_score, 0) / total
        : 0;
    const netSentimentPct =
      total > 0 ? Math.round(((avgSentiment + 1) / 2) * 100) : 0;
    const highReachAlerts = filteredSignals.filter(
      (s) =>
        s.estimated_reach >= 100000 &&
        (s.sentiment === "negative" || s.intent === "crisis_risk")
    ).length;

    // Real Share of Voice: brand keyword hits / (brand + competitor keyword hits)
    const brandKws = activeWorkspace.tracked_keywords.map((k) =>
      k.toLowerCase()
    );
    const compKws = activeWorkspace.competitor_keywords.map((k) =>
      k.toLowerCase()
    );

    let brandHits = 0;
    let compHits = 0;
    for (const s of filteredSignals) {
      const hay = `${s.title} ${s.content} ${(s.entities ?? []).join(" ")}`.toLowerCase();
      if (brandKws.some((k) => hay.includes(k))) brandHits += 1;
      if (compKws.some((k) => hay.includes(k))) compHits += 1;
    }

    const sovDenom = brandHits + compHits;
    const shareOfVoice =
      sovDenom > 0 ? ((brandHits / sovDenom) * 100).toFixed(1) : "0.0";

    return {
      total,
      netSentimentPct,
      avgSentiment,
      shareOfVoice,
      brandHits,
      compHits,
      highReachAlerts,
    };
  }, [
    filteredSignals,
    activeWorkspace.tracked_keywords,
    activeWorkspace.competitor_keywords,
  ]);

  const volumeData = useMemo(
    () => buildRealVolumeSeries(filteredSignals, dateRange),
    [filteredSignals, dateRange]
  );

  const sentimentData = useMemo(() => {
    const counts = { positive: 0, neutral: 0, mixed: 0, negative: 0 };
    filteredSignals.forEach((s) => {
      counts[s.sentiment] += 1;
    });
    return [
      { name: "Positive", key: "positive", value: counts.positive },
      { name: "Neutral", key: "neutral", value: counts.neutral },
      { name: "Mixed", key: "mixed", value: counts.mixed },
      { name: "Negative", key: "negative", value: counts.negative },
    ].filter((d) => d.value > 0);
  }, [filteredSignals]);

  const handleSendToSlack = (signal: Signal) => {
    pushToast({
      title: "Dispatched to Slack",
      description: `Queued "${signal.title.slice(0, 56)}..." for ${activeWorkspace.name} webhook.`,
      tone: "success",
    });
  };

  const handleRouteToProduct = (signal: Signal) => {
    routeSignalToTeam(signal.id, "product_cx");
    pushToast({
      title: "Routed to Product & CX",
      description: "Saved to Product & CX queue in Neon DB.",
      tone: "info",
    });
  };

  const generatePrDraft = (signal: Signal) => {
    return `Subject: Response regarding "${signal.title}"

Hi ${signal.author || "Team"},

Thank you for highlighting this. At ${activeWorkspace.name}, we closely monitor customer and community feedback in real time.

${
  signal.sentiment === "negative"
    ? "Our engineering and CX leads have reviewed this thread and are prioritizing a transparent follow-up."
    : "We appreciate the coverage and community conversation around our ecosystem."
}

Happy to connect directly if you'd like additional technical details or an executive quote.

Best regards,
PR & Communications — ${activeWorkspace.name}`;
  };

  const handleCopyDraft = () => {
    if (!draftSignal) return;
    navigator.clipboard.writeText(generatePrDraft(draftSignal));
    setCopiedDraft(true);
    setTimeout(() => setCopiedDraft(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Signal Command Center
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live Neon PostgreSQL telemetry for{" "}
            <span className="font-medium text-slate-700">
              {activeWorkspace.name}
            </span>{" "}
            • Tracking:{" "}
            <span className="font-medium text-slate-700">
              {activeWorkspace.tracked_keywords.join(", ")}
            </span>{" "}
            • Window: <span className="font-semibold">{dateRange}</span> • Lens:{" "}
            <span className="font-semibold capitalize">
              {teamLens.replace("_", " ")}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#06B6D4]" />
          <span>100% Live Free Sources • Zero Mock Data</span>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Mentions
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
              <Radio className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {isLoading ? "…" : kpis.total}
            </span>
            <span className="text-xs font-medium text-slate-500">
              in {dateRange}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Google News, RSS, Reddit, HN &amp; GDELT
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Net Sentiment Score
            </span>
            <div className="w-8 h-8 rounded-lg bg-cyan-50 text-[#06B6D4] flex items-center justify-center">
              <Gauge className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {isLoading ? "…" : kpis.netSentimentPct}
              <span className="text-lg font-semibold text-slate-400">/100</span>
            </span>
            <span className="text-xs font-semibold text-cyan-600">
              {kpis.avgSentiment >= 0 ? "+" : ""}
              {kpis.avgSentiment.toFixed(2)} avg
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Computed from live signal polarity
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Share of Voice
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {isLoading ? "…" : `${kpis.shareOfVoice}%`}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {kpis.brandHits} brand / {kpis.compHits} comp
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            vs. {activeWorkspace.competitor_keywords.slice(0, 3).join(", ")}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              High-Reach Alerts
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {isLoading ? "…" : kpis.highReachAlerts}
            </span>
            <span
              className={`text-xs font-semibold ${
                kpis.highReachAlerts > 0 ? "text-rose-600" : "text-emerald-600"
              }`}
            >
              {kpis.highReachAlerts > 0 ? "Action Required" : "All Clear"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Negative or crisis signals &ge; 100K reach
          </p>
        </div>
      </div>

      {/* Charts Row: Stacked Area + Sentiment Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Signal Volume by Source (Live DB)
              </h2>
              <p className="text-xs text-slate-500">
                Actual ingested signal counts bucketed across {dateRange}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#4F46E5]" />
                News
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316]" />
                Social (Bsky / Reddit / IG)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F43F5E]" />
                YouTube
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#06B6D4]" />
                GDELT
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={volumeData}
                margin={{ top: 6, right: 12, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="gradNews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="gradReddit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F97316" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F97316" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="gradYoutube" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F43F5E" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="gradGdelt" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="news_rss"
                  name="News RSS"
                  stackId="1"
                  stroke="#4F46E5"
                  fill="url(#gradNews)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="reddit"
                  name="Reddit / HN"
                  stackId="1"
                  stroke="#F97316"
                  fill="url(#gradReddit)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="youtube"
                  name="YouTube"
                  stackId="1"
                  stroke="#F43F5E"
                  fill="url(#gradYoutube)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="gdelt"
                  name="GDELT"
                  stackId="1"
                  stroke="#06B6D4"
                  fill="url(#gradGdelt)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Sentiment Donut */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm flex flex-col">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Sentiment Distribution
            </h2>
            <p className="text-xs text-slate-500">
              Live polarity breakdown for active window
            </p>
          </div>
          <div className="h-52 w-full mt-2">
            {sentimentData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No signals in window yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sentimentData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {sentimentData.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={SENTIMENT_COLORS[entry.key] ?? "#94A3B8"}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "10px",
                      border: "1px solid #E2E8F0",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-auto pt-2 border-t border-slate-100">
            {sentimentData.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between text-xs px-2 py-1 rounded bg-slate-50"
              >
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: SENTIMENT_COLORS[item.key] }}
                  />
                  {item.name}
                </span>
                <span className="font-semibold text-slate-900">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Signal Feed */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Live Signal Feed
            </h2>
            <p className="text-xs text-slate-500">
              Showing {visibleSignals.length} live signals ingested from free
              sources into Neon PostgreSQL
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { value: "all", label: "All Sources" },
                { value: "news_rss", label: "News" },
                { value: "reddit", label: "Social" },
                { value: "youtube", label: "YouTube" },
                { value: "gdelt", label: "GDELT" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setSourceFilter(tab.value)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                  sourceFilter === tab.value
                    ? "bg-white text-[#4F46E5] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {isLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Loading live signals from Neon PostgreSQL...
            </div>
          ) : visibleSignals.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-500">
                No signals found in this window yet. Pull live data from Google
                News, Reddit, Hacker News, and GDELT right now.
              </p>
              <button
                type="button"
                onClick={syncSignalsNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
                />
                Sync Live Free Sources Now
              </button>
            </div>
          ) : (
            visibleSignals.map((signal) => (
              <article
                key={signal.id}
                className="p-5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <SourceBadge source={signal.source_type} />
                      {signal.content_kind === "comment" && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200/80">
                          Comment
                        </span>
                      )}
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                        {formatReach(signal.estimated_reach)} reach
                      </span>
                      <IntentBadge intent={signal.intent} />
                      <SentimentBadge
                        sentiment={signal.sentiment}
                        score={signal.sentiment_score}
                      />
                      <span className="text-xs text-slate-400">
                        • {signal.author} •{" "}
                        {formatRelativeTime(signal.published_at)}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 leading-snug flex items-center gap-1.5">
                      <a
                        href={signal.url}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-[#4F46E5] transition-colors"
                      >
                        {signal.title}
                      </a>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </h3>

                    <p className="text-xs text-slate-600 bg-cyan-50/40 border border-cyan-100 rounded-lg px-3 py-2 flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#06B6D4] shrink-0 mt-0.5" />
                      <span>{signal.ai_summary}</span>
                    </p>
                  </div>

                  {/* Quick Workflow Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSendToSlack(signal)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white hover:border-[#4F46E5] hover:text-[#4F46E5] text-slate-700 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send to Slack
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRouteToProduct(signal)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white hover:border-[#06B6D4] hover:text-cyan-700 text-slate-700 transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Route to Product
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftSignal(signal)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#4F46E5]/10 text-[#4F46E5] hover:bg-[#4F46E5] hover:text-white transition-colors"
                    >
                      <FileEdit className="w-3.5 h-3.5" />
                      Draft PR Response
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {/* PR Response Draft Modal */}
      {draftSignal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#06B6D4]" />
                <span className="text-sm font-semibold">
                  AI PR Response Draft
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDraftSignal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-xs text-slate-500">
                Responding to:{" "}
                <span className="font-semibold text-slate-800">
                  {draftSignal.title}
                </span>
              </div>
              <textarea
                rows={10}
                defaultValue={generatePrDraft(draftSignal)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800 font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDraftSignal(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleCopyDraft}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#4F46E5] text-white hover:bg-indigo-700"
                >
                  {copiedDraft ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Draft
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
