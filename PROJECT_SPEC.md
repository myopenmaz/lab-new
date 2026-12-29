# CBC 2.0 final architecture checklist

- [x] Final CBC Library UI and product flows are the application base
- [x] Official CBC color system
- [x] Team login uses Username + Password only
- [x] Fixed protected Primary Admin username: BIGMAZ
- [x] Initial Primary Admin password is stored only as a code hash fallback
- [x] Changed Primary Admin password hash is stored in Supabase and overrides fallback
- [x] Forced first-login password change
- [x] Role-based team permissions: primary_admin / leader / co_leader / member
- [x] Student email/password login through Supabase Auth
- [x] Private Cloudflare R2 file storage through Worker binding
- [x] Supabase RLS and security hardening
- [x] GitHub Actions CI and Cloudflare production deployment
- [x] /api/health checks Supabase + R2
- [x] Google Drive integration excluded
- [x] Vercel and Netlify deployment code excluded
- [x] Legacy migration/patch workflows excluded
