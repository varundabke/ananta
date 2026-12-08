import Parser from "rss-parser";
import type { RawIngestedItem } from "@/lib/gemini";
import type { DateRange } from "@/types/ananta";

const rssParser = new Parser({
  timeout: 4000,
  headers: {
    "User-Agent": "AnantaSignalEngine/1.0 (+https://ananta.local)",
  },
});

const TIER1_DOMAINS = [
  "techcrunch.com",
  "theverge.com",
  "reuters.com",
  "bloomberg.com",
  "wsj.com",
  "nytimes.com",
  "cnbc.com",
  "forbes.com",
  "wired.com",
  "venturebeat.com",
  "ft.com",
  "timesofindia.indiatimes.com",
  "hindustantimes.com",
  "indianexpress.com",
  "ndtv.com",
  "thehindu.com",
  "bbc.com",
  "cnn.com",
];

function estimateNewsReach(url: string, sourceHint = ""): number {
  const hay = `${url} ${sourceHint}`.toLowerCase();
  if (TIER1_DOMAINS.some((d) => hay.includes(d))) return 320000;
  return 55000;
}

function makeExternalId(prefix: string, uniqueStr: string): string {
  let hash = 0;
  for (let i = 0; i < uniqueStr.length; i++) {
    hash = (hash * 31 + uniqueStr.charCodeAt(i)) | 0;
  }
  const slug = uniqueStr
    .replace(/^https?:\/\//, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 24);
  return `${prefix}-${Math.abs(hash).toString(36)}-${slug}`;
}

function getCutoffMs(dateRange: DateRange): number {
  const hours = dateRange === "24h" ? 24 : dateRange === "7d" ? 24 * 7 : 24 * 30;
  return Date.now() - hours * 3600 * 1000;
}

function parseSerperRelativeDate(raw?: string): string {
  if (!raw) return new Date().toISOString();
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();

  const lower = raw.toLowerCase();
  const num = parseInt(lower.match(/\d+/)?.[0] ?? "1", 10);
  const now = Date.now();
  if (lower.includes("min")) return new Date(now - num * 60 * 1000).toISOString();
  if (lower.includes("hour")) return new Date(now - num * 3600 * 1000).toISOString();
  if (lower.includes("day")) return new Date(now - num * 86400 * 1000).toISOString();
  if (lower.includes("week")) return new Date(now - num * 7 * 86400 * 1000).toISOString();
  return new Date().toISOString();
}

/**
 * 1. Google News RSS (Global US + India English editions, date-scoped via when:1d|7d|30d)
 */
export async function fetchGoogleNewsRss(
  keywords: string[],
  dateRange: DateRange,
  limitPerKeyword = 8
): Promise<RawIngestedItem[]> {
  const queries = keywords.slice(0, 4);
  const items: RawIngestedItem[] = [];
  const whenOp =
    dateRange === "24h" ? "when:1d" : dateRange === "7d" ? "when:7d" : "when:30d";

  const editions = [
    { hl: "en-US", gl: "US", ceid: "US:en" },
    { hl: "en-IN", gl: "IN", ceid: "IN:en" },
  ];

  await Promise.allSettled(
    queries.flatMap((kw) =>
      editions.map(async (ed) => {
        try {
          const phrase = kw.includes(" ") ? `"${kw}"` : kw;
          const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
            `${phrase} ${whenOp}`
          )}&hl=${ed.hl}&gl=${ed.gl}&ceid=${ed.ceid}`;
          const feed = await rssParser.parseURL(rssUrl);
          for (const entry of (feed.items ?? []).slice(0, limitPerKeyword)) {
            if (!entry.title || !entry.link) continue;
            const parts = entry.title.split(" - ");
            const publisher =
              parts.length > 1 ? parts[parts.length - 1].trim() : "Google News";
            const cleanTitle =
              parts.length > 1
                ? parts.slice(0, -1).join(" - ").trim()
                : entry.title;

            items.push({
              external_id: makeExternalId("gnews", cleanTitle.toLowerCase()),
              source_type: "news_rss",
              title: cleanTitle,
              content: (entry.contentSnippet ?? cleanTitle)
                .replace(/\u00a0/g, " ")
                .slice(0, 800),
              url: entry.link,
              author: publisher,
              estimated_reach: estimateNewsReach(entry.link, publisher),
              published_at: entry.isoDate ?? new Date().toISOString(),
              content_kind: "post",
            });
          }
        } catch {
          // Resilient per-edition failure
        }
      })
    )
  );

  return items;
}

/**
 * 2. Bing News RSS (100% free, zero API key, fast & broad global coverage)
 */
export async function fetchBingNewsRss(
  keywords: string[],
  limitPerKeyword = 6
): Promise<RawIngestedItem[]> {
  const queries = keywords.slice(0, 3);
  const items: RawIngestedItem[] = [];

  await Promise.allSettled(
    queries.map(async (kw) => {
      try {
        const rssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
          kw
        )}&format=rss`;
        const feed = await rssParser.parseURL(rssUrl);
        for (const entry of (feed.items ?? []).slice(0, limitPerKeyword)) {
          if (!entry.title || !entry.link) continue;
          items.push({
            external_id: makeExternalId("bing", entry.title.toLowerCase()),
            source_type: "news_rss",
            title: entry.title,
            content: (entry.contentSnippet ?? entry.title).slice(0, 800),
            url: entry.link,
            author: entry.creator ?? "Bing News",
            estimated_reach: estimateNewsReach(entry.link, entry.title),
            published_at: entry.isoDate ?? new Date().toISOString(),
            content_kind: "post",
          });
        }
      } catch {
        // Resilient per-keyword failure
      }
    })
  );

  return items;
}

