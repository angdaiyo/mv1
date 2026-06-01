import type {
  DoubanAnnualPageResponse,
  DoubanCreditsResponse,
  DoubanInterestsResponse,
  DoubanSearchResponse,
  DoubanSubjectCollectionResponse,
  DoubanSubjectDetailResponse,
  DoubanSubjectPhotosResponse,
  DoubanSubjectTrailersResponse,
  DoubanSubjectVideosResponse,
} from "./types";

export interface DoubanActor {
  id: string;
  name: string;
  role?: string;
  avatar: string | null;
  doubanUrl: string | null;
}

export interface DoubanDetailSupplement {
  doubanId: string;
  subjectType: "movie" | "tv";
  rating: string | null;
  doubanUrl: string;
  actors: DoubanActor[];
}

export interface DoubanAnnualEntry {
  doubanId: string;
  title: string;
  poster: string | null;
  year: string;
  rating: string | null;
  summary: string;
  sectionTitle: string;
  doubanUrl: string;
}

export interface DoubanTop250Item {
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
}

export interface DoubanTop250Collection {
  title: string;
  description: string;
  total: number;
  updatedAt: string | null;
  heroColor: string | null;
  cover: string | null;
  headerBackground: string | null;
  headerForeground: string | null;
  items: DoubanTop250Item[];
}

export interface DoubanShortComment {
  id: string;
  author: string;
  authorAvatar: string | null;
  authorUrl: string | null;
  rating: string | null;
  content: string;
  createdAt: string | null;
  votes: number;
}

export interface DoubanTop250MediaItem {
  id: string;
  type: "trailer" | "video" | "photo";
  label: string;
  title: string;
  cover: string | null;
  videoUrl: string | null;
  doubanUrl: string | null;
  runtime: string | null;
}

export interface DoubanTop250Detail {
  doubanId: string;
  title: string;
  originalTitle: string | null;
  year: string;
  rating: string | null;
  ratingCount: number;
  poster: string | null;
  doubanUrl: string;
  intro: string;
  countries: string[];
  genres: string[];
  durations: string[];
  pubdates: string[];
  aliases: string[];
  commentCount: number;
  directors: string[];
  actors: DoubanActor[];
  shortComments: DoubanShortComment[];
  mediaItems: DoubanTop250MediaItem[];
}

