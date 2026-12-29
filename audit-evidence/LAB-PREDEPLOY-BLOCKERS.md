# LAB predeploy defects and resolved prerequisites — 2026-10-30

## Resolved: orphaned sequence
Original `public.cbc_member_seq` leftover from legacy LAB was removed with a scoped LAB-only migration after dependency inspection. User manually ran migration 7, and its recreation of the sequence was verified.

## Resolved: manually executed migration 7
Original 7 lacked terminal COMMIT. Owner executed the complete source SQL with a terminal COMMIT via `ops/LAB-MIGRATION7-OPERATOR.sql`. Connected schema checks verified new tables and seed. Other original 11 migrations were applied using connector and succeeded.

## OPEN P1: schema migration ledger divergence
Original migration 7 was manually executed in SQL Editor and not entered in `supabase_migrations.schema_migrations`. Tool-applied original 1–6 and 8–18 have tool-generated 20261030 history versions. Codex must diff source vs actual schema and propose history repair without blindly re-executing destructive SQL or tampering with data.

## OPEN P1: Worker unavailable and runtime credentials absent
The built website Worker `cbc-lab-platform` has not been deployed; per-Worker Supabase bindings have not been installed. The only LAB Worker last seen was unrelated `library`. No live app smoke tests can pass yet.

## OPEN P2: Supabase Auth / permission audit
Security Advisor after migrations no longer flags anonymous/external SECURITY DEFINER RPCs. Still recommends leaked-password protection and notes `resource_upload_sessions` RLS with no client policies (probably intended for backend-only access). Must verify effective execution grants and external endpoints through synthetic negative tests. One legacy managed Auth identity remains; no PII accessed or Auth user removed.

## OPEN P2: build, unit tests and end-to-end security review not executed
Need actual CI/build/Workers deploy, fake accounts and PDF fixture, auth, API, RBAC/RLS, isolation, concurrency, browser tests. Do not confuse schema success with website readiness.
