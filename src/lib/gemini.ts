import { GoogleGenAI, Type } from "@google/genai";
import type {
  SentimentType,
  Signal,
  SignalIntent,
  TeamLens,
  TopNarrative,
} from "@/types/ananta";

const GEMINI_MODEL = "gemini-2.5-flash";
const EMBEDDING_MODEL = "text-embedding-004";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

export interface RawIngestedItem {
  external_id: string;
  source_type: "news_rss" | "reddit" | "youtube" | "gdelt";
  title: string;
  content: string;
  url: string;
  author: string;
  estimated_reach: number;
  published_at: string;
  content_kind?: "post" | "comment";
  parent_signal_id?: string | null;
}

export interface AnalyzedSignalEnrichment {
  external_id: string;
  sentiment: SentimentType;
  sentiment_score: number;
  intent: SignalIntent;
  entities: string[];
  ai_summary: string;
}

const POSITIVE_WORDS = [
  "launch",
  "launches",
  "growth",
  "faster",
  "best",
  "love",
  "great",
  "win",
  "wins",
  "milestone",
  "raises",
  "funding",
  "innovation",
  "upgrade",
  "improves",
  "record",
  "breakthrough",
  "praise",
  "leading",
  "popular",
  "release",
  "new",
];

const NEGATIVE_WORDS = [
  "outage",
  "down",
  "breach",
  "lawsuit",
  "fail",
  "failed",
  "failure",
  "bug",
  "broken",
  "slow",
  "latency",
  "expensive",
  "pricing",
  "layoffs",
  "backlash",
  "vulnerability",
  "hack",
  "issue",
  "problem",
  "complaint",
  "worst",
  "delay",
  "crash",
  "warning",
];

/**
 * Deterministic lexicon + intent analyzer used automatically when GEMINI_API_KEY
 * is not configured yet, ensuring real ingested signals have accurate polarity & tags.
 */
function analyzeItemWithLexicon(
  item: RawIngestedItem,
  brandKeywords: string[],
  competitorKeywords: string[]
): AnalyzedSignalEnrichment {
  const text = `${item.title} ${item.content}`.toLowerCase();

  let posHits = 0;
  let negHits = 0;
  for (const w of POSITIVE_WORDS) {
    if (text.includes(w)) posHits += 1;
  }
  for (const w of NEGATIVE_WORDS) {
    if (text.includes(w)) negHits += 1;
  }

  let sentiment: SentimentType = "neutral";
  let sentiment_score = 0.05;
  if (posHits > 0 && negHits > 0 && Math.abs(posHits - negHits) <= 1) {
    sentiment = "mixed";
    sentiment_score = Number(((posHits - negHits) * 0.15).toFixed(2));
  } else if (negHits > posHits) {
    sentiment = "negative";
    sentiment_score = Number(Math.max(-0.92, -0.25 - negHits * 0.14).toFixed(2));
  } else if (posHits > negHits) {
    sentiment = "positive";
    sentiment_score = Number(Math.min(0.92, 0.25 + posHits * 0.14).toFixed(2));
  }

  let intent: SignalIntent = "general_mention";
  if (/(outage|breach|hack|lawsuit|vulnerability|backlash|down|crisis)/.test(text)) {
    intent = "crisis_risk";
  } else if (/(bug|broken|crash|error|issue|latency|slow)/.test(text)) {
    intent = "bug_report";
  } else if (/(feature request|wish|would love|roadmap|should add|integration)/.test(text)) {
    intent = "feature_request";
  } else if (/(pricing|price|cost|expensive|billing|tier|plan)/.test(text)) {
    intent = "pricing_feedback";
  } else if (
    competitorKeywords.some((c) => text.includes(c.toLowerCase())) &&
    /(vs|versus|compare|comparison|alternative|switch|better than)/.test(text)
  ) {
    intent = "competitor_comparison";
  } else if (item.source_type === "news_rss" || item.source_type === "gdelt") {
    intent = "press_coverage";
  } else if (sentiment === "positive") {
    intent = "brand_praise";
  }

  const matchedEntities = [...brandKeywords, ...competitorKeywords]
    .filter((k) => text.includes(k.toLowerCase()))
    .slice(0, 4);
  if (matchedEntities.length === 0 && item.author) {
    matchedEntities.push(item.author);
  }

  const snippet = (item.content || item.title)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 145);

  return {
    external_id: item.external_id,
    sentiment,
    sentiment_score,
    intent,
    entities: matchedEntities,
    ai_summary: snippet.length >= 145 ? `${snippet}...` : snippet,
  };
}

/**
 * Batch-processes all ingested items in a SINGLE Gemini 2.5 Flash structured-output call
 * to stay well within Vercel Hobby Tier 15s serverless execution limits.
 */
