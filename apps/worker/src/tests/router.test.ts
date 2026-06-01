import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../index";
import type { Env } from "../env";

const env: Env = {
  DB: {
    prepare() {
      throw new Error("Not used in health route test");
    },
  },
  ADMIN_SESSION_SECRET: "test-secret",
};

describe("worker health route", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns ok payload", async () => {
    const response = await worker.fetch(new Request("https://example.com/api/health"), env);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("proxies annual audio with range headers", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("audio", {
      status: 206,
      headers: {
        "accept-ranges": "bytes",
        "content-length": "5",
        "content-range": "bytes 0-4/100",
        "content-type": "application/octet-stream",
      },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await worker.fetch(
      new Request(
        "https://example.com/api/image?url=https%3A%2F%2Fimg2.doubanio.com%2Fcuphead%2Fassets%2Ftrack.mp3",
        {
          headers: {
            accept: "audio/*",
            range: "bytes=0-4",
          },
        },
      ),
      env,
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("content-type")).toBe("audio/mpeg");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-range")).toBe("bytes 0-4/100");
    const proxiedRequest = fetchMock.mock.calls[0]?.[1];
    expect(new Headers(proxiedRequest?.headers).get("range")).toBe("bytes=0-4");
  });

  it("allows proxied annual video assets", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("video", {
      status: 206,
      headers: {
        "content-range": "bytes 0-4/100",
        "content-type": "application/octet-stream",
      },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await worker.fetch(
      new Request(
        "https://example.com/api/image?url=https%3A%2F%2Fmv1.doubanio.com%2Fclip.mp4",
      ),
      env,
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("content-type")).toBe("video/mp4");
    expect(response.headers.get("content-range")).toBe("bytes 0-4/100");
    const proxiedRequest = fetchMock.mock.calls[0]?.[1];
    expect(new Headers(proxiedRequest?.headers).get("range")).toBe("bytes=0-1048575");
  });

  it("returns top250 bad request when douban id is invalid", async () => {
    const response = await worker.fetch(new Request("https://example.com/api/top250/not-a-number"), env);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "Bad Request",
    });
  });
});
