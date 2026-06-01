# Public Release Review

This file summarizes items that were removed, sanitized, or still require owner confirmation before publishing this repository publicly.

## Sanitized In This Branch

- `wrangler.toml`: replaced the live route, D1 database ID, KV namespace ID, and deployment database name with public placeholders.
- `apps/worker/src/db/seed-admin.sql`: removed because it contained a reusable admin password hash.
- `apps/worker/src/db/update-admin-password.sql`: removed because it contained a reusable admin password hash.
- `apps/worker/src/db/update-ffzy-headers.sql`: removed because it contained provider-specific request headers.
- `.gitignore`: added `.dev.vars`, `.env`, `.env.*`, and `.admin-seed.sql`.
- `apps/worker/scripts/make-admin-seed.mjs`: now generates a random admin password when no password is supplied and prints it once outside the SQL output.

## Confirm Before Publishing

- `apps/web/public/media/annual-audio/*.mp3`: confirm you have distribution rights for the bundled audio.
- `apps/web/public/top250-snapshot.json`: confirm you are comfortable publishing cached public ranking data.
- `apps/web/src/features/search/annualBoards.ts`: confirm you are comfortable publishing cached public annual board data.
- `docs/superpowers/**`: removed from the public snapshot and ignored because it contains internal design/process notes and local absolute paths.

## Git History Warning

The current working tree is sanitized, but `git log -S` found removed sensitive values in existing history:

- live D1 database ID in commit `0656dfb`
- live KV namespace ID in commit `0656dfb`
- live route domain in commit `794c8b5`
- committed admin password hash in commit `0656dfb`

If this repository has not been published before, publish from a clean history instead of pushing the existing private history. Two practical options:

- create a new public repository from the current sanitized snapshot without previous commits
- rewrite history with a tool such as `git filter-repo`, then force-push only after confirming no collaborators rely on the old history

If any previous history was already public, rotate the Cloudflare resources/secrets and replace the admin password before continuing.

## Suggested Final Scan

Run:

```bash
git status --short
git grep -n -i -E "secret|token|password|passwd|pwd|cookie|credential|api[_-]?key|access[_-]?key|database_id|kv_namespaces|zone_name|ADMIN_SESSION_SECRET|BEGIN PRIVATE KEY|mv1\\.cc\\.cd|f226c4e8|64a0460248bc4fc9a0636c7e49512b55"
```

Expected remaining matches are code, tests, docs, placeholders, and example values only.
