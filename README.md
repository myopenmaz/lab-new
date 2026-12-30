# Code Blue Crew Platform (CBC 2.0) — Cloudflare Lab

CBC 2.0 keeps the final CBC Library product UX as the application base and runs entirely on Cloudflare:

- Next.js + React on Cloudflare Workers via vinext (Worker `lab-new`)
- Cloudflare D1 (SQLite) database, binding `DB` (`cbc-lab-db`; schema `d1/schema.sql`, seed `d1/seed.sql`)
- Private Cloudflare R2 binding `CBC_FILES` (bucket `cbc-lab-files`) for PDF storage
- Student email/password login stored in D1 (`student_auth_users` + `student_sessions`, httpOnly cookie `cbc_student_token`)
- Username/password team authentication stored in D1 (`admin_users`/`admin_sessions`, httpOnly cookie `cbc_admin_token`) with protected fixed Primary Admin username `BIGMAZ`
- `CBC_ENV=lab` fail-closed LAB boundary (`lib/lab-boundary.ts` `assertLabEnvironment`)
- `/api/health` checks D1 + R2 and returns `{status,service,checks:{r2,d1},timestamp}` with 200/503
- GitHub Actions CI (`myopenmaz/lab-new`, branch `main`); deploys are gated by the fail-closed preflight (`scripts/lab-preflight.mjs`)

Google Drive, Vercel, Netlify, Supabase and historical migration/patch workflows are intentionally excluded.
