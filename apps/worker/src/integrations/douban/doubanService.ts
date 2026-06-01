import type { Env } from "../../env";
import { findDoubanCacheByTitleAndYear } from "../../db/repositories/doubanRepository";
import { searchDoubanSubject } from "./doubanApi";
import type { SearchResult } from "../sources/types";

export interface DoubanEnrichment {
  rating: string | null;
  doubanUrl: string | null;
  doubanId: string | null;
}

export async function enrichSearchResult(
  env: Env,
  result: SearchResult,
): Promise<DoubanEnrichment> {
  const cached = await findDoubanCacheByTitleAndYear(env, result.title, result.year);

  if (!cached) {
    const subject = await searchDoubanSubject({
      title: result.title,
      year: result.year,
    });

    if (subject) {
      return {
        rating: subject.rating ?? result.rating,
        doubanUrl: subject.doubanUrl,
        doubanId: subject.doubanId,
      };
    }

    return {
      rating: result.rating,
      doubanUrl: result.doubanUrl,
      doubanId: result.doubanId ?? null,
    };
  }

  const cachedDoubanId = cached.douban_url.match(/subject\/(\d+)/)?.[1] ?? result.doubanId ?? null;

  return {
    rating: cached.rating ?? result.rating,
    doubanUrl: cached.douban_url,
    doubanId: cachedDoubanId,
  };
}
