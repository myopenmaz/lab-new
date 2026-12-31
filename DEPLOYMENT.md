# CBC LAB deployment (Worker `lab-new`)

This Lab bundle contains no production secrets or production data. Never point it at production resources.

## Stack
- Cloudflare Worker `lab-new`, LAB account `ea606c8df99a64c9e4cecd5f9a5dc021`, URL https://lab-new.giyut461.workers.dev
- D1 database `cbc-lab-db` (binding `DB`), schema `d1/schema.sql` (32 tables), seed `d1/seed.sql`
- R2 bucket `cbc-lab-files` (binding `CBC_FILES`)

## Configuration and deploy
1. Keep `wrangler.jsonc` as checked in: `CBC_ENV=lab`, D1 binding `DB`, R2 binding `CBC_FILES`. No keys or database URLs belong in vars; the preflight fails closed if they appear.
2. Apply schema and seed to the Lab D1 database only. Reviewed incremental migrations live in `d1/migrations/`; `d1/schema.sql` is maintained by the integration owner for fresh installs. Do not import production rows, credentials, session data or PDFs.
3. **BIGMAZ primary admin** must be provisioned before team login works: `CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=ea606c8df99a64c9e4cecd5f9a5dc021 node scripts/provision-primary-admin.mjs` (interactive hidden prompt; no password is accepted via argv or written anywhere). Do not run against any non-LAB account.
4. **Password reset email** requires external Cloudflare Email Service configuration, none of which is committed:
   - a Worker `send_email` binding named `EMAIL`, and
   - the sending domain onboarded to Email Sending (SPF/DKIM), and
   - Worker vars `EMAIL_FROM` (and optionally `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO`).
   Until all are present, reset-email status is `unconfigured` and no send is attempted or claimed. Links are never returned in API responses.
5. **Academic timetable** refresh is read-only and on-demand: one GET + one POST to AABU, never the JSP storage action, no cookies/credentials stored. Run `node scripts/refresh-aabu-timetable.mjs` (dry run) or `--apply` to store an immutable D1 snapshot. The live AABU fetch was WAF-blocked and recorded as `parse_error`; no timetable data is served as current.
6. Run `npm ci`, `npm run lab:check`, `npm test`, `npm run typecheck` and `npm run cf:build`.
7. Deploy with `npm run cf:deploy`; it runs the strict fail-closed preflight first, and `CLOUDFLARE_ACCOUNT_ID`, when set, must equal the LAB account ID. No automatic production deploy workflow exists or may be added.
8. Verify `/api/health` (expects `{status,service,checks:{r2,d1},timestamp}`, 200/503), auth flows and role boundaries using synthetic accounts only.

## Preview / current status
- The `mission/cbc-platform-improvements` branch integration is verified locally (typecheck, 1339 tests, build, strict preflight all pass) but is **not yet deployed**. The last live deployment is commit `63405d0` on `main`.
- Do not treat static or configuration checks as proof of live behavior; schedule live QA against the deployed Worker after a deploy.

No runtime API secrets are required: storage and database access come from the D1/R2 bindings and auth state lives in D1. Never store secret values in source, `wrangler.jsonc`, `.env`, logs, chat or client bundles.

Note: `graphify update` is not available (graphify CLI not installed in this environment); `graphify-out/` is untracked and must not be committed.
