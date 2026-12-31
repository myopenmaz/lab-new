# CBC LAB — current state (updated 2026-12-31)

## Stack (migrated from Supabase/Postgres to Cloudflare D1 + R2)
- Worker `lab-new` in Cloudflare account `ea606c8df99a64c9e4cecd5f9a5dc021`; target URL https://lab-new.giyut461.workers.dev. Source branch `mission/cbc-platform-improvements` (uncommitted integration work; not yet deployed).
- GitHub `myopenmaz/lab-new`, branch `main` (last deployed commit `63405d0`).
- D1 `cbc-lab-db` (binding `DB`): **32 tables** defined in `d1/schema.sql` (adds `password_reset_tokens`, `timetable_snapshots`, `timetable_refresh_runs`); reviewed incremental migrations kept in `d1/migrations/`; seed in `d1/seed.sql`.
- Student auth: D1 `student_auth_users` + `student_sessions`, httpOnly cookie `cbc_student_token`. Password reset via `password_reset_tokens` (SHA-256 hash only, 30-minute TTL, single-use); reset links delivered by Cloudflare Email Service (see email config below).
- Team auth: D1 `admin_users`/`admin_sessions`, httpOnly cookie `cbc_admin_token`. 12-hour TTL, session rotation on password change, forced-change gate when `must_change_password`.
- R2 `cbc-lab-files` (binding `CBC_FILES`), PDF files only.
- `/api/health` checks D1 + R2 and returns `{status,service,checks:{r2,d1},timestamp}` with 200/503.
- `CBC_ENV=lab` enforces the fail-closed LAB boundary via `lib/lab-boundary.ts` (`assertLabEnvironment`).
- Removed: all `SUPABASE_*` runtime variables, `@supabase` dependencies, the external auth service, and the committed BIGMAZ fallback password hash (D1 `password_hash` is now the sole authority). No runtime API secrets are required.

## New in this integration (mission/cbc-platform-improvements)
- **Student password reset**: public `POST /api/student-auth/password-reset/request` and `POST /api/student-auth/password-reset/confirm`, forgot/reset UI pages, rate-limited and origin-checked. Email delivery requires external Email Service config (unconfigured by default → no send claimed).
- **Academic timetable**: read-only AABU refresh source (`lib/timetable-source.ts`), D1 snapshots (`timetable_snapshots`/`timetable_refresh_runs`), admin `POST /api/admin/timetable/refresh` (primary admin only, one GET + one POST), student `GET /api/student/timetable` (serves `ok`/`partial` only; stale/wrong-term snapshots never served as current), UI state matrix. Live AABU fetch was WAF-blocked and recorded honestly as `parse_error` — no timetable data is served as current.
- **GatewayShell**: shared app shell replacing scattered login gateways; login/forced-change/forgot/reset UI, accessibility (font/RTL/contrast) work.
- **Security hardening**: origin checks and fail-closed rate limits on auth/admin routes, cookie `maxAge` to match `expires`, primary-admin protected against demotion/delete, `can()` returns false under forced-change.
- **No AI Slot** anywhere in the codebase.

## GO / NO-GO
- Source, schema, seed and static LAB boundary checks: DONE (`npm run lab:check --strict` passes).
- `npm run typecheck`, `npm test` (1339/1339 pass), `npm run build`: all pass on Node 22.24.0.
- Workers Build for `63405d0` on `main`: SUCCESS (prior deployment); current branch work is **not yet deployed** — do not treat static checks as proof of live behavior.
- Remaining / blocked: R2 PDF upload→download flow not re-exercised on this branch; email reset delivery not live (Email Service `EMAIL` binding + `EMAIL_FROM` not configured); timetable refresh not yet applied to LAB D1 (live AABU fetch WAF-blocked → `parse_error`).
- BIGMAZ is now provisionable: run `scripts/provision-primary-admin.mjs` (interactive hidden prompt; never pass a password on the command line). Until provisioned, `must_change_password` is set and BIGMAZ real-credential login is not verifiable.
- Do not insert stale/wrong-term fixture snapshots as current timetable data.

## Live verification (2026-12-31; synthetic student + synthetic team member, all removed afterward)
- `GET /api/health` → 200 `{status:"healthy",service:"cbc-lab-platform",checks:{r2:"ok",d1:"ok"},timestamp}`.
- `GET /` → 200 Arabic RTL app (`lang="ar" dir="rtl"`, title "Code Blue Library").
- Student: signup → httpOnly `cbc_student_token` (Secure, SameSite=Lax); authenticated `GET /api/student/course-state`; logout clears the cookie (next call 401); re-login works; wrong password → 401.
- Academic progress: `POST` with real `curriculum_versions`/`curriculum_courses` ids → revision 0→1; `GET` reflects the status; stale-revision `POST` → 409.
- `GET /api/search/suggestions` (authenticated) → 200 (empty; `courses`/`course_topics`/`resources` are not seeded).
- `POST /api/presence` (student) → `{ok,kind:"student"}`; `POST /api/reports` (student, no resource id) → 200.
- Role boundaries: favorites/rating/comments/follow → 401 unauthenticated and 404 with auth (no seeded resources/courses); `GET /api/admin/stats` → 403 for an unprivileged member.
- Team auth: login → httpOnly `cbc_admin_token`; `POST /api/presence` → `{ok,kind:"member"}`; logout clears. BIGMAZ real-credential login not verifiable until `scripts/provision-primary-admin.mjs` is run.
- Post-test D1 state: 0 students/sessions/activity/reports; seed intact (1 admin, 1 curriculum version, 61 courses, 67 relationships).

## History
The LAB was originally imported on 2026-10-30 on a Supabase/Postgres stack with a
different Cloudflare account, Worker name and project ref; those identifiers are
retired and intentionally removed from documentation. During the D1/R2
migration (2026-12), obsolete Supabase-era handoffs, the import manifest and the
manual legacy-migration SQL artifact were removed; dated test evidence for the
retired stack remains in `audit-evidence/`, clearly marked as historical. Never
apply the removed legacy migration SQL to D1.

Note: `graphify update` is not run because the graphify CLI is not installed in
this environment; `graphify-out/` is untracked and must not be committed.
