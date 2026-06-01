import type { Env } from "../../env";
import {
  createSource,
  getSourceById,
  listSources,
  setSourceEnabled,
  updateSource,
} from "../../db/repositories/sourceRepository";
import { json } from "../../lib/http";
import { buildMacSearchUrl } from "../../integrations/sources/maccmsJsonAdapter";

function parseRequestBody(request: Request): Promise<unknown | null> {
  return request.json().catch(() => null);
}

function parseSourceInput(body: unknown): {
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
  } | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }

  const payload = body as Record<string, unknown>;
  const requiredKeys = ["name", "base_url", "api_type", "search_path", "detail_path", "rank_path"];
  for (const key of requiredKeys) {
    if (typeof payload[key] !== "string" || String(payload[key]).trim().length === 0) {
      return null;
    }
  }

  const priority = payload.priority == null ? 100 : Number(payload.priority);
  const timeoutMs = payload.timeout_ms == null ? 5000 : Number(payload.timeout_ms);
  const isEnabled = payload.is_enabled == null ? 1 : Number(payload.is_enabled) ? 1 : 0;

  if (!Number.isInteger(priority) || !Number.isInteger(timeoutMs)) {
    return null;
  }

  return {
    name: String(payload.name).trim(),
    base_url: String(payload.base_url).trim(),
    api_type: String(payload.api_type).trim(),
    search_path: String(payload.search_path).trim(),
    detail_path: String(payload.detail_path).trim(),
    rank_path: String(payload.rank_path).trim(),
    is_enabled: isEnabled,
    priority,
    timeout_ms: timeoutMs,
    headers_json: payload.headers_json ?? {},
  };
}

function parseSourcePatch(body: unknown): Partial<{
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
}> | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }

  const payload = body as Record<string, unknown>;
  const patch: Partial<{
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
  }> = {};

  if (payload.name != null) {
    if (typeof payload.name !== "string" || payload.name.trim().length === 0) {
      return null;
    }
    patch.name = payload.name.trim();
  }

  if (payload.base_url != null) {
    if (typeof payload.base_url !== "string" || payload.base_url.trim().length === 0) {
      return null;
    }
    patch.base_url = payload.base_url.trim();
  }

  if (payload.api_type != null) {
    if (typeof payload.api_type !== "string" || payload.api_type.trim().length === 0) {
      return null;
    }
    patch.api_type = payload.api_type.trim();
  }

  if (payload.search_path != null) {
    if (typeof payload.search_path !== "string" || payload.search_path.trim().length === 0) {
      return null;
    }
    patch.search_path = payload.search_path.trim();
  }

  if (payload.detail_path != null) {
    if (typeof payload.detail_path !== "string" || payload.detail_path.trim().length === 0) {
      return null;
    }
    patch.detail_path = payload.detail_path.trim();
  }

  if (payload.rank_path != null) {
    if (typeof payload.rank_path !== "string" || payload.rank_path.trim().length === 0) {
      return null;
    }
    patch.rank_path = payload.rank_path.trim();
  }

  if (payload.priority != null) {
    const priority = Number(payload.priority);
    if (!Number.isInteger(priority)) {
      return null;
    }
    patch.priority = priority;
  }

  if (payload.timeout_ms != null) {
    const timeoutMs = Number(payload.timeout_ms);
    if (!Number.isInteger(timeoutMs)) {
      return null;
    }
    patch.timeout_ms = timeoutMs;
  }

  if (payload.is_enabled != null) {
    if (typeof payload.is_enabled === "boolean") {
      patch.is_enabled = payload.is_enabled ? 1 : 0;
    } else if (typeof payload.is_enabled === "number") {
      patch.is_enabled = payload.is_enabled !== 0 ? 1 : 0;
    } else {
      return null;
    }
  }

  if (payload.headers_json != null) {
    patch.headers_json = payload.headers_json;
  }

  return patch;
}

