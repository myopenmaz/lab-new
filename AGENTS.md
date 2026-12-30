# CBC LAB application

This is the CBC testing LAB: a representative CBC website for synthetic testing
on Cloudflare Workers before releasing selected validated changes to Production.

## Scope and account selection

The user's standing authorization covers necessary Local/LAB setup, source
fixes and tests within the requested mission. Inspect first, then proceed;
do not impose an extra approval step for each routine edit or already-authorized
LAB operation. Production is a separate release target and never the default.

The expected LAB identifiers are `lab-new` (Worker,
https://lab-new.giyut461.workers.dev), `ea606c8df99a64c9e4cecd5f9a5dc021`
(Cloudflare account), `cbc-lab-db` (D1, binding `DB`), `cbc-lab-files` (R2,
binding `CBC_FILES`), and `myopenmaz/lab-new` (GitHub, branch `main`). Verify
actual connection ownership before writes. Leave unrelated Workers, buckets and
databases unchanged.

Use synthetic identities and a small synthetic PDF for test flows. Never copy
Production secrets, users or PDFs into this LAB. Keep values out of source,
console output and client bundles. Read `LAB-SECURE-CONFIG.md` when configuring
Worker bindings. If a tool rejects an operation, report the actual rejection and
use an allowed supported route; do not evade the restriction.

## Practical commands

`npm ci` installs the locked dependencies; do not reinstall a healthy setup
routinely. Use `npm run lab:check` for the static LAB config preflight, `npm
test` for the test suite, `npm run typecheck` for types, and `npm run cf:build`
/ `npm run cf:deploy` for the Worker build and the strict-gated deploy.
`npm run dev:worker` provides a local vinext preview.

## Validation and schema work

Choose checks for the changed behavior. Source changes generally require the
relevant tests, the LAB configuration check, typecheck and an appropriate build.
For integration/release work, verify real `/api/health`, authentication and
affected role/database/file flows; test denied access where applicable. A
homepage or a passing static test is insufficient evidence of full readiness.
Documentation edits only require consistency/path checks.

Database changes are D1 (SQLite) changes: apply them to Lab only through
`d1/schema.sql` / `d1/seed.sql` or reviewed incremental SQL, and inspect the
live schema before proposing or performing a reconciliation within the user's
scope. The retired legacy (non-D1) migration artifacts were removed and must
never be replayed against D1.

Use `LAB-STATE.md` and relevant `audit-evidence/` records as dated evidence.
Earlier records may contradict later verified state; do not restore obsolete
table counts or migration status. Record fresh commands, exit codes and material
findings. Clearly separate verified failures, suspected defects, blocked checks
and untested behavior.

After indexed source changes, refresh the code knowledge graph and preserve the
exact tested revision/file hashes for any later release.
