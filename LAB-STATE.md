# CBC LAB — current state (updated 2026-12-29)

## Stack (migrated from Supabase/Postgres to Cloudflare D1 + R2)
- Worker `lab-new` in Cloudflare account `ea606c8df99a64c9e4cecd5f9a5dc021`; target URL https://lab-new.giyut461.workers.dev. Live verification of this deployment is pending.
- GitHub `myopenmaz/lab-new`, branch `main`.
- D1 `cbc-lab-db` (binding `DB`): 29 tables defined in `d1/schema.sql`; seed in `d1/seed.sql`.
- Student auth: D1 `student_auth_users` + `student_sessions`, httpOnly cookie `cbc_student_token`. Team auth: D1 `admin_users`/`admin_sessions`, httpOnly cookie `cbc_admin_token`.
- R2 `cbc-lab-files` (binding `CBC_FILES`), PDF files only.
- `/api/health` checks D1 + R2 and returns `{status,service,checks:{r2,d1},timestamp}` with 200/503.
- `CBC_ENV=lab` enforces the fail-closed LAB boundary via `lib/lab-boundary.ts` (`assertLabEnvironment`).
- Removed: all `SUPABASE_*` runtime variables, `@supabase` dependencies and the external auth service. No runtime API secrets are required.

## GO / NO-GO
- Source, schema, seed and static LAB boundary checks: DONE.
- Live deploy verification (health, auth, role boundaries, PDF flow): PENDING.
- Do not treat static or configuration checks as proof of live behavior.

## History
The LAB was originally imported on 2026-10-30 on a Supabase/Postgres stack with a
different Cloudflare account, Worker name and project ref; those identifiers are
retired and intentionally removed from documentation. During the D1/R2
migration (2026-12), obsolete Supabase-era handoffs, the import manifest and the
manual legacy-migration SQL artifact were removed; dated test evidence for the
retired stack remains in `audit-evidence/`, clearly marked as historical. Never
apply the removed legacy migration SQL to D1.
