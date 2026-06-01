import type { Env } from "./env";
import { login } from "./features/admin/login";
import { handleAdminSources } from "./features/admin/sources";
import { collectDetailEpisodes, handleDetail } from "./features/detail/detailHandler";
import { buildPlayPayload, extractDirectMediaFromHtml, resolvePlayPayload } from "./features/play/playHandler";
import { handleSearch } from "./features/search/searchHandler";
import type { RankItem } from "./features/rank/rankHandler";
import { handleRank } from "./features/rank/rankHandler";
import { listEnabledSources } from "./db/repositories/sourceRepository";
import {
  buildDoubanDetailSupplement,
  fetchDoubanAnnualEntries,
  fetchDoubanTop250,
  fetchDoubanTop250Detail,
} from "./integrations/douban/doubanApi";
import { enrichSearchResult } from "./integrations/douban/doubanService";
import type { SearchResult } from "./integrations/sources/types";
import { verifyAdminToken } from "./lib/auth";
import { json } from "./lib/http";
import type { SourceSite } from "./db/repositories/sourceRepository";

export interface SearchRouteResponse {
  ok: true;
  keyword: string;
  items: SearchResult[];
}

export interface RankRouteResponse {
  ok: true;
  category: string;
  type: string;
  items: RankItem[];
  degraded: boolean;
  failedSources: number;
}

export interface AnnualRouteResponse {
  ok: true;
  year: number;
  title: string;
  items: SearchResult[];
}

export interface Top250RouteResponse {
  ok: true;
  title: string;
  description: string;
  total: number;
  updatedAt: string | null;
  heroColor: string | null;
  cover: string | null;
  headerBackground: string | null;
  headerForeground: string | null;
  items: Array<{
    doubanId: string;
    rank: number;
    title: string;
    year: string;
    rating: string | null;
    ratingCount: number;
    summary: string;
    poster: string | null;
    doubanUrl: string;
    playable: boolean;
  }>;
}

export interface Top250DetailRouteResponse {
  ok: true;
  item: Awaited<ReturnType<typeof fetchDoubanTop250Detail>>;
}

const TOP250_CACHE_HEADERS = {
  "cache-control": "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800",
};
const TOP250_LIST_FILE_KEY = "douban:top250:file/list.json";
const TOP250_DETAIL_FILE_PREFIX = "douban:top250:file/detail/";

function top250DetailFileKey(doubanId: string): string {
  return `${TOP250_DETAIL_FILE_PREFIX}${doubanId}.json`;
}

async function readOrFetchTop250List(env: Env): Promise<Top250RouteResponse> {
  if (env.CACHE) {
    const cached = await env.CACHE.get<Top250RouteResponse>(TOP250_LIST_FILE_KEY, { type: "json" });
    if (cached) {
      return cached;
    }
  }

  const payload: Top250RouteResponse = {
    ok: true,
    ...(await fetchDoubanTop250()),
  };

  if (env.CACHE) {
    await env.CACHE.put(TOP250_LIST_FILE_KEY, JSON.stringify(payload));
  }

  return payload;
}

async function readOrFetchTop250Detail(env: Env, doubanId: string): Promise<Top250DetailRouteResponse> {
  if (env.CACHE) {
    const cached = await env.CACHE.get<Top250DetailRouteResponse>(top250DetailFileKey(doubanId), { type: "json" });
    if (cached) {
      return cached;
    }
  }

  const payload: Top250DetailRouteResponse = {
    ok: true,
    item: await fetchDoubanTop250Detail(doubanId),
  };

  if (env.CACHE) {
    await env.CACHE.put(top250DetailFileKey(doubanId), JSON.stringify(payload));
  }

  return payload;
}

function buildSourceRequestInit(source?: SourceSite): RequestInit | undefined {
  if (!source) {
    return undefined;
  }

  const headers = new Headers();
  headers.set(
    "user-agent",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
  );
  headers.set("accept", "application/json,text/plain,*/*");

  try {
    const parsed = JSON.parse(source.headers_json || "{}") as Record<string, unknown>;
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string" && value.trim().length > 0) {
        headers.set(key, value);
      }
    }
  } catch {
    // Ignore malformed per-source header config and continue with defaults.
  }

  return { headers };
}

