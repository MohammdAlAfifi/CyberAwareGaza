# CyberAwareGaza local remediation review

Prepared 2026-11-09T21:53:23.165Z. Baseline: `f28cc1dcb3af60ca356deaf76367479b9c0e5f4b`.
No commit, push, deployment, production settings/permission change, research-row
mutation, score recalculation or production restore was performed. Normal newer
submissions are not rolled back. Original audit evidence remains separate.

| Finding | Local disposition | Evidence / remaining limit |
|---|---|---|
| F-01 | Fixed locally: prepared/tested non-owning runtime role | [Final role checks](final-role-verification.json), [SQL](runtime-role.sql), [deployment](DEPLOYMENT.md). Production still uses its existing credentials until reviewed transition. Server-side actor authorization remains the user boundary; private command policies are not claimed as per-user RLS. |
| F-02 | Fixed locally: scoped revokes/defaults and tested rollback prepared | [Exact ACLs](acl-metadata.json), [removal SQL](api-grants.sql), [rollback test](rollback-test.json). 304 direct entries include MAINTAIN; information_schema's 266 omits it. External Data API consumers and provider staging require review before production execution. Managed/shared privileges are not blindly revoked. |
| F-03 | Fixed locally; original fix preserved | 134 unit/integration cases pass, including 11 JSON reader cases (6 original + 5 new). Media type, strict UTF-8, actual byte accounting, exactly 64 KiB / one byte over, chunk splitting/cancellation and legitimate requests are covered. [Results](unit-pool-fixed-results.json). |
| F-04 | Mitigated; enumeration remains unresolved | [Real response/cookie/access observations](enumeration-result.json). Five attempts per address/15 minutes; sixth 429. Successful signup still sets a session and grants access; duplicates do not. [Concrete workflow proposal](DECISIONS.md) retains immediate sign-in and legacy accounts. No email verification or silent redesign. |
| F-05 | Fixed locally as CSP hardening | [Report-only](browser-report-only.json), [enforcement](browser-enforce.json). Nonce/strict-dynamic policy, no broad production script exceptions; actual feedback-client eval path removed by separating constants from Zod construction. No XSS exploit was demonstrated. Current public HEAD reconfirmation still finds no deployed CSP. |
| F-06 | Mitigated; three conditional package warnings unresolved | [Per-advisory ledger](DEPENDENCIES.md), [final audit](audit-review-final.json). 23 → 3; no forced majors or overrides. Remaining esbuild tooling, unused UUID buffer functions, minimatch tooling need reviewed parent maintenance. Package warnings are not application-exploit counts. |
| D06 | Application snapshot/restore verified; managed recovery remains incomplete | [Backup/restore details](BACKUP.md). Managed schemas, Storage binaries, provider schedules/retention/PITR remain outside verified recovery scope. |

## Verified backup

`D:/CyberGaza_Backups/2026-11-09T20-32-48-120Z` — AES-256-GCM, restricted to OMEN/SYSTEM, recovery key
stored separately outside Git/public folders. Snapshot **2026-11-09T20:32:53.929Z**
(22:32:53.929 Asia/Hebron). Production linkage is the user's personal Vercel
Production/local DATABASE_URL comparison, project `prj_A76Hivtz0VzWfGyMof11TMnJzyPr`;
not independent hosting-API verification.

Application archive: **173204 bytes**; SHA-256:
`40e1f1cded10ce741f9427a2c8f107499fcf78caf08456faeada763b7ae2d525`.

pg_dump/pg_restore 18.6; source 17.6. Restore exits 0. Nineteen application table
counts match the exported source snapshot; complete row sets/counts for all
20 public/drizzle tables and allocation-counter values match an independent
same-archive restore. Verified 28 foreign keys, 242 PostgreSQL 18 constraints,
53 indexes, 532 information_schema grant entries, no public sequences/functions/
user triggers/policies. Cross-version catalog/deparser differences are handled
by the same-archive reference, not a later live database. Restore clusters stopped.
This backup never covers later submissions. [Full limitations and both checksums](BACKUP.md).

## Test accounting

These rows are separate categories, not an additive security score.

| Category | Actual final outcome | Evidence |
|---|---|---|
| Original audit grouped matrix | Unchanged: 46 groups, 37 PASS / 5 FAIL / 1 BLOCKED / 3 N/A | [Original matrix](../../security-audit/test-matrix.md) |
| Final real-DB HTTP groups | 25/25 PASS; 126 requests, default production build, final role | [HTTP](http-final-pool-production.json) |
| Additional import/export groups | 2/2 PASS | [Files](file-tests.json) |
| Additional authorization/constraints/XSS groups | 6/6 PASS; denied operations preserve substantive table hashes | [Supplemental](supplemental.json) |
| Unit/integration cases | 134/134 PASS, 0 skipped | [Unit results](unit-pool-fixed-results.json) |
| CSP real-persistence browser groups | 5/5 report-only and 5/5 enforcement; zero unexpected violations/page errors | [Report-only](browser-report-only.json), [enforced](browser-enforce.json) |
| Full browser cases | 38 PASS / 0 FAIL / 0 skipped / 0 flaky | [Browser JSON](playwright-final-standard-production.json) |
| SQL preparation/denial checks | Initial 21 checks; final role 14 checks / 47 private policies; 5 rollback/forward invariants | [Final role](final-role-verification.json), [rollback](rollback-test.json) |
| Build / typecheck / lint | Standard Turbopack and webpack production builds pass; full isolated project typecheck passes; 171 tracked/new source files lint with zero warnings | [Build](build-default-pool-fixed.json), [types](typecheck-pool-fixed.json), [lint](lint-project.json) |

