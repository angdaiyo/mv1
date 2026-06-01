export type SourceId = string | number;

export interface AdminSource {
  id: number;
  name: string;
  base_url: string;
  api_type: string;
  search_path: string;
  detail_path: string;
  rank_path: string;
  is_enabled: number;
  priority: number;
  timeout_ms: number;
  headers_json: string;
}

export interface SourceTestResult {
  sourceId: number;
  sourceName: string | null;
  status: 'ok' | 'error';
  httpStatus: number;
  checkedUrl: string | null;
  error?: string;
}

export interface SearchItem {
  sourceId: SourceId;
  vodId: string;
  title?: string;
  poster?: string | null;
  year?: string;
  area?: string;
  type?: string;
  summary?: string;
  rating?: string | null;
  doubanUrl?: string | null;
  doubanId?: string | null;
}

export interface DetailActor {
  id: string;
  name: string;
  role?: string;
  avatar?: string | null;
  doubanUrl?: string | null;
}

export interface DetailEpisode {
  name: string;
  episodeId: string;
  sourceName?: string;
}

export interface DetailLine {
  name: string;
  sourceName?: string;
  episodes: DetailEpisode[];
}

export interface DetailItem {
  title: string;
  summary: string;
  poster?: string | null;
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
  lines: DetailLine[];
  sourceId: SourceId;
  vodId: string;
}

export interface PlayItem {
  title?: string;
  episodeName: string;
  url: string;
  direct: boolean;
}

export interface AnnualBoardPayload {
  ok: true;
  year: number;
  title: string;
  items: SearchItem[];
}

export interface Top250Item {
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

export interface Top250Payload {
  ok: true;
  title: string;
  description: string;
  total: number;
  updatedAt: string | null;
  heroColor: string | null;
  cover: string | null;
  headerBackground: string | null;
  headerForeground: string | null;
  items: Top250Item[];
}

export interface Top250Comment {
  id: string;
  author: string;
  authorAvatar: string | null;
  authorUrl: string | null;
  rating: string | null;
  content: string;
  createdAt: string | null;
  votes: number;
}

export interface Top250MediaItem {
  id: string;
  type: 'trailer' | 'video' | 'photo';
  label: string;
  title: string;
  cover: string | null;
  videoUrl: string | null;
  doubanUrl: string | null;
  runtime: string | null;
}

export interface Top250Detail {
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
  actors: DetailActor[];
  shortComments: Top250Comment[];
  mediaItems: Top250MediaItem[];
}

export interface Top250DetailPayload {
  ok: true;
  item: Top250Detail;
}