function parseEnabledInput(body: unknown): boolean | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }

  const payload = body as Record<string, unknown>;
  if (typeof payload.is_enabled === "boolean") {
    return payload.is_enabled;
  }

  if (typeof payload.is_enabled === "number") {
    return payload.is_enabled !== 0;
  }

  return null;
}

export async function handleAdminSources(request: Request, env: Env, sourceId?: number): Promise<Response> {
  if (request.method === "GET" && sourceId == null) {
    try {
      return json({ ok: true, sources: await listSources(env) });
    } catch {
      return json({ ok: false, error: "Upstream Error" }, { status: 502 });
    }
  }

  if (request.method === "POST" && sourceId == null) {
    const payload = parseSourceInput(await parseRequestBody(request));
    if (!payload) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    try {
      const source = await createSource(env, payload);
      if (!source) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      return json({ ok: true, source }, { status: 201 });
    } catch {
      return json({ ok: false, error: "Upstream Error" }, { status: 502 });
    }
  }

  if (request.method === "PATCH" && sourceId != null) {
    const body = await parseRequestBody(request);
    const enabled = parseEnabledInput(body);

    if (enabled != null && typeof body === "object" && body !== null && Object.prototype.hasOwnProperty.call(body, "is_enabled") && Object.keys(body as Record<string, unknown>).length === 1) {
      const source = await setSourceEnabled(env, sourceId, enabled);
      if (!source) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      return json({ ok: true, source });
    }

    const patch = parseSourcePatch(body);
    if (!patch) {
      return json({ ok: false, error: "Bad Request" }, { status: 400 });
    }

    try {
      const current = await getSourceById(env, sourceId);
      if (!current) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      const source = await updateSource(env, sourceId, {
        name: patch.name ?? current.name,
        base_url: patch.base_url ?? current.base_url,
        api_type: patch.api_type ?? current.api_type,
        search_path: patch.search_path ?? current.search_path,
        detail_path: patch.detail_path ?? current.detail_path,
        rank_path: patch.rank_path ?? current.rank_path,
        is_enabled: patch.is_enabled ?? current.is_enabled,
        priority: patch.priority ?? current.priority,
        timeout_ms: patch.timeout_ms ?? current.timeout_ms,
        headers_json: patch.headers_json ?? current.headers_json,
      });

      if (!source) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      return json({ ok: true, source });
    } catch {
      return json({ ok: false, error: "Upstream Error" }, { status: 502 });
    }
  }

  if (request.method === "GET" && sourceId != null) {
    try {
      const source = await getSourceById(env, sourceId);
      if (!source) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      return json({ ok: true, source });
    } catch {
      return json({ ok: false, error: "Upstream Error" }, { status: 502 });
    }
  }

  if (request.method === "POST" && sourceId != null && new URL(request.url).pathname.endsWith("/test")) {
    try {
      const source = await getSourceById(env, sourceId);
      if (!source) {
        return json({ ok: false, error: "Not Found" }, { status: 404 });
      }

      if (source.api_type !== "maccms_vod_json") {
        return json({ ok: false, error: "Bad Request" }, { status: 400 });
      }

      const checkedUrl = buildMacSearchUrl(source, "测试");
      const response = await fetch(checkedUrl, {
        headers: {
          "user-agent": "Mozilla/5.0",
          accept: "application/json,text/plain,*/*",
        },
      });

      return json({
        ok: true,
        result: {
          sourceId: source.id,
          sourceName: source.name,
          status: response.ok ? "ok" : "error",
          httpStatus: response.status,
          checkedUrl,
        },
      });
    } catch (error) {
      return json({
        ok: true,
        result: {
          sourceId,
          sourceName: null,
          status: "error",
          httpStatus: 0,
          checkedUrl: null,
          error: error instanceof Error ? error.message : "Source test failed",
        },
      });
    }
  }

  return json({ ok: false, error: "Not Found" }, { status: 404 });
}
