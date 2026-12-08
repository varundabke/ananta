"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  GitBranch,
  Sparkles,
  Settings,
  RefreshCw,
  Building2,
  Calendar,
  Users,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  LogOut,
} from "lucide-react";
import { AnantaLogo } from "@/components/AnantaLogo";
import { useAnanta } from "@/context/ananta-context";
import type { DateRange, TeamLens } from "@/types/ananta";

const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Signal Command",
    subtitle: "KPIs & Live Feed",
    icon: Activity,
  },
  {
    href: "/workflows",
    label: "Team Routing",
    subtitle: "Rules & Queues",
    icon: GitBranch,
  },
  {
    href: "/explore",
    label: "AI Explore",
    subtitle: "Semantic & Briefings",
    icon: Sparkles,
  },
  {
    href: "/settings",
    label: "Sources & Keys",
    subtitle: "Feeds & Webhooks",
    icon: Settings,
  },
];

const TEAM_LENSES: { value: TeamLens; label: string }[] = [
  { value: "all", label: "All Teams" },
  { value: "pr_comms", label: "PR & Comms" },
  { value: "product_cx", label: "Product & CX" },
  { value: "executive", label: "Executive" },
];

const DATE_RANGES: DateRange[] = ["24h", "7d", "30d"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    dateRange,
    setDateRange,
    teamLens,
    setTeamLens,
    isSyncing,
    lastSyncedAt,
    syncSignalsNow,
    toasts,
    dismissToast,
  } = useAnanta();

  if (pathname === "/login") {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Left Navigation Rail (#0F172A) */}
      <aside className="w-64 shrink-0 bg-[#0F172A] text-slate-200 flex flex-col border-r border-slate-800/80 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-800/80 flex items-center gap-3">
          <AnantaLogo className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-semibold tracking-tight text-white">
                Ananta
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-cyan-500/15 text-[#06B6D4] border border-cyan-500/30">
                AI
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Signal Intelligence
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Platform Views
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all ${
                  active
                    ? "bg-[#4F46E5] text-white shadow-sm shadow-indigo-950/50"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? "text-white"
                      : "text-slate-400 group-hover:text-[#06B6D4]"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight truncate">
                    {item.label}
                  </div>
                  <div
                    className={`text-[11px] leading-tight truncate ${
                      active ? "text-indigo-200" : "text-slate-500"
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Engine Status */}
        <div className="p-4 border-t border-slate-800/80 space-y-2.5">
          <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#06B6D4] animate-pulse" />
                Gemini 2.5 Flash
              </span>
              <span className="text-[10px] text-slate-400">Batch Mode</span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
              pgvector (768d) • Cron 06:00 UTC
            </p>
            {lastSyncedAt && (
              <p className="mt-1 text-[10px] text-cyan-400/90 truncate">
                Last sync: {lastSyncedAt}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/70 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Global Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Workspace Switcher */}
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <Building2 className="w-4 h-4 text-[#4F46E5]" />
                <select
                  aria-label="Workspace switcher"
                  value={activeWorkspace.id}
                  onChange={(e) => setActiveWorkspaceId(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-800 focus:outline-none pr-1 cursor-pointer"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Range Selector */}
              <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200/80">
                <Calendar className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1.5" />
                {DATE_RANGES.map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setDateRange(range)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                      dateRange === range
                        ? "bg-white text-[#4F46E5] shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {range}
                  </button>
                ))}
              </div>

              {/* Team Lens Switcher */}
              <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200/80">
                <Users className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1.5" />
                {TEAM_LENSES.map((lens) => (
                  <button
                    key={lens.value}
                    type="button"
                    onClick={() => setTeamLens(lens.value)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                      teamLens === lens.value
                        ? "bg-[#0F172A] text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {lens.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prominent Sync Signals Now button */}
            <button
              type="button"
              onClick={syncSignalsNow}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 active:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-indigo-500/20 transition-all"
            >
              <RefreshCw
                className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`}
              />
              {isSyncing ? "Syncing Signals..." : "Sync Signals Now"}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 w-80">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="bg-[#0F172A] text-white border border-slate-700/80 rounded-xl shadow-lg p-3.5 flex items-start gap-2.5"
            >
              {toast.tone === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#06B6D4] shrink-0 mt-0.5" />
              ) : toast.tone === "warning" ? (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold">{toast.title}</div>
                {toast.description && (
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
