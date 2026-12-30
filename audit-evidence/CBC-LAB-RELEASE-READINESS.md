# CBC LAB release readiness — 2026-10-31

> **ARCHIVED — historical evidence for the retired Supabase/Postgres LAB stack
> (pre-D1/R2 migration).** Account, Worker, project and URL identifiers below
> are retired and must not be used. Current stack and status: `../LAB-STATE.md`.

## Follow-up checkpoint

The latest running version remains `898a46b1-cd64-4d1e-8e73-08b3024f889f`.
Both PDF consistency concerns have now been reproduced in controlled tests
against the actual handlers with injected dependencies. Candidate source and
regressions exist locally, but have not passed full live acceptance or been
deployed. After dismissing the first-visit tour, desktop and mobile browser
viewers rendered. A bounded real 8 MiB multipart test hit a network write
timeout; the compare-and-swap must be validated against actual PostgREST/R2
before release. The Primary Admin synthetic-account gate is blocked by the
LAB one-primary database constraint. Broader readiness remains **NO-GO**.
See the follow-up test matrix for exact scope and limitations.

**Decision: LAB targeted release validated; broader release readiness NO-GO.**
The tested version is `898a46b1-cd64-4d1e-8e73-08b3024f889f`, built from
code commit `a7d41922323f2a00ed3f35f2c72385103b2fe723` and deployed only to
`cbc-lab-platform` in LAB account `ba1f2def30a7a66874fe4fd977275d7f`.
Previous working rollback: `fa05cbdd-1de1-4b7b-91a6-5654fb34aa9c`.
Older reference: `494e9058-c9dd-4baa-af9e-f6ee4afec349`.

Release gates passed for the bounded changes: source review and targeted secret
scan; 65 tests, typecheck, build, Wrangler dry-run; fresh authenticated Leader
and Co-Leader browsers; mobile student snapshot wording; synthetic role/PDF
API workflow; academic API checks; real-world spoofed-XFF regression; live
health and post-deploy binding metadata. Source snapshot is not a Git working
tree: the code commit was created in the explicitly verified LAB GitHub repo.

Remaining gates: synthetic Primary Admin coverage, comprehensive adversarial
authorization/CSRF/RLS and history secret audit, current verified section
data, full PDF viewer and interrupted/concurrent upload/deletion recovery,
and controlled fault-injection and CPU comparison. The source-identified PDF
consistency hazards require reproduction before claiming an actual incident.
Supabase advisor indicates leaked-password protection is disabled. Authentication
now intentionally fails closed during limiter-RPC outages; monitor 503 responses.

No Production deployment or modification was made. The Production 1102 issue
remains open and this LAB release is not evidence that it is fixed.
