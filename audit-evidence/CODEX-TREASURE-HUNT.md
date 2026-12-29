# CBC LAB — independent treasure-hunt audit (after schema recovery)

**Mandatory root rules:** Read `AGENTS.md`. LAB-only environment. NO Production changes. Begin READ-ONLY and collect evidence before proposing fixes. The user wants a real working website LAB with minimal synthetic data, not a Production data/PDF clone.

## Current verified checkpoint
Original migration 7 was manually executed in LAB SQL Editor and source migrations 8–18 were applied successfully after original 1–6. LAB has **27 public tables / 27 RLS-enabled**, including 1 curriculum version and 61 curriculum courses. The manual migration 7 is absent from the migration ledger; connector-generated migration versions differ from repository filenames. **NEVER rerun migration 7 blindly.**
`cbc-lab-files` R2 exists and is intended empty. Worker `cbc-lab-platform` and runtime Supabase secrets have NOT been provisioned or deployed. No live site tests yet.

## Priority review gates
1. GitHub source integrity: verify exact HEAD, expected files, binary hashes, unexpected modified/deleted production references, accidental credentials in current branch/history (previous public LAB publishable key was committed then removed; do not print any value).
2. Dependency + build reliability: run `npm ci`, `npm run lab:check`, `npm test`, `npm run typecheck`, `npm run build`, `npm run cf:build` in isolated workspace. Record exit codes and sanitized evidence, including the new LAB boundary test.
3. Database schema: compare actual LAB tables, columns, FKs, indexes, grants, RLS and triggers against all **18** source migrations. Audit manual 7/history mismatch; do not mutate migration ledger until a reviewed repair plan is approved.
4. Auth and role boundaries: anonymous/Student/Member/Co-Leader/Leader/Primary Admin enforcement, ownership BOLA/IDOR, session freshness, CSRF/cookies, rate limit race/replay; use fake accounts only.
5. File flows: R2 object key ownership, multipart resume, PDF read/byte range, upload/delete/rollback, published/private access. Only one small synthetic PDF fixture.
6. Worker: secure LAB secret-text bindings for `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`; no secret values in repo or frontend. Verify account ID and environment isolation, and `/api/health`. Do not confuse config static checks with real deployed tests.
7. Adversarial reliability: concurrent synthetic operations, unauthorized access, malformed PDFs, user identity changes, stale sessions, SQL RLS and exposed SECURITY DEFINER RPCs, intentionally failed R2/DB calls. No production load tests.
8. Academic planner: verify actual code presence, rather than assume latest separate local Codex changes are in LAB. Test course states, credit limits, prerequisite cycles, timetable conflicts, RTL UI.
9. Performance & security advisor: compare new security advisor results. Previous external callable SECURITY DEFINER warnings disappeared; remaining leaked-password-protection WARN; `resource_upload_sessions` RLS without policy INFO (expected backend-only, verify), unindexed FKs INFO, unused indexes on empty LAB may not matter.

## Required outputs
- `audit-evidence/CODEX-INDEPENDENT-FINDINGS.md`: severity P0–P3; path, line, preconditions, verified repro, expected vs actual, impact, smallest fix, rollback, confidence.
- `audit-evidence/CODEX-TEST-MATRIX.md`: exact command and exit codes, separate PASS / FAIL / BLOCKED / NOT RUN for each gate.
- `audit-evidence/CODEX-MUTATION-PROPOSAL.md`: no automatic code pushes, SQL DDL, secrets, or deployment without scoped owner approval.
- Final concise Arabic readiness report with **separate** schema, source, deployed Worker, auth, file viewer, and Production isolation states.

**No evidence = NOT VERIFIED.** Do not call a passing unit test proof of browser acceptance. No unattended Production changes.
