# CBC LAB — secure runtime configuration (no credentials in Git)

## Environment boundary
Only the LAB Cloudflare account `ea606c8df99a64c9e4cecd5f9a5dc021` may be used. The application Worker is `lab-new` (https://lab-new.giyut461.workers.dev); other existing Workers are unrelated and must not be edited. The fail-closed `CBC_ENV=lab` boundary (`lib/lab-boundary.ts`, `assertLabEnvironment`) must remain in place and must never be bypassed or relaxed in the Lab.

| Runtime binding | Type | Destination | Source |
| --- | --- | --- | --- |
| `CBC_ENV` | Non-secret Worker variable | `wrangler.jsonc` | Literal `lab` |
| `DB` | D1 database binding | `wrangler.jsonc` | `cbc-lab-db` |
| `CBC_FILES` | R2 bucket binding | `wrangler.jsonc` | `cbc-lab-files` |
| `CLOUDFLARE_ACCOUNT_ID` | Deployment-scope account ID | Shell/CI environment (not a website runtime credential) | LAB account only |

No runtime API secrets are required. Authentication state lives in D1 (`student_auth_users`, `student_sessions`, `admin_users`, `admin_sessions`) behind httpOnly cookies (`cbc_student_token`, `cbc_admin_token`); files live in R2. Never add database URLs, API keys, `NEXT_PUBLIC_*` secrets or legacy `SUPABASE_*` variables to `wrangler.jsonc`, `.env`, GitHub or chat — `scripts/lab-preflight.mjs` fails closed if any of these appear.

### Deployment gate
1. Apply/verify the Lab D1 schema (`d1/schema.sql`, `d1/seed.sql`) without touching production resources.
2. Build and deploy only the `lab-new` Worker; ensure Workers.dev exposure/routes are intentional.
3. Inspect deployed binding metadata to confirm **names only**; never read back or log values.
4. Test authentication and restricted routes, `/api/health`, and a single small test PDF in isolated R2.

Never paste secret values into chat, source, GitHub, command arguments or logs. Live verification of the deployed Worker is pending; do not treat configuration checks as runtime proof. See `LAB-STATE.md` for current status.
