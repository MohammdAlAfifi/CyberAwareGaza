import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='security-remediation/20261109',read=async name=>JSON.parse(await fs.readFile(dir+'/'+name,'utf8'));
const baseline=await read('performance-before.json'),final=await read('performance-pool-fixed-default.json'),control=await read('performance-control-fixed-default.json');
assert.deepEqual(final.dataset,baseline.dataset);assert.deepEqual(final.dataset,control.dataset);
assert(final.results.every((r,i)=>r.queriesPerRequest===baseline.results[i].queriesPerRequest&&r.queriesPerRequest===control.results[i].queriesPerRequest&&r.peakConnections<=1));
const rows=final.results.map((r,i)=>({route:r.name,baselineP50:baseline.results[i].p50Ms,baselineP95:baseline.results[i].p95Ms,finalP50:r.p50Ms,finalP95:r.p95Ms,controlP50:control.results[i].p50Ms,medianProxyDifference:r.p50Ms-control.results[i].p50Ms,queriesPerRequest:r.queriesPerRequest,peakConnections:r.peakConnections}));
const performanceReport={timestamp:new Date().toISOString(),baseline:'Pre-remediation working copy (preserved parser fix) + identical root-layout prerequisite, Next 16.3.6 webpack',final:'Final Next 16.4.1 default Turbopack build with CSP, restricted role and production pool reuse',control:'Same final source, compiler, runtime role, dataset counts and pool fix, excluding Proxy only; measurement artifact, not a release candidate',dataset:final.dataset,rows,notes:['30 samples after 8 warmups per route; local loopback measurements, not a production SLA or statistical equivalence proof.','Original baseline and final use different compiler/framework versions; the same-version control isolates the final Proxy comparison.','Earlier webpack/initial default probes were slower and remain saved. Do not pool them into the final estimates. The early default probe has a legacy hard-coded webpack label; build-default-final.json records its actual Turbopack build.','Two actual local-server connections across page/API module graphs were confirmed before pool reuse; pg_stat_activity verifies one after the fix.','All representative query counts match; no application data cache or scoring change introduced. Hosting overhead/region latency still require preview measurements.']};
await fs.writeFile(dir+'/performance-summary.json',JSON.stringify(performanceReport,null,2));
const unit=await read('unit-pool-fixed-results.json'),browser=await read('playwright-final-standard-production.json'),http=await read('http-final-pool-production.json'),backup=await read('backup-result.json'),restore=await read('restore-result.json'),role=await read('final-role-verification.json'),rollback=await read('rollback-test.json');
assert.equal(unit.numFailedTests,0);assert.equal(browser.stats.unexpected,0);assert(http.checks.every(x=>x.status==='PASS'));assert.equal(restore.status,'PASS');assert.equal(role.status,'PASS');assert.equal(rollback.status,'PASS');
const num=x=>x.toFixed(1);
const report=`# CyberAwareGaza local remediation review

Prepared ${new Date().toISOString()}. Baseline: \`f28cc1dcb3af60ca356deaf76367479b9c0e5f4b\`.
No commit, push, deployment, production settings/permission change, research-row
mutation, score recalculation or production restore was performed. Normal newer
submissions are not rolled back. Original audit evidence remains separate.

| Finding | Local disposition | Evidence / remaining limit |
|---|---|---|
| F-01 | Fixed locally: prepared/tested non-owning runtime role | [Final role checks](final-role-verification.json), [SQL](runtime-role.sql), [deployment](DEPLOYMENT.md). Production still uses its existing credentials until reviewed transition. Server-side actor authorization remains the user boundary; private command policies are not claimed as per-user RLS. |
| F-02 | Fixed locally: scoped revokes/defaults and tested rollback prepared | [Exact ACLs](acl-metadata.json), [removal SQL](api-grants.sql), [rollback test](rollback-test.json). 304 direct entries include MAINTAIN; information_schema's 266 omits it. External Data API consumers and provider staging require review before production execution. Managed/shared privileges are not blindly revoked. |
| F-03 | Fixed locally; original fix preserved | ${unit.numPassedTests} unit/integration cases pass, including 11 JSON reader cases (6 original + 5 new). Media type, strict UTF-8, actual byte accounting, exactly 64 KiB / one byte over, chunk splitting/cancellation and legitimate requests are covered. [Results](unit-pool-fixed-results.json). |
| F-04 | Mitigated; enumeration remains unresolved | [Real response/cookie/access observations](enumeration-result.json). Five attempts per address/15 minutes; sixth 429. Successful signup still sets a session and grants access; duplicates do not. [Concrete workflow proposal](DECISIONS.md) retains immediate sign-in and legacy accounts. No email verification or silent redesign. |
| F-05 | Fixed locally as CSP hardening | [Report-only](browser-report-only.json), [enforcement](browser-enforce.json). Nonce/strict-dynamic policy, no broad production script exceptions; actual feedback-client eval path removed by separating constants from Zod construction. No XSS exploit was demonstrated. Current public HEAD reconfirmation still finds no deployed CSP. |
| F-06 | Mitigated; three conditional package warnings unresolved | [Per-advisory ledger](DEPENDENCIES.md), [final audit](audit-review-final.json). 23 → 3; no forced majors or overrides. Remaining esbuild tooling, unused UUID buffer functions, minimatch tooling need reviewed parent maintenance. Package warnings are not application-exploit counts. |
| D06 | Application snapshot/restore verified; managed recovery remains incomplete | [Backup/restore details](BACKUP.md). Managed schemas, Storage binaries, provider schedules/retention/PITR remain outside verified recovery scope. |

## Verified backup

\`${backup.location}\` — AES-256-GCM, restricted to OMEN/SYSTEM, recovery key
stored separately outside Git/public folders. Snapshot **${backup.snapshotTime}**
(22:32:53.929 Asia/Hebron). Production linkage is the user's personal Vercel
Production/local DATABASE_URL comparison, project \`prj_A76Hivtz0VzWfGyMof11TMnJzyPr\`;
not independent hosting-API verification.

Application archive: **${backup.artifacts[0].bytes} bytes**; SHA-256:
\`${backup.artifacts[0].sha256}\`.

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
| Final real-DB HTTP groups | ${http.checks.length}/${http.checks.length} PASS; 126 requests, default production build, final role | [HTTP](http-final-pool-production.json) |
| Additional import/export groups | 2/2 PASS | [Files](file-tests.json) |
| Additional authorization/constraints/XSS groups | 6/6 PASS; denied operations preserve substantive table hashes | [Supplemental](supplemental.json) |
| Unit/integration cases | ${unit.numPassedTests}/${unit.numTotalTests} PASS, ${unit.numPendingTests} skipped | [Unit results](unit-pool-fixed-results.json) |
| CSP real-persistence browser groups | 5/5 report-only and 5/5 enforcement; zero unexpected violations/page errors | [Report-only](browser-report-only.json), [enforced](browser-enforce.json) |
| Full browser cases | ${browser.stats.expected} PASS / ${browser.stats.unexpected} FAIL / ${browser.stats.skipped} skipped / ${browser.stats.flaky} flaky | [Browser JSON](playwright-final-standard-production.json) |
| SQL preparation/denial checks | Initial 21 checks; final role 14 checks / 47 private policies; 5 rollback/forward invariants | [Final role](final-role-verification.json), [rollback](rollback-test.json) |
| Build / typecheck / lint | Standard Turbopack and webpack production builds pass; full isolated project typecheck passes; 171 tracked/new source files lint with zero warnings | [Build](build-default-pool-fixed.json), [types](typecheck-pool-fixed.json), [lint](lint-project.json) |

All mutations used the guarded synthetic loopback database, except the expressly
requested restores into separate encrypted local restore clusters. Original
\`.env.local\` was never used for database-backed E2E. The migration wrapper was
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
See \`browser-*-adjustments.json\` and the \`correct-browser-*.mjs\` scripts.

## Performance

Final matched dataset: 7 participants, 6 attempts, 24 responses, 1 feedback,
2 import batches, 6 import rows. Eight warmups then 30 samples per route; ten
three-way read batches. Same cluster, bounded pools and aggregate-only query
instrumentation; no production stress traffic or SQL/record logging.

| Route | Baseline p50 / p95 ms (webpack) | Final p50 / p95 ms (Turbopack) | Same-final-build control p50 ms | Queries/request |
|---|---:|---:|---:|---:|
${rows.map(r=>`| ${r.route} | ${num(r.baselineP50)} / ${num(r.baselineP95)} | ${num(r.finalP50)} / ${num(r.finalP95)} | ${num(r.controlP50)} | ${r.queriesPerRequest} |`).join('\n')}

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

- \`app/page.tsx\` moved unchanged to \`app/(entry)/page.tsx\`; a small entry root
  layout repairs the pre-existing production-build failure without changing the
  saved-locale redirect. Both baseline and candidate include this prerequisite.
- \`app/[locale]/layout.tsx\`, new \`proxy.ts\`, \`src/security/csp.ts\` and its test:
  dynamic per-response nonce CSP with private HTML caching. Locale pages already
  rendered dynamically through session cookies. Static assets remain cacheable.
- \`src/feedback/constants.ts\`, validation re-export and feedback component
  import: keep client constants independent of server Zod construction. No
  validation values, feedback fields or scoring behavior changed.
- \`src/db/index.ts\`: reuse the existing one-connection pool in production too.
- \`package.json\` / \`pnpm-lock.yaml\`: targeted compatible patches and explicit
  patched Vite peer. No override configuration, forced majors or unrelated upgrades.
- New \`src/auth/http-boundary.test.ts\`. The pre-existing \`src/auth/http.ts\`
  parser fix and \`src/auth/http.test.ts\` are preserved byte-for-byte.
- Everything else added for this task is under this remediation directory.
  Original audit files/archive remain separate; temporary apps, utilities and
  synthetic credentials stay in ignored \`tmp/\`. Backups/recovery keys are outside Git.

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
`;
await fs.writeFile(dir+'/REPORT.md',report);await fs.writeFile(dir+'/README.md','# Local remediation review\n\nStart with [REPORT.md](REPORT.md), then [DEPLOYMENT.md](DEPLOYMENT.md), [BACKUP.md](BACKUP.md), [DECISIONS.md](DECISIONS.md), and [DEPENDENCIES.md](DEPENDENCIES.md).\n\nOriginal audit evidence is unchanged. This directory contains new evidence and review-only SQL. Do not execute SQL on production or switch production credentials without the later reviewed transition. Reproduction scripts depend on the guarded synthetic target in ignored tmp; never substitute remote .env.local credentials. Evidence authors should be run in a fresh timestamped copy to avoid overwriting results.\n');
console.log({report:dir+'/REPORT.md',unit:unit.numPassedTests,browser:browser.stats.expected,http:http.checks.length,backupRestore:restore.status});
