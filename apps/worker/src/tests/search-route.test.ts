import { describe, expect, it, vi } from "vitest";
import worker from "../index";
import type { Env } from "../env";

const prepare = vi.fn();

const env: Env = {
  DB: {
    prepare,
  },
  ADMIN_SESSION_SECRET: "test-secret",
};

function mockSourceList(source: unknown) {
  prepare.mockReturnValueOnce({
    all: vi.fn().mockResolvedValueOnce({
      success: true,
      results: source == null ? [] : [source],
    }),
    first: vi.fn(),
    get: vi.fn(),
    bind: vi.fn(),
    run: vi.fn(),
  });
}

describe("worker search route", () => {
  it("returns normalized items when search succeeds", async () => {
    const source = {
      id: 1,
      name: "Source One",
      base_url: "https://api.example.com",
      api_type: "maccms_vod_json",
      search_path: "/api.php/provide/vod",
      detail_path: "/api.php/provide/vod",
      rank_path: "/api.php/provide/vod",
      is_enabled: 1,
      priority: 1,
      timeout_ms: 5000,
      headers_json: "{}",
    };

    mockSourceList(source);
    prepare.mockReturnValueOnce({
      first: vi.fn().mockResolvedValueOnce({
        id: 11,
        title: "Example Movie",
        year: "2024",
        douban_url: "https://movie.douban.com/subject/1234567/",
        rating: "8.1",
        matched_name: "Example Movie",
        updated_at: "2026-05-26T00:00:00.000Z",
      }),
      all: vi.fn(),
      get: vi.fn(),
      bind: vi.fn().mockReturnThis(),
      run: vi.fn(),
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          list: [
            {
              vod_id: 7,
              vod_name: "Example Movie",
              vod_pic: "https://img.example/poster.jpg",
              vod_year: "2024",
              vod_area: "CN",
              type_name: "Movie",
              vod_content: "<p>Summary&nbsp;text</p>",
            },
          ],
        }),
      );
    }) as typeof fetch;

    try {
      const response = await worker.fetch(new Request("https://example.com/api/search?q=search%20term"), env);

      await expect(response.json()).resolves.toEqual({
        ok: true,
        keyword: "search term",
        items: [
          {
            sourceId: 1,
            vodId: "7",
            title: "Example Movie",
            poster: "https://img.example/poster.jpg",
            year: "2024",
            area: "CN",
            type: "Movie",
          summary: "Summary text",
          rating: "8.1",
          doubanUrl: "https://movie.douban.com/subject/1234567/",
          doubanId: "1234567",
        },
      ],
    });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("keeps the response contract when the source lookup fails", async () => {
    prepare.mockReturnValueOnce({
      all: vi.fn().mockResolvedValueOnce({
        success: false,
        results: [],
      }),
      first: vi.fn(),
      get: vi.fn(),
      bind: vi.fn(),
      run: vi.fn(),
    });

    const response = await worker.fetch(new Request("https://example.com/api/search?q=broken"), env);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      keyword: "broken",
      items: [],
    });
  });

  it("skips failed source responses and still returns the stable contract", async () => {
    const source = {
      id: 1,
      name: "Source One",
      base_url: "https://api.example.com",
      api_type: "maccms_vod_json",
      search_path: "/api.php/provide/vod",
      detail_path: "/api.php/provide/vod",
      rank_path: "/api.php/provide/vod",
      is_enabled: 1,
      priority: 1,
      timeout_ms: 5000,
      headers_json: "{}",
    };

    mockSourceList(source);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response("upstream failed", { status: 500 })) as typeof fetch;

    try {
      const response = await worker.fetch(new Request("https://example.com/api/search?q=retry"), env);

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        ok: true,
        keyword: "retry",
        items: [],
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("fetches Douban rating when the local cache misses", async () => {
    const source = {
      id: 1,
      name: "Source One",
      base_url: "https://api.example.com",
      api_type: "maccms_vod_json",
      search_path: "/api.php/provide/vod",
      detail_path: "/api.php/provide/vod",
      rank_path: "/api.php/provide/vod",
      is_enabled: 1,
      priority: 1,
      timeout_ms: 5000,
      headers_json: "{}",
    };

    mockSourceList(source);
    prepare
      .mockReturnValueOnce({
        first: vi.fn().mockResolvedValueOnce(null),
        all: vi.fn(),
        get: vi.fn(),
        bind: vi.fn().mockReturnThis(),
        run: vi.fn(),
      })
      .mockReturnValueOnce({
        first: vi.fn().mockResolvedValueOnce(null),
        all: vi.fn(),
        get: vi.fn(),
        bind: vi.fn().mockReturnThis(),
        run: vi.fn(),
      });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.startsWith("https://api.example.com")) {
        return new Response(
          JSON.stringify({
            list: [
              {
                vod_id: 7,
                vod_name: "爱情神话",
                vod_pic: "https://img.example/poster.jpg",
                vod_year: "2021",
                vod_area: "大陆",
                type_name: "剧情片",
                vod_content: "Summary text",
              },
            ],
          }),
        );
      }

      if (url.includes("m.douban.com/rexxar/api/v2/search/movie")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                target_id: "35376457",
                target_type: "movie",
                target: {
                  id: "35376457",
                  title: "爱情神话",
                  year: "2021",
                  rating: {
                    value: 8.1,
                  },
                },
              },
            ],
          }),
        );
      }

      throw new Error(`Unexpected fetch url: ${url}`);
    }) as typeof fetch;

    try {
      const response = await worker.fetch(new Request("https://example.com/api/search?q=%E7%88%B1%E6%83%85%E7%A5%9E%E8%AF%9D"), env);

      await expect(response.json()).resolves.toMatchObject({
        ok: true,
        keyword: "爱情神话",
        items: [
          {
            title: "爱情神话",
            year: "2021",
            rating: "8.1",
            doubanUrl: "https://movie.douban.com/subject/35376457/",
            doubanId: "35376457",
          },
        ],
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