/**
 * 3. Serper.dev Universal Topic + Date Search (optional SERPER_API_KEY — 2,500 free queries)
 * Runs strict latest-first (sbd:1) search across News + Social (X, Instagram, Facebook).
 */
export async function fetchSerperUniversal(
  keywords: string[],
  dateRange: DateRange
): Promise<RawIngestedItem[]> {
  const apiKey = process.env.SERPER_API_KEY;
  const primary = keywords[0];
  if (!apiKey || !primary) return [];

  const qdr =
    dateRange === "24h" ? "qdr:d" : dateRange === "7d" ? "qdr:w" : "qdr:m";
  const tbs = `${qdr},sbd:1`;
  const items: RawIngestedItem[] = [];

  const phrase = primary.includes(" ") ? `"${primary}"` : primary;

  await Promise.allSettled([
    // 3a. Serper News (latest first)
    (async () => {
      try {
        const res = await fetch("https://google.serper.dev/news", {
          method: "POST",
          headers: {
            "X-API-KEY": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ q: phrase, tbs, num: 8 }),
          signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          news?: Array<{
            title?: string;
            link?: string;
            snippet?: string;
            source?: string;
            date?: string;
          }>;
        };
        for (const n of data.news ?? []) {
          if (!n.title || !n.link) continue;
          items.push({
            external_id: makeExternalId("serper-news", n.link),
            source_type: "news_rss",
            title: n.title,
            content: (n.snippet ?? n.title).slice(0, 800),
            url: n.link,
            author: n.source ?? "Google News",
            estimated_reach: estimateNewsReach(n.link, n.source ?? ""),
            published_at: parseSerperRelativeDate(n.date),
            content_kind: "post",
          });
        }
      } catch {
        // Non-blocking
      }
    })(),

    // 3b. Serper Social Discovery (X, Instagram, Facebook public indexed posts — latest first)
    (async () => {
      try {
        const socialQuery = `${phrase} (site:x.com OR site:instagram.com OR site:facebook.com)`;
        const res = await fetch("https://google.serper.dev/search", {
          method: "POST",
          headers: {
            "X-API-KEY": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ q: socialQuery, tbs, num: 8 }),
          signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          organic?: Array<{
            title?: string;
            link?: string;
            snippet?: string;
            date?: string;
          }>;
        };
        for (const o of data.organic ?? []) {
          if (!o.title || !o.link) continue;
          const linkLower = o.link.toLowerCase();
          const platform = linkLower.includes("x.com")
            ? "X"
            : linkLower.includes("instagram.com")
            ? "Instagram"
            : linkLower.includes("facebook.com")
            ? "Facebook"
            : "Social";
          items.push({
            external_id: makeExternalId(`serper-${platform.toLowerCase()}`, o.link),
            source_type: "reddit", // Social feed channel
            title: `${platform}: ${o.title}`,
            content: (o.snippet ?? o.title).slice(0, 800),
            url: o.link,
            author: platform,
            estimated_reach: 45000,
            published_at: parseSerperRelativeDate(o.date),
            content_kind: "post",
          });
        }
      } catch {
        // Non-blocking
      }
    })(),
  ]);

  return items;
}

