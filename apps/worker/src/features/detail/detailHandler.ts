import { buildMacDetailUrl, normalizeMacDetail, parseMacDetailItems } from "../../integrations/sources/maccmsJsonAdapter";
import type { SourceSite } from "../../db/repositories/sourceRepository";

export interface DetailPayload {
  title: string;
  summary: string;
  poster?: string;
  year?: string;
  area?: string;
  type?: string;
  remarks?: string;
  actors?: string;
  director?: string;
  rating?: string | null;
  doubanUrl?: string | null;
  doubanId?: string | null;
  actorItems?: DetailActor[];
  lines: Array<DetailLine>;
  sourceId?: number;
  sourceName?: string;
  sourceApiType?: string;
  vodId?: string;
}

export interface DetailActor {
  id: string;
  name: string;
  role?: string;
  avatar?: string | null;
  doubanUrl?: string | null;
}

export function collectDetailEpisodes(detail: DetailPayload): Array<{ episodeId: string; name: string; url: string }> {
  return detail.lines.flatMap((line) => line.episodes.map((episode) => ({
    episodeId: episode.episodeId,
    name: episode.name,
    url: episode.url,
  })));
}

export interface DetailLine {
  name: string;
  sourceId?: number;
  sourceName?: string;
  metadata?: Record<string, unknown>;
  episodes: Array<DetailEpisode>;
}

export interface DetailEpisode {
  name: string;
  url: string;
  episodeId: string;
  sourceId?: number;
  sourceName?: string;
  metadata?: Record<string, unknown>;
}

export interface DetailDependencies {
  vodId: string;
  sourceId?: number;
  sources: SourceSite[];
  fetchJson: (url: string) => Promise<{ list?: unknown }>;
}

export interface DetailLookupResult {
  kind: "ok" | "not_found" | "backend_failure";
  item?: DetailPayload;
}

export function buildEmptyDetail(): DetailPayload {
  return {
    title: "",
    summary: "",
    poster: "",
    year: "",
    area: "",
    type: "",
    remarks: "",
    actors: "",
    director: "",
    rating: null,
    doubanUrl: null,
    doubanId: null,
    actorItems: [],
    lines: [],
  };
}

export async function handleDetail(input: DetailDependencies): Promise<DetailLookupResult> {
  const sources = input.sourceId == null ? input.sources : input.sources.filter((source) => source.id === input.sourceId);
  let sawBackendFailure = false;

  for (const source of sources) {
    if (source.api_type !== "maccms_vod_json") {
      continue;
    }

    try {
      const payload = await input.fetchJson(buildMacDetailUrl(source, input.vodId));
      if (!Array.isArray(payload.list)) {
        sawBackendFailure = true;
        continue;
      }

      const items = parseMacDetailItems(payload.list);
      if (items.length > 0) {
        return {
          kind: "ok",
          item: normalizeMacDetail(source, input.vodId, items[0]),
        };
      }
    } catch {
      sawBackendFailure = true;
      continue;
    }
  }

  if (sawBackendFailure) {
    return { kind: "backend_failure" };
  }

  return { kind: "not_found" };
}
