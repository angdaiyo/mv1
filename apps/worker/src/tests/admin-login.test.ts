import { describe, expect, it } from "vitest";
import worker from "../index";
import type { Env } from "../env";
import { hashPassword, verifyAdminToken } from "../lib/auth";

function createDb(firstResult: unknown, success = true): Env["DB"] {
  return {
    prepare() {
      return {
        bind() {
          return this;
        },
        async first<T = unknown>() {
          return firstResult as T | null;
        },
        async all<T = unknown>() {
          return { success, meta: {}, results: [] };
        },
        async get<T = unknown>() {
          return null as T | null;
        },
        async run() {
          return { success: true, meta: {} };
        },
      };
    },
  };
}

async function login(body: unknown, db: Env["DB"]): Promise<Response> {
  return worker.fetch(
    new Request("https://example.com/api/admin/login", {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    {
      DB: db,
      ADMIN_SESSION_SECRET: "secret",
    },
  );
}

describe("admin login", () => {
  it("returns 400 for bad requests", async () => {
    const missingFields = await login({ username: "admin" }, createDb(null));
    expect(missingFields.status).toBe(400);
    expect(await missingFields.json()).toEqual({ ok: false, error: "Bad Request" });

    const invalidJson = await worker.fetch(
      new Request("https://example.com/api/admin/login", {
        method: "POST",
        body: "{",
      }),
      {
        DB: createDb(null),
        ADMIN_SESSION_SECRET: "secret",
      },
    );
    expect(invalidJson.status).toBe(400);
    expect(await invalidJson.json()).toEqual({ ok: false, error: "Bad Request" });
  });

  it("returns 401 for invalid credentials", async () => {
    const response = await login(
      { username: "admin", password: "bad" },
      createDb({ id: 1, username: "admin", password_hash: await hashPassword("good") }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ ok: false, error: "Unauthorized" });
  });

  it("returns 200 for valid credentials with a non-secret token", async () => {
    const response = await login(
      { username: "admin", password: "good" },
      createDb({ id: 1, username: "admin", password_hash: await hashPassword("good") }),
    );

    expect(response.status).toBe(200);
    const payload = (await response.json()) as { ok: boolean; token: string };
    expect(payload.ok).toBe(true);
    expect(payload.token).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(payload.token).not.toContain("secret");

    const verified = await verifyAdminToken(payload.token, "secret");
    expect(verified).not.toBeNull();
    expect(verified).toMatchObject({ sub: 1 });

    if (verified) {
      const [version, encodedPayload, signature] = payload.token.split(".");
      const payloadBytes = Uint8Array.from(atob(encodedPayload), (char) => char.charCodeAt(0));
      payloadBytes[0] ^= 1;
      const tamperedPayload = btoa(String.fromCharCode(...payloadBytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      const tamperedToken = `${version}.${tamperedPayload}.${signature}`;
      await expect(verifyAdminToken(tamperedToken, "secret")).resolves.toBeNull();
    }
  });
});