function createDoubanRequestInit(referer: string): RequestInit {
  return {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
      accept: "application/json,text/plain,*/*",
      referer,
    },
  };
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeTitle(value: string): string {
  return value.replace(/[·:：\-—_().,，。!?！？/\\'"\s]/g, "").trim().toLowerCase();
}

function parseYear(value?: string | null): string {
  const match = value?.match(/\d{4}/);
  return match?.[0] ?? "";
}

function normalizeRating(value?: number): string | null {
  if (typeof value !== "number" || Number.isNaN(value) || value <= 0) {
    return null;
  }

  return value.toFixed(1);
}

function extractSummaryFromSubtitle(subtitle?: string): string {
  if (!subtitle) {
    return "";
  }

  return normalizeWhitespace(subtitle.replace(/\s*\/\s*/g, " / "));
}

function normalizeList(values?: string[] | null): string[] {
  return (values ?? []).map((item) => normalizeWhitespace(item ?? "")).filter(Boolean);
}

function normalizeDoubanSubjectUrl(doubanId: string): string {
  return `https://movie.douban.com/subject/${encodeURIComponent(doubanId)}/`;
}

function normalizeDoubanCelebrityUrl(celebrityId: string): string {
  return `https://movie.douban.com/celebrity/${encodeURIComponent(celebrityId)}/`;
}

function normalizeDoubanPhotoUrl(photoId: string): string {
  return `https://movie.douban.com/photos/photo/${encodeURIComponent(photoId)}/`;
}

function normalizeDoubanMediaUrl(url: string | null): string | null {
  if (!url) {
    return null;
  }

  if (url.startsWith("douban://")) {
    return null;
  }

  return url;
}

function scoreCandidate(input: {
  queryTitle: string;
  queryYear: string;
  candidateTitle: string;
  candidateYear: string;
}): number {
  const normalizedQuery = normalizeTitle(input.queryTitle);
  const normalizedCandidate = normalizeTitle(input.candidateTitle);

  let score = 0;
  if (normalizedCandidate === normalizedQuery) {
    score += 100;
  } else if (normalizedCandidate.includes(normalizedQuery) || normalizedQuery.includes(normalizedCandidate)) {
    score += 70;
  }

  if (input.queryYear && input.candidateYear && input.queryYear === input.candidateYear) {
    score += 20;
  }

  return score;
}

function extractAnnualPageId(html: string): number | null {
  const match = html.match(/page:\s*\{'id':\s*(\d+)/);
  if (!match?.[1]) {
    return null;
  }

  const value = Number(match[1]);
  return Number.isInteger(value) ? value : null;
}

export function toProxyImageUrl(url: string | null): string | null {
  if (!url) {
    return null;
  }

  return `/api/image?url=${encodeURIComponent(url)}`;
}

async function fetchDoubanSubjectCollection(
  start: number,
  count: number,
): Promise<DoubanSubjectCollectionResponse> {
  const url = new URL("https://m.douban.com/rexxar/api/v2/subject_collection/movie_top250/items");
  url.searchParams.set("start", String(start));
  url.searchParams.set("count", String(count));

  const response = await fetch(url.toString(), createDoubanRequestInit("https://m.douban.com/subject_collection/movie_top250"));
  if (!response.ok) {
    throw new Error(`Douban Top250 items request failed with status ${response.status}`);
  }

  return (await response.json()) as DoubanSubjectCollectionResponse;
}

async function fetchDoubanSubjectCollectionMeta(): Promise<DoubanSubjectCollectionResponse> {
  const url = new URL("https://m.douban.com/rexxar/api/v2/subject_collection/movie_top250");
  url.searchParams.set("for_mobile", "1");

  const response = await fetch(url.toString(), createDoubanRequestInit("https://m.douban.com/subject_collection/movie_top250"));
  if (!response.ok) {
    throw new Error(`Douban Top250 meta request failed with status ${response.status}`);
  }

  return (await response.json()) as DoubanSubjectCollectionResponse;
}

async function fetchDoubanSubjectMedia(doubanId: string): Promise<DoubanTop250MediaItem[]> {
  const referer = `https://m.douban.com/movie/subject/${encodeURIComponent(doubanId)}/`;
  const buildUrl = (endpoint: string) => {
    const url = new URL(`https://m.douban.com/rexxar/api/v2/movie/${doubanId}/${endpoint}`);
    url.searchParams.set("start", "0");
    url.searchParams.set("count", "8");
    return url;
  };

  const [trailersResult, videosResult, photosResult] = await Promise.allSettled([
    fetch(buildUrl("trailers").toString(), createDoubanRequestInit(referer)),
    fetch(buildUrl("videos").toString(), createDoubanRequestInit(referer)),
    fetch(buildUrl("photos").toString(), createDoubanRequestInit(referer)),
  ]);

  const mediaItems: DoubanTop250MediaItem[] = [];

  if (trailersResult.status === "fulfilled" && trailersResult.value.ok) {
    const payload = (await trailersResult.value.json()) as DoubanSubjectTrailersResponse;
    for (const item of payload.trailers ?? []) {
      const id = String(item.id ?? "").trim();
      if (!id) {
        continue;
      }

      mediaItems.push({
        id: `trailer-${id}`,
        type: "trailer",
        label: normalizeWhitespace(item.type_name ?? "预告片"),
        title: normalizeWhitespace(item.title ?? "预告片"),
        cover: toProxyImageUrl(item.cover_url ?? null),
        videoUrl: toProxyImageUrl(item.video_url ?? null),
        doubanUrl: normalizeDoubanMediaUrl(item.sharing_url ?? item.url ?? null),
        runtime: normalizeWhitespace(item.runtime ?? "") || null,
      });
    }
  }

  if (videosResult.status === "fulfilled" && videosResult.value.ok) {
    const payload = (await videosResult.value.json()) as DoubanSubjectVideosResponse;
    for (const item of payload.videos ?? []) {
      const id = String(item.id ?? "").trim();
      if (!id) {
        continue;
      }

      mediaItems.push({
        id: `video-${id}`,
        type: "video",
        label: normalizeWhitespace(item.type_name ?? "视频"),
        title: normalizeWhitespace(item.title ?? "视频"),
        cover: toProxyImageUrl(item.cover_url ?? null),
        videoUrl: toProxyImageUrl(item.video_url ?? null),
        doubanUrl: normalizeDoubanMediaUrl(item.sharing_url ?? item.url ?? null),
        runtime: normalizeWhitespace(item.runtime ?? "") || null,
      });
    }
  }

  if (photosResult.status === "fulfilled" && photosResult.value.ok) {
    const payload = (await photosResult.value.json()) as DoubanSubjectPhotosResponse;
    for (const item of payload.photos ?? []) {
      const id = String(item.id ?? "").trim();
      if (!id) {
        continue;
      }

      mediaItems.push({
        id: `photo-${id}`,
        type: "photo",
        label: "剧照",
        title: normalizeWhitespace(item.title ?? item.description ?? "剧照"),
        cover: toProxyImageUrl(item.image?.large?.url ?? item.image?.normal?.url ?? item.image?.small?.url ?? null),
        videoUrl: null,
        doubanUrl: normalizeDoubanMediaUrl(item.url ?? item.sharing_url ?? normalizeDoubanPhotoUrl(id)),
        runtime: null,
      });
    }
  }

  const seen = new Set<string>();
  return mediaItems
    .filter((item) => {
      const key = item.cover ?? item.videoUrl ?? item.doubanUrl ?? item.id;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return item.cover != null;
    })
    .sort((left, right) => {
      const priority = (item: DoubanTop250MediaItem): number => {
        if (item.type === "photo") {
          return 0;
        }
        if (item.type === "video") {
          return 1;
        }
        return 2;
      };
      return priority(left) - priority(right);
    })
    .slice(0, 12);
}

export async function searchDoubanSubject(input: {
  title: string;
  year?: string | null;
}): Promise<{ doubanId: string; subjectType: "movie" | "tv"; doubanUrl: string; rating: string | null } | null> {
  const query = input.title.trim();
  if (!query) {
    return null;
  }

  const url = new URL("https://m.douban.com/rexxar/api/v2/search/movie");
  url.searchParams.set("q", query);
  url.searchParams.set("start", "0");
  url.searchParams.set("count", "6");

  const response = await fetch(url.toString(), createDoubanRequestInit("https://m.douban.com/search/"));
  if (!response.ok) {
    throw new Error(`Douban search request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as DoubanSearchResponse;
  const subjectEntries = [
    ...(payload.items ?? []),
    ...((payload.subjects?.items ?? []).map((item) => ({
      layout: "subject",
      target_id: item.target_id,
      target_type: item.target_type,
      target: item.target,
    })) ?? []),
  ];

  const candidates = subjectEntries
    .map((item) => {
      const target = item.target;
      const doubanId = String(item.target_id ?? target?.id ?? "").trim();
      const title = normalizeWhitespace(target?.title ?? "");
      if (!doubanId || !title) {
        return null;
      }

      return {
        doubanId,
        subjectType: item.target_type === "movie" ? "movie" : "tv",
        doubanUrl: normalizeDoubanSubjectUrl(doubanId),
        rating: normalizeRating(target?.rating?.value),
        title,
        year: parseYear(target?.year),
        score: scoreCandidate({
          queryTitle: query,
          queryYear: parseYear(input.year),
          candidateTitle: title,
          candidateYear: parseYear(target?.year),
        }),
      };
    })
    .filter(
      (
        item,
      ): item is {
        doubanId: string;
        subjectType: "movie" | "tv";
        doubanUrl: string;
        rating: string | null;
        title: string;
        year: string;
        score: number;
      } => item != null,
    )
    .sort((left, right) => right.score - left.score);

  const best = candidates[0];
  if (!best || best.score < 70) {
    return null;
  }

  return {
    doubanId: best.doubanId,
    subjectType: best.subjectType,
    doubanUrl: best.doubanUrl,
    rating: best.rating,
  };
}

export async function fetchDoubanCredits(input: {
  subjectType: "movie" | "tv";
  doubanId: string;
}): Promise<DoubanActor[]> {
  const url = new URL(`https://m.douban.com/rexxar/api/v2/${input.subjectType}/${input.doubanId}/credits`);
  const referer = `https://m.douban.com/${input.subjectType}/subject/${encodeURIComponent(input.doubanId)}/`;
  const response = await fetch(url.toString(), createDoubanRequestInit(referer));

  if (!response.ok) {
    throw new Error(`Douban credits request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as DoubanCreditsResponse;
  const actors: DoubanActor[] = [];
  const creditItems = [...(payload.items ?? []), ...(payload.actors ?? [])];

  for (const actor of creditItems) {
    if (actors.length >= 12) {
      break;
    }

    const actorId = String(actor.id ?? "").trim();
    const name = normalizeWhitespace(actor.name ?? "");
    if (!actorId || !name) {
      continue;
    }

    const sharingUrl = "sharing_url" in actor && typeof actor.sharing_url === "string" ? actor.sharing_url : null;
    const role = normalizeWhitespace(actor.character ?? "");
    actors.push({
      id: actorId,
      name,
      role: role || undefined,
      avatar: toProxyImageUrl(actor.avatar?.normal ?? actor.avatar?.large ?? null),
      doubanUrl: actor.url ?? sharingUrl ?? normalizeDoubanCelebrityUrl(actorId),
    });
  }

  return actors;
}

export async function fetchDoubanTop250(): Promise<DoubanTop250Collection> {
  const [meta, itemsPage] = await Promise.all([
    fetchDoubanSubjectCollectionMeta(),
    fetchDoubanSubjectCollection(0, 250),
  ]);

  const items = (itemsPage.subject_collection_items ?? [])
    .map((item) => {
      const doubanId = String(item.id ?? "").trim();
      const title = normalizeWhitespace(item.title ?? "");
      if (!doubanId || !title) {
        return null;
      }

      return {
        doubanId,
        rank: item.rank_value ?? item.rank ?? 0,
        title,
        year: parseYear(item.card_subtitle),
        rating: normalizeRating(item.rating?.value),
        ratingCount: item.rating?.count ?? 0,
        summary: normalizeWhitespace(item.description ?? ""),
        poster: toProxyImageUrl(item.cover_url ?? item.pic?.large ?? item.pic?.normal ?? null),
        doubanUrl: item.url ?? normalizeDoubanSubjectUrl(doubanId),
        playable: (item.actions ?? []).some((action) => action.includes("播放")),
      } satisfies DoubanTop250Item;
    })
    .filter((item): item is DoubanTop250Item => item != null)
    .sort((left, right) => left.rank - right.rank);

  return {
    title: normalizeWhitespace(meta.title ?? "豆瓣电影 Top250"),
    description: normalizeWhitespace(meta.description ?? ""),
    total: meta.total ?? items.length,
    updatedAt: meta.updated_at ?? null,
    heroColor: meta.background_color ?? null,
    cover: toProxyImageUrl(meta.cover_url ?? null),
    headerBackground: toProxyImageUrl(meta.header_bg_image ?? null),
    headerForeground: toProxyImageUrl(meta.header_fg_image ?? null),
    items,
  };
}

export async function fetchDoubanTop250Detail(doubanId: string): Promise<DoubanTop250Detail> {
  const detailUrl = new URL(`https://m.douban.com/rexxar/api/v2/movie/${doubanId}`);
  const interestsUrl = new URL(`https://m.douban.com/rexxar/api/v2/movie/${doubanId}/interests`);
  interestsUrl.searchParams.set("count", "6");
  interestsUrl.searchParams.set("start", "0");
  interestsUrl.searchParams.set("order_by", "hot");

  const [detailResponse, credits, interestsResponse, mediaItems] = await Promise.all([
    fetch(detailUrl.toString(), createDoubanRequestInit(`https://m.douban.com/movie/subject/${encodeURIComponent(doubanId)}/`)),
    fetchDoubanCredits({ subjectType: "movie", doubanId }),
    fetch(interestsUrl.toString(), createDoubanRequestInit(`https://m.douban.com/movie/subject/${encodeURIComponent(doubanId)}/`)),
    fetchDoubanSubjectMedia(doubanId),
  ]);

  if (!detailResponse.ok) {
    throw new Error(`Douban Top250 detail request failed with status ${detailResponse.status}`);
  }

  if (!interestsResponse.ok) {
    throw new Error(`Douban Top250 interests request failed with status ${interestsResponse.status}`);
  }

  const detail = (await detailResponse.json()) as DoubanSubjectDetailResponse;
  const interests = (await interestsResponse.json()) as DoubanInterestsResponse;

  return {
    doubanId,
    title: normalizeWhitespace(detail.title ?? ""),
    originalTitle: normalizeWhitespace(detail.original_title ?? "") || null,
    year: parseYear(detail.year),
    rating: normalizeRating(detail.rating?.value),
    ratingCount: detail.rating?.count ?? 0,
    poster: toProxyImageUrl(detail.cover_url ?? detail.pic?.large ?? detail.pic?.normal ?? null),
    doubanUrl: detail.url ?? normalizeDoubanSubjectUrl(doubanId),
    intro: normalizeWhitespace(detail.intro ?? ""),
    countries: normalizeList(detail.countries),
    genres: normalizeList(detail.genres),
    durations: normalizeList(detail.durations),
    pubdates: normalizeList(detail.pubdate),
    aliases: normalizeList(detail.aka),
    commentCount: detail.comment_count ?? interests.total ?? 0,
    directors: normalizeList(detail.directors?.map((item) => item.name ?? "")),
    actors: credits,
    mediaItems,
    shortComments: (interests.interests ?? [])
      .map((interest) => {
        const id = String(interest.id ?? "").trim();
        const content = normalizeWhitespace(interest.comment ?? "");
        const author = normalizeWhitespace(interest.user?.name ?? "");
        if (!id || !content || !author) {
          return null;
        }

        return {
          id,
          author,
          authorAvatar: toProxyImageUrl(interest.user?.avatar ?? null),
          authorUrl: interest.user?.url ?? null,
          rating:
            typeof interest.rating?.value === "number" && interest.rating.value > 0
              ? `${interest.rating.value.toFixed(0)}星`
              : null,
          content,
          createdAt: interest.create_time ?? null,
          votes: interest.vote_count ?? 0,
        } satisfies DoubanShortComment;
      })
      .filter((item): item is DoubanShortComment => item != null),
  };
}

export async function buildDoubanDetailSupplement(input: {
  title: string;
  year?: string | null;
  doubanUrl?: string | null;
}): Promise<DoubanDetailSupplement | null> {
  if (input.doubanUrl) {
    const match = input.doubanUrl.match(/subject\/(\d+)/);
    const doubanId = match?.[1];
    if (doubanId) {
      for (const subjectType of ["movie", "tv"] as const) {
        try {
          const actors = await fetchDoubanCredits({
            subjectType,
            doubanId,
          });

          if (actors.length > 0) {
            return {
              doubanId,
              subjectType,
              rating: null,
              doubanUrl: input.doubanUrl,
              actors,
            };
          }
        } catch {
          // Try alternate subject type before falling back to fuzzy search.
        }
      }
    }
  }

  const subject = await searchDoubanSubject({
    title: input.title,
    year: input.year,
  });

  if (!subject) {
    return null;
  }

  return {
    doubanId: subject.doubanId,
    subjectType: subject.subjectType,
    rating: subject.rating,
    doubanUrl: subject.doubanUrl,
    actors: await fetchDoubanCredits({
      subjectType: subject.subjectType,
      doubanId: subject.doubanId,
    }),
  };
}

export async function fetchDoubanAnnualPage(year: number): Promise<DoubanAnnualPageResponse> {
  const annualUrl = `https://movie.douban.com/annual/${year}/?fullscreen=1&dt_from=movie_navigation`;
  const htmlResponse = await fetch(annualUrl, createDoubanRequestInit("https://movie.douban.com/annual/"));

  if (!htmlResponse.ok) {
    throw new Error(`Douban annual html request failed with status ${htmlResponse.status}`);
  }

  const html = await htmlResponse.text();
  const pageId = extractAnnualPageId(html);
  if (!pageId) {
    throw new Error(`Could not determine annual page id for year ${year}`);
  }

  const dataUrl = `https://movie.douban.com/j/neu/page/${pageId}/`;
  const dataResponse = await fetch(dataUrl, createDoubanRequestInit(annualUrl));

  if (!dataResponse.ok) {
    throw new Error(`Douban annual data request failed with status ${dataResponse.status}`);
  }

  return (await dataResponse.json()) as DoubanAnnualPageResponse;
}

export async function fetchDoubanAnnualEntries(year: number): Promise<{
  year: number;
  title: string;
  items: DoubanAnnualEntry[];
}> {
  const payload = await fetchDoubanAnnualPage(year);
  const items: DoubanAnnualEntry[] = [];

  for (const widget of payload.widgets ?? []) {
    const sectionTitle = normalizeWhitespace(widget.source_data?.subject_collection?.title ?? widget.title ?? "");

    for (const item of widget.source_data?.subject_collection_items ?? []) {
      const doubanId = String(item.id ?? "").trim();
      const title = normalizeWhitespace(item.title ?? "");
      if (!doubanId || !title) {
        continue;
      }

      items.push({
        doubanId,
        title,
        poster: toProxyImageUrl(item.cover_url ?? null),
        year: parseYear(item.card_subtitle),
        rating: normalizeRating(item.rating?.value),
        summary: extractSummaryFromSubtitle(item.card_subtitle),
        sectionTitle,
        doubanUrl: item.url ?? normalizeDoubanSubjectUrl(doubanId),
      });
    }
  }

  return {
    year,
    title: payload.title,
    items,
  };
}