function buildCorsProxyHeaders(contentType: string | null, cacheControl: string | null): Headers {
  const headers = new Headers();
  headers.set("access-control-allow-origin", "*");
  headers.set("cache-control", cacheControl ?? "public, max-age=86400");
  if (contentType) {
    headers.set("content-type", contentType);
  }
  return headers;
}

function inferProxyContentType(targetUrl: URL, upstreamContentType: string | null): string | null {
  const normalizedContentType = upstreamContentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (upstreamContentType && normalizedContentType !== "application/octet-stream") {
    return upstreamContentType;
  }

  const pathname = targetUrl.pathname.toLowerCase();
  if (pathname.endsWith(".mp3")) {
    return "audio/mpeg";
  }

  if (pathname.endsWith(".m4a")) {
    return "audio/mp4";
  }

  if (pathname.endsWith(".aac")) {
    return "audio/aac";
  }

  if (pathname.endsWith(".mp4")) {
    return "video/mp4";
  }

  if (pathname.endsWith(".webm")) {
    return "video/webm";
  }

  return upstreamContentType;
}

function isProxyMediaUrl(targetUrl: URL): boolean {
  return /\.(mp3|m4a|aac|mp4|webm)$/i.test(targetUrl.pathname);
}

function normalizeTitle(value: string): string {
  return value.replace(/[·:：\-—_().,，。!?！？/\\'"\s]/g, "").trim().toLowerCase();
}

function parseYear(value?: string | null): string {
  const match = value?.match(/\d{4}/);
  return match?.[0] ?? "";
}

function lineLooksDirect(lineName: string): boolean {
  return /(m3u8|mp4|直连|在线播放|云播|ffm3u8|bfzy|量子)/i.test(lineName);
}

function lineLooksRemoved(lineName: string): boolean {
  return /(feifan|非凡)/i.test(lineName);
}

function buildSourceActorItems(actors?: string): Array<{
  id: string;
  name: string;
  role?: string;
  avatar: string | null;
  doubanUrl: string | null;
}> {
  return (actors ?? "")
    .split(/[\/,，、|]/)
    .map((name) => name.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((name, index) => ({
      id: `source-actor-${index}-${encodeURIComponent(name)}`,
      name,
      avatar: null,
      doubanUrl: null,
    }));
}

function sanitizeEpisodeHeading(input: { title: string; episodeName: string }): string {
  const normalizedEpisode = input.episodeName.trim();
  if (!normalizedEpisode) {
    return input.title;
  }

  if (/^(hd|bd|国语|粤语|中字|超清|蓝光)/i.test(normalizedEpisode)) {
    return input.title;
  }

  return normalizedEpisode;
}

async function searchAcrossSources(input: {
  env: Env;
  keyword: string;
  sources: SourceSite[];
}): Promise<SearchResult[]> {
  return handleSearch({
    keyword: input.keyword,
    sources: input.sources,
    fetchJson: async (url, init) => {
      const source = input.sources.find((candidate) => url.startsWith(candidate.base_url));
      const sourceInit = buildSourceRequestInit(source);
      const response = await fetch(url, {
        ...sourceInit,
        ...init,
        headers: init?.headers ?? sourceInit?.headers,
      });

      if (!response.ok) {
        throw new Error(`Search request failed with status ${response.status}`);
      }

      return (await response.json()) as { list?: unknown };
    },
    enrichSearchResult: (result) => enrichSearchResult(input.env, result),
  });
}

async function findPlayableSourceMatch(input: {
  env: Env;
  title: string;
  year?: string | null;
  sources: SourceSite[];
}): Promise<SearchResult | null> {
  const keyword = input.title.trim();
  if (!keyword) {
    return null;
  }

  const results = await searchAcrossSources({
    env: input.env,
    keyword,
    sources: input.sources,
  });

  const normalizedTarget = normalizeTitle(keyword);
  const targetYear = parseYear(input.year);

  const bestMatch = results
    .map((result) => {
      const normalizedResultTitle = normalizeTitle(result.title);
      let score = 0;

      if (normalizedResultTitle === normalizedTarget) {
        score += 100;
      } else if (
        normalizedResultTitle.includes(normalizedTarget) ||
        normalizedTarget.includes(normalizedResultTitle)
      ) {
        score += 70;
      }

      if (targetYear && parseYear(result.year) === targetYear) {
        score += 20;
      }

      return { result, score };
    })
    .sort((left, right) => right.score - left.score)[0];

  if (!bestMatch || bestMatch.score < 70) {
    return null;
  }

  return bestMatch.result;
}

async function buildAnnualPayload(input: {
  env: Env;
  year: number;
  sources: SourceSite[];
}): Promise<AnnualRouteResponse> {
  const annual = await fetchDoubanAnnualEntries(input.year);
  const items: SearchResult[] = [];

  for (const entry of annual.items.slice(0, 12)) {
    const matched = await findPlayableSourceMatch({
      env: input.env,
      title: entry.title,
      year: entry.year,
      sources: input.sources,
    });

    if (!matched) {
      continue;
    }

    items.push({
      ...matched,
      title: entry.title,
      poster: entry.poster ?? matched.poster,
      year: entry.year || matched.year,
      summary: matched.summary || entry.summary,
      rating: entry.rating ?? matched.rating,
      doubanUrl: entry.doubanUrl,
      doubanId: entry.doubanId,
      type: matched.type || entry.sectionTitle,
    });
  }

  return {
    ok: true,
    year: annual.year,
    title: annual.title,
    items,
  };
}

async function resolveParserPage(parserUrl: string, depth = 0): Promise<string | null> {
  if (depth > 2) {
    return null;
  }

  const response = await fetch(parserUrl, {
    headers: {
      "user-agent": "Mozilla/5.0",
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
  });

  if (!response.ok) {
    return null;
  }

  const html = await response.text();
  const extracted = extractDirectMediaFromHtml(html);
  if (extracted) {
    if (/\.(m3u8|mp4)(?:[?#]|$)/i.test(extracted)) {
      return extracted;
    }

    return resolveParserPage(extracted, depth + 1);
  }

  const iframeMatch = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeMatch?.[1]) {
    const iframeUrl = new URL(iframeMatch[1], parserUrl).toString();
    return resolveParserPage(iframeUrl, depth + 1);
  }

  return null;
}

export async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  async function authorizeAdmin(): Promise<boolean> {
    const header = request.headers.get("authorization");
    if (!header || !header.startsWith("Bearer ")) {
      return false;
    }

    const token = header.slice("Bearer ".length).trim();
    return (await verifyAdminToken(token, env.ADMIN_SESSION_SECRET)) != null;
  }

  if (pathname === "/api/health") {
    return json({ ok: true });
  }

  if (pathname === "/api/search" && request.method === "GET") {
    const keyword = url.searchParams.get("q") ?? "";
    let items: SearchResult[] = [];
    let debugError: string | null = null;

    try {
      const sources = await listEnabledSources(env);
      items = await searchAcrossSources({
        env,
        keyword,
        sources,
      });
    } catch (error) {
      debugError = error instanceof Error ? error.message : "Search upstream failure";
      items = [];
    }

    return json({
      ok: true,
      keyword,
      items,
      ...(debugError ? { debugError } : {}),
    } satisfies SearchRouteResponse);
  }

  if (pathname === "/api/annual" && request.method === "GET") {
    const requestedYear = Number(url.searchParams.get("year") ?? "");
    const year = Number.isInteger(requestedYear) ? requestedYear : 2025;
    const cacheKey = `annual:${year}`;

    if (env.CACHE) {
      const cached = await env.CACHE.get<AnnualRouteResponse>(cacheKey, { type: "json" });
      if (cached) {
        return json(cached);
      }
    }

    const sources = await listEnabledSources(env);
    const payload = await buildAnnualPayload({
      env,
      year,
      sources,
    });

    if (env.CACHE) {
      await env.CACHE.put(cacheKey, JSON.stringify(payload), {
        expirationTtl: 1800,
      });
    }

    return json(payload);
  }

  if (pathname === "/api/top250" && request.method === "GET") {
    return json(await readOrFetchTop250List(env), { headers: TOP250_CACHE_HEADERS });
  }

  if (pathname.startsWith("/api/top250/") && request.method === "GET") {
    const doubanId = pathname.slice("/api/top250/".length).trim();
    if (!/^\d+$/.test(doubanId)) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    return json(await readOrFetchTop250Detail(env, doubanId), { headers: TOP250_CACHE_HEADERS });
  }

  if (pathname === "/api/image" && request.method === "GET") {
    const rawUrl = url.searchParams.get("url") ?? "";
    if (!rawUrl.trim()) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    try {
      const imageUrl = new URL(rawUrl);
      if (!/(^|\.)doubanio\.com$/i.test(imageUrl.hostname) && !/(^|\.)douban\.com$/i.test(imageUrl.hostname)) {
        return json({ ok: false, error: "Bad Request" }, { status: 400 });
      }

      const proxyRequestHeaders = new Headers();
      proxyRequestHeaders.set(
        "user-agent",
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
      );
      proxyRequestHeaders.set("referer", "https://movie.douban.com/");
      proxyRequestHeaders.set("accept", request.headers.get("accept") ?? "*/*");

      const requestedRange = request.headers.get("range");
      if (requestedRange) {
        proxyRequestHeaders.set("range", requestedRange);
      } else if (isProxyMediaUrl(imageUrl)) {
        proxyRequestHeaders.set("range", "bytes=0-1048575");
      }

      const response = await fetch(imageUrl.toString(), {
        headers: proxyRequestHeaders,
      });

      if (!response.ok || response.body == null) {
        return json({ ok: false, error: "Upstream Error" }, { status: 502 });
      }

      const proxyResponseHeaders = buildCorsProxyHeaders(
        inferProxyContentType(imageUrl, response.headers.get("content-type")),
        response.headers.get("cache-control"),
      );

      for (const headerName of ["accept-ranges", "content-length", "content-range", "etag", "last-modified"]) {
        const value = response.headers.get(headerName);
        if (value) {
          proxyResponseHeaders.set(headerName, value);
        }
      }

      return new Response(response.body, {
        status: response.status,
        headers: proxyResponseHeaders,
      });
    } catch {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }
  }

  if (pathname === "/api/detail" && request.method === "GET") {
    const vodId = url.searchParams.get("vodId") ?? "";
    const sourceIdParam = url.searchParams.get("sourceId");
    const sourceId = sourceIdParam == null || sourceIdParam.length === 0 ? undefined : Number(sourceIdParam);

    if (vodId.trim().length === 0) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    if (sourceIdParam != null && sourceIdParam.length > 0 && !Number.isInteger(sourceId)) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    try {
      const sources = await listEnabledSources(env);
      const result = await handleDetail({
        vodId,
        sourceId,
        sources,
        fetchJson: async (input) => {
          const source = sources.find((candidate) => input.startsWith(candidate.base_url));
          const response = await fetch(input, buildSourceRequestInit(source));

          if (!response.ok) {
            throw new Error(`Detail request failed with status ${response.status}`);
          }

          return (await response.json()) as { list?: unknown };
        },
      });

      if (result.kind === "ok" && result.item != null) {
        let enriched = {
          rating: result.item.rating ?? null,
          doubanUrl: result.item.doubanUrl ?? null,
        };
        let doubanSupplement: Awaited<ReturnType<typeof buildDoubanDetailSupplement>> = null;

        try {
          enriched = await enrichSearchResult(env, {
            sourceId: result.item.sourceId ?? sourceId ?? 0,
            vodId,
            title: result.item.title,
            poster: result.item.poster ?? "",
            year: result.item.year ?? "",
            area: result.item.area ?? "",
            type: result.item.type ?? "",
            summary: result.item.summary,
            rating: result.item.rating ?? null,
            doubanUrl: result.item.doubanUrl ?? null,
          });
        } catch {
          // Keep the detail payload usable even when Douban enrichment fails.
        }

        try {
          doubanSupplement = await buildDoubanDetailSupplement({
            title: result.item.title,
            year: result.item.year ?? "",
            doubanUrl: enriched.doubanUrl,
          });
        } catch {
          // Keep the detail payload usable even when Douban credits enrichment fails.
        }

        const playableLines = result.item.lines.filter((line) => !lineLooksRemoved(line.name));
        const sortedLines = [...playableLines].sort((left, right) => {
          const leftDirect = lineLooksDirect(left.name);
          const rightDirect = lineLooksDirect(right.name);
          if (leftDirect === rightDirect) {
            return 0;
          }
          return leftDirect ? -1 : 1;
        });
        const doubanActorItems =
          doubanSupplement?.actors.map((actor) => ({
            id: actor.id,
            name: actor.name,
            role: actor.role,
            avatar: actor.avatar,
            doubanUrl: actor.doubanUrl,
          })) ?? [];
        const sourceActorItems = buildSourceActorItems(result.item.actors);
        const actorItems = doubanActorItems.length > 0 ? doubanActorItems : sourceActorItems;

        return json({
          ok: true,
          item: {
            ...result.item,
            rating: doubanSupplement?.rating ?? enriched.rating,
            doubanUrl: doubanSupplement?.doubanUrl ?? enriched.doubanUrl,
            doubanId: doubanSupplement?.doubanId ?? null,
            actors:
              doubanSupplement?.actors
                .map((actor) => actor.name)
                .filter(Boolean)
                .join(" / ") || result.item.actors,
            actorItems,
            lines: sortedLines,
          },
        });
      }

      if (result.kind === "not_found") {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      return json({ ok: false, error: "Upstream Error", debugError: "Detail backend failure" }, { status: 502 });
    } catch (error) {
      return json(
        {
          ok: false,
          error: "Upstream Error",
          debugError: error instanceof Error ? error.message : "Detail upstream failure",
        },
        { status: 502 },
      );
    }
  }

  if (pathname === "/api/play" && request.method === "GET") {
    const vodId = url.searchParams.get("vodId") ?? "";
    const sourceIdParam = url.searchParams.get("sourceId");
    const episodeId = url.searchParams.get("episodeId") ?? "";
    const episodeNumber = Number(url.searchParams.get("ep") ?? "");
    const lineNumber = Number(url.searchParams.get("line") ?? "");
    const sourceId = sourceIdParam == null || sourceIdParam.length === 0 ? undefined : Number(sourceIdParam);

    if (
      vodId.trim().length === 0 ||
      sourceIdParam == null ||
      sourceIdParam.trim().length === 0 ||
      (episodeId.trim().length === 0 && (!Number.isInteger(episodeNumber) || episodeNumber <= 0))
    ) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    if (!Number.isInteger(sourceId)) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    try {
      const sources = await listEnabledSources(env);
      const detailResult = await handleDetail({
        vodId,
        sourceId,
        sources,
        fetchJson: async (input) => {
          const source = sources.find((candidate) => input.startsWith(candidate.base_url));
          const response = await fetch(input, buildSourceRequestInit(source));

          if (!response.ok) {
            throw new Error(`Play request failed with status ${response.status}`);
          }

          return (await response.json()) as { list?: unknown };
        },
      });

      if (detailResult.kind !== "ok" || detailResult.item == null) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      const episodes = collectDetailEpisodes(detailResult.item);
      const visibleLines = detailResult.item.lines.filter((line) => !lineLooksRemoved(line.name));
      const scopedEpisodes =
        Number.isInteger(lineNumber) && lineNumber > 0
          ? (visibleLines[lineNumber - 1]?.episodes ?? []).map((episode) => ({
              episodeId: episode.episodeId,
              name: episode.name,
              url: episode.url,
            }))
          : episodes;

      const resolvedEpisodeId =
        episodeId.trim().length > 0
          ? episodeId
          : scopedEpisodes[Math.max(0, episodeNumber - 1)]?.episodeId ?? "";

      const item = resolvePlayPayload({
        title: detailResult.item.title,
        episodeId: resolvedEpisodeId,
        episodes,
      });

      if (item == null) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      const normalizedEpisodeName = sanitizeEpisodeHeading({
        title: detailResult.item.title,
        episodeName: item.episodeName,
      });

      if (!item.direct) {
        try {
          const resolved = await resolveParserPage(item.url, 0);
          if (resolved) {
            return json({
              ok: true,
              item: buildPlayPayload({
                title: detailResult.item.title,
                episodeName: normalizedEpisodeName,
                url: resolved,
              }),
            });
          }
        } catch {
          // Keep the original unresolved parser-page response.
        }
      }

      return json({
        ok: true,
        item: {
          ...item,
          title: detailResult.item.title,
          episodeName: normalizedEpisodeName,
        },
      });
    } catch (error) {
      return json(
        {
          ok: false,
          error: "Upstream Error",
          debugError: error instanceof Error ? error.message : "Play upstream failure",
        },
        { status: 502 },
      );
    }
  }

  if (pathname === "/api/rank" && request.method === "GET") {
    const category = url.searchParams.get("category") ?? "";
    const type = url.searchParams.get("type") ?? "";
    const cacheKey = `rank:${category}:${type}`;

    if (env.CACHE) {
      const cached = await env.CACHE.get<RankRouteResponse>(cacheKey, { type: "json" });
      if (cached) {
        return json(cached);
      }
    }

    try {
      const sources = await listEnabledSources(env);
      const result = await handleRank({
        category,
        type,
        sources,
        fetchJson: async (input) => {
          const source = sources.find((candidate) => input.startsWith(candidate.base_url));
          const response = await fetch(input, buildSourceRequestInit(source));

          if (!response.ok) {
            throw new Error(`Rank request failed with status ${response.status}`);
          }

          return (await response.json()) as { list?: unknown };
        },
      });

      const payload: RankRouteResponse = {
        ok: true,
        category,
        type,
        items: result.items,
        degraded: result.degraded,
        failedSources: result.failedSources,
      };

      if (env.CACHE) {
        await env.CACHE.put(cacheKey, JSON.stringify(payload), {
          expirationTtl: 600,
        });
      }

      return json(payload);
    } catch (error) {
      const payload: RankRouteResponse = {
        ok: true,
        category,
        type,
        items: [],
        degraded: true,
        failedSources: 0,
        ...(error instanceof Error ? { debugError: error.message } : {}),
      };

      return json(payload);
    }
  }

  if (pathname === "/api/admin/login" && request.method === "POST") {
    return login(request, env);
  }

  if (pathname === "/api/admin/top250-cache" && request.method === "POST") {
    if (!(await authorizeAdmin())) {
      return json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const rawLimit = Number(url.searchParams.get("limit") ?? "25");
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(250, Math.floor(rawLimit))) : 25;
    const list = await readOrFetchTop250List(env);
    const targetIds = list.items.slice(0, limit).map((item) => item.doubanId);
    const results: Array<{ doubanId: string; ok: boolean; error?: string }> = [];

    for (const doubanId of targetIds) {
      try {
        await readOrFetchTop250Detail(env, doubanId);
        results.push({ doubanId, ok: true });
      } catch (error) {
        results.push({
          doubanId,
          ok: false,
          error: error instanceof Error ? error.message : "Unknown Error",
        });
      }
    }

    return json({
      ok: true,
      cachedList: true,
      requested: targetIds.length,
      cached: results.filter((item) => item.ok).length,
      failed: results.filter((item) => !item.ok),
    });
  }

  if (pathname === "/api/admin/sources" || pathname.startsWith("/api/admin/sources/")) {
    if (!(await authorizeAdmin())) {
      return json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const sourcePath = pathname === "/api/admin/sources" ? "" : pathname.slice("/api/admin/sources/".length);
    const sourceIdPart = sourcePath.split("/")[0] ?? "";
    const sourceId = sourceIdPart.length === 0 ? undefined : Number(sourceIdPart);

    if (sourceIdPart.length > 0 && !Number.isInteger(sourceId)) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    return handleAdminSources(request, env, sourceId);
  }

  return json({ ok: false, error: "Not Found" }, { status: 404 });
}