All mutations used the guarded synthetic loopback database, except the expressly
requested restores into separate encrypted local restore clusters. Original
`.env.local` was never used for database-backed E2E. The migration wrapper was
not run; the reviewed empty-lab Drizzle setup was used. Browser auth, registered/
anonymous ownership, assessment drafts/completion, results/history, feedback,
admin rotation/analytics, imports/exports/downloads and participant deletion are
covered. UI-only feedback/admin-feedback suites in the full set retain their
original mocks; the separate five CSP groups and real HTTP groups use real
persistence. Mocked cases are not represented as database-backed proof.

Original full-browser specs first produced 30 PASS / 4 FAIL / 4 not run.
The original specs remain unchanged; corrected copies and all intermediate runs
are retained. Corrections cover current login labels/redirects, current synthetic
rubric values, import provenance, valid expiry timestamps, exact collection
selectors, and raw HTTP Secure-cookie handling on loopback. The final source
does not relax Secure cookies or change user flows to satisfy tests.
See `browser-*-adjustments.json` and the `correct-browser-*.mjs` scripts.

## Performance

Final matched dataset: 7 participants, 6 attempts, 24 responses, 1 feedback,
2 import batches, 6 import rows. Eight warmups then 30 samples per route; ten
three-way read batches. Same cluster, bounded pools and aggregate-only query
instrumentation; no production stress traffic or SQL/record logging.

| Route | Baseline p50 / p95 ms (webpack) | Final p50 / p95 ms (Turbopack) | Same-final-build control p50 ms | Queries/request |
|---|---:|---:|---:|---:|
| landing | 7.4 / 10.8 | 7.2 / 9.1 | 7.1 | 0 |
| arabic | 6.4 / 10.4 | 8.6 / 13.5 | 6.3 | 0 |
| dashboard | 10.5 / 14.7 | 9.4 / 11.7 | 8.6 | 4 |
| results | 16.6 / 29.4 | 11.7 / 16.6 | 12.0 | 4 |
| analytics | 27.6 / 35.1 | 14.6 / 19.4 | 13.9 | 8 |
| feedback-analytics | 17.4 / 25.8 | 12.9 / 18.1 | 12.5 | 7 |
| csv-export | 6.5 / 92.0 | 5.4 / 6.3 | 5.8 | 3 |

Query counts are unchanged. Final application connection peak is **one**, also
verified through pg_stat_activity across page and API requests. Standard-build
testing found two pools before the small production global-reuse correction;
it now reuses one pool across both module graphs. This caches connections, not
research/query results. Earlier slower measurements remain saved, including a
webpack Proxy difference of about 7–15 ms on several pages. Final same-compiler
paired medians vary by about 0–2.3 ms with Proxy; Arabic p95 remains higher than
the control. These small local samples do not prove production equivalence or
zero regressions. Preview/region measurements and normal monitoring remain
deployment gates. [Raw and comparative results](performance-summary.json).

## Changed application files

- `app/page.tsx` moved unchanged to `app/(entry)/page.tsx`; a small entry root
  layout repairs the pre-existing production-build failure without changing the
  saved-locale redirect. Both baseline and candidate include this prerequisite.
- `app/[locale]/layout.tsx`, new `proxy.ts`, `src/security/csp.ts` and its test:
  dynamic per-response nonce CSP with private HTML caching. Locale pages already
  rendered dynamically through session cookies. Static assets remain cacheable.
- `src/feedback/constants.ts`, validation re-export and feedback component
  import: keep client constants independent of server Zod construction. No
  validation values, feedback fields or scoring behavior changed.
- `src/db/index.ts`: reuse the existing one-connection pool in production too.
- `package.json` / `pnpm-lock.yaml`: targeted compatible patches and explicit
  patched Vite peer. No override configuration, forced majors or unrelated upgrades.
- New `src/auth/http-boundary.test.ts`. The pre-existing `src/auth/http.ts`
  parser fix and `src/auth/http.test.ts` are preserved byte-for-byte.
- Everything else added for this task is under this remediation directory.
  Original audit files/archive remain separate; temporary apps, utilities and
  synthetic credentials stay in ignored `tmp/`. Backups/recovery keys are outside Git.

## Decisions and release gates

Review the registration-ID proposal, the three remaining parent-package warnings,
provider/Data API consumers, and the documented recovery exclusions/retention/key
custody. Rehearse custom-role/pooler behavior in a separate PostgreSQL 17/Supabase
staging project; local PostgreSQL 18 testing is not a provider approval guarantee.
Review CSP style-attribute exception and final local latency results. No production
transition is executed here.

Use [the staged deployment and data-preserving rollback sequence](DEPLOYMENT.md).
It requires a **fresh verified backup before any later production database
transition**, independent admin/runtime secrets, report-only preview then
enforcement, explicit review of API consumers, and draining old runtime instances.
Rollback changes compatible code/config/ACLs; it never resets/reseeds production,
rewrites research scores, or restores an old snapshot over newer submissions.

Remaining limits include provider-installed dependency/commit provenance, managed
Auth/Storage/PITR recovery and production latency. The existing multipart upload
path still buffers data before its 5 MiB CSV-parser check; the JSON streaming fix
does not claim multipart streaming enforcement. See [decisions](DECISIONS.md),
[dependencies](DEPENDENCIES.md), [backup](BACKUP.md), and final
[preservation/secret/checksum verification](verification.json).
