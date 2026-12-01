# Security findings and remediation

Assessment baseline: `f28cc1dcb3af60ca356deaf76367479b9c0e5f4b`, 7 November 2026. Severity is a qualitative assessment of impact and prerequisites, not a computed CVSS score. “Confirmed” refers to the specific behavior or configuration evidenced below; it does not imply a successful compromise of production.

The 46 grouped matrix checks yielded **37 PASS, 5 FAIL, 1 BLOCKED, 0 SKIPPED and 3 NOT APPLICABLE**; **42 executed = 37 + 5**. D01 contains two related privilege findings. S03 records affected-package maintenance risk rather than a confirmed application exploit. Post-fix HTTP retests are separate: **25 PASS, 0 FAIL**. Underlying scanner rules, requests and suite assertions are not added to matrix counts.

| Finding | Severity | Evidence type | Disposition |
|---|---|---|---|
| F-01 Excessive runtime database privileges | High | Confirmed remote security metadata | Open; production privileges must remain unchanged in this task |
| F-02 Broad grants to Supabase API roles | Medium | Confirmed grants; public exploitation unverified | Open; no policy/grant changes authorized |
| F-03 Unbounded JSON reader and missing media-type enforcement | Medium, potential availability impact | Confirmed source and isolated runtime regression | Fixed locally and retested; not deployed |
| F-04 Username availability disclosed by registration | Low | Confirmed synthetic HTTP responses | Open; requires registration-flow decision |
| F-05 Missing Content Security Policy | Low | Confirmed public response/header configuration gap | Open hardening gap; no XSS exploit demonstrated |
| F-06 Dependency advisory exposure | Conditional maintenance risk; application severity unassigned | Confirmed affected-version reports; exploitability mostly unverified | Open triage; no broad upgrade performed |

## F-01 — Excessive runtime database privileges

**Observed:** In a read-only connection using the configured `DATABASE_URL`, the role had `rolbypassrls=true`, `rolcreaterole=true` and `rolcreatedb=true`; it was not a superuser. It owned all 19 inspected public application tables. RLS was enabled, without FORCE RLS or policies. The connection negotiated authorized TLS 1.3. See [database-metadata.json](evidence/database-metadata.json), timestamp `2026-11-07T19:10:33.387Z`, and matrix D01.

**Impact:** An application or credential compromise would have a substantially larger database blast radius than a restricted runtime role. Ownership and BYPASSRLS mean the server connection is not protected by the browser-facing RLS boundary. This does **not** demonstrate an existing SQL-injection or public ownership bypass. The configured database’s relationship to the production deployment was not independently verified.

**Recommendation:** Provision and validate a separate non-owning runtime role with only necessary table/sequence privileges and no role/database-creation or RLS-bypass attributes. Keep maintenance credentials separate. Re-test the application’s legitimate operations and denied actor cases in staging before any separately authorized deployment/configuration change. Do not simply enable FORCE RLS and assume a BYPASSRLS connection becomes restricted.