/**
 * 4. Custom RSS Feeds, YouTube Channel RSS & Instagram/Facebook RSS Bridges (RSS.app, FetchRSS)
 */
export async function fetchCustomRssAndBridges(
  feedUrls: string[],
  allKeywords: string[],
  limitPerFeed = 6
): Promise<RawIngestedItem[]> {
  const items: RawIngestedItem[] = [];
  const lowerKws = allKeywords.map((k) => k.toLowerCase()).filter(Boolean);

  await Promise.allSettled(
    feedUrls.slice(0, 6).map(async (url) => {
      try {
        const lowerUrl = url.toLowerCase();
        const isYouTubeFeed = lowerUrl.includes("youtube.com/feeds/videos.xml");
        const isSocialBridge =
          lowerUrl.includes("rss.app") ||
          lowerUrl.includes("fetchrss") ||
          lowerUrl.includes("instagram") ||
          lowerUrl.includes("facebook");

        const feed = await rssParser.parseURL(url);
        let matched = 0;

        for (const entry of feed.items ?? []) {
          if (matched >= limitPerFeed) break;
          if (!entry.title || !entry.link) continue;

          const linkLower = entry.link.toLowerCase();
          const isIgPost = linkLower.includes("instagram.com");
          const isFbPost = linkLower.includes("facebook.com");

          if (!isYouTubeFeed && !isSocialBridge && !isIgPost && !isFbPost) {
            const hay =
              `${entry.title} ${entry.contentSnippet ?? ""}`.toLowerCase();
            if (
              lowerKws.length > 0 &&
              !lowerKws.some((kw) => hay.includes(kw))
            ) {
              continue;
            }
          }

          matched += 1;

          const sourceType: RawIngestedItem["source_type"] = isYouTubeFeed
            ? "youtube"
            : isSocialBridge || isIgPost || isFbPost
            ? "reddit"
            : "news_rss";

          const prefix = isYouTubeFeed
            ? "yt-rss"
            : isIgPost
            ? "ig-rss"
            : isFbPost
            ? "fb-rss"
            : "rss";

          const titlePrefix = isIgPost
            ? "Instagram: "
            : isFbPost
            ? "Facebook: "
            : "";

          items.push({
            external_id: makeExternalId(prefix, entry.guid ?? entry.link),
            source_type: sourceType,
            title: `${titlePrefix}${entry.title}`,
            content: (entry.contentSnippet ?? entry.title)
              .replace(/\s+/g, " ")
              .slice(0, 800),
            url: entry.link,
            author:
              entry.creator ??
              feed.title ??
              (isIgPost ? "Instagram" : isFbPost ? "Facebook" : "RSS Feed"),
            estimated_reach: isYouTubeFeed
              ? 60000
              : isIgPost || isFbPost
              ? 45000
              : estimateNewsReach(entry.link, feed.title ?? ""),
            published_at: entry.isoDate ?? new Date().toISOString(),
            content_kind: "post",
          });
        }
      } catch {
        // Ignore individual feed timeouts
      }
    })
  );

  return items;
}

/**
 * 5. Bluesky Public Search API (100% free, zero API key, latest first)
 */
