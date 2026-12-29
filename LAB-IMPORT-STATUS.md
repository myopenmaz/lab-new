# CBC LAB source/environment status — October 30, 2026

- GitHub source: complete for the intended LAB copy, including four static binary assets; Production deployment automation excluded.
- Supabase LAB: 18/18 source migrations effectively applied (original 1–6 by connector, original 7 manually in SQL Editor with final COMMIT, original 8–18 by connector). Live checks: 27 public tables all RLS-enabled, 61 curriculum courses seeded. **Manual original 7 not recorded in Supabase migration ledger**; reconcile carefully, never rerun blindly.
- LAB R2: isolated `cbc-lab-files` exists, intended empty; do not import Production PDFs.
- LAB Worker `cbc-lab-platform` has not been deployed; LAB runtime secrets have not been configured. The app has not been live-tested.
- Security Advisor: the earlier SECURITY DEFINER exposed-RPC warnings disappeared; remaining password protection recommendation + RLS no-client-policy info require review.
- Codex audit and operator workflows documented in `AGENTS.md`, `LAB-SECURE-CONFIG.md`, and `audit-evidence/CODEX-TREASURE-HUNT.md`.
