# CBC LAB — operator instructions

## Current stack
- Worker `lab-new` in Cloudflare LAB account `ea606c8df99a64c9e4cecd5f9a5dc021`; URL https://lab-new.giyut461.workers.dev
- D1 database `cbc-lab-db` (binding `DB`): 29 tables defined in `d1/schema.sql`, seed in `d1/seed.sql`
- R2 bucket `cbc-lab-files` (binding `CBC_FILES`), PDF files only
- GitHub `myopenmaz/lab-new`, branch `main`
- `/api/health` checks D1 + R2 and returns `{status,service,checks:{r2,d1},timestamp}` with 200/503

## Checks
1. `npm run lab:check` (static config preflight) and `npm test` before any release step.
2. Deploy only via `npm run cf:deploy`, which runs the strict fail-closed preflight. Never bypass the preflight.
3. After a deploy: verify `/api/health`, student and team login, role boundaries and one small synthetic PDF flow with synthetic accounts only. Live verification of the current deployment is still pending; see `LAB-STATE.md`.

## Rules
- LAB only: never modify production resources, and never edit unrelated Workers, buckets or databases.
- Use synthetic identities and a small synthetic PDF. Never copy production users, secrets or files.
- Keep secret values out of source, logs and chat (see `LAB-SECURE-CONFIG.md`).
- D1 schema changes are applied to Lab only, through `d1/schema.sql`/`d1/seed.sql` or reviewed incremental SQL. Never apply the removed legacy (non-D1) migration SQL artifacts.
