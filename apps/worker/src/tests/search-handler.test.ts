import { describe, expect, it, vi } from "vitest";
import { handleSearch } from "../features/search/searchHandler";

describe("handleSearch", () => {
  it("normalizes maccms search results", async () => {
    const fetchJson = vi.fn().mockResolvedValue({
      list: [
        {
          vod_id: 7,
          vod_name: "Example Movie",
          vod_pic: "https://img.example/poster.jpg",
          vod_year: "2024",
          vod_area: "CN",
          type_name: "Movie",
          vod_content: "Summary",
        },
      ],
    });

    const results = await handleSearch({
      keyword: "search term",
      sources: [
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
        {
          id: 2,
          name: "Source Two",
          base_url: "https://api.example.com/root/",
          api_type: "maccms_vod_json",
          search_path: "api.php/provide/vod?foo=bar",
          detail_path: "/api.php/provide/vod",
          rank_path: "/api.php/provide/vod",
          is_enabled: 1,
          priority: 2,
          timeout_ms: 5000,
          headers_json: "{}",
        },
      ],
      fetchJson,
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual(
      expect.objectContaining({
        sourceId: 1,
        vodId: "7",
        title: "Example Movie",
        poster: "https://img.example/poster.jpg",
        year: "2024",
        area: "CN",
        type: "Movie",
        summary: "Summary",
        rating: null,
        doubanUrl: null,
      }),
    );
    expect(fetchJson).toHaveBeenNthCalledWith(
      1,
      "https://api.example.com/api.php/provide/vod?ac=detail&wd=search+term",
    );
    expect(fetchJson).toHaveBeenNthCalledWith(
      2,
      "https://api.example.com/root/api.php/provide/vod?foo=bar&ac=detail&wd=search+term",
    );
  });
});