export async function fetchBlueskySignals(
  keywords: string[],
  limit = 6
): Promise<RawIngestedItem[]> {
  const queries = keywords.slice(0, 2);
  const items: RawIngestedItem[] = [];

  await Promise.allSettled(
    queries.map(async (kw) => {
      try {
        const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(
          kw
        )}&sort=latest&limit=${limit}`;
        const res = await fetch(url, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) return;

        const data = (await res.json()) as {
          posts?: Array<{
            uri?: string;
            author?: { handle?: string };
            record?: { text?: string; createdAt?: string };
            likeCount?: number;
            repostCount?: number;
            replyCount?: number;
          }>;
        };

        for (const post of data.posts ?? []) {
          const text = post.record?.text?.trim();
          const handle = post.author?.handle;
          const uri = post.uri;
          if (!text || !handle || !uri) continue;

          const rkey = uri.split("/").pop() ?? "";
          const webUrl = `https://bsky.app/profile/${handle}/post/${rkey}`;
          const engagement =
            (post.likeCount ?? 0) +
            (post.repostCount ?? 0) * 3 +
            (post.replyCount ?? 0) * 2;
          const estimatedReach = Math.max(
            4000,
            Math.min(350000, (engagement + 1) * 220)
          );

          items.push({
            external_id: makeExternalId("bsky", uri),
            source_type: "reddit",
            title: `Bluesky (@${handle}): ${text.slice(0, 110)}${
              text.length > 110 ? "..." : ""
            }`,
            content: text.slice(0, 800),
            url: webUrl,
            author: `@${handle}`,
            estimated_reach: estimatedReach,
            published_at: post.record?.createdAt ?? new Date().toISOString(),
            content_kind: "post",
          });
        }
      } catch {
        // Non-blocking
      }
    })
  );

  return items;
}

/**
 * 6. Reddit Public Search JSON (date-scoped, latest first)
 */
