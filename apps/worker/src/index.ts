import type { Env } from "./env";
import { route } from "./router";
import { json } from "./lib/http";

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    try {
      return route(request, env).catch((error) =>
        json(
          {
            ok: false,
            error: error instanceof Error ? error.message : "Internal Error",
          },
          { status: 500 },
        ),
      );
    } catch (error) {
      return Promise.resolve(
        json(
          {
            ok: false,
            error: error instanceof Error ? error.message : "Internal Error",
          },
          { status: 500 },
        ),
      );
    }
  },
};
