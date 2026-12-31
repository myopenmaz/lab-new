# CBC LAB — current state (updated 2026-12-31)

## Stack (migrated from Supabase/Postgres to Cloudflare D1 + R2)
- Worker `lab-new` in Cloudflare account `ea606c8df99a64c9e4cecd5f9a5dc021`; target URL https://lab-new.giyut461.workers.dev. Deployed from `main` @ `63405d0` via Workers Builds (build `npm run build`, deploy `npx wrangler deploy`); build outcome SUCCESS and live health verified 2026-12-31.
- GitHub `myopenmaz/lab-new`, branch `main`.
- D1 `cbc-lab-db` (binding `DB`): 29 tables defined in `d1/schema.sql`; seed in `d1/seed.sql`.
- Student auth: D1 `student_auth_users` + `student_sessions`, httpOnly cookie `cbc_student_token`. Team auth: D1 `admin_users`/`admin_sessions`, httpOnly cookie `cbc_admin_token`.
- R2 `cbc-lab-files` (binding `CBC_FILES`), PDF files only.
- `/api/health` checks D1 + R2 and returns `{status,service,checks:{r2,d1},timestamp}` with 200/503.
- `CBC_ENV=lab` enforces the fail-closed LAB boundary via `lib/lab-boundary.ts` (`assertLabEnvironment`).
- Removed: all `SUPABASE_*` runtime variables, `@supabase` dependencies and the external auth service. No runtime API secrets are required.

## GO / NO-GO
- Source, schema, seed and static LAB boundary checks: DONE.
- Workers Build for `63405d0` on `main`: SUCCESS; Worker `lab-new` live and healthy.
- Live verification (health, home, student auth, academic progress, search, presence, reports, role boundaries, team auth): DONE 2026-12-31 — see below.
- Remaining / blocked: R2 PDF upload→download flow not exercised this pass; BIGMAZ team login blocked (seed `password_hash` NULL with a one-way fallback hash; no documented plaintext).
- Do not treat static or configuration checks as proof of live behavior.

## Live verification (2026-12-31; synthetic student + synthetic team member, all removed afterward)
- `GET /api/health` → 200 `{status:"healthy",service:"cbc-lab-platform",checks:{r2:"ok",d1:"ok"},timestamp}`.
- `GET /` → 200 Arabic RTL app (`lang="ar" dir="rtl"`, title "Code Blue Library").
- Student: signup → httpOnly `cbc_student_token` (Secure, SameSite=Lax); authenticated `GET /api/student/course-state`; logout clears the cookie (next call 401); re-login works; wrong password → 401.
- Academic progress: `POST` with real `curriculum_versions`/`curriculum_courses` ids → revision 0→1; `GET` reflects the status; stale-revision `POST` → 409.
- `GET /api/search/suggestions` (authenticated) → 200 (empty; `courses`/`course_topics`/`resources` are not seeded).
- `POST /api/presence` (student) → `{ok,kind:"student"}`; `POST /api/reports` (student, no resource id) → 200.
- Role boundaries: favorites/rating/comments/follow → 401 unauthenticated and 404 with auth (no seeded resources/courses); `GET /api/admin/stats` → 403 for an unprivileged member.
- Team auth: login → httpOnly `cbc_admin_token`; `POST /api/presence` → `{ok,kind:"member"}`; logout clears. BIGMAZ real-credential login not verifiable (no documented plaintext).
- Post-test D1 state: 0 students/sessions/activity/reports; seed intact (1 admin, 1 curriculum version, 61 courses, 67 relationships).

## History
The LAB was originally imported on 2026-10-30 on a Supabase/Postgres stack with a
different Cloudflare account, Worker name and project ref; those identifiers are
retired and intentionally removed from documentation. During the D1/R2
migration (2026-12), obsolete Supabase-era handoffs, the import manifest and the
manual legacy-migration SQL artifact were removed; dated test evidence for the
retired stack remains in `audit-evidence/`, clearly marked as historical. Never
apply the removed legacy migration SQL to D1.
