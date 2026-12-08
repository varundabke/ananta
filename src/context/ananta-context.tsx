"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import type {
  AiBriefing,
  DateRange,
  Signal,
  TeamLens,
  WorkflowRule,
  Workspace,
} from "@/types/ananta";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: "info" | "success" | "warning";
}

const DEFAULT_WORKSPACE: Workspace = {
  id: "ws-ananta-core",
  name: "Ananta Live Workspace",
  tracked_keywords: ["Vercel", "Next.js"],
  competitor_keywords: ["Netlify", "Cloudflare", "Supabase"],
  custom_rss_urls: [
    "https://techcrunch.com/feed/",
    "https://www.theverge.com/rss/index.xml",
  ],
  slack_webhook_url: "",
  created_at: new Date().toISOString(),
};

interface AnantaContextValue {
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  setActiveWorkspaceId: (id: string) => void;
  updateWorkspace: (patch: Partial<Workspace>) => void;

  dateRange: DateRange;
  setDateRange: (range: DateRange) => void;

  teamLens: TeamLens;
  setTeamLens: (lens: TeamLens) => void;

  signals: Signal[];
  filteredSignals: Signal[];
  routeSignalToTeam: (signalId: string, team: TeamLens) => void;

  workflowRules: WorkflowRule[];
  addWorkflowRule: (
    rule: Omit<WorkflowRule, "id" | "workspace_id" | "created_at">
  ) => void;
  toggleWorkflowRule: (id: string) => void;
  deleteWorkflowRule: (id: string) => void;

  briefing: AiBriefing | null;
  setBriefing: (b: AiBriefing) => void;

