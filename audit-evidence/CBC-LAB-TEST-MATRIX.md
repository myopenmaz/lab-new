# CBC LAB test matrix — 2026-10-31

> **ARCHIVED — historical evidence for the retired Supabase/Postgres LAB stack
> (pre-D1/R2 migration).** Account, Worker, project and URL identifiers below
> are retired and must not be used. Current stack and status: `../LAB-STATE.md`.

## Follow-up — 2026-10-31

The live Worker remained `898a46b1-cd64-4d1e-8e73-08b3024f889f` during
these checks. GitHub `main` `974f22ac459bc23858a61b35eb8c87b4f9c1f865`
contains deployed code commit `a7d41922323f2a00ed3f35f2c72385103b2fe723`;
the only intervening changes are audit documents.

| Follow-up | Status | Evidence / scope |
| --- | --- | --- |
| Synthetic Primary Admin | BLOCKED | LAB has a unique partial index on the primary role. A second account would require altering the existing privileged account or the constraint; neither was changed. |
| Synthetic PDF viewer | PASS, bounded | Desktop and mobile Chromium rendered a synthetic PDF canvas after the first-visit library tour was explicitly dismissed. Earlier test timeouts included a tour dialog intercepting clicks; they did not establish a viewer defect. |
| Interrupted upload | PARTIAL | A newly created pending synthetic upload was cancelled, then reported aborted. A deliberately short part was rejected with 400, left no recorded part, and a complete retry was accepted. An actual dropped in-flight connection was not exercised. |
| Deletion recovery | PARTIAL | Synthetic resource and course cleanup returned 200. The actual deletion helper, with injected R2 failure, restored publication and then succeeded on a simulated retry. No real R2 outage was injected. |
| PDF replacement fault | FAIL on deployed source, controlled test | Actual handler with injected audit-write exception switched its simulated DB pointer then deleted the new object. No real data corruption demonstrated. Local candidate passes regression. |
| Concurrent multipart parts | FAIL on deployed source, controlled test | Actual handler with synchronized mocked dependencies lost one part after both calls succeeded. A bounded live 8 MiB part attempt timed out during network write, so real concurrent behavior remains unverified; synthetic upload and course cleanup returned 200. Same-part concurrent overwrite is not addressed by the candidate. |
| Candidate release | NOT DEPLOYED | 67 source tests, typecheck, build and dry-run passed; the connection timed out during the real multipart check and PostgREST compare-and-swap behavior remains unverified. |
| Cross-site CSRF | PARTIAL | Cross-site multipart form submission with an authenticated Leader browser returned 403. Other methods and same-site sibling origins not established. |
| Targeted RLS | PARTIAL | LAB catalog confirms anon/authenticated cannot select or write admin users, sessions or upload sessions; authenticated can select student course state under owner policy. A direct REST probe was inconclusive: both restricted tables and the public-course control returned 401. Catalog evidence is not exhaustive runtime testing. |
| Sessions | PARTIAL | A synthetic invalid team cookie was denied 403. Expiry, revocation and all student-cookie cases not revalidated. |

Target: `https://cbc-lab-platform.codebluecrew.workers.dev`, Worker
`898a46b1-cd64-4d1e-8e73-08b3024f889f`, code commit
`a7d41922323f2a00ed3f35f2c72385103b2fe723`. PASS is scoped to the
specific checks below, not a claim of exhaustive coverage.

| Area | Status | Evidence / limitation |
| --- | --- | --- |
| Application tests / typecheck / build / dry-run | PASS | 65 tests; all commands exited 0. |
| LAB health and bindings | PASS | Health checks Supabase/R2/admin; live settings retain LAB R2 and both Supabase secret bindings. |
| Leader / Co-Leader browsers | PASS | Fresh sessions; 16 and 13 dashboard tabs rendered, HTTP 200; no diagnostic events captured. |
| Icon | PASS | Fresh mobile Leader browser loaded configured JPEG HTTP 200; no favicon 404 observed. |
| Anonymous / student / member / leaders API authorization | PASS | Selected denied creation, PDF and deletion cases; synthetic four-role login/logout; not every endpoint or permission. |
| Primary Admin browser and permissions | BLOCKED | No available synthetic Primary Admin credential; no real user used or elevated. |
| Logout replay | PASS | Baseline Worker: old Leader cookie 403 and old Student cookie 401; post-release logout succeeded, replay not rechecked. |
| Spoofed XFF rate limit | PASS | Post-release synthetic nonexistent user: 8 x 401, then 429 across 9 distinct XFF values. Distributed IPs not tested. |
| Limiter failure | PASS | Unit-level injected RPC failures return 503 for authentication; no live outage injected. |
| Supabase RLS / RPC | PARTIAL | 27 public tables report RLS enabled; limiter RPC grants checked. Individual policy semantics and every RPC not exhaustively audited. |
| CSRF, cross-environment access, expiry | NOT TESTED | Requires dedicated adversarial cases. Logout is not session-expiry validation. |
| Leaked-password protection | FAIL | Supabase advisor reports protection disabled; no setting changed. |
| Curriculum and planner | PARTIAL | 35 focused tests; 24 live academic API checks; mobile Chromium rendered tree and partial-data warning. All combinations, current official sections and full mobile interaction not independently established. |
| Academic persistence / isolation / concurrency | PASS | Synthetic-student live API checks, including stale-update conflict and concurrent writes. |
| Official section data | BLOCKED | Partial snapshot, five unresolved rows and time-dependent freshness; missing rows are not evidence of unavailable offerings. |
| PDF lifecycle | PARTIAL | Synthetic API upload, completion, authorized reads, 206/416 ranges, denied access, delete and post-delete 404 passed. Direct object inventory, interrupted uploads, duplicate/concurrent uploads and mobile viewer not checked. |
| PDF replacement / multipart races | NOT TESTED | Source-identified P2 consistency risks not reproduced; do not infer confirmed corruption. |
| Resilience | PARTIAL | Injected rate-limiter failures only; live Supabase/R2 outages and recovery not injected. |
| CPU / Error 1102 | NOT TESTED | No equivalent before/after profiling for this release; Production 1102 is not proven fixed. |
| Credential scan | PARTIAL | Targeted changed-source pattern scan passed; not a full Git-history or comprehensive secret audit. |
| Production | NOT TESTED | No Production changes; no claim of Production readiness. |
