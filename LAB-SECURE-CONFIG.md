# CBC LAB — secure runtime configuration (no credentials in Git)

## Environment boundary
Only the LAB Cloudflare account and LAB Supabase project can be used. The application Worker name is `cbc-lab-platform`; other existing Workers are unrelated and must not be edited.

| Runtime binding | Type | Destination | Source |
| --- | --- | --- | --- |
| `CBC_ENV` | Non-secret Worker variable | `wrangler.jsonc` | Literal `lab` |
| `CBC_LAB_SUPABASE_REF` | Non-secret Worker variable | `wrangler.jsonc` | LAB project reference |
| `SUPABASE_URL` | Non-secret Worker variable | `wrangler.jsonc` | LAB project HTTPS URL |
| `SUPABASE_PUBLISHABLE_KEY` | Worker **secret_text** | Cloudflare LAB Worker Settings > Variables and Secrets | Supabase LAB default publishable key |
| `SUPABASE_SECRET_KEY` | Worker **secret_text**, server only | Cloudflare LAB Worker Settings > Variables and Secrets | Newly obtained LAB-only `sb_secret_` key, never a production key |
| `CBC_FILES` | R2 bucket binding | `wrangler.jsonc` | `cbc-lab-files` |
| `CLOUDFLARE_ACCOUNT_ID` | Deployment-scope account ID | Shell/CI environment (not website runtime credential) | LAB account only |

### Important
The app currently reads `process.env.SUPABASE_URL`, `process.env.SUPABASE_PUBLISHABLE_KEY`, and `process.env.SUPABASE_SECRET_KEY`. Use **regular per-Worker secret text bindings** (exposed as strings to the Worker runtime) when deploying the real application. Do not substitute an account-level Secrets Store binding without adapting code: that binding requires async `.get()` and is not the same runtime type.

No key values are present in this file, `wrangler.jsonc`, or any other intended tracked LAB config. `SUPABASE_SECRET_KEY` grants elevated access and must never be sent to the browser or exposed as `NEXT_PUBLIC_*`.

### Deployment gate
1. Finish LAB-only database migrations and verify schema/RLS without using Production.
2. Build and deploy only the real `cbc-lab-platform` Worker; ensure Workers.dev exposure/routes are intentional.
3. Add the two Supabase LAB key values to the actual LAB Worker **Variables and Secrets** settings, not to Wrangler vars/GitHub.
4. Inspect the Worker secrets metadata to confirm **names only**; never read back or log values.
5. Test authentication and restricted routes, /api/health, and a single small test PDF in isolated R2.

## Status on 2026-10-30
The real Worker is deployed at `https://cbc-lab-platform.codebluecrew.workers.dev`
with the LAB R2 binding. `SUPABASE_PUBLISHABLE_KEY` and
`SUPABASE_SECRET_KEY` are installed as Worker secrets. The live health route
returns HTTP 200 with R2, public Supabase, and Supabase Admin checks all `ok`.
This supersedes the earlier failed attempt and missing-secret state.

Never paste secret values into chat, source, GitHub, command arguments or logs.
Authentication and PDF workflows remain a separate QA step. Read
`../REPORT.md` for current evidence and pending checks.
