import { buildMacSearchUrl, normalizeMacItems, parseMacItems } from "../../integrations/sources/maccmsJsonAdapter";
import type { SearchDependencies, SearchResult } from "../../integrations/sources/types";

type SearchResultEnrichmentPatch = Pick<SearchResult, "rating" | "doubanUrl" | "doubanId">;

type SearchResultEnricher = (
  result: SearchResult,
) => Promise<SearchResultEnrichmentPatch | void> | SearchResultEnrichmentPatch | void;

interface SearchInput extends SearchDependencies {
  enrichSearchResult?: SearchResultEnricher;
}

export async function handleSearch(input: SearchInput): Promise<SearchResult[]> {
  const sourceResults = await Promise.all(
    input.sources
      .filter((source) => source.api_type === "maccms_vod_json")
      .map(async (source) => {
        try {
          const payload = await input.fetchJson(buildMacSearchUrl(source, input.keyword));
          const items = parseMacItems(payload.list);
          return normalizeMacItems(source.id, items);
        } catch {
          return [] as SearchResult[];
        }
      }),
  );

  const results = sourceResults.flat();

  if (!input.enrichSearchResult) {
    return results;
  }

  const enriched = await Promise.all(
    results.map(async (result) => {
      try {
        const patch = await input.enrichSearchResult?.(result);
        return patch ? { ...result, ...patch } : result;
      } catch {
        return result;
      }
    }),
  );

  return enriched;
}
