"use client";

import React, { useMemo, useState } from "react";
import {
  GitBranch,
  Plus,
  Trash2,
  Bell,
  ShieldAlert,
  Mail,
  Layers,
  CheckCircle2,
} from "lucide-react";
import { useAnanta } from "@/context/ananta-context";
import {
  IntentBadge,
  SentimentBadge,
  SourceBadge,
  TeamBadge,
  formatReach,
} from "@/components/SignalMeta";
import type {
  SentimentType,
  SignalIntent,
  TeamLens,
  WorkflowActionType,
} from "@/types/ananta";

const INTENT_OPTIONS: { value: SignalIntent | "any"; label: string }[] = [
  { value: "crisis_risk", label: "Crisis Risk" },
  { value: "feature_request", label: "Feature Request" },
  { value: "bug_report", label: "Bug Report" },
  { value: "competitor_comparison", label: "Competitor Comparison" },
  { value: "press_coverage", label: "Press Coverage" },
  { value: "pricing_feedback", label: "Pricing Feedback" },
  { value: "brand_praise", label: "Brand Praise" },
  { value: "any", label: "Any Intent" },
];

const SENTIMENT_OPTIONS: { value: SentimentType | "any"; label: string }[] = [
  { value: "negative", label: "Negative" },
  { value: "positive", label: "Positive" },
  { value: "mixed", label: "Mixed" },
  { value: "neutral", label: "Neutral" },
  { value: "any", label: "Any Sentiment" },
];

const ACTION_OPTIONS: { value: WorkflowActionType; label: string }[] = [
  { value: "slack_alert", label: "Slack Alert" },
  { value: "flag_crisis", label: "Flag Crisis" },
  { value: "daily_digest", label: "Daily Digest" },
  { value: "route_product", label: "Route to Product Queue" },
];

const TEAM_OPTIONS: { value: TeamLens; label: string }[] = [
  { value: "pr_comms", label: "PR & Comms" },
  { value: "product_cx", label: "Product & CX" },
  { value: "executive", label: "Executive" },
  { value: "all", label: "All Teams" },
];

