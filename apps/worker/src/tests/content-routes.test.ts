import { describe, expect, it, vi } from "vitest";
import worker from "../index";
import { buildPlayPayload, extractDirectMediaFromHtml } from "../features/play/playHandler";
import type { Env } from "../env";

const prepare = vi.fn();

const env: Env = {
  DB: {
    prepare,
  },
  ADMIN_SESSION_SECRET: "test-secret",
};

function createKvCache(entries: Record<string, unknown>): NonNullable<Env["CACHE"]> {
  const store = new Map(Object.entries(entries).map(([key, value]) => [key, JSON.stringify(value)]));

  return {
    async get<T = string>(key: string, options?: { type?: "text" | "json" | "arrayBuffer" }): Promise<T | null> {
      const value = store.get(key);
      if (value == null) {
        return null;
      }
      if (options?.type === "json") {
        return JSON.parse(value) as T;
      }
      return value as T;
    },
    async put(key: string, value: string | ArrayBuffer | ArrayBufferView | ReadableStream): Promise<void> {
      store.set(key, typeof value === "string" ? value : String(value));
    },
    async delete(key: string): Promise<void> {
      store.delete(key);
    },
  };
}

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

describe("content handlers", () => {
  it("returns direct play payload", () => {
    expect(
      buildPlayPayload({
        title: "Example Movie",
        episodeName: "Episode 1",
        url: "https://media.example.com/video.m3u8?token=abc#player",
      }),
    ).toEqual({
      title: "Example Movie",
      episodeName: "Episode 1",
      url: "https://media.example.com/video.m3u8?token=abc#player",
      direct: true,
    });
  });

  it("marks non-media parse pages as non-direct payloads", () => {
    expect(
      buildPlayPayload({
        title: "Example Movie",
        episodeName: "Episode 2",
        url: "https://example.com/player?id=123",
      }),
    ).toEqual({
      title: "Example Movie",
      episodeName: "Episode 2",
      url: "https://example.com/player?id=123",
      direct: false,
    });
  });

  it("extracts direct media urls from parser-style query parameters", () => {
    expect(
      buildPlayPayload({
        title: "Example Movie",
        episodeName: "Episode 3",
        url: "https://vip.example.com/player?url=https%3A%2F%2Fmedia.example.com%2Fepisode3.m3u8",
      }),
    ).toEqual({
      title: "Example Movie",
      episodeName: "Episode 3",
      url: "https://media.example.com/episode3.m3u8",
      direct: true,
    });
  });

  it("extracts direct media urls from alternate nested parser query parameters", () => {
    expect(
      buildPlayPayload({
        title: "Example Movie",
        episodeName: "Episode 4",
        url: "https://jx.example.com/?vid=https%3A%2F%2Fmedia.example.com%2Fepisode4.mp4%3Ftoken%3Dabc",
      }),
    ).toEqual({
      title: "Example Movie",
      episodeName: "Episode 4",
      url: "https://media.example.com/episode4.mp4?token=abc",
      direct: true,
    });

    expect(
      buildPlayPayload({
        title: "Example Movie",
        episodeName: "Episode 5",
        url: "https://jx.example.com/?jump=https%3A%2F%2Fmedia.example.com%2Fepisode5.m3u8%23player",
      }),
    ).toEqual({
      title: "Example Movie",
      episodeName: "Episode 5",
      url: "https://media.example.com/episode5.m3u8#player",
      direct: true,
    });
  });

  it("extracts inline direct media urls embedded inside parser pages", () => {
    expect(
      buildPlayPayload({
        title: "Example Movie",
        episodeName: "Episode 6",
        url: "https://player.feifan.example/?from=feifan&target=https://media.example.com/path/episode6.m3u8?sign=123&trace=abc",
      }),
    ).toEqual({
      title: "Example Movie",
      episodeName: "Episode 6",
      url: "https://media.example.com/path/episode6.m3u8?sign=123",
      direct: true,
    });
  });

  it("keeps parser page urls non-direct when no media address can be extracted", () => {
    expect(
      buildPlayPayload({
        title: "Example Movie",
        episodeName: "Episode 7",
        url: "https://player.feifan.example/?from=feifan&id=778899&url=/redirect/play",
      }),
    ).toEqual({
      title: "Example Movie",
      episodeName: "Episode 7",
      url: "https://player.feifan.example/?from=feifan&id=778899&url=/redirect/play",
      direct: false,
    });
  });

  it("extracts direct media urls from iframe and JSON-style parser pages", () => {
    expect(
      extractDirectMediaFromHtml('<iframe src="https://jx.example.com/player?url=https%3A%2F%2Fmedia.example.com%2Ffrom-iframe.m3u8"></iframe>'),
    ).toBe("https://media.example.com/from-iframe.m3u8");

    expect(
      extractDirectMediaFromHtml('{"playUrl":"https://media.example.com/from-json.mp4?token=abc"}'),
    ).toBe("https://media.example.com/from-json.mp4?token=abc");
  });

  it("returns a normalized macCMS detail payload with provenance", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          list: [
            {
              vod_id: 7,
              vod_name: "Example Movie",
              vod_content: "Summary",
              vod_play_from: "Main$$$Backup",
              vod_play_url: "Episode 1$https://media.example.com/ep1.m3u8#Episode 2$https://media.example.com/ep2.mp4$$$Alt 1$https://media.example.com/alt-1.m3u8",
            },
          ],
        }),
      );
    }) as typeof fetch;

    try {
      const response = await worker.fetch(new Request("https://example.com/api/detail?sourceId=1&vodId=7"), env);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        ok: true,
        item: {
          title: "Example Movie",
          summary: "Summary",
          sourceId: 1,
          vodId: "7",
          lines: [
            {
              name: "Main",
              episodes: [
                {
                  name: "Episode 1",
                  episodeId: "Main::Episode 1::https://media.example.com/ep1.m3u8",
                  url: "https://media.example.com/ep1.m3u8",
                },
                {
                  name: "Episode 2",
                  episodeId: "Main::Episode 2::https://media.example.com/ep2.mp4",
                  url: "https://media.example.com/ep2.mp4",
                },
              ],
            },
            {
              name: "Backup",
              episodes: [
                {
                  name: "Alt 1",
                  episodeId: "Backup::Alt 1::https://media.example.com/alt-1.m3u8",
                  url: "https://media.example.com/alt-1.m3u8",
                },
              ],
            },
          ],
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns bad request for missing vodId", async () => {
    mockSourceList({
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
    });

    const response = await worker.fetch(new Request("https://example.com/api/detail?sourceId=1"), env);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Bad Request",
    });
  });

  it("returns bad request for missing or invalid sourceId on play requests", async () => {
    mockSourceList({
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
    });

    await expect(worker.fetch(new Request("https://example.com/api/play?vodId=7&episodeId=test"), env).then((response) => response.json())).resolves.toEqual({
      ok: false,
      error: "Bad Request",
    });
    await expect(worker.fetch(new Request("https://example.com/api/play?sourceId=abc&vodId=7&episodeId=test"), env).then((response) => response.json())).resolves.toEqual({
      ok: false,
      error: "Bad Request",
    });
  });

  it("returns not found when the source responds without detail items", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ list: [] }))) as typeof fetch;

    try {
      const response = await worker.fetch(new Request("https://example.com/api/detail?sourceId=1&vodId=7"), env);
      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toEqual({
        ok: false,
        error: "Not Found",
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns upstream error for backend failures", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response("boom", { status: 500 })) as typeof fetch;

    try {
      const response = await worker.fetch(new Request("https://example.com/api/detail?sourceId=1&vodId=7"), env);
      expect(response.status).toBe(502);
      await expect(response.json()).resolves.toMatchObject({
        ok: false,
        error: "Upstream Error",
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns a play payload for the requested episode from macCMS detail metadata", async () => {
    mockSourceList({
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
    });

    const playOriginalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          list: [
            {
              vod_id: 7,
              vod_name: "Example Movie",
              vod_content: "Summary",
              vod_play_from: "Main$$$Backup",
              vod_play_url: "Episode 1$https://media.example.com/ep1.m3u8#Episode 2$https://media.example.com/ep2.mp4$$$Alt 1$https://media.example.com/alt-1.m3u8",
            },
          ],
        }),
      );
    }) as typeof fetch;

    try {
      await expect(
        worker
          .fetch(
            new Request(
              "https://example.com/api/play?sourceId=1&vodId=7&episodeId=Main%3A%3AEpisode%201%3A%3Ahttps%3A%2F%2Fmedia.example.com%2Fep1.m3u8",
            ),
            env,
          )
          .then((response) => response.json()),
      ).resolves.toEqual({
        ok: true,
        item: {
          title: "Example Movie",
          episodeName: "Episode 1",
          url: "https://media.example.com/ep1.m3u8",
          direct: true,
        },
      });
    } finally {
      globalThis.fetch = playOriginalFetch;
    }
  });

  it("returns Douban annual entries and maps them to playable local source matches", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("movie.douban.com/annual/2025/")) {
        return new Response(`
          <script>
            var _CONFIG = {
              page: {'id': 33, 'title': '豆瓣2025年度电影榜单', 'alias': 'movie_2025'}
            };
          </script>
        `);
      }

      if (url.includes("movie.douban.com/j/neu/page/33/")) {
        return new Response(
          JSON.stringify({
            id: 33,
            alias: "movie_2025",
            title: "豆瓣2025年度电影榜单",
            widgets: [
              {
                id: 1,
                idx: 1,
                kind: 1,
                title: "评分最高华语电影",
                source_data: {
                  subject_collection: {
                    title: "豆瓣2025评分最高华语电影",
                  },
                  subject_collection_items: [
                    {
                      id: "37116446",
                      title: "年度精选电影",
                      card_subtitle: "2025 / CN / Drama / Cast A Cast B",
                      cover_url: "https://img.douban.example/poster.jpg",
                      url: "https://movie.douban.com/subject/37116446/",
                      rating: {
                        value: 9.2,
                      },
                    },
                  ],
                },
              },
            ],
          }),
        );
      }

      if (url.startsWith("https://api.example.com")) {
        return new Response(
          JSON.stringify({
            list: [
              {
                vod_id: 88,
                vod_name: "年度精选电影",
                vod_pic: "https://img.example/local-poster.jpg",
                vod_year: "2025",
                vod_area: "CN",
                type_name: "Movie",
                vod_content: "Local summary",
              },
            ],
          }),
        );
      }

      throw new Error(`Unexpected fetch url: ${url}`);
    }) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/annual?year=2025"), env).then((response) => response.json())).resolves.toEqual({
        ok: true,
        year: 2025,
        title: "豆瓣2025年度电影榜单",
        items: [
          {
            sourceId: 1,
            vodId: "88",
            title: "年度精选电影",
            poster: "/api/image?url=https%3A%2F%2Fimg.douban.example%2Fposter.jpg",
            year: "2025",
            area: "CN",
            type: "Movie",
            summary: "Local summary",
            rating: "9.2",
            doubanUrl: "https://movie.douban.com/subject/37116446/",
            doubanId: "37116446",
          },
        ],
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns Douban Top250 list payload", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/subject_collection/movie_top250?for_mobile=1")) {
        return new Response(
          JSON.stringify({
            title: "豆瓣电影 Top250",
            description: "根据“看过”人数、评分、评价等因素综合得出。",
            total: 250,
            updated_at: "2026-05-25 09:10:42",
            background_color: "#E1A01A",
            cover_url: "https://img.doubanio.com/cover.jpg",
            header_bg_image: "https://img.doubanio.com/header-bg.jpg",
            header_fg_image: "https://img.doubanio.com/header-fg.jpg",
          }),
        );
      }

      if (url.includes("/subject_collection/movie_top250/items?start=0&count=250")) {
        return new Response(
          JSON.stringify({
            subject_collection_items: [
              {
                id: "1292052",
                title: "肖申克的救赎",
                rank: 1,
                card_subtitle: "1994 / 美国 / 剧情 犯罪 / 弗兰克·德拉邦特 / 蒂姆·罗宾斯 摩根·弗里曼",
                description: "希望让人自由。",
                cover_url: "https://img.doubanio.com/poster.jpg",
                url: "https://movie.douban.com/subject/1292052/",
                actions: ["可播放"],
                rating: {
                  value: 9.7,
                  count: 3290982,
                },
              },
            ],
          }),
        );
      }

      throw new Error(`Unexpected fetch url: ${url}`);
    }) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/top250"), env).then((response) => response.json())).resolves.toEqual({
        ok: true,
        title: "豆瓣电影 Top250",
        description: "根据“看过”人数、评分、评价等因素综合得出。",
        total: 250,
        updatedAt: "2026-05-25 09:10:42",
        heroColor: "#E1A01A",
        cover: "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Fcover.jpg",
        headerBackground: "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Fheader-bg.jpg",
        headerForeground: "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Fheader-fg.jpg",
        items: [
          {
            doubanId: "1292052",
            rank: 1,
            title: "肖申克的救赎",
            year: "1994",
            rating: "9.7",
            ratingCount: 3290982,
            summary: "希望让人自由。",
            poster: "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Fposter.jpg",
            doubanUrl: "https://movie.douban.com/subject/1292052/",
            playable: true,
          },
        ],
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns Douban Top250 detail payload with comments and actors", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes("/movie/1292052/credits")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "celebrity-1",
                name: "蒂姆·罗宾斯",
                character: "饰 安迪",
                avatar: {
                  normal: "https://img.doubanio.com/actor.jpg",
                },
                url: "https://movie.douban.com/celebrity/1/",
              },
            ],
          }),
        );
      }

      if (url.includes("/movie/1292052/interests?")) {
        return new Response(
          JSON.stringify({
            total: 649099,
            interests: [
              {
                id: "comment-1",
                comment: "希望让你重获自由。",
                create_time: "2008-02-27 21:43:23",
                vote_count: 25772,
                rating: {
                  value: 5,
                },
                user: {
                  name: "如果",
                  avatar: "https://img.doubanio.com/user.jpg",
                  url: "https://www.douban.com/people/1/",
                },
              },
            ],
          }),
        );
      }

      if (url.endsWith("/movie/1292052")) {
        return new Response(
          JSON.stringify({
            id: "1292052",
            title: "肖申克的救赎",
            original_title: "The Shawshank Redemption",
            year: "1994",
            intro: "一场谋杀案使银行家安迪蒙冤入狱。",
            url: "https://movie.douban.com/subject/1292052/",
            cover_url: "https://img.doubanio.com/poster.jpg",
            comment_count: 649099,
            countries: ["美国"],
            genres: ["剧情", "犯罪"],
            durations: ["142分钟"],
            pubdate: ["1994-09-10(多伦多电影节)"],
            aka: ["月黑高飞", "刺激1995"],
            directors: [{ name: "弗兰克·德拉邦特" }],
            rating: {
              count: 3290982,
              value: 9.7,
            },
          }),
        );
      }

      throw new Error(`Unexpected fetch url: ${url}`);
    }) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/top250/1292052"), env).then((response) => response.json())).resolves.toEqual({
        ok: true,
        item: {
          doubanId: "1292052",
          title: "肖申克的救赎",
          originalTitle: "The Shawshank Redemption",
          year: "1994",
          rating: "9.7",
          ratingCount: 3290982,
          poster: "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Fposter.jpg",
          doubanUrl: "https://movie.douban.com/subject/1292052/",
          intro: "一场谋杀案使银行家安迪蒙冤入狱。",
          countries: ["美国"],
          genres: ["剧情", "犯罪"],
          durations: ["142分钟"],
          pubdates: ["1994-09-10(多伦多电影节)"],
          aliases: ["月黑高飞", "刺激1995"],
          commentCount: 649099,
          directors: ["弗兰克·德拉邦特"],
          actors: [
            {
              id: "celebrity-1",
              name: "蒂姆·罗宾斯",
              role: "饰 安迪",
              avatar: "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Factor.jpg",
              doubanUrl: "https://movie.douban.com/celebrity/1/",
            },
          ],
          mediaItems: [],
          shortComments: [
            {
              id: "comment-1",
              author: "如果",
              authorAvatar: "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Fuser.jpg",
              authorUrl: "https://www.douban.com/people/1/",
              rating: "5星",
              content: "希望让你重获自由。",
              createdAt: "2008-02-27 21:43:23",
              votes: 25772,
            },
          ],
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns cached Douban Top250 directory files without calling upstream", async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const cachedList = {
      ok: true,
      title: "Cached Top250",
      description: "Cached list",
      total: 1,
      updatedAt: "2026-05-25 09:10:42",
      heroColor: "#E1A01A",
      cover: null,
      headerBackground: null,
      headerForeground: null,
      items: [],
    } satisfies Awaited<ReturnType<Response["json"]>>;

    const cachedDetail = {
      ok: true,
      item: {
        doubanId: "1292052",
        title: "Cached Movie",
        originalTitle: null,
        year: "1994",
        rating: "9.7",
        ratingCount: 1,
        poster: null,
        doubanUrl: "https://movie.douban.com/subject/1292052/",
        intro: "Cached intro",
        countries: [],
        genres: [],
        durations: [],
        pubdates: [],
        aliases: [],
        commentCount: 0,
        directors: [],
        actors: [],
        mediaItems: [],
        shortComments: [],
      },
    };

    const cachedEnv: Env = {
      ...env,
      CACHE: createKvCache({
        "douban:top250:file/list.json": cachedList,
        "douban:top250:file/detail/1292052.json": cachedDetail,
      }),
    };

    try {
      await expect(worker.fetch(new Request("https://example.com/api/top250"), cachedEnv).then((response) => response.json())).resolves.toEqual(cachedList);
      await expect(worker.fetch(new Request("https://example.com/api/top250/1292052"), cachedEnv).then((response) => response.json())).resolves.toEqual(cachedDetail);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("rejects unauthenticated Top250 cache warmup requests", async () => {
    await expect(worker.fetch(new Request("https://example.com/api/admin/top250-cache", { method: "POST" }), env).then((response) => response.json())).resolves.toEqual({
      ok: false,
      error: "Unauthorized",
    });
  });

  it("resolves parser-page html responses to direct media urls when possible", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            list: [
              {
                vod_id: 7,
                vod_name: "Example Movie",
                vod_content: "Summary",
                vod_play_from: "feifan",
                vod_play_url: "Episode 1$https://parser.example.com/player?id=1001",
              },
            ],
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response('<script>var player_data={url:"https://media.example.com/from-html.m3u8"};</script>', {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      ) as typeof fetch;

    try {
      await expect(
        worker
          .fetch(
            new Request(
              "https://example.com/api/play?sourceId=1&vodId=7&episodeId=feifan%3A%3AEpisode%201%3A%3Ahttps%3A%2F%2Fparser.example.com%2Fplayer%3Fid%3D1001",
            ),
            env,
          )
          .then((response) => response.json()),
      ).resolves.toEqual({
        ok: true,
        item: {
          title: "Example Movie",
          episodeName: "Episode 1",
          url: "https://media.example.com/from-html.m3u8",
          direct: true,
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("removes feifan lines from detail payloads", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          list: [
            {
              vod_id: 7,
              vod_name: "Example Movie",
              vod_content: "Summary",
              vod_play_from: "ffm3u8$$$feifan$$$非凡",
              vod_play_url:
                "Episode 1$https://media.example.com/ep1.m3u8$$$Episode 1$https://parser.example.com/player?id=1001$$$Episode 2$https://parser.example.com/player?id=1002",
            },
          ],
        }),
      );
    }) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/detail?sourceId=1&vodId=7"), env).then((response) => response.json())).resolves.toMatchObject({
        ok: true,
        item: {
          lines: [
            {
              name: "ffm3u8",
            },
          ],
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("enriches detail payloads with Douban rating and actor credits", async () => {
    prepare
      .mockReturnValueOnce({
        all: vi.fn().mockResolvedValueOnce({
          success: true,
          results: [
            {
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
            },
          ],
        }),
        first: vi.fn(),
        get: vi.fn(),
        bind: vi.fn(),
        run: vi.fn(),
      })
      .mockReturnValueOnce({
        bind: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValueOnce({
            id: 10,
            title: "Example Movie",
            year: "2024",
            douban_url: "https://movie.douban.com/subject/1234567/",
            rating: "8.7",
            matched_name: "Example Movie",
            updated_at: "2026-05-29T00:00:00.000Z",
          }),
        }),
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
                vod_name: "Example Movie",
                vod_year: "2024",
                vod_content: "Summary",
                vod_actor: "Source Actor",
                vod_play_from: "ffm3u8",
                vod_play_url: "Episode 1$https://media.example.com/ep1.m3u8",
              },
            ],
          }),
        );
      }

      if (url.includes("m.douban.com/rexxar/api/v2/movie/1234567/credits")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "celebrity-1",
                name: "Actor One",
                character: "Lead",
                avatar: {
                  normal: "https://img.doubanio.com/view/celebrity/s_ratio_celebrity/public/p1.jpg",
                },
                url: "https://movie.douban.com/celebrity/1/",
              },
            ],
          }),
        );
      }

      throw new Error(`Unexpected fetch url: ${url}`);
    }) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/detail?sourceId=1&vodId=7"), env).then((response) => response.json())).resolves.toMatchObject({
        ok: true,
        item: {
          rating: "8.7",
          doubanUrl: "https://movie.douban.com/subject/1234567/",
          doubanId: "1234567",
          actors: "Actor One",
          actorItems: [
            {
              id: "celebrity-1",
              name: "Actor One",
              role: "Lead",
              avatar:
                "/api/image?url=https%3A%2F%2Fimg.doubanio.com%2Fview%2Fcelebrity%2Fs_ratio_celebrity%2Fpublic%2Fp1.jpg",
              doubanUrl: "https://movie.douban.com/celebrity/1/",
            },
          ],
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("falls back to source actors when Douban credits are unavailable", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          list: [
            {
              vod_id: 7,
              vod_name: "Example Movie",
              vod_content: "Summary",
              vod_actor: "Actor A / Actor B、Actor C",
              vod_play_from: "ffm3u8",
              vod_play_url: "Episode 1$https://media.example.com/ep1.m3u8",
            },
          ],
        }),
      );
    }) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/detail?sourceId=1&vodId=7"), env).then((response) => response.json())).resolves.toMatchObject({
        ok: true,
        item: {
          actors: "Actor A / Actor B、Actor C",
          actorItems: [
            {
              name: "Actor A",
              avatar: null,
              doubanUrl: null,
            },
            {
              name: "Actor B",
              avatar: null,
              doubanUrl: null,
            },
            {
              name: "Actor C",
              avatar: null,
              doubanUrl: null,
            },
          ],
        },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns a non-degraded empty rank payload when the source has no items", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ list: [] }))) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/rank?category=movie&type=hot"), env).then((response) => response.json())).resolves.toEqual({
        ok: true,
        category: "movie",
        type: "hot",
        items: [],
        degraded: false,
        failedSources: 0,
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("marks rank responses as degraded when every source fails", async () => {
    mockSourceList({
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
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response("boom", { status: 500 })) as typeof fetch;

    try {
      await expect(worker.fetch(new Request("https://example.com/api/rank?category=movie&type=hot"), env).then((response) => response.json())).resolves.toEqual({
        ok: true,
        category: "movie",
        type: "hot",
        items: [],
        degraded: true,
        failedSources: 1,
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
