import type { Signal, TeamLens, WorkflowRule } from "@/types/ananta";

export interface RuleMatchResult {
  routedTeams: TeamLens[];
  matchedRules: WorkflowRule[];
}

export function evaluateWorkflowRules(
  signal: Pick<Signal, "intent" | "sentiment" | "estimated_reach">,
  rules: WorkflowRule[]
): RuleMatchResult {
  const routed = new Set<TeamLens>();
  const matchedRules: WorkflowRule[] = [];

  for (const rule of rules) {
    if (!rule.is_active) continue;

    const intentOk =
      rule.condition_intent === "any" ||
      rule.condition_intent === signal.intent;
    const sentimentOk =
      rule.condition_sentiment === "any" ||
      rule.condition_sentiment === signal.sentiment;
    const reachOk = signal.estimated_reach >= rule.min_reach;

    if (intentOk && sentimentOk && reachOk) {
      matchedRules.push(rule);
      if (rule.target_team === "all") {
        routed.add("pr_comms");
        routed.add("product_cx");
        routed.add("executive");
      } else {
        routed.add(rule.target_team);
      }
    }
  }

  // Sensible default routing if no explicit rule matched
  if (routed.size === 0) {
    if (signal.intent === "crisis_risk") {
      routed.add("pr_comms");
      routed.add("executive");
    } else if (
      signal.intent === "feature_request" ||
      signal.intent === "bug_report"
    ) {
      routed.add("product_cx");
    } else if (signal.intent === "competitor_comparison") {
      routed.add("executive");
    } else {
      routed.add("pr_comms");
    }
  }

  return {
    routedTeams: Array.from(routed),
    matchedRules,
  };
}

export async function dispatchSlackAlerts(
  webhookUrl: string | null | undefined,
  alerts: Array<{ signal: Signal; rule: WorkflowRule }>
): Promise<number> {
  if (
    !webhookUrl ||
    !webhookUrl.startsWith("https://hooks.slack.com/") ||
    webhookUrl.includes("T00000000") ||
    alerts.length === 0
  ) {
    return 0;
  }

  const topAlerts = alerts.slice(0, 3);
  let sent = 0;

  await Promise.allSettled(
    topAlerts.map(async ({ signal, rule }) => {
      try {
        const res = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: `*[Ananta • ${rule.name}]* ${signal.title}\n• Source: \`${signal.source_type}\` | Reach: *${signal.estimated_reach.toLocaleString()}* | Sentiment: *${signal.sentiment}*\n• Summary: ${signal.ai_summary}\n• Link: ${signal.url}`,
          }),
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) sent += 1;
      } catch {
        // Non-blocking
      }
    })
  );

  return sent;
}
