# Code Blue Crew Platform (CBC 2.0)

CBC 2.0 keeps the final CBC Library product UX as the application base and runs it on the modern infrastructure stack:

- Next.js + React
- Cloudflare Workers / vinext
- Private Cloudflare R2 binding (`CBC_FILES`)
- Supabase Postgres + RLS + Supabase Auth for student email/password login
- Username/password team authentication
- Protected fixed Primary Admin username: `BIGMAZ`
- GitHub Actions deployment with `/api/health` verification

Google Drive, Vercel, Netlify and historical migration/patch workflows are intentionally excluded.
