import type { SourceSite } from "../../db/repositories/sourceRepository";

export interface SearchResult {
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

export interface SearchDependencies {
  keyword: string;
  sources: SourceSite[];
  fetchJson: (url: string, init?: RequestInit) => Promise<{ list?: unknown }>;
}
