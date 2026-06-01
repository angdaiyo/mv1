import type { Env } from "../../env";

export interface AdminUser {
  id: number;
  username: string;
  password_hash: string;
}

export async function findAdminByUsername(env: Env, username: string): Promise<AdminUser | null> {
  const result = await env.DB.prepare(
    "SELECT id, username, password_hash FROM admin_users WHERE username = ?",
  )
    .bind(username)
    .first<AdminUser>();

  return result ?? null;
}
