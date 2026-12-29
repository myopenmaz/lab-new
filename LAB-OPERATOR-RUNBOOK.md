# CBC LAB — operator instructions

## ALREADY DONE
- User manually executed `ops/LAB-MIGRATION7-OPERATOR.sql` inside the verified LAB SQL Editor and reported `Success. No rows returned`.
- Assistant subsequently verified the schema and applied the remaining original 11 migrations. **DO NOT execute Migration 7 again.**
- LAB now has 27 public tables with RLS and 61 curriculum courses.
- Supabase migration ledger does not contain the manually executed original 7; do not rerun schema just to add a ledger row. Codex will propose audited reconciliation.

## ONLY WHEN THE BUILT WORKER IS READY (future owner action)
1. Only use Cloudflare LAB account `ba1f2def30a7a66874fe4fd977275d7f`, never Production.
2. The actual CBC website Worker is named `cbc-lab-platform` and is **not deployed yet**. Never add website credentials to unrelated existing Worker `library`.
3. In deployed `cbc-lab-platform` > Settings > Variables and Secrets, create two **Secret** bindings named `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from the **LAB Supabase project only**. The former is publicly distributable but should not be committed; the latter is elevated/server-only. Do not paste actual key values into chat, logs, screenshots or GitHub.
4. Run `/api/health` and isolated role tests. Only one small artificial PDF fixture needs to be uploaded to R2 to validate PDF workflows.

## Codex review
Inspect `AGENTS.md` and `audit-evidence/CODEX-TREASURE-HUNT.md`. Begin read-only, prove findings. No automatic live changes or production deployment.
