# CBC 2.0 final architecture checklist

- [x] Final CBC Library UI and product flows are the application base
- [x] Official CBC color system
- [x] Team login uses Username + Password only
- [x] Fixed protected Primary Admin username: BIGMAZ
- [x] Team password hashes stored only in D1 (`admin_users.password_hash`)
- [x] Forced first-login password change (`admin_users.must_change_password`)
- [x] Role-based team permissions: primary_admin / leader / co_leader / member
- [x] Student email/password login stored in D1 (`student_auth_users` + `student_sessions`)
- [x] Private Cloudflare R2 file storage through Worker binding `CBC_FILES`
- [x] Data access through D1 binding `DB` with access control enforced server-side, fail-closed
- [x] GitHub Actions CI and Cloudflare Workers deployment (Worker `lab-new`)
- [x] /api/health checks D1 + R2 (200/503)
- [x] Google Drive integration excluded
- [x] Vercel and Netlify deployment code excluded
- [x] Supabase and legacy migration/patch workflows excluded
