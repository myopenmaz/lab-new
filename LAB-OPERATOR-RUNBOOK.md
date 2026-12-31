# CBC LAB — operator instructions

## Current stack
- Worker `lab-new` in Cloudflare LAB account `ea606c8df99a64c9e4cecd5f9a5dc021`; URL https://lab-new.giyut461.workers.dev
- D1 database `cbc-lab-db` (binding `DB`): **32 tables** defined in `d1/schema.sql`, seed in `d1/seed.sql`; incremental migrations reviewed in `d1/migrations/`
- R2 bucket `cbc-lab-files` (binding `CBC_FILES`), PDF files only
- GitHub `myopenmaz/lab-new`, branch `main`; feature work on `mission/cbc-platform-improvements`
- `/api/health` checks D1 + R2 and returns `{status,service,checks:{r2,d1},timestamp}` with 200/503

## Checks
1. `npm run lab:check` (static config preflight) and `npm test` before any release step; `npm run typecheck` and `npm run build` must pass.
2. Deploy only via `npm run cf:deploy`, which runs the strict fail-closed preflight. Never bypass the preflight.
3. After a deploy: verify `/api/health`, student and team login, role boundaries and one small synthetic PDF flow with synthetic accounts only.

## Procedures

### Provision BIGMAZ primary admin (one-time)
The D1 `password_hash` is the sole authority for BIGMAZ; there is no committed fallback hash. Provision interactively (password is hidden, never accepted via argv, never written to a file/log):

```
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=ea606c8df99a64c9e4cecd5f9a5dc021 \
  node scripts/provision-primary-admin.mjs
```

The script requires `CLOUDFLARE_API_TOKEN` (D1 edit permission on the LAB account) and refuses to run against any non-LAB account. It updates only the BIGMAZ `primary_admin` row, revokes existing admin sessions, and sets `must_change_password` so the first login forces a password change.

### Student password reset
- Public endpoints: `POST /api/student-auth/password-reset/request` and `POST /api/student-auth/password-reset/confirm`.
- Tokens are stored as SHA-256 hashes only, live 30 minutes, single-use. The plaintext token is sent only by email.
- Email delivery requires the external `EMAIL` binding + `EMAIL_FROM` (Cloudflare Email Service). When unconfigured, the request endpoint returns a generic success without sending — no user enumeration, no token leakage.

### Academic timetable refresh (read-only, on-demand)
```
node scripts/refresh-aabu-timetable.mjs           # dry run: fetch + parse + report
node scripts/refresh-aabu-timetable.mjs --apply   # store immutable D1 snapshot (needs CLOUDFLARE_API_TOKEN)
```
Safety: exactly one GET + one POST to AABU; the JSP storage action is never sent; no cookies/credentials stored; snapshot rows are immutable and additive, so a failed refresh never deletes or overwrites prior snapshots. Servable states are `ok` and `partial` only; `parse_error`/`invalid`/stale/wrong-term snapshots are never served as current. The live AABU fetch was WAF-blocked and recorded as `parse_error` — no timetable data is served as current.

## Rules
- LAB only: never modify production resources, and never edit unrelated Workers, buckets or databases.
- Use synthetic identities and a small synthetic PDF. Never copy production users, secrets or files.
- Keep secret values out of source, logs and chat (see `LAB-SECURE-CONFIG.md`).
- D1 schema changes are applied to Lab only, through `d1/schema.sql`/`d1/seed.sql` or reviewed incremental SQL. Never apply the removed legacy (non-D1) migration SQL artifacts.
- Do not insert stale/wrong-term timetable fixture snapshots as current data.

Note: `graphify update` is not available (graphify CLI not installed in this environment); `graphify-out/` is untracked and must not be committed.
