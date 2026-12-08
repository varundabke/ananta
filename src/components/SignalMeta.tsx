"use client";

import React from "react";
import {
  Newspaper,
  MessageSquare,
  Youtube,
  Globe2,
  Sparkles,
} from "lucide-react";
import type {
  SentimentType,
  SignalIntent,
  SourceType,
  TeamLens,
} from "@/types/ananta";

export function formatReach(reach: number): string {
  if (reach >= 1_000_000) return `${(reach / 1_000_000).toFixed(1)}M`;
  if (reach >= 1_000) return `${(reach / 1_000).toFixed(0)}K`;
  return String(reach);
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function SourceBadge({ source }: { source: SourceType }) {
  const map: Record<
    SourceType,
    { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }
  > = {
    news_rss: {
      label: "News RSS",
      icon: Newspaper,
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    },
    reddit: {
      label: "Reddit",
      icon: MessageSquare,
      cls: "bg-orange-50 text-orange-700 border-orange-200/80",
    },
    youtube: {
      label: "YouTube",
      icon: Youtube,
      cls: "bg-rose-50 text-rose-700 border-rose-200/80",
    },
    gdelt: {
      label: "GDELT Wire",
      icon: Globe2,
      cls: "bg-cyan-50 text-cyan-700 border-cyan-200/80",
    },
  };

  const item = map[source];
  const Icon = item.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${item.cls}`}
    >
      <Icon className="w-3 h-3" />
      {item.label}
    </span>
  );
}

export function SentimentBadge({
  sentiment,
  score,
}: {
  sentiment: SentimentType;
  score?: number;
}) {
  const styles: Record<SentimentType, string> = {
    positive: "bg-emerald-50 text-emerald-700 border-emerald-200",
    neutral: "bg-slate-100 text-slate-700 border-slate-200",
    negative: "bg-rose-50 text-rose-700 border-rose-200",
    mixed: "bg-amber-50 text-amber-700 border-amber-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${styles[sentiment]}`}
    >
      {sentiment}
      {typeof score === "number" && (
        <span className="opacity-75">
          ({score > 0 ? `+${score.toFixed(2)}` : score.toFixed(2)})
        </span>
      )}
    </span>
  );
}

const INTENT_LABELS: Record<SignalIntent, string> = {
  crisis_risk: "Crisis Risk",
  feature_request: "Feature Request",
  bug_report: "Bug Report",
  competitor_comparison: "Competitor Comp",
  brand_praise: "Brand Praise",
  press_coverage: "Press Coverage",
  pricing_feedback: "Pricing Feedback",
  general_mention: "General Mention",
};

export function IntentBadge({ intent }: { intent: SignalIntent }) {
  const isRisk = intent === "crisis_risk" || intent === "bug_report";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
        isRisk
          ? "bg-rose-50 text-rose-700 border-rose-200"
          : "bg-cyan-50/80 text-cyan-800 border-cyan-200/80"
      }`}
    >
      <Sparkles className="w-3 h-3 text-[#06B6D4]" />
      {INTENT_LABELS[intent] ?? intent}
    </span>
  );
}

export function TeamBadge({ team }: { team: TeamLens }) {
  const labels: Record<TeamLens, string> = {
    all: "All Teams",
    pr_comms: "PR & Comms",
    product_cx: "Product & CX",
    executive: "Executive",
  };
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-indigo-50 text-[#4F46E5] border border-indigo-100">
      {labels[team]}
    </span>
  );
}
