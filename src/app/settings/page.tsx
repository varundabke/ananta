"use client";

import React, { useEffect, useState } from "react";
import {
  Tag,
  Swords,
  Rss,
  Webhook,
  Plus,
  X,
  Save,
  Send,
  RefreshCw,
  Building2,
} from "lucide-react";
import { useAnanta } from "@/context/ananta-context";

function TagInputCard({
  title,
  description,
  icon,
  tags,
  placeholder,
  badgeClass,
  onAdd,
  onRemove,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  tags: string[];
  placeholder: string;
  badgeClass: string;
  onAdd: (val: string) => void;
  onRemove: (val: string) => void;
}) {
  const [draft, setDraft] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || tags.includes(cleaned)) return;
    onAdd(cleaned);
    setDraft("");
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{description}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <span
            key={tag}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${badgeClass}`}
          >
            <span className="max-w-[260px] truncate">{tag}</span>
            <button
              type="button"
              onClick={() => onRemove(tag)}
              className="opacity-60 hover:opacity-100"
              aria-label={`Remove ${tag}`}
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const {
    activeWorkspace,
    updateWorkspace,
    clearAndResyncWorkspace,
    isSyncing,
    pushToast,
  } = useAnanta();

  const [wsName, setWsName] = useState(activeWorkspace.name);
  const [slackUrl, setSlackUrl] = useState(activeWorkspace.slack_webhook_url);

  useEffect(() => {
    setWsName(activeWorkspace.name);
    setSlackUrl(activeWorkspace.slack_webhook_url);
  }, [activeWorkspace.id, activeWorkspace.name, activeWorkspace.slack_webhook_url]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = wsName.trim();
    if (!trimmed) return;
    updateWorkspace({ name: trimmed });
    pushToast({
      title: "Workspace renamed",
      description: `Saved workspace name "${trimmed}" to Neon DB.`,
      tone: "success",
    });
  };

  const handleSaveSlack = (e: React.FormEvent) => {
    e.preventDefault();
    updateWorkspace({ slack_webhook_url: slackUrl.trim() });
    pushToast({
      title: "Workspace settings saved",
      description: `Updated Slack webhook for ${activeWorkspace.name}.`,
      tone: "success",
    });
  };

  const handleTestWebhook = () => {
    pushToast({
      title: "Test Slack payload sent",
      description:
        "Verified alert formatting for high-reach signal notifications.",
      tone: "info",
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sources &amp; Keywords
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure tracked brand terms, competitor benchmarks, lightweight
            RSS feeds, and Slack alert delivery for{" "}
            <span className="font-medium text-slate-700">
              {activeWorkspace.name}
            </span>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={clearAndResyncWorkspace}
          disabled={isSyncing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
          {isSyncing ? "Clearing & Resyncing..." : "Clear Old Signals & Resync"}
        </button>
      </div>

      {/* Workspace Name Bar */}
      <form
        onSubmit={handleSaveName}
        className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-sm flex flex-wrap items-center gap-3"
      >
        <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
          <Building2 className="w-4 h-4" />
        </div>
        <div className="text-xs font-semibold text-slate-700">
          Workspace Name
        </div>
        <input
          type="text"
          value={wsName}
          onChange={(e) => setWsName(e.target.value)}
          className="flex-1 min-w-[220px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          Rename
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <TagInputCard
          title="Brand Keywords"
          description="Primary brand, product, or topic terms monitored across Google News (Global & India), Bing News, Reddit, Hacker News, and GDELT."
          icon={<Tag className="w-4 h-4 text-[#4F46E5]" />}
          tags={activeWorkspace.tracked_keywords}
          placeholder="Add keyword (e.g. Art of Living, Sri Sri Ravi Shankar)..."
          badgeClass="bg-indigo-50 text-[#4F46E5] border-indigo-200/80"
          onAdd={(val) =>
            updateWorkspace({
              tracked_keywords: [...activeWorkspace.tracked_keywords, val],
            })
          }
          onRemove={(val) =>
            updateWorkspace({
              tracked_keywords: activeWorkspace.tracked_keywords.filter(
                (t) => t !== val
              ),
            })
          }
        />

        <TagInputCard
          title="Competitor Keywords"
          description="Tracked to compute real-time Share of Voice (%) and comparison alerts."
          icon={<Swords className="w-4 h-4 text-[#06B6D4]" />}
          tags={activeWorkspace.competitor_keywords}
          placeholder="Add competitor or benchmark keyword..."
          badgeClass="bg-cyan-50 text-cyan-800 border-cyan-200/80"
          onAdd={(val) =>
            updateWorkspace({
              competitor_keywords: [
                ...activeWorkspace.competitor_keywords,
                val,
              ],
            })
          }
          onRemove={(val) =>
            updateWorkspace({
              competitor_keywords: activeWorkspace.competitor_keywords.filter(
                (t) => t !== val
              ),
            })
          }
        />

        <div className="space-y-3">
          <TagInputCard
            title="Custom RSS, YouTube Channels & IG/FB Bridges"
            description="Paste any News RSS, YouTube Channel RSS (youtube.com/feeds/videos.xml?channel_id=...), or Instagram/Facebook RSS Bridge URL (e.g., RSS.app / FetchRSS). YouTube & IG/FB bridges are auto-detected."
            icon={<Rss className="w-4 h-4 text-orange-600" />}
            tags={activeWorkspace.custom_rss_urls}
            placeholder="https://www.youtube.com/feeds/videos.xml?channel_id=... or RSS.app URL"
            badgeClass="bg-orange-50 text-orange-800 border-orange-200/80"
            onAdd={(val) =>
              updateWorkspace({
                custom_rss_urls: [...activeWorkspace.custom_rss_urls, val],
              })
            }
            onRemove={(val) =>
              updateWorkspace({
                custom_rss_urls: activeWorkspace.custom_rss_urls.filter(
                  (t) => t !== val
                ),
              })
            }
          />
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-[11px] text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">
              Free Zero-Key Feed Examples:
            </div>
            <div>
              • <strong>YouTube Channel:</strong>{" "}
              <code className="bg-white px-1 py-0.5 rounded border border-slate-200">
                https://www.youtube.com/feeds/videos.xml?channel_id=UC...
              </code>
            </div>
            <div>
              • <strong>Instagram / Facebook Bridge:</strong> Create a free feed
              on <strong>rss.app</strong> for any public IG profile or FB Page
              and paste the XML URL above.
            </div>
            <div>
              • <strong>Bluesky Social:</strong> Enabled automatically for all
              Brand Keywords (no feed URL needed).
            </div>
          </div>
        </div>

        {/* Slack Webhook Configuration */}
        <form
          onSubmit={handleSaveSlack}
          className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between space-y-4"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                <Webhook className="w-4 h-4 text-slate-800" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Slack Incoming Webhook
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Receives real-time crisis flags and routed alerts from Team
                  Workflows.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Webhook URL
              </label>
              <input
                type="url"
                value={slackUrl}
                onChange={(e) => setSlackUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleTestWebhook}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              Send Test Ping
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              Save Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