export async function fetchRedditSignals(
  keywords: string[],
  dateRange: DateRange,
  limit = 6
): Promise<RawIngestedItem[]> {
  const query = keywords
    .slice(0, 2)
    .map((k) => (k.includes(" ") ? `"${k}"` : k))
    .join(" OR ");
  if (!query) return [];

  const tParam =
    dateRange === "24h" ? "day" : dateRange === "7d" ? "week" : "month";

  try {
    const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(
      query
    )}&sort=new&limit=${limit}&t=${tParam}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "AnantaSignalIntelligence/1.0 (by /u/ananta_bot)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      data?: {
        children?: Array<{
          data?: {
            id?: string;
            title?: string;
            selftext?: string;
            permalink?: string;
            subreddit_name_prefixed?: string;
            author?: string;
            score?: number;
            num_comments?: number;
            created_utc?: number;
          };
        }>;
      };
    };

    const out: RawIngestedItem[] = [];
    for (const child of data.data?.children ?? []) {
      const post = child.data;
      if (!post?.id || !post.title || !post.permalink) continue;
      const engagement = (post.score ?? 1) + (post.num_comments ?? 0) * 4;
      const estimatedReach = Math.max(5000, Math.min(500000, engagement * 120));
      out.push({
        external_id: `reddit-${post.id}`,
        source_type: "reddit",
        title: `${post.subreddit_name_prefixed ?? "r/all"}: ${post.title}`,
        content: (post.selftext || post.title).slice(0, 800),
        url: `https://www.reddit.com${post.permalink}`,
        author: post.author ? `u/${post.author}` : "Reddit",
        estimated_reach: estimatedReach,
        published_at: post.created_utc
          ? new Date(post.created_utc * 1000).toISOString()
          : new Date().toISOString(),
        content_kind: "post",
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * 7. Hacker News Algolia Search API — STRICT title-only + date cutoff
 */
export async function fetchHackerNewsSignals(
  keywords: string[],
  dateRange: DateRange,
  limit = 5
): Promise<RawIngestedItem[]> {
  const query = keywords[0];
  if (!query) return [];

  const cutoffSec = Math.floor(getCutoffMs(dateRange) / 1000);

  try {
    const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(
      query
    )}&tags=story&restrictSearchableAttributes=title&numericFilters=created_at_i>${cutoffSec}&hitsPerPage=${limit}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      hits?: Array<{
        objectID?: string;
        title?: string;
        url?: string;
        author?: string;
        points?: number;
        num_comments?: number;
        created_at?: string;
      }>;
    };

    const lowerQuery = query.toLowerCase();
    return (data.hits ?? [])
      .filter(
        (h) =>
          h.objectID &&
          h.title &&
          h.title.toLowerCase().includes(lowerQuery)
      )
      .map((h) => {
        const engagement = (h.points ?? 1) + (h.num_comments ?? 0) * 3;
        return {
          external_id: `hn-${h.objectID}`,
          source_type: "reddit" as const,
          title: `HN: ${h.title!}`,
          content: h.title!,
          url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
          author: h.author ? `hn/${h.author}` : "Hacker News",
          estimated_reach: Math.max(8000, Math.min(450000, engagement * 180)),
          published_at: h.created_at ?? new Date().toISOString(),
          content_kind: "post" as const,
        };
      });
  } catch {
    return [];
  }
}

/**
 * 8. GDELT 2.0 Doc API (date-scoped via timespan, latest first)
 */
export async function fetchGdeltSignals(
  keywords: string[],
  dateRange: DateRange,
  limit = 6
): Promise<RawIngestedItem[]> {
  const query = keywords[0];
  if (!query) return [];

  const timespan =
    dateRange === "24h" ? "24h" : dateRange === "7d" ? "7d" : "30d";

  try {
    const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(
      `"${query}" sourcelang:english`
    )}&mode=ArtList&timespan=${timespan}&maxrecords=${limit}&sort=DateDesc&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      articles?: Array<{
        url?: string;
        title?: string;
        domain?: string;
        seendate?: string;
      }>;
    };

    return (data.articles ?? [])
      .filter((a) => a.title && a.url)
      .map((a) => {
        let publishedIso = new Date().toISOString();
        if (a.seendate && /^\d{8}T\d{6}Z$/.test(a.seendate)) {
          const s = a.seendate;
          publishedIso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(
            6,
            8
          )}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z`;
        }
        return {
          external_id: makeExternalId("gdelt", a.url!),
          source_type: "gdelt" as const,
          title: a.title!,
          content: a.title!,
          url: a.url!,
          author: a.domain ?? "GDELT Wire",
          estimated_reach: estimateNewsReach(a.url!, a.domain ?? ""),
          published_at: publishedIso,
          content_kind: "post" as const,
        };
      });
  } catch {
    return [];
  }
}

/**
 * 9. YouTube Data API v3 — Latest Videos + Top Audience Comments (free 10k units/day)
 */
export async function fetchYouTubeVideosAndComments(
  keywords: string[],
  dateRange: DateRange,
  limit = 4
): Promise<RawIngestedItem[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  const query = keywords[0];
  if (!apiKey || !query) return [];

  const publishedAfter = new Date(getCutoffMs(dateRange)).toISOString();

  try {
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&publishedAfter=${encodeURIComponent(
      publishedAfter
    )}&maxResults=${limit}&q=${encodeURIComponent(query)}&key=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          description?: string;
          channelTitle?: string;
          publishedAt?: string;
        };
      }>;
    };

    const videos = (data.items ?? []).filter(
      (v) => v.id?.videoId && v.snippet?.title
    );

    const out: RawIngestedItem[] = videos.map((v) => ({
      external_id: `yt-${v.id!.videoId!}`,
      source_type: "youtube" as const,
      title: v.snippet!.title!,
      content: (v.snippet!.description || v.snippet!.title!).slice(0, 800),
      url: `https://www.youtube.com/watch?v=${v.id!.videoId!}`,
      author: v.snippet!.channelTitle ?? "YouTube",
      estimated_reach: 65000,
      published_at: v.snippet!.publishedAt ?? new Date().toISOString(),
      content_kind: "post" as const,
    }));

    // Fetch latest comments for the top 2 videos concurrently
    await Promise.allSettled(
      videos.slice(0, 2).map(async (v) => {
        const videoId = v.id!.videoId!;
        try {
          const cUrl = `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(
            videoId
          )}&order=time&maxResults=5&textFormat=plainText&key=${encodeURIComponent(
            apiKey
          )}`;
          const cRes = await fetch(cUrl, { signal: AbortSignal.timeout(2500) });
          if (!cRes.ok) return;
          const cData = (await cRes.json()) as {
            items?: Array<{
              id?: string;
              snippet?: {
                topLevelComment?: {
                  snippet?: {
                    textDisplay?: string;
                    authorDisplayName?: string;
                    likeCount?: number;
                    publishedAt?: string;
                  };
                };
              };
            }>;
          };

          for (const thread of cData.items ?? []) {
            const c = thread.snippet?.topLevelComment?.snippet;
            if (!thread.id || !c?.textDisplay) continue;
            const text = c.textDisplay.trim();
            out.push({
              external_id: `yt-comment-${thread.id}`,
              source_type: "youtube",
              title: `Comment on "${v.snippet!.title!.slice(0, 55)}": ${text.slice(0, 90)}`,
              content: text.slice(0, 800),
              url: `https://www.youtube.com/watch?v=${videoId}&lc=${thread.id}`,
              author: c.authorDisplayName ?? "YouTube Commenter",
              estimated_reach: Math.max(2500, (c.likeCount ?? 0) * 500),
              published_at: c.publishedAt ?? new Date().toISOString(),
              content_kind: "comment",
              parent_signal_id: `yt-${videoId}`,
            });
          }
        } catch {
          // Comments may be disabled on some videos
        }
      })
    );

    return out;
  } catch {
    return [];
  }
}

