# CBC LAB ONLY — Deployment is disabled until verification

This Lab bundle was derived from CBC Production source; it contains no production secrets or production data.

## Configuration
1. Restore or create a dedicated Supabase Lab project; apply SQL migrations only to Lab. Do not import auth.users, admin_sessions, tokens, passwords or activity logs.
2. Set CBC_LAB_SUPABASE_REF, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in wrangler.jsonc to the Lab project values; URL must match the ref exactly.
3. Set SUPABASE_SECRET_KEY in Lab Cloudflare secret store only.
4. Create Cloudflare R2 bucket cbc-lab-files in the Lab account. Use only authorized test files.
5. Supply the three JPEG assets through an authorized binary Git upload; the font needs separate licensed restoration.
6. Run npm ci, npm run lab:check, npm test and npm run cf:build. Before deployment CLOUDFLARE_ACCOUNT_ID MUST equal the Lab account ID.
7. Deployment is guarded by a strict fail-closed preflight. No automatic production GitHub deploy workflow is included.
8. Verify Lab RLS, auth, role flows, resource bindings and /api/health.

Never point Lab to Production Supabase or Production R2.