import type { Env } from "../../env";

export interface SourceSite {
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

function parseHeadersJson(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  return JSON.stringify(value ?? {});
}

export async function listEnabledSources(env: Env): Promise<SourceSite[]> {
  const result = await env.DB.prepare(
    "SELECT id, name, base_url, api_type, search_path, detail_path, rank_path, is_enabled, priority, timeout_ms, headers_json FROM source_sites WHERE is_enabled = 1 ORDER BY priority ASC, id ASC",
  ).all<SourceSite>();

  if (!result.success) {
    throw new Error("Failed to list enabled source sites");
  }

  return result.results ?? [];
}

export async function listSources(env: Env): Promise<SourceSite[]> {
  const result = await env.DB.prepare(
    "SELECT id, name, base_url, api_type, search_path, detail_path, rank_path, is_enabled, priority, timeout_ms, headers_json FROM source_sites ORDER BY priority ASC, id ASC",
  ).all<SourceSite>();

  if (!result.success) {
    throw new Error("Failed to list source sites");
  }

  return result.results ?? [];
}

export interface SourceSiteCreateInput {
  name: string;
  base_url: string;
  api_type: string;
  search_path: string;
  detail_path: string;
  rank_path: string;
  is_enabled: number;
  priority: number;
  timeout_ms: number;
  headers_json: unknown;
}

export async function createSource(env: Env, input: SourceSiteCreateInput): Promise<SourceSite | null> {
  const now = new Date().toISOString();
  const result = await env.DB.prepare(
    "INSERT INTO source_sites (name, base_url, api_type, search_path, detail_path, rank_path, is_enabled, priority, timeout_ms, headers_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      input.name,
      input.base_url,
      input.api_type,
      input.search_path,
      input.detail_path,
      input.rank_path,
      input.is_enabled,
      input.priority,
      input.timeout_ms,
      parseHeadersJson(input.headers_json),
      now,
      now,
    )
    .run();

  if (!result.success) {
    throw new Error("Failed to create source site");
  }

  const createdId = Number((result.meta as { last_row_id?: number }).last_row_id);
  if (!Number.isInteger(createdId)) {
    return null;
  }

  return getSourceById(env, createdId);
}

export interface SourceSiteUpdateInput {
  name: string;
  base_url: string;
  api_type: string;
  search_path: string;
  detail_path: string;
  rank_path: string;
  is_enabled: number;
  priority: number;
  timeout_ms: number;
  headers_json: unknown;
}

export async function getSourceById(env: Env, id: number): Promise<SourceSite | null> {
  const result = await env.DB.prepare(
    "SELECT id, name, base_url, api_type, search_path, detail_path, rank_path, is_enabled, priority, timeout_ms, headers_json FROM source_sites WHERE id = ?",
  )
    .bind(id)
    .first<SourceSite>();

  return result ?? null;
}

export async function updateSource(env: Env, id: number, input: SourceSiteUpdateInput): Promise<SourceSite | null> {
  const result = await env.DB.prepare(
    "UPDATE source_sites SET name = ?, base_url = ?, api_type = ?, search_path = ?, detail_path = ?, rank_path = ?, is_enabled = ?, priority = ?, timeout_ms = ?, headers_json = ?, updated_at = ? WHERE id = ?",
  )
    .bind(
      input.name,
      input.base_url,
      input.api_type,
      input.search_path,
      input.detail_path,
      input.rank_path,
      input.is_enabled,
      input.priority,
      input.timeout_ms,
      parseHeadersJson(input.headers_json),
      new Date().toISOString(),
      id,
    )
    .run();

  if (!result.success) {
    throw new Error("Failed to update source site");
  }

  return getSourceById(env, id);
}

export async function setSourceEnabled(env: Env, id: number, isEnabled: boolean): Promise<SourceSite | null> {
  const existing = await getSourceById(env, id);
  if (!existing) {
    return null;
  }

  return updateSource(env, id, {
    ...existing,
    is_enabled: isEnabled ? 1 : 0,
  });
}
