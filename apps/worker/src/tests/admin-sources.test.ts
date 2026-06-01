import { describe, expect, it } from "vitest";
import worker from "../index";
import type { Env } from "../env";
import { createAdminToken } from "../lib/auth";

type SourceRow = {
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
  created_at: string;
  updated_at: string;
};

function createDb(initialSources: SourceRow[]): Env["DB"] {
  const sources = initialSources.map((source) => ({ ...source }));
  let nextId = sources.reduce((max, source) => Math.max(max, source.id), 0) + 1;

  return {
    prepare(query) {
      let boundValues: unknown[] = [];

      return {
        bind(...values: unknown[]) {
          boundValues = values;
          return this;
        },
        async all<T = unknown>() {
          if (query.includes("FROM source_sites") && query.includes("WHERE is_enabled = 1")) {
            return {
              success: true,
              meta: {},
              results: sources
                .filter((source) => source.is_enabled === 1)
                .sort((left, right) => left.priority - right.priority || left.id - right.id) as T[],
            };
          }

          if (query.includes("FROM source_sites")) {
            return {
              success: true,
              meta: {},
              results: sources.slice().sort((left, right) => left.priority - right.priority || left.id - right.id) as T[],
            };
          }

          return { success: true, meta: {}, results: [] as T[] };
        },
        async first<T = unknown>() {
          if (query.includes("FROM source_sites WHERE id = ?")) {
            return (sources.find((source) => source.id === Number(boundValues[0])) ?? null) as T | null;
          }

          return null as T | null;
        },
        async get<T = unknown>() {
          return null as T | null;
        },
        async run() {
          if (query.startsWith("INSERT INTO source_sites")) {
            const source: SourceRow = {
              id: nextId++,
              name: String(boundValues[0]),
              base_url: String(boundValues[1]),
              api_type: String(boundValues[2]),
              search_path: String(boundValues[3]),
              detail_path: String(boundValues[4]),
              rank_path: String(boundValues[5]),
              is_enabled: Number(boundValues[6]),
              priority: Number(boundValues[7]),
              timeout_ms: Number(boundValues[8]),
              headers_json: String(boundValues[9]),
              created_at: "2026-05-26T00:00:00.000Z",
              updated_at: "2026-05-26T00:00:00.000Z",
            };
            sources.push(source);
            return { success: true, meta: { last_row_id: source.id, changes: 1 } };
          }

          if (query.startsWith("UPDATE source_sites SET")) {
            const source = sources.find((item) => item.id === Number(boundValues[11]));
            if (!source) {
              return { success: true, meta: { changes: 0 } };
            }

            source.name = String(boundValues[0]);
            source.base_url = String(boundValues[1]);
            source.api_type = String(boundValues[2]);
            source.search_path = String(boundValues[3]);
            source.detail_path = String(boundValues[4]);
            source.rank_path = String(boundValues[5]);
            source.is_enabled = Number(boundValues[6]);
            source.priority = Number(boundValues[7]);
            source.timeout_ms = Number(boundValues[8]);
            source.headers_json = String(boundValues[9]);
            source.updated_at = "2026-05-26T00:00:00.000Z";

            return { success: true, meta: { changes: 1 } };
          }

          return { success: true, meta: { changes: 0 } };
        },
      };
    },
  };
}

async function adminToken(secret: string): Promise<string> {
  return `Bearer ${await createAdminToken(1, secret, Date.UTC(2026, 4, 26))}`;
}

async function request(
  path: string,
  init: RequestInit | undefined,
  env: Env,
): Promise<Response> {
  return worker.fetch(new Request(`https://example.com${path}`, init), env);
}