  dbSource: string;
  isLoading: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncSignalsNow: () => Promise<void>;
  clearAndResyncWorkspace: () => Promise<void>;

  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

const AnantaContext = createContext<AnantaContextValue | null>(null);

export function AnantaProvider({ children }: { children: React.ReactNode }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([DEFAULT_WORKSPACE]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    DEFAULT_WORKSPACE.id
  );
  const [dateRange, setDateRange] = useState<DateRange>("7d");
  const [teamLens, setTeamLens] = useState<TeamLens>("all");
  const [signals, setSignals] = useState<Signal[]>([]);
  const [workflowRules, setWorkflowRules] = useState<WorkflowRule[]>([]);
  const [briefing, setBriefing] = useState<AiBriefing | null>(null);
  const [dbSource, setDbSource] = useState<string>("neon");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    "Connecting to Neon DB..."
  );
  const pathname = usePathname();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Hydrate exclusively from live Neon PostgreSQL via /api/state (skip on /login)
  useEffect(() => {
    if (pathname === "/login") return;
    let active = true;
    fetch("/api/state")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.workspaces) && data.workspaces.length > 0) {
          setWorkspaces(data.workspaces);
          setActiveWorkspaceId((prev) =>
            data.workspaces.some((w: Workspace) => w.id === prev)
              ? prev
              : data.workspaces[0].id
          );
        }
        if (Array.isArray(data.signals)) {
          setSignals(data.signals);
        }
        if (Array.isArray(data.workflowRules)) {
          setWorkflowRules(data.workflowRules);
        }
        if (data.briefing) {
          setBriefing(data.briefing);
        }
        if (data.source) {
          setDbSource(data.source);
          setLastSyncedAt(
            data.source === "neon"
              ? `Live Neon DB (${data.signals?.length ?? 0} signals)`
              : "DB not configured"
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  const activeWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0],
    [workspaces, activeWorkspaceId]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const updateWorkspace = useCallback(
    (patch: Partial<Workspace>) => {
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === activeWorkspace.id ? { ...w, ...patch } : w))
      );
      void fetch("/api/workspaces", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: activeWorkspace.id, ...patch }),
      });
    },
    [activeWorkspace.id]
  );

  const filteredSignals = useMemo(() => {
    const cutoffMs =
      dateRange === "24h"
        ? 24 * 3600 * 1000
        : dateRange === "7d"
        ? 7 * 24 * 3600 * 1000
        : 30 * 24 * 3600 * 1000;
    const nowMs = Date.now();

    return signals.filter((s) => {
      if (s.workspace_id !== activeWorkspace.id) return false;
      const ageMs = nowMs - new Date(s.published_at).getTime();
      if (ageMs > cutoffMs) return false;
      if (teamLens !== "all") {
        const routed = s.routed_to ?? [];
        if (routed.length > 0 && !routed.includes(teamLens)) {
          return false;
        }
      }
      return true;
    });
  }, [signals, activeWorkspace.id, dateRange, teamLens]);

  const routeSignalToTeam = useCallback((signalId: string, team: TeamLens) => {
    setSignals((prev) =>
      prev.map((s) => {
        if (s.id !== signalId) return s;
        const nextTeams = Array.from(new Set([...(s.routed_to ?? []), team]));
        void fetch("/api/signals", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: signalId, routed_to: nextTeams }),
        });
        return { ...s, routed_to: nextTeams };
      })
    );
  }, []);

  const addWorkflowRule = useCallback(
    (rule: Omit<WorkflowRule, "id" | "workspace_id" | "created_at">) => {
      const created: WorkflowRule = {
        ...rule,
        id: `rule-${Date.now()}`,
        workspace_id: activeWorkspace.id,
        created_at: new Date().toISOString(),
      };
      setWorkflowRules((prev) => [created, ...prev]);
      void fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(created),
      });
      pushToast({
        title: "Workflow rule saved to Neon DB",
        description: `"${rule.name}" will automatically route future signals.`,
        tone: "success",
      });
    },
    [activeWorkspace.id, pushToast]
  );

  const toggleWorkflowRule = useCallback((id: string) => {
    setWorkflowRules((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = !r.is_active;
        void fetch("/api/workflows", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, is_active: next }),
        });
        return { ...r, is_active: next };
      })
    );
  }, []);

  const deleteWorkflowRule = useCallback(
    (id: string) => {
      setWorkflowRules((prev) => prev.filter((r) => r.id !== id));
      void fetch(`/api/workflows?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      pushToast({
        title: "Workflow rule removed",
        tone: "info",
      });
    },
    [pushToast]
  );

  const syncSignalsNow = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const res = await fetch("/api/cron/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          keywords: activeWorkspace.tracked_keywords,
          competitorKeywords: activeWorkspace.competitor_keywords,
          customRssUrls: activeWorkspace.custom_rss_urls,
          dateRange,
        }),
      });

      if (!res.ok) {
        throw new Error(`Sync failed (${res.status})`);
      }

      const data = (await res.json()) as {
        ingested: number;
        fetched?: number;
        skippedDuplicates?: number;
        signals?: Signal[];
        mode?: string;
        durationMs?: number;
      };

      if (data.signals && data.signals.length > 0) {
        setSignals((prev) => {
          const existingIds = new Set(prev.map((p) => p.external_id));
          const fresh = data.signals!.filter(
            (item) => !existingIds.has(item.external_id)
          );
          return [...fresh, ...prev].sort(
            (a, b) =>
              new Date(b.published_at).getTime() -
              new Date(a.published_at).getTime()
          );
        });
      }

      const timestamp = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      setLastSyncedAt(`${timestamp} (${data.durationMs ?? 0}ms)`);
      pushToast({
        title:
          data.ingested > 0
            ? `Ingested ${data.ingested} live signals`
            : "All sources up to date",
        description: `Checked ${data.fetched ?? 0} live items (${data.skippedDuplicates ?? 0} already stored) in ${data.durationMs ?? 0}ms.`,
        tone: "success",
      });
    } catch (err) {
      pushToast({
        title: "Sync encountered an error",
        description:
          err instanceof Error ? err.message : "Unable to reach upstream sources.",
        tone: "warning",
      });
    } finally {
      setIsSyncing(false);
    }
  }, [activeWorkspace, dateRange, isSyncing, pushToast]);

  const clearAndResyncWorkspace = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      await fetch(
        `/api/signals?workspaceId=${encodeURIComponent(activeWorkspace.id)}`,
        { method: "DELETE" }
      );
      setSignals((prev) =>
        prev.filter((s) => s.workspace_id !== activeWorkspace.id)
      );
      setBriefing(null);

      const res = await fetch("/api/cron/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          keywords: activeWorkspace.tracked_keywords,
          competitorKeywords: activeWorkspace.competitor_keywords,
          customRssUrls: activeWorkspace.custom_rss_urls,
          dateRange,
        }),
      });
      const data = (await res.json()) as {
        ingested: number;
        signals?: Signal[];
        durationMs?: number;
      };
      if (data.signals && data.signals.length > 0) {
        setSignals((prev) => [
          ...data.signals!,
          ...prev.filter((s) => s.workspace_id !== activeWorkspace.id),
        ]);
      }
      pushToast({
        title: `Cleared old data & synced ${data.ingested} live signals`,
        description: `Workspace "${activeWorkspace.name}" now reflects only your current keywords.`,
        tone: "success",
      });
    } catch {
      pushToast({
        title: "Resync failed",
        tone: "warning",
      });
    } finally {
      setIsSyncing(false);
    }
  }, [activeWorkspace, dateRange, isSyncing, pushToast]);

  return (
    <AnantaContext.Provider
      value={{
        workspaces,
        activeWorkspace,
        setActiveWorkspaceId,
        updateWorkspace,
        dateRange,
        setDateRange,
        teamLens,
        setTeamLens,
        signals,
        filteredSignals,
        routeSignalToTeam,
        workflowRules: workflowRules.filter(
          (r) => r.workspace_id === activeWorkspace.id
        ),
        addWorkflowRule,
        toggleWorkflowRule,
        deleteWorkflowRule,
        briefing,
        setBriefing,
        dbSource,
        isLoading,
        isSyncing,
        lastSyncedAt,
        syncSignalsNow,
        clearAndResyncWorkspace,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AnantaContext.Provider>
  );
}

export function useAnanta() {
  const ctx = useContext(AnantaContext);
  if (!ctx) {
    throw new Error("useAnanta must be used within AnantaProvider");
  }
  return ctx;
}
