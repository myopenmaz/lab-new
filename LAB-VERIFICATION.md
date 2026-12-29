# CBC LAB verified acceptance snapshot — October 30, 2026

| Gate | State | Evidence |
| --- | --- | --- |
| GitHub private LAB source + 4 binary assets | DONE | Git tree + matching source blob hashes |
| Production deploy automation excluded | DONE | Repo contents |
| LAB Supabase project | ACTIVE_HEALTHY | Connected project inspection |
| 18/18 original SQL migrations applied | VERIFIED AS SCHEMA | Manual SQL Editor success for 7; tool success for 1–6 and 8–18 |
| LAB migration ledger matches source exactly | NO | Manual 7 not recorded; tool versions differ |
| Public LAB tables and RLS | 27/27 RLS | Connected list_tables |
| Curriculum seed | 61 courses, 1 version | Connected SQL counts |
| Supabase privilege and security audit | PARTIAL | Security Advisor newer warnings; negative role tests pending |
| R2 LAB | Bucket created; 0 objects originally verified | Cloudflare LAB account only |
| Production user/PDF migration | NOT PERFORMED | Intentionally excluded |
| Worker `cbc-lab-platform` | NOT DEPLOYED | Lab Worker list |
| Cloudflare runtime Supabase secrets | NOT INSTALLED | Connected tool write blocked |
| npm CI, build, E2E, browser security, load | NOT RUN | No trusted executable local checkout |
| Overall website acceptance | NO-GO | Worker and app runtime pending |

Do not use this report as proof that the app is running. Use `audit-evidence/CODEX-TREASURE-HUNT.md` for independent verification.
