import type { SourceSite } from "../../db/repositories/sourceRepository";
import type { DetailPayload, DetailLine, DetailEpisode } from "../../features/detail/detailHandler";
import type { SearchResult } from "./types";

interface MacItem {
  vod_id: number | string;
  vod_name?: string;
  vod_pic?: string;
  vod_year?: string;
  vod_area?: string;
  type_name?: string;
  vod_content?: string;
  vod_remarks?: string;
}

interface MacDetailItem extends MacItem {
  vod_play_from?: string;
  vod_play_url?: string;
  vod_actor?: string;
  vod_director?: string;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function stripHtml(value: string | undefined): string {
  if (!value) {
    return "";
  }

  return decodeEntities(value)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isMacItem(value: unknown): value is MacItem {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const item = value as Record<string, unknown>;
  return typeof item.vod_id === "number" || typeof item.vod_id === "string";
}

export function buildMacSearchUrl(source: SourceSite, keyword: string): string {
  const url = new URL(source.search_path, source.base_url);
  url.searchParams.set("ac", "detail");
  url.searchParams.set("wd", keyword);
  return url.toString();
}

export function buildMacDetailUrl(source: SourceSite, vodId: string): string {
  const url = new URL(source.detail_path, source.base_url);
  url.searchParams.set("ac", "detail");
  url.searchParams.set("ids", vodId);
  return url.toString();
}

export function parseMacItems(items: unknown): MacItem[] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item, index) => {
    if (!isMacItem(item)) {
      throw new Error(`Invalid macCMS search item at index ${index}`);
    }

    return item;
  });
}

export function normalizeMacItems(sourceId: number, items: MacItem[]): SearchResult[] {
  return items.map((item) => ({
    sourceId,
    vodId: String(item.vod_id),
    title: item.vod_name ?? "",
    poster: item.vod_pic ?? "",
    year: item.vod_year ?? "",
    area: item.vod_area ?? "",
    type: item.type_name ?? "",
    summary: stripHtml(item.vod_content),
    rating: null,
    doubanUrl: null,
  }));
}

function splitMacLines(value: string): string[] {
  return value
    .split("$$$")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

function buildMacEpisodeId(lineName: string, episodeName: string, url: string): string {
  return [lineName.trim(), episodeName.trim(), url.trim()].join("::");
}

function parseMacEpisodes(value: string, lineName: string): DetailEpisode[] {
  return value
    .split("#")
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0)
    .map((chunk, episodeIndex) => {
      const [name = "", url = ""] = chunk.split("$", 2);

      return {
        name: name.trim(),
        url: url.trim(),
        episodeId: buildMacEpisodeId(lineName, name, url),
        metadata: {
          lineName,
          episodeIndex,
        },
      };
    })
    .filter((episode) => episode.url.length > 0);
}

export function parseMacDetailItems(items: unknown): MacDetailItem[] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item, index) => {
    if (!isMacItem(item)) {
      throw new Error(`Invalid macCMS detail item at index ${index}`);
    }

    return item as MacDetailItem;
  });
}

export function normalizeMacDetail(source: SourceSite, vodId: string, item: MacDetailItem): DetailPayload {
  const lines: DetailLine[] = [];
  const playFrom = item.vod_play_from?.trim() ?? "";
  const playUrls = item.vod_play_url?.trim() ?? "";
  const lineNames = playFrom.length > 0 ? splitMacLines(playFrom) : [];
  const lineUrls = playUrls.length > 0 ? splitMacLines(playUrls) : [];

  for (let index = 0; index < Math.max(lineNames.length, lineUrls.length); index += 1) {
    const lineName = lineNames[index] ?? `线路 ${index + 1}`;
    const episodes = parseMacEpisodes(lineUrls[index] ?? "", lineName);

    lines.push({
      name: lineName,
      sourceId: source.id,
      sourceName: source.name,
      metadata: {
        vodPlayFrom: lineName,
      },
      episodes: episodes.map((episode) => ({
        ...episode,
        sourceId: source.id,
        sourceName: source.name,
        metadata: {
          ...(episode.metadata ?? {}),
        },
      })),
    });
  }

  return {
    title: item.vod_name ?? "",
    summary: stripHtml(item.vod_content),
    poster: item.vod_pic ?? "",
    year: item.vod_year ?? "",
    area: item.vod_area ?? "",
    type: item.type_name ?? "",
    remarks: item.vod_remarks ?? "",
    actors: stripHtml(item.vod_actor),
    director: stripHtml(item.vod_director),
    lines,
    sourceId: source.id,
    sourceName: source.name,
    sourceApiType: source.api_type,
    vodId,
  };
}