**Disposition/retest:** Unchanged, as database privilege and production-setting changes were expressly outside scope. No mutation was used to demonstrate impact. Selected references: ASVS 5.0.0 V13.2.2 and V8.2.1–V8.2.3. PostgreSQL explains owner/BYPASSRLS behavior in its [row-security documentation](https://www.postgresql.org/docs/18/ddl-rowsecurity.html).

## F-02 — Broad grants to anonymous/authenticated API roles

**Observed:** Metadata listed seven privileges, including SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER, for both `anon` and `authenticated` on 19 public tables. RLS was enabled with no policies. Evidence: [database-metadata.json](evidence/database-metadata.json), D01.

**Impact and boundary:** Default-deny RLS prevents ordinary row visibility/modification for these roles, but whole-table TRUNCATE and REFERENCES are outside RLS. Broad grants enlarge the consequences of a future exposed privileged routine, SQL execution path or grant/policy mistake. A publicly callable TRUNCATE path was **not** established. No Supabase API credential, management access or RPC exploitation was available; no truncation or other privilege exercise occurred on the configured remote database.

**Recommendation/disposition:** Review and revoke unnecessary grants/default privileges through a separately authorized staging-first change; inspect exposed routines and schema grants at the same time. Preserve the intended direct-PostgreSQL architecture. No production grant/policy changes or destructive proof was performed. PostgreSQL documents the [RLS exceptions](https://www.postgresql.org/docs/18/ddl-rowsecurity.html). ASVS V13.2.2 applies; complete Data API enforcement remains unverified.

## F-03 — Shared JSON request reader lacks bounds and media-type validation

**Original evidence:** `readJson` called `request.json()` directly. The new [regression test](../src/auth/http.test.ts) passed only two of six cases before remediation: wrong media type, oversized JSON, UTF-8 byte limits and early stream cancellation failed. [Original parser results](evidence/body-original-results.json), [execution/exit](evidence/body-original.json). Isolated HTTP N04 returned **401/400/400** for text/plain JSON, malformed JSON and oversized input; the defined secure expectations were **415/400/413**. [Original HTTP evidence](evidence/http-original.json), N04.

**Impact:** The application parsed an entire JSON body before schema checks and accepted JSON disguised as text/plain. This weakens resource controls and could increase availability risk. Exact production hosting limits and an exploitable denial of service were not established; no resource exhaustion/stress test was attempted. Exact-origin validation already blocked the tested cross-origin requests, so the media-type issue is not presented as a demonstrated CSRF bypass.

**Small local fix:** [src/auth/http.ts](../src/auth/http.ts) now requires `application/json` (parameters such as charset are accepted), reads the stream with a **64 KiB byte limit**, cancels excess input and uses strict UTF-8 decoding before JSON parsing. It returns controlled 415/413/400 errors. The bound accommodates existing credential, assessment and 2,000-character feedback payloads. It does not rely on Content-Length or change scoring, storage schema or endpoint authentication.

**Retest:** All **6/6** parser regressions passed, including a dishonest Content-Length/chunked-stream case and Arabic input. N04 changed to **415/400/413**. All **25/25** repeated HTTP groups passed, including legitimate registration, login, consent, draft saves, finalization, feedback and administrator password changes. The full isolated suite passed **128/128** cases; selected browser suites passed **17/17**. TypeScript and changed-file ESLint checks exited 0. [Parser retest](evidence/body-retest-results.json), [HTTP retest](evidence/http-retest.json), [unit integration](evidence/unit-isolated-results.json), [browser execution](evidence/browser-execution.json), [typecheck](evidence/typecheck.json), [lint](evidence/lint.json).

**Disposition:** Fixed locally only. The separate multipart CSV path still buffers multipart/file data before its existing 5 MiB CSV parser limit; N05 verified rejection at that parser limit, not streaming multipart enforcement. ASVS V2.2.1, V15.2.2; WSTG-v42-BUSL-01 and INPV-16 inform this check.

## F-04 — Registration discloses username availability

**Evidence:** A synthetic available username returned **200 / ok**, then the same username returned **409 / signup_unavailable**. [routes.json](evidence/routes.json), registrationEnumeration, recorded `2026-11-07T19:31:59.506Z` and `19:31:59.562Z`; baseline A02 also establishes duplicate behavior. Independent login probes against existing/missing accounts returned the same generic 401 response (A04); this finding concerns registration. No real username was probed, and statistical timing enumeration was not established.

**Impact:** A requester can distinguish registered pseudonyms. The bounded signup limiter restricts the rate but does not remove the distinction. Severity is Low because no password or participant result was disclosed.

**Disposition:** Open. Returning a generic duplicate message alone would not conceal the 200/409 distinction. Full remediation must reconcile non-enumeration with the current immediate-sign-in registration flow and duplicate-account feedback. That behavior was preserved rather than changed speculatively. ASVS V6.3.8 and WSTG-v42-IDNT-04 apply.

## F-05 — CSP absent from sampled public pages

**Evidence:** Public `/en` and `/en/login` returned no Content-Security-Policy header; `next.config.ts` defines none. HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy and Cross-Origin-Opener-Policy were present. [Production observations](evidence/production-observations.json), P02; [manual review](evidence/manual-review.json). This is an observed hardening deficiency; the tested stored/reflected/DOM XSS payloads did not execute.

**Recommendation/disposition:** Develop a nonce/hash-based script policy compatible with the actual Next.js build, including object/base restrictions and frame-ancestors. Validate assets, hydration and Arabic/English flows in staging before separately authorized deployment. No policy was guessed or deployed during this assessment. ASVS V3.4.3/V3.4.6; WSTG-v42-CLNT-09. Existing framing protection is acknowledged; its presence does not supply a CSP.

## F-06 — Dependency warnings and manual triage

`pnpm audit --json` returned exit 1 and **23 advisories**: **2 critical, 5 high, 14 moderate and 2 low**. These are registry-labelled package warnings, **not 23 confirmed application vulnerabilities**. See [raw audit](evidence/pnpm-audit-raw.json), [exit metadata](evidence/pnpm-audit-exit.json), and the per-advisory [manual triage](evidence/dependency-triage.json).

- The critical image-optimization alert GHSA-2464-fhr4-w9xw is a false positive for the reviewed installed graph’s risk condition: installed **sharp 0.35.5** meets the [vendor workaround](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw). The production installed graph was not independently accessible.
- The [Server Action DoS advisory](https://github.com/vercel/next.js/security/advisories/GHSA-p3m5-59mp-jv5r) excludes applications without Server Actions; none were found in source or the compiled manifest. The [image SSRF advisory](https://github.com/vercel/next.js/security/advisories/GHSA-cjq9-62q9-8jv4) excludes absent remotePatterns; none were configured, and an unallowlisted URL was rejected locally.
- Reviewed `use cache`, Draft Mode and dynamic image-metadata features were absent. These are conditional feature exclusions, not evidence of a successful runtime exploit or comprehensive framework safety.
- ExcelJS call sites used UUID v4; the reported bounds issue concerns other UUID functions. No XLSX-upload parsing feature exists.
- Vite/Vitest/esbuild/minimatch warnings concern development or tooling conditions. Tests used run/build modes, not publicly exposed servers. Remaining cache, source-map and Zod warnings require maintenance/precondition review; no exploit was attempted. The primary Zod advisory lookup returned 404, so registry text was not treated as independently confirmed vendor guidance.

**Disposition:** S03 remains FAIL under the conservative package-hygiene criterion because affected-version advisories remain unresolved. No application exploit severity is assigned to these conditional warnings. No broad dependency upgrade or lockfile modification was performed. A separate focused maintenance change should verify patched versions and rerun the relevant suites.

## Other observations and blockers

- **Recovery: BLOCKED (D06).** Documentation recommends encrypted backups and isolated restores. Provider schedules, retention, backup files/keys and management access were unavailable. The portable runtime did not include pg_dump/pg_restore in the inspected bin path. Restoration of research data was not attempted.
- **Diagnostic handling:** Existing tests verify Drizzle query/parameter redaction. Other `Error.message` values can reach authenticated administrators via `adminApiFailure`; sensitive leakage from a real exception was not reproduced, so this remains a review warning rather than a confirmed disclosure finding. Production logs were inaccessible.
- **Scoring specification:** Current v2 intentionally differs from preserved v1/PRD material. The audit verified the documented implementation contract, including S4 and unrounded boundaries; it did not independently establish institutional approval of the revision or edit the thesis/historical results.
- **Deployment identity:** The configured database and production URL were separately observed. Their exact deployment/commit/database linkage was not proven. Local tests used a development build, not a production clone.
- **Tool limitations:** Semgrep, Gitleaks and ZAP were unavailable. Limited manual/static, history-match and HTTP/Chromium alternatives were used and disclosed. A build/scanner/test exit code is not a general security guarantee.

## Evidence validity and changed files

Harness attempts 1–4 and the supplemental 404-vs-403 source-map expectation are retained as testing-process evidence and excluded from application-failure counts. Corrected baseline results are in `http-original.json`; post-fix results are in `http-retest.json`. Final matrix counts use `checks.json`, not raw harness errors or scanner rule counts.

Application changes are limited to `src/auth/http.ts` and new `src/auth/http.test.ts`. All other added files are under `security-audit/`; downloaded runtime, disposable cluster and isolated app live under ignored `tmp/`. The original project package files, database privileges/policies, scoring rules, research records and deployment settings were not changed. No commit, push or deployment was performed.
