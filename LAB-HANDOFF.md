# CBC Lab handoff — 2026-10-30

This source import was prepared from user-uploaded CBC Production main ZIP, cross-checked against GitHub source tree at commit 5f9e9f829d2659c7d9172f78c086e75c6b121012.

## Isolating changes
- Cloudflare Worker renamed to cbc-lab-platform; R2 binding uses lab-only cbc-lab-files.
- Production Supabase URL and publishable key removed from Wrangler runtime configuration.
- Runtime Supabase URL allowlist added to team/admin clients and health endpoint.
- Production deployment/preview GitHub Actions removed.
- Strict Lab-only deploy preflight added to cf:deploy.
- No production database rows, credentials, session data or R2 objects were imported.

## Current status
Source import is committed to an isolated GitHub branch. It is NOT a complete working clone or deployed Worker.
The GitHub connector does not support binary blob reading from the private source repository. Three JPEG assets are missing, plus the separately omitted bundled font. See LAB-IMPORT-STATUS.md for exact paths. Do not deploy until restored.
Supabase Lab project is INACTIVE and has not been restored. R2 Lab bucket / Worker deployment have not been created as part of this GitHub-only step.

## Before deployment
1. Restore or create an isolated Lab Supabase project and apply migrations; use fresh Lab Auth users.
2. Supply ONLY Lab Supabase URL / publishable key and Lab Cloudflare secret; do not copy Production secrets.
3. Create isolated Lab R2 bucket and import only approved educational content.
4. Restore three JPEG assets using authenticated binary upload. Restore the font only if licensed.
5. Run npm ci, npm run lab:check, npm test, npm run typecheck and npm run cf:build.
6. Verify permissions/RLS, tenant and role boundaries, login, navigation, PDF assets and /api/health.
7. Never merge/import the Lab settings to Production or enable automatic deployment without review.

Separate Batch 1 CPU candidate was not included in this source import.
