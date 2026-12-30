# CBC LAB deployment (Worker `lab-new`)

This Lab bundle contains no production secrets or production data. Never point it at production resources.

## Stack
- Cloudflare Worker `lab-new`, LAB account `ea606c8df99a64c9e4cecd5f9a5dc021`, URL https://lab-new.giyut461.workers.dev
- D1 database `cbc-lab-db` (binding `DB`), schema `d1/schema.sql`, seed `d1/seed.sql`
- R2 bucket `cbc-lab-files` (binding `CBC_FILES`)

## Configuration and deploy
1. Keep `wrangler.jsonc` as checked in: `CBC_ENV=lab`, D1 binding `DB`, R2 binding `CBC_FILES`. No keys or database URLs belong in vars; the preflight fails closed if they appear.
2. Apply schema and seed to the Lab D1 database only. Do not import production rows, credentials, session data or PDFs.
3. Run `npm ci`, `npm run lab:check`, `npm test`, `npm run typecheck` and `npm run cf:build`.
4. Deploy with `npm run cf:deploy`; it runs the strict fail-closed preflight first, and `CLOUDFLARE_ACCOUNT_ID`, when set, must equal the LAB account ID. No automatic production deploy workflow exists or may be added.
5. Verify `/api/health` (expects `{status,service,checks:{r2,d1},timestamp}`, 200/503), auth flows and role boundaries using synthetic accounts only. Live verification of the current deployment is pending.

No runtime API secrets are required: storage and database access come from the D1/R2 bindings and auth state lives in D1. Never store secret values in source, `wrangler.jsonc`, `.env`, logs, chat or client bundles.