export async function analyzeSignalsBatch(
  items: RawIngestedItem[],
  brandKeywords: string[],
  competitorKeywords: string[] = []
): Promise<AnalyzedSignalEnrichment[]> {
  if (items.length === 0) return [];

  const ai = getGeminiClient();
  if (!ai) {
    return items.map((item) =>
      analyzeItemWithLexicon(item, brandKeywords, competitorKeywords)
    );
  }

  const compactPayload = items.map((item) => ({
    external_id: item.external_id,
    source_type: item.source_type,
    title: item.title.slice(0, 180),
    snippet: item.content.slice(0, 320),
  }));

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `You are Ananta, a unified media and social signal intelligence engine.
Analyze the following batch of ${compactPayload.length} items for brand keywords: ${brandKeywords.join(", ")} (competitors: ${competitorKeywords.join(", ")}).
Return one JSON object per item matching its external_id with:
- sentiment: "positive" | "neutral" | "negative" | "mixed"
- sentiment_score: number from -1.0 (very negative) to 1.0 (very positive)
- intent: one of "crisis_risk", "feature_request", "bug_report", "competitor_comparison", "brand_praise", "press_coverage", "pricing_feedback", "general_mention"
- entities: up to 4 key brands, products, or people mentioned
- ai_summary: crisp 1-sentence executive takeaway (max 160 chars)

Items:
${JSON.stringify(compactPayload)}`,
          },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            external_id: { type: Type.STRING },
            sentiment: {
              type: Type.STRING,
              enum: ["positive", "neutral", "negative", "mixed"],
            },
            sentiment_score: { type: Type.NUMBER },
            intent: {
              type: Type.STRING,
              enum: [
                "crisis_risk",
                "feature_request",
                "bug_report",
                "competitor_comparison",
                "brand_praise",
                "press_coverage",
                "pricing_feedback",
                "general_mention",
              ],
            },
            entities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            ai_summary: { type: Type.STRING },
          },
          required: [
            "external_id",
            "sentiment",
            "sentiment_score",
            "intent",
            "entities",
            "ai_summary",
          ],
        },
      },
    },
  });

  const text = response.text;
  if (!text) return [];
  return JSON.parse(text) as AnalyzedSignalEnrichment[];
}

export async function embedText(text: string): Promise<number[] | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  const result = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text.slice(0, 2000),
    config: {
      outputDimensionality: 768,
    },
  });

  return result.embeddings?.[0]?.values ?? null;
}

export async function generateExecutiveBriefing(
  signals: Signal[],
  roleFocus: TeamLens,
  workspaceName: string
): Promise<{ summary_markdown: string; top_narratives: TopNarrative[] }> {
  const ai = getGeminiClient();

  if (!ai || signals.length === 0) {
    const negSignals = signals.filter((s) => s.sentiment === "negative");
    const posSignals = signals.filter((s) => s.sentiment === "positive");
    const topReach = [...signals].sort(
      (a, b) => b.estimated_reach - a.estimated_reach
    )[0];

    const bySource = signals.reduce<Record<string, number>>((acc, s) => {
      acc[s.source_type] = (acc[s.source_type] ?? 0) + 1;
      return acc;
    }, {});

    const narratives: TopNarrative[] = [];
    if (posSignals.length > 0) {
      narratives.push({
        title: posSignals[0].title.slice(0, 72),
        sentiment: "positive",
        signal_count: posSignals.length,
        recommended_team: "pr_comms",
        summary: posSignals[0].ai_summary,
      });
    }
    if (negSignals.length > 0) {
      narratives.push({
        title: negSignals[0].title.slice(0, 72),
        sentiment: "negative",
        signal_count: negSignals.length,
        recommended_team: "product_cx",
        summary: negSignals[0].ai_summary,
      });
    }
    if (narratives.length === 0 && signals.length > 0) {
      narratives.push({
        title: signals[0].title.slice(0, 72),
        sentiment: signals[0].sentiment,
        signal_count: signals.length,
        recommended_team: "executive",
        summary: signals[0].ai_summary,
      });
    }

    return {
      summary_markdown: `### ${workspaceName} — ${roleFocus.replace("_", " ").toUpperCase()} Live Briefing

- **Active Signal Volume:** Synthesized **${signals.length} live signals** (News RSS: ${bySource.news_rss ?? 0}, Reddit/HN: ${bySource.reddit ?? 0}, GDELT: ${bySource.gdelt ?? 0}, YouTube: ${bySource.youtube ?? 0}).
- **Sentiment Balance:** **${posSignals.length} positive** vs. **${negSignals.length} negative** signals; highest-reach item is *"${topReach?.title ?? "N/A"}"* (${topReach ? `${Math.round(topReach.estimated_reach / 1000)}K` : "0"} est. reach).
- **Recommended Action:** Review high-reach negative or bug signals in Product & CX queues, and amplify Tier-1 press momentum via PR & Comms.`,
      top_narratives: narratives,
    };
  }

  const digest = signals.slice(0, 15).map((s) => ({
    source: s.source_type,
    title: s.title,
    sentiment: s.sentiment,
    intent: s.intent,
    reach: s.estimated_reach,
    summary: s.ai_summary,
  }));

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Generate a concise executive intelligence briefing for workspace "${workspaceName}" tailored to team lens "${roleFocus}".
Synthesize these signals into:
1. summary_markdown: 3-4 crisp markdown bullet points with bold lead-ins and recommended next actions.
2. top_narratives: 3 distinct narrative clusters with title, sentiment, signal_count, recommended_team ("pr_comms" | "product_cx" | "executive" | "all"), and 1-sentence summary.

Signals:
${JSON.stringify(digest)}`,
          },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary_markdown: { type: Type.STRING },
          top_narratives: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                sentiment: {
                  type: Type.STRING,
                  enum: ["positive", "neutral", "negative", "mixed"],
                },
                signal_count: { type: Type.INTEGER },
                recommended_team: {
                  type: Type.STRING,
                  enum: ["all", "pr_comms", "product_cx", "executive"],
                },
                summary: { type: Type.STRING },
              },
              required: [
                "title",
                "sentiment",
                "signal_count",
                "recommended_team",
                "summary",
              ],
            },
          },
        },
        required: ["summary_markdown", "top_narratives"],
      },
    },
  });

  const parsed = JSON.parse(response.text ?? "{}") as {
    summary_markdown: string;
    top_narratives: TopNarrative[];
  };
  return parsed;
}
