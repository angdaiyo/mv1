# AI-Assisted Deployment Runbook

This guide is written for someone deploying the project with an AI coding agent. Paste this file into the agent context and ask it to execute the steps, one at a time, while keeping secrets out of git.

## Repository Safety Rules

- Do not commit Cloudflare account IDs, D1 database IDs, KV namespace IDs, route domains, API tokens, admin passwords, generated SQL containing password hashes, `.dev.vars`, or Wrangler local state.
- Keep `wrangler.toml` in public form unless this is a private deployment fork.
- Store runtime secrets with `wrangler secret put`, not in source files.
- Generated admin passwords are shown once. Save them in a password manager.

## Sensitive Items To Confirm Before Publishing

Review these before pushing to a public git host:

- `wrangler.toml`: contains placeholder D1/KV IDs and no private route by default.
- `apps/worker/src/db/seed-admin.sql`: should not exist in the public repository.
- `apps/worker/src/db/update-admin-password.sql`: should not exist in the public repository.
- `apps/worker/src/db/update-*.sql`: should not exist unless it contains public, generic migration logic.
- `.dev.vars`, `.env*`, `.wrangler/`, `dist/`, and `node_modules/`: should be ignored and absent from git.
- `apps/web/public/top250-snapshot.json` and `apps/web/src/features/search/annualBoards.ts`: public cached Douban-derived content, not credentials. Confirm you are comfortable publishing this data.
- `apps/web/public/media/annual-audio/*.mp3`: bundled audio assets. Confirm license and distribution rights before publishing.

Run this scan before publishing:

```bash
git status --short
git grep -n -i -E "secret|token|password|passwd|pwd|cookie|credential|api[_-]?key|access[_-]?key|database_id|kv_namespaces|zone_name|ADMIN_SESSION_SECRET|BEGIN PRIVATE KEY"
```

## Prerequisites

- Node.js 22 or newer.
- pnpm 10.x.
- A Cloudflare account.
- Wrangler authenticated with `wrangler login`.
- A domain in Cloudflare if deploying with a custom route.

## Local Verification

```bash
pnpm install
pnpm test
pnpm check
pnpm --filter web build
pnpm --filter worker build
```

`pnpm --filter worker build` runs a Wrangler dry run and requires parseable placeholder or real Cloudflare bindings in `wrangler.toml`.

## Cloudflare Resource Setup

Create a D1 database:

```bash
wrangler d1 create video-site-db
```

Copy the returned `database_id` into your deployment copy of `wrangler.toml`.

Create a KV namespace:

```bash
wrangler kv namespace create CACHE
```

Copy the returned `id` into your deployment copy of `wrangler.toml`.

If using a custom domain, uncomment and edit the `routes` block in `wrangler.toml`.

## Secrets

Generate and store the admin session secret:

```bash
openssl rand -base64 32
wrangler secret put ADMIN_SESSION_SECRET
```

Paste the generated value when Wrangler prompts. Do not write it to a file in the repository.

## Database Bootstrap

Apply the schema:

```bash
wrangler d1 execute video-site-db --remote --file=apps/worker/src/db/schema.sql
```

Create the admin user. This prints SQL to stdout and the random password to stderr:

```bash
pnpm --filter worker make-admin-seed admin > .admin-seed.sql
```

Save the printed password immediately, then run:

```bash
wrangler d1 execute video-site-db --remote --file=.admin-seed.sql
Remove-Item .admin-seed.sql
```

On macOS or Linux, replace the last command with:

```bash
rm .admin-seed.sql
```

## Source Provider Setup

The app needs at least one enabled row in `source_sites` before search, detail, play, and rank APIs return useful content.

Use the admin UI after deployment, or insert a provider manually:

```sql
INSERT INTO source_sites (
  name,
  base_url,
  api_type,
  search_path,
  detail_path,
  rank_path,
  is_enabled,
  priority,
  timeout_ms,
  headers_json,
  created_at,
  updated_at
) VALUES (
  'Example Source',
  'https://example.com',
  'maccms-json',
  '/api.php/provide/vod',
  '/api.php/provide/vod',
  '/api.php/provide/vod',
  1,
  100,
  5000,
  '{}',
  datetime('now'),
  datetime('now')
);
```

Replace `base_url` and headers with values you are allowed to use.

## Deploy

```bash
pnpm --filter web build
wrangler deploy --config wrangler.toml
```

After deployment, verify:

```bash
curl https://YOUR_HOST/api/health
```

Then open:

- `https://YOUR_HOST/`
- `https://YOUR_HOST/admin`

Log in with the generated admin credentials and add or test source providers.

## AI Agent Prompt

Use this prompt with a deployment agent:

```text
Deploy this Cloudflare Worker + React SPA project. Follow docs/deployment-ai-runbook.md exactly. Before changing files, scan for secrets and show me anything that should not be public. Do not commit Cloudflare IDs, custom domains, tokens, generated SQL, admin passwords, .dev.vars, .env files, or Wrangler state. Use wrangler secrets for ADMIN_SESSION_SECRET. Generate the admin password with pnpm --filter worker make-admin-seed admin, show me the generated password, execute the SQL against D1, then delete the SQL file. Run pnpm test, pnpm check, pnpm --filter web build, and wrangler deploy. Report exact commands and any values I must fill in manually.
```