describe("admin source management", () => {
  it("rejects requests without a valid admin token", async () => {
    const env: Env = {
      DB: createDb([]),
      ADMIN_SESSION_SECRET: "secret",
    };

    const response = await request("/api/admin/sources", { method: "GET" }, env);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ ok: false, error: "Unauthorized" });
  });

  it("lists all sources in priority order, including disabled ones", async () => {
    const env: Env = {
      DB: createDb([
        {
          id: 2,
          name: "Disabled source",
          base_url: "https://disabled.example.com",
          api_type: "maccms_vod_json",
          search_path: "/search",
          detail_path: "/detail",
          rank_path: "/rank",
          is_enabled: 0,
          priority: 2,
          timeout_ms: 5000,
          headers_json: "{}",
          created_at: "2026-05-26T00:00:00.000Z",
          updated_at: "2026-05-26T00:00:00.000Z",
        },
        {
          id: 1,
          name: "Enabled source",
          base_url: "https://enabled.example.com",
          api_type: "maccms_vod_json",
          search_path: "/search",
          detail_path: "/detail",
          rank_path: "/rank",
          is_enabled: 1,
          priority: 1,
          timeout_ms: 5000,
          headers_json: "{}",
          created_at: "2026-05-26T00:00:00.000Z",
          updated_at: "2026-05-26T00:00:00.000Z",
        },
      ]),
      ADMIN_SESSION_SECRET: "secret",
    };

    const response = await request(
      "/api/admin/sources",
      { method: "GET", headers: { authorization: await adminToken(env.ADMIN_SESSION_SECRET) } },
      env,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      sources: [
        expect.objectContaining({ id: 1, is_enabled: 1, priority: 1 }),
        expect.objectContaining({ id: 2, is_enabled: 0, priority: 2 }),
      ],
    });
  });

  it("creates a source and returns the created row", async () => {
    const env: Env = {
      DB: createDb([]),
      ADMIN_SESSION_SECRET: "secret",
    };

    const response = await request(
      "/api/admin/sources",
      {
        method: "POST",
        headers: {
          authorization: await adminToken(env.ADMIN_SESSION_SECRET),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: "New source",
          base_url: "https://new.example.com",
          api_type: "maccms_vod_json",
          search_path: "/search",
          detail_path: "/detail",
          rank_path: "/rank",
          is_enabled: 1,
          priority: 7,
          timeout_ms: 8000,
          headers_json: { referer: "https://new.example.com" },
        }),
      },
      env,
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      source: {
        id: 1,
        name: "New source",
        base_url: "https://new.example.com",
        api_type: "maccms_vod_json",
        search_path: "/search",
        detail_path: "/detail",
        rank_path: "/rank",
        is_enabled: 1,
        priority: 7,
        timeout_ms: 8000,
        headers_json: JSON.stringify({ referer: "https://new.example.com" }),
      },
    });
  });

  it("updates a source and supports enable and disable changes", async () => {
    const env: Env = {
      DB: createDb([
        {
          id: 1,
          name: "Existing source",
          base_url: "https://old.example.com",
          api_type: "maccms_vod_json",
          search_path: "/search",
          detail_path: "/detail",
          rank_path: "/rank",
          is_enabled: 1,
          priority: 10,
          timeout_ms: 5000,
          headers_json: "{}",
          created_at: "2026-05-26T00:00:00.000Z",
          updated_at: "2026-05-26T00:00:00.000Z",
        },
      ]),
      ADMIN_SESSION_SECRET: "secret",
    };

    const response = await request(
      "/api/admin/sources/1",
      {
        method: "PATCH",
        headers: {
          authorization: await adminToken(env.ADMIN_SESSION_SECRET),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: "Updated source",
          base_url: "https://new.example.com",
          is_enabled: 0,
          priority: 3,
        }),
      },
      env,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      source: {
        id: 1,
        name: "Updated source",
        base_url: "https://new.example.com",
        is_enabled: 0,
        priority: 3,
      },
    });
  });

  it("tests source connectivity for a configured source", async () => {
    const env: Env = {
      DB: createDb([
        {
          id: 1,
          name: "ffzy",
          base_url: "https://old.example.com",
          api_type: "maccms_vod_json",
          search_path: "/api.php/provide/vod",
          detail_path: "/api.php/provide/vod",
          rank_path: "/api.php/provide/vod",
          is_enabled: 1,
          priority: 10,
          timeout_ms: 5000,
          headers_json: "{}",
          created_at: "2026-05-26T00:00:00.000Z",
          updated_at: "2026-05-26T00:00:00.000Z",
        },
      ]),
      ADMIN_SESSION_SECRET: "secret",
    };

    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ list: [] }), { status: 200 }) as Response;

    try {
      const response = await request(
        "/api/admin/sources/1/test",
        {
          method: "POST",
          headers: {
            authorization: await adminToken(env.ADMIN_SESSION_SECRET),
          },
        },
        env,
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        ok: true,
        result: {
          sourceId: 1,
          sourceName: "ffzy",
          status: "ok",
          checkedUrl: "https://old.example.com/api.php/provide/vod?ac=detail&wd=%E6%B5%8B%E8%AF%95",
          httpStatus: 200,
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
