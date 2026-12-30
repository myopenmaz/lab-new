# CBC LAB deep audit — 2026-10-31

> **ARCHIVED — historical evidence for the retired Supabase/Postgres LAB stack
> (pre-D1/R2 migration).** Account, Worker, project and URL identifiers below
> are retired and must not be used. Current stack and status: `../LAB-STATE.md`.

Baseline: LAB GitHub main `7c1f687d6094b153bb8ee77fb68c717ab73065f3`,
Worker version `fa05cbdd-1de1-4b7b-91a6-5654fb34aa9c`, account
`ba1f2def30a7a66874fe4fd977275d7f`, Supabase `cmdqjkgsiyjyrijxhiiw`, R2
`cbc-lab-files`. The app source is a snapshot rather than a Git checkout.
Baseline live health HTTP 200; 62 source tests and typecheck passed.

## Prioritized findings before changes

1. **P1 — VERIFIED LAB:** Login throttling trusts caller-controlled first
   `X-Forwarded-For` entry. For a synthetic nonexistent username, ten invalid
   logins with varied XFF returned 401; with a fixed XFF, eight returned 401
   and the ninth 429. No actual account or password was used. The team login
   per-IP and per-credential buckets both depend on that header. Student login
   and signup use the same helper, although their exploit was not separately
   exercised. Fix and retest without real identities.
2. **P2 — VERIFIED source:** Planner's absence wording claims a course is not
   in the current university gazette, although its data is an explicitly
   partial snapshot with five unresolved rows. A missing course cannot be
   declared unavailable based on this subset alone.
3. **P3 — VERIFIED LAB:** Fresh Leader Chromium requested `/favicon.ico`,
   received an HTML HTTP 404, and still rendered the dashboard. This is missing
   browser-tab artwork, not evidence of an API/dashboard failure.
4. **P2 — source-confirmed risk, runtime UNVERIFIED:** Replacement of a PDF
   switches the database pointer and deletes the old object before an awaited
   audit-log insertion; a thrown exception can enter cleanup and delete the new
   object. Concurrent multipart part writes replace a shared JSON map and could
   lose updates. No live corruption was demonstrated; investigate safely.

Production Error 1102 remains OPEN and is not proven fixed by LAB CPU samples.
Historical reports and tests are dated evidence, not fresh acceptance.

## Targeted LAB release and verification

On 2026-10-31, source commit `a7d41922323f2a00ed3f35f2c72385103b2fe723`
was deployed as Worker `898a46b1-cd64-4d1e-8e73-08b3024f889f` (100%).
Rollback reference: `fa05cbdd-1de1-4b7b-91a6-5654fb34aa9c`.

* P1: The authentication limiter uses a validated Cloudflare connecting IP,
  not caller-supplied XFF or X-Real-IP. Login and signup fail closed when
  the limiter service is unavailable or returns malformed results. A bounded
  repeat using one synthetic nonexistent identity and nine distinct XFFs
  returned eight 401 responses followed by 429, compared to ten 401s before.
  Unit tests cover invalid IPs, valid IPv4/IPv6, malformed RPC responses, and
  unavailable limiter behavior. Distributed-source attempts remain possible:
  credential buckets are still IP-scoped. Requests without a valid trusted IP
  share an `unknown` bucket; an RPC outage prevents new authentication (503).
  Same-zone Worker subrequests have additional Cloudflare IP-header caveats;
  this test proves the direct LAB workers.dev path, not all possible ingress.
* P3: Existing image is configured as the icon. Fresh mobile Chromium loaded
  it with HTTP 200 and the Leader dashboard rendered; no favicon 404 was seen.
* P2: Partial snapshot absence is now described as absent from the saved data,
  with university verification advised. Fresh mobile student Chromium saw the
  revised text. This is not proof of current university section availability.

On the deployed version: health reported Supabase and R2 healthy; fresh
Leader and Co-Leader Chromium sessions rendered respectively 16/16 and 13/13
dashboard tabs with no captured diagnostic events. A 26-check synthetic API
suite covered four role logins/logouts, permission denials, course operations,
multipart PDF upload, authorized reads, byte ranges and cleanup. Academic API
acceptance passed 24 checks including synthetic-student isolation, persistence,
stale updates and concurrency. Local source suite: 65 tests, typecheck, build
and deployment dry-run passed. See the test matrix for important exclusions.

Supabase metadata showed RLS enabled on 27/27 public tables; that fact alone
does not validate policies. Anonymous/authenticated roles lacked EXECUTE on the
security limiter RPC, while service_role had it. The Supabase advisor reported
disabled leaked-password protection; no security setting was changed.

CPU samples from the previous Worker were observational, not controlled A/B
comparisons: `/admin` n=251 median 7 ms, p95 26 ms; `/my-library` n=7 median
13 ms; `/search` n=2 median 10 ms; `/account` n=4 median 12 ms. No CPU fix or
before/after CPU claim is made for this release. Production 1102 remains open.
