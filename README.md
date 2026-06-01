# Video Site MVP

Monorepo for a React web app and a Cloudflare Worker API. The current deployment shape is a single Worker that serves the built SPA as static assets and handles `/api/*` on the same hostname.

## What is implemented now

- Web app routes for search, admin, detail, and playback.
- Worker routes for health, search, detail, play, rank, admin login, and admin source management.
- D1-backed storage models for admin users, source sites, source health, and Douban cache records.
- KV is wired as a cache binding placeholder, but this slice does not depend on any specific KV data shape yet.

## Local setup

Install dependencies from the repo root:

```bash
pnpm install
```

Run the web app:

```bash
pnpm dev:web
```

Run the worker locally:

```bash
ADMIN_SESSION_SECRET="$(openssl rand -base64 32)" pnpm dev:worker
```

The worker bootstrap refuses to start in local dev until `ADMIN_SESSION_SECRET` is set.

## Testing

Run all package tests:

```bash
pnpm test
```

Run type checks:

```bash
pnpm check
```

Run a single package when needed:

```bash
pnpm --filter web test
pnpm --filter worker test
```

## D1 bootstrap

The current schema lives at `apps/worker/src/db/schema.sql`. To bootstrap a local D1 database, run:

```bash
wrangler d1 execute video-site-db --local --file=apps/worker/src/db/schema.sql
```

For Cloudflare, create the real D1 database first, then update `wrangler.toml` with the real database ID before deploying.

## Admin bootstrap

This project does not create an admin user automatically. If `admin_users` is empty, `/admin` login will always fail.

Generate an `INSERT` statement. If no password is supplied, the script creates a random password and prints it once:

```bash
pnpm --filter worker make-admin-seed admin
```

Then execute the emitted SQL against D1:

```bash
wrangler d1 execute video-site-db --remote --command "<paste-the-insert-sql>"
```

The content features also depend on at least one enabled row in `source_sites`. If `source_sites` is empty, search, detail, play, and ranking APIs will return empty results or not found responses by design.

## Cloudflare deployment prerequisites

Before deploying, set these up in the Cloudflare environment:

- `ADMIN_SESSION_SECRET`
- Real D1 database ID in `wrangler.toml`
- Real KV namespace ID in `wrangler.toml`
- Built web assets in `apps/web/dist`

The checked-in `wrangler.toml` uses placeholder resource IDs so Wrangler can parse the file locally. Replace them with live Cloudflare IDs before production deploys, but do not commit those live IDs back to a public repository.

For a step-by-step AI-assisted deployment runbook, see `docs/deployment-ai-runbook.md`.

## Deploy

After the real Cloudflare resources are wired up:

```bash
pnpm --filter web build
wrangler deploy --config wrangler.toml
```

The Worker serves the SPA from `apps/web/dist` and handles `/api/*` first. That matches the frontend, which calls relative API paths such as `/api/search`.

If you are iterating on the worker locally, keep `ADMIN_SESSION_SECRET` exported in the shell you use for `pnpm dev:worker`.

## Current scope and limits

- Search, detail, play, and rank are implemented against enabled source records.
- Admin login and source CRUD are available in the worker and UI.
- The app currently focuses on the Cloudflare Workers + D1 + KV path; no alternate backend is configured.
- The existing config still needs real Cloudflare resource IDs, a production-grade admin secret, and seeded D1 data before live deployment is actually usable.

This branch is intended to move directly into Cloudflare configuration and deployment next.
