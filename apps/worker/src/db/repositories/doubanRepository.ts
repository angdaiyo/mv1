import type { Env } from "../../env";

export interface DoubanCacheEntry {
  id: number;
  title: string;
  year: string | null;
  douban_url: string;
  rating: string | null;
  matched_name: string;
  updated_at: string;
}

export async function findDoubanCacheByTitleAndYear(
  env: Env,
  title: string,
  year?: string | null,
): Promise<DoubanCacheEntry | null> {
  const exactMatch = year?.trim()
    ? await env.DB.prepare(
        "SELECT id, title, year, douban_url, rating, matched_name, updated_at FROM douban_cache WHERE title = ? AND year = ? ORDER BY updated_at DESC, id DESC LIMIT 1",
      )
        .bind(title, year.trim())
        .first<DoubanCacheEntry>()
    : null;

  if (exactMatch) {
    return exactMatch;
  }

  const result = await env.DB.prepare(
    "SELECT id, title, year, douban_url, rating, matched_name, updated_at FROM douban_cache WHERE title = ? ORDER BY updated_at DESC, id DESC LIMIT 1",
  )
    .bind(title)
    .first<DoubanCacheEntry>();

  return result ?? null;
}
