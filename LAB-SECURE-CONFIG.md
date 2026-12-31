# CBC LAB — secure runtime configuration (no credentials in Git)

## Environment boundary
Only the LAB Cloudflare account `ea606c8df99a64c9e4cecd5f9a5dc021` may be used. The application Worker is `lab-new` (https://lab-new.giyut461.workers.dev); other existing Workers are unrelated and must not be edited. The fail-closed `CBC_ENV=lab` boundary (`lib/lab-boundary.ts`, `assertLabEnvironment`) must remain in place and must never be bypassed or relaxed in the Lab.

| Runtime binding | Type | Destination | Source |
| --- | --- | --- | --- |
| `CBC_ENV` | Non-secret Worker variable | `wrangler.jsonc` | Literal `lab` |
| `DB` | D1 database binding | `wrangler.jsonc` | `cbc-lab-db` |
| `CBC_FILES` | R2 bucket binding | `wrangler.jsonc` | `cbc-lab-files` |
| `EMAIL` | Worker `send_email` binding | wrangler.jsonc (operator-added) | Cloudflare Email Service |
| `EMAIL_FROM` | Worker var/secret | wrangler.jsonc or `.dev.vars` | operator-configured |
| `EMAIL_FROM_NAME` | optional Worker var | wrangler.jsonc or `.dev.vars` | operator-configured |
| `EMAIL_REPLY_TO` | optional Worker var | wrangler.jsonc or `.dev.vars` | operator-configured |
| `CLOUDFLARE_ACCOUNT_ID` | Deployment-scope account ID | Shell/CI environment (not a website runtime credential) | LAB account only |
| `CLOUDFLARE_API_TOKEN` | Provisioning/refresh token | Shell/CI environment only, never committed | D1 edit on LAB account |

## Email configuration (password reset)
Password-reset links are delivered via Cloudflare Email Service. Sending requires ALL of the following, deliberately NOT committed to `wrangler.jsonc`:
1. A Worker `send_email` binding named `EMAIL`.
2. The sending domain onboarded to Email Sending (`wrangler email sending enable <domain>`, with SPF/DKIM published).
3. Worker vars/secrets: `EMAIL_FROM` (address on the onboarded domain), optionally `EMAIL_FROM_NAME` and `EMAIL_REPLY_TO`.

Until every item is present, reset-email status is `unconfigured` and no send is attempted or claimed. The reset-request endpoint always returns a generic success (no user enumeration) and never returns the token in an API response.

## BIGMAZ primary admin
The D1 `password_hash` column is the sole authority for the primary admin `BIGMAZ`. There is intentionally no committed fallback hash. Provision BIGMAZ with `scripts/provision-primary-admin.mjs`, which writes a fresh scrypt hash to LAB D1 via the Cloudflare REST API (interactive hidden prompt; no password on the command line, no password logged). Existing BIGMAZ sessions are revoked and `must_change_password` is set.

## Authentication state
Lives in D1 (`student_auth_users`, `student_sessions`, `admin_users`, `admin_sessions`, `password_reset_tokens`) behind httpOnly cookies (`cbc_student_token`, `cbc_admin_token`); files live in R2. Reset-token table stores only SHA-256 hashes; tokens are single-use with a 30-minute TTL.

No runtime API secrets are required for normal operation. Never add database URLs, API keys, `NEXT_PUBLIC_*` secrets or legacy `SUPABASE_*` variables to `wrangler.jsonc`, `.env`, GitHub or chat — `scripts/lab-preflight.mjs` fails closed if any of these appear.

## Deployment gate
1. Apply/verify the Lab D1 schema (`d1/schema.sql`, `d1/seed.sql`) without touching production resources.
2. Build and deploy only the `lab-new` Worker; ensure Workers.dev exposure/routes are intentional.
3. Inspect deployed binding metadata to confirm **names only**; never read back or log values.
4. Test authentication and restricted routes, `/api/health`, and a single small test PDF in isolated R2.

Never paste secret values into chat, source, GitHub, command arguments or logs. Live verification of the deployed Worker is pending; do not treat configuration checks as runtime proof. See `LAB-STATE.md` for current status.

Note: `graphify update` is not available (graphify CLI not installed in this environment); `graphify-out/` is untracked and must not be committed.
