import { normalizeMacItems, parseMacItems } from "../../integrations/sources/maccmsJsonAdapter";
import type { SourceSite } from "../../db/repositories/sourceRepository";

export interface RankItem {
  sourceId: number;
  vodId: string;
  title: string;
  poster: string;
  year: string;
  area: string;
  type: string;
  summary: string;
  rating: string | null;
  doubanUrl: string | null;
  doubanId?: string | null;
}

export interface RankQuery {
  category: string;
  type: string;
}

export interface RankResult {
  items: RankItem[];
  degraded: boolean;
  failedSources: number;
}

interface RankDependencies extends RankQuery {
  sources: SourceSite[];
  fetchJson: (url: string) => Promise<{ list?: unknown }>;
}

type RankCategory = "movie" | "tv" | "animation";

const CATEGORY_KEYWORDS: Record<RankCategory, readonly string[]> = {
  movie: ["电影", "动作", "喜剧", "爱情", "科幻", "惊悚", "战争", "剧情", "犯罪", "悬疑", "冒险", "奇幻", "movie", "film"],
  tv: ["剧", "连续", "短剧", "韩剧", "美剧", "港剧", "台剧", "日剧", "电视剧", "综艺", "tv", "series", "drama", "show"],
  animation: ["动漫", "动画", "番", "anime", "animation", "animated"],
};

function normalizeCategory(category: string): RankCategory | null {
  const value = category.trim().toLowerCase();
  if (value === "movie" || value === "tv" || value === "animation") {
    return value;
  }

  return null;
}

function normalizeCategoryText(value: string): string {
  return value.replace(/\s+/g, "").toLowerCase();
}

function inferCategory(item: RankItem): RankCategory | null {
  const haystack = normalizeCategoryText([item.type, item.title, item.summary].filter(Boolean).join(" "));
  if (!haystack) {
    return null;
  }

  if (CATEGORY_KEYWORDS.animation.some((keyword) => haystack.includes(keyword))) {
    return "animation";
  }

  if (CATEGORY_KEYWORDS.tv.some((keyword) => haystack.includes(keyword))) {
    return "tv";
  }

  if (CATEGORY_KEYWORDS.movie.some((keyword) => haystack.includes(keyword))) {
    return "movie";
  }

  return null;
}

function filterRankItemsByCategory(items: RankItem[], category: string): RankItem[] {
  const normalizedCategory = normalizeCategory(category);
  if (!normalizedCategory) {
    return items;
  }

  const classified = items.filter((item) => inferCategory(item) === normalizedCategory);
  if (classified.length > 0) {
    return classified;
  }

  return items;
}

function dedupeRankItems(items: RankItem[]): RankItem[] {
  const seen = new Set<string>();
  const deduped: RankItem[] = [];

  for (const item of items) {
    const key = `${item.sourceId}:${item.vodId}:${item.title.trim().toLowerCase()}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(item);
  }

  return deduped;
}

function buildMacRankUrl(source: SourceSite, category: string, type: string): string {
  const url = new URL(source.rank_path, source.base_url);
  url.searchParams.set("ac", "detail");

  if (category.trim().length > 0) {
    url.searchParams.set("class", category);
  }

  if (type.trim().length > 0) {
    url.searchParams.set("t", type);
  }

  return url.toString();
}

function buildMacRankFallbackUrl(source: SourceSite): string {
  const url = new URL(source.rank_path, source.base_url);
  url.searchParams.set("ac", "detail");
  url.searchParams.set("pg", "1");
  return url.toString();
}

export async function handleRank(input: RankDependencies): Promise<RankResult> {
  const results: RankItem[] = [];
  let failedSources = 0;

  for (const source of input.sources) {
    if (source.api_type !== "maccms_vod_json") {
      continue;
    }

    try {
      const payload = await input.fetchJson(buildMacRankUrl(source, input.category, input.type));
      let items = parseMacItems(payload.list);
      if (items.length === 0) {
        const fallbackPayload = await input.fetchJson(buildMacRankFallbackUrl(source));
        items = parseMacItems(fallbackPayload.list);
      }

      const normalizedItems = normalizeMacItems(source.id, items);
      const filteredItems = filterRankItemsByCategory(normalizedItems, input.category);
      results.push(...dedupeRankItems(filteredItems));
    } catch {
      failedSources += 1;
      continue;
    }
  }

  return {
    items: dedupeRankItems(results),
    degraded: failedSources > 0,
    failedSources,
  };
}