export default function WorkflowsPage() {
  const {
    workflowRules,
    addWorkflowRule,
    toggleWorkflowRule,
    deleteWorkflowRule,
    signals,
    activeWorkspace,
  } = useAnanta();

  const [name, setName] = useState("");
  const [conditionIntent, setConditionIntent] = useState<SignalIntent | "any">(
    "crisis_risk"
  );
  const [conditionSentiment, setConditionSentiment] = useState<
    SentimentType | "any"
  >("negative");
  const [minReach, setMinReach] = useState<number>(50000);
  const [actionType, setActionType] =
    useState<WorkflowActionType>("slack_alert");
  const [targetTeam, setTargetTeam] = useState<TeamLens>("pr_comms");

  const workspaceSignals = useMemo(
    () => signals.filter((s) => s.workspace_id === activeWorkspace.id),
    [signals, activeWorkspace.id]
  );

  const queues = useMemo(() => {
    return {
      pr_comms: workspaceSignals.filter((s) =>
        (s.routed_to ?? []).includes("pr_comms")
      ),
      product_cx: workspaceSignals.filter((s) =>
        (s.routed_to ?? []).includes("product_cx")
      ),
      executive: workspaceSignals.filter((s) =>
        (s.routed_to ?? []).includes("executive")
      ),
    };
  }, [workspaceSignals]);

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const ruleName =
      name.trim() ||
      `Route ${conditionIntent.replace("_", " ")} → ${actionType.replace("_", " ")}`;
    addWorkflowRule({
      name: ruleName,
      target_team: targetTeam,
      condition_intent: conditionIntent,
      condition_sentiment: conditionSentiment,
      min_reach: Number(minReach) || 0,
      action_type: actionType,
      is_active: true,
    });
    setName("");
  };

  const renderActionIcon = (action: WorkflowActionType) => {
    if (action === "flag_crisis")
      return <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />;
    if (action === "daily_digest")
      return <Mail className="w-3.5 h-3.5 text-indigo-600" />;
    if (action === "route_product")
      return <Layers className="w-3.5 h-3.5 text-cyan-600" />;
    return <Bell className="w-3.5 h-3.5 text-amber-600" />;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Cross-Team Signal Routing
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Automatically route enriched signals to PR &amp; Comms, Product &amp;
          CX, or Executive queues based on AI intent, sentiment, and reach.
        </p>
      </div>

      {/* Interactive Rule Builder */}
      <form
        onSubmit={handleCreateRule}
        className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Interactive Rule Builder
              </h2>
              <p className="text-xs text-slate-500">
                Define deterministic triggers executed after every Gemini batch
                enrichment
              </p>
            </div>
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Optional rule name..."
            className="w-60 px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
          <span className="font-bold text-[#4F46E5] uppercase tracking-wider">
            IF
          </span>

          <label className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">intent =</span>
            <select
              value={conditionIntent}
              onChange={(e) =>
                setConditionIntent(e.target.value as SignalIntent | "any")
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            >
              {INTENT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <span className="font-bold text-slate-400">AND</span>

          <label className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">sentiment =</span>
            <select
              value={conditionSentiment}
              onChange={(e) =>
                setConditionSentiment(e.target.value as SentimentType | "any")
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            >
              {SENTIMENT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <span className="font-bold text-slate-400">AND</span>

          <label className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">reach &ge;</span>
            <input
              type="number"
              min={0}
              step={5000}
              value={minReach}
              onChange={(e) => setMinReach(Number(e.target.value))}
              className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
            />
          </label>

          <span className="font-bold text-[#06B6D4] uppercase tracking-wider">
            THEN
          </span>

          <select
            value={actionType}
            onChange={(e) =>
              setActionType(e.target.value as WorkflowActionType)
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
          >
            {ACTION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <span className="text-slate-500 font-medium">for</span>

          <select
            value={targetTeam}
            onChange={(e) => setTargetTeam(e.target.value as TeamLens)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
          >
            {TEAM_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Rule
          </button>
        </div>

        {/* Active Rules Table */}
        <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
          {workflowRules.map((rule) => (
            <div
              key={rule.id}
              className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white hover:bg-slate-50/70"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleWorkflowRule(rule.id)}
                  className={`w-9 h-5 rounded-full transition-colors relative ${
                    rule.is_active ? "bg-[#4F46E5]" : "bg-slate-300"
                  }`}
                  aria-label="Toggle rule"
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      rule.is_active ? "left-4" : "left-0.5"
                    }`}
                  />
                </button>
                <span className="text-sm font-semibold text-slate-900">
                  {rule.name}
                </span>
                <TeamBadge team={rule.target_team} />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                  intent={rule.condition_intent}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                  sentiment={rule.condition_sentiment}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                  reach&ge;{formatReach(rule.min_reach)}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                  {renderActionIcon(rule.action_type)}
                  {rule.action_type.replace("_", " ")}
                </span>
                <button
                  type="button"
                  onClick={() => deleteWorkflowRule(rule.id)}
                  className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                  aria-label="Delete rule"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </form>

      {/* Team-Specific Action Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {(
          [
            {
              key: "pr_comms",
              title: "PR & Comms Queue",
              accent: "border-t-[#4F46E5]",
              items: queues.pr_comms,
            },
            {
              key: "product_cx",
              title: "Product & CX Queue",
              accent: "border-t-[#06B6D4]",
              items: queues.product_cx,
            },
            {
              key: "executive",
              title: "Executive Watchlist",
              accent: "border-t-[#0F172A]",
              items: queues.executive,
            },
          ] as const
        ).map((queue) => (
          <div
            key={queue.key}
            className={`bg-white rounded-xl border border-slate-200/80 border-t-4 ${queue.accent} shadow-sm flex flex-col`}
          >
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {queue.title}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                {queue.items.length} signals
              </span>
            </div>

            <div className="p-3 space-y-2.5 flex-1">
              {queue.items.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  <CheckCircle2 className="w-5 h-5 mx-auto mb-1.5 text-emerald-500" />
                  Queue clear
                </div>
              ) : (
                queue.items.map((sig) => (
                  <div
                    key={sig.id}
                    className="p-3 rounded-lg border border-slate-200/70 bg-slate-50/50 hover:bg-white transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SourceBadge source={sig.source_type} />
                      <span className="text-[11px] font-semibold text-slate-500">
                        {formatReach(sig.estimated_reach)} reach
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 line-clamp-2">
                      {sig.title}
                    </p>
                    <p className="text-[11px] text-slate-600 line-clamp-2">
                      {sig.ai_summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <IntentBadge intent={sig.intent} />
                      <SentimentBadge sentiment={sig.sentiment} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