/**
 * Orchestrates all free & optional universal sources in parallel,
 * strictly filtered to dateRange and sorted latest first (published_at DESC).
 */
export async function fetchAllFreeSources({
  trackedKeywords,
  competitorKeywords,
  customRssUrls,
  dateRange = "7d",
}: {
  trackedKeywords: string[];
  competitorKeywords: string[];
  customRssUrls: string[];
  dateRange?: DateRange;
}): Promise<{
  items: RawIngestedItem[];
  sourceBreakdown: Record<string, number>;
}> {
  const brandTerms = trackedKeywords.filter(Boolean);
  const allTerms = [...brandTerms, ...competitorKeywords.slice(0, 2)].filter(
    Boolean
  );

  if (allTerms.length === 0 && customRssUrls.length === 0) {
    return { items: [], sourceBreakdown: {} };
  }

  const [
    gnews,
    bingNews,
    // serper, // Paused for now — uncomment to re-enable Serper.dev
    customRss,
    bluesky,
    reddit,
    hn,
    gdelt,
    youtube,
  ] = await Promise.all([
    fetchGoogleNewsRss(allTerms, dateRange, 8),
    fetchBingNewsRss(allTerms, 6),
    // fetchSerperUniversal(brandTerms, dateRange),
    fetchCustomRssAndBridges(customRssUrls, allTerms, 6),
    fetchBlueskySignals(brandTerms, 6),
    fetchRedditSignals(brandTerms, dateRange, 6),
    fetchHackerNewsSignals(brandTerms, dateRange, 5),
    fetchGdeltSignals(brandTerms, dateRange, 6),
    fetchYouTubeVideosAndComments(brandTerms, dateRange, 4),
  ]);
  const serper: RawIngestedItem[] = [];

  const cutoffMs = getCutoffMs(dateRange);
  const deduped = new Map<string, RawIngestedItem>();
  const seenTitles = new Set<string>();

  for (const item of [
    ...serper,
    ...youtube,
    ...customRss,
    ...bluesky,
    ...gnews,
    ...bingNews,
    ...reddit,
    ...hn,
    ...gdelt,
  ]) {
    const pubMs = new Date(item.published_at).getTime();
    if (!Number.isNaN(pubMs) && pubMs < cutoffMs) continue;

    const normTitle = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 60);
    if (!deduped.has(item.external_id) && !seenTitles.has(normTitle)) {
      deduped.set(item.external_id, item);
      seenTitles.add(normTitle);
    }
  }

  return {
    items: Array.from(deduped.values())
      .sort(
        (a, b) =>
          new Date(b.published_at).getTime() -
          new Date(a.published_at).getTime()
      )
      .slice(0, 40),
    sourceBreakdown: {
      google_news: gnews.length,
      bing_news: bingNews.length,
      serper_universal: serper.length,
      custom_rss_and_bridges: customRss.length,
      bluesky: bluesky.length,
      reddit: reddit.length,
      hacker_news: hn.length,
      gdelt: gdelt.length,
      youtube_and_comments: youtube.length,
    },
  };
}
