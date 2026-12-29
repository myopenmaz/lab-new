# CBC LAB application

Read `../../AGENTS.md` for the shared CBC guide and `../AGENTS.md` for the
native workspace layout, even when starting directly in this source folder.
The objective is a representative CBC website for synthetic testing before
releasing selected validated changes to Production.

## Scope and account selection

The user's standing authorization covers necessary Local/LAB setup, source
fixes and tests within the requested mission. Inspect first, then proceed;
do not impose an extra approval step for each routine edit or already-authorized
LAB operation. Production is a separate release target and never the default.

Use the development GitHub and Maz connections. The expected LAB identifiers
are `cmdqjkgsiyjyrijxhiiw` (Supabase), `ba1f2def30a7a66874fe4fd977275d7f`
(Cloudflare), `cbc-lab-platform` (Worker), `cbc-lab-files` (R2), and
`BIGMAZ06/cbc-lab-test` (GitHub). Verify against the shared
`../../cbc-workspace/graphify-cbc/environments.json` and actual connection
ownership before writes. Leave unrelated Workers/buckets unchanged.

Use synthetic identities and a small synthetic PDF for test flows. Never copy
Production secrets, users or PDFs into this LAB. Use supported secure secret
provisioning; keep values out of source, console output and client bundles.
Read `LAB-SECURE-CONFIG.md` when configuring Worker bindings. If a tool rejects
an operation, report the actual rejection and use an allowed supported route;
do not evade the restriction.

## Practical commands

From the parent directory, `python native.py check` and `test` provide isolated
Android source checks. Use `python linux.py typecheck`, `build`, and `dry-run`
for the installed Debian 2 / Node 22 build environment. Read `../README.md`
before changing runner/environment behavior. `python qa-lab.py --full` checks
the deployed LAB and uses private synthetic accounts after health passes.
For dependency changes or another supported environment, inspect `package.json`
and use the locked dependencies. Do not reinstall a healthy setup routinely.

The normal `npm ci` and Workers build cannot complete natively on this Android
device because `workerd` is unsupported. `install-native` skips lifecycle
scripts to enable source tools; it is not a full Workers installation.
Use the deployed LAB Worker for integration validation and real Worker bindings.
Linux builds work through PRoot, but local workerd preview crashes on this
device. Next.js Webpack preview is a limited source preview only. The deployable
application builds with Vite/Vinext; do not replace it with Next.js build output.

## Validation and schema work

Choose checks for the changed behavior. Source changes generally require the
relevant tests, LAB configuration check, typecheck and appropriate build.
For integration/release work, verify real `/api/health`, authentication and
affected role/database/file flows; test denied access where applicable. A
homepage or a passing static test is insufficient evidence of full readiness.
Documentation edits only require consistency/path checks.

Before database changes, inspect relevant live schema, migrations, grants/RLS
and applicable logs/advisories using the Supabase skill. Migration 7 was
manually executed and its history differs from repository filenames; never
replay it or rewrite the ledger blindly. Compare actual schema before proposing
or performing a reconciliation within the user's scope.

Use `../REPORT.md`, `../evidence/`, `LAB-STATE-2026-10-30.md` and relevant
`audit-evidence/` records as dated evidence. Earlier handoffs may contradict
later verified state; do not restore obsolete table counts or migration status.
Record fresh commands, exit codes and material findings. Clearly separate
verified failures, suspected defects, blocked checks and untested behavior.

After indexed source changes, refresh `cbc-graph` and preserve the exact tested
revision/file hashes for any later release. An original import manifest stays
an original baseline; document subsequent authorized changes separately.
