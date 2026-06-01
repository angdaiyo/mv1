import type { Env } from "../../env";
import { findAdminByUsername } from "../../db/repositories/adminRepository";
import { createAdminToken, verifyPassword } from "../../lib/auth";
import { json } from "../../lib/http";

export async function login(request: Request, env: Env): Promise<Response> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Bad Request" }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return json({ ok: false, error: "Bad Request" }, { status: 400 });
  }

  const payload = body as { username?: unknown; password?: unknown };
  if (typeof payload.username !== "string" || typeof payload.password !== "string" || !payload.username || !payload.password) {
    return json({ ok: false, error: "Bad Request" }, { status: 400 });
  }

  try {
    const user = await findAdminByUsername(env, payload.username);
    if (!user || !(await verifyPassword(payload.password, user.password_hash))) {
      return json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    return json({ ok: true, token: await createAdminToken(user.id, env.ADMIN_SESSION_SECRET) });
  } catch (error) {
    return json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Internal Error",
      },
      { status: 500 },
    );
  }
}
