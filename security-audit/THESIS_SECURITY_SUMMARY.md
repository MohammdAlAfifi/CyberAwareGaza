# Security Assessment of CyberAwareGaza

## Objective

The assessment examined account permissions, participant-data protection and application security without exposing or modifying existing research records. It evaluated selected controls using OWASP ASVS 5.0.0 and WSTG 4.2; it does not constitute certification or a complete compliance assessment.

## Environment and methods

The assessed source baseline was Git commit `f28cc1dcb3af60ca356deaf76367479b9c0e5f4b`, initially with a clean working tree, on 7 November 2026. The environment comprised Windows x64, Node.js 24.21.0, pnpm 11.19.0, Next.js 16.3.6, Vitest 5.0.2 and Playwright 1.63.0 with Chromium 153.0.8010.12. Before active testing, a fresh PostgreSQL 18.6 cluster was verified empty and bound to loopback. The application ran from an isolated source copy with independent credentials and synthetic data. Two registered participants, independent anonymous sessions and an administrator exercised permitted and prohibited operations.

Methods combined source/schema review, limited static and secret-scanning alternatives, dependency-advisory analysis, real HTTP/Chromium testing, database constraints and bounded concurrency. The configured remote database was accessed only through read-only security-metadata queries. Production observations comprised five public GETs and four HEADs; no production authentication, mutation, load test, active scan or infrastructure scan occurred. Exact commands, timestamps and sanitized observations are retained in the evidence directory.

## Results

One matrix ID represents one grouped check. Executed checks equal PASS plus FAIL; individual assertions, requests and scanner rules do not increase that denominator. The first valid control outcomes comprised **42 executed checks: 37 passed and 5 failed**, with **1 blocked, 0 skipped and 3 not applicable**. Supplemental testing of unchanged controls occurred after local remediation and is identified in the matrix.

| Security area | PASS | FAIL | BLOCKED | N/A |
|---|---:|---:|---:|---:|
| Authentication | 10 | 1 | 0 | 0 |
| Authorization | 5 | 0 | 0 | 1 |
| Database | 4 | 1 | 1 | 0 |
| Assessment | 4 | 0 | 0 | 0 |
| Feedback | 3 | 0 | 0 | 0 |
| Inputs | 5 | 1 | 0 | 2 |
| Deployment | 2 | 1 | 0 | 0 |
| Analysis | 2 | 1 | 0 | 0 |
| Regression | 2 | 0 | 0 | 0 |
| **Total** | **37** | **5** | **1** | **3** |

Authentication tests verified validation, Argon2id storage, generic login failures, an eleven-attempt bounded limiter, token rotation, expiry, logout and administrator password-change revocation. Registered and anonymous ownership checks rejected foreign identifiers. Administrative pages, exports, diagnostics, imports and deletion operations enforced server-side permissions. Additional snapshots confirmed that denied requests preserved eleven substantive application tables. Three concurrent assessment submissions persisted eight responses; concurrent feedback submissions persisted one record.

Scoring was checked against the repository’s documented version-2 specification and preserved option identifiers. The eight-scenario contract, explicit S4 mapping, server-calculated scores and unrounded classification boundaries were exercised. Version 2 uses a 0–80 scale; current option combinations attain 4–80. The first-option fixture correctly yielded 42/80 (52.5%, Medium). Historical records and scoring rules were not changed. Feedback validation enforced integer ratings from 1 to 5 and consent, while skipping remained possible. Synthetic CSV tests verified exclusion of nonconsenting rows, invalid-row handling and import concurrency. CSV/XLSX formula neutralization and selected-field PDF/Excel exports were examined.

## Findings and remediation

The configured database application role owned all 19 inspected tables and possessed BYPASSRLS, CREATEROLE and CREATEDB. This violates least privilege and increases the impact of application compromise; it does not establish an authorization bypass through the public application. The anon and authenticated roles also held broad grants, including TRUNCATE, which PostgreSQL RLS does not govern. No public API exploit was attempted or established. Privileges and policies were left unchanged as required.

The shared JSON reader lacked application-level media-type and streaming size enforcement. Four of six new regression cases failed against the original implementation. A narrow local fix now requires application/json and limits streamed input to 64 KiB, including UTF-8 byte accounting and cancellation. All six regressions and all 25 repeated HTTP groups passed afterward. The full isolated unit/integration suite passed 128 cases, and the selected browser suites passed 17. Several browser UI cases simulate persistence; real database enforcement is supported by separate HTTP/database evidence. These supporting counts are distinct from matrix totals.

Two further gaps remained: registration disclosed username availability through distinguishable responses, and sampled production HTML lacked CSP despite existing HSTS, framing and other security headers. Registration behavior and CSP were not changed because effective remediation requires authentication-flow or resource-policy decisions. Dependency analysis reported 23 advisories, including two labelled critical by the registry. Manual review excluded several current feature paths; the critical image-library warning met the vendor workaround through installed sharp 0.35.5. Remaining alerts are conditional maintenance risks, not confirmed application exploits. No broad dependency upgrade was made.

## Limitations and conclusion

Backup schedules, retention, encrypted backup artifacts and restoration could not be verified without provider access and restore tooling. Supabase Data API credentials, production logs, authenticated production cookies, deployed commit identity and the production dependency graph were unavailable. Generic unknown historical secrets were not comprehensively scanned. Semgrep, Gitleaks and ZAP were unavailable; disclosed alternatives provide narrower coverage. The isolated application used a development server, so deployment equivalence and exhaustive availability resistance were not established.

The evidence supports the effectiveness of the tested ownership, session, assessment-integrity and feedback controls under the isolated conditions. The JSON-input weakness was locally remediated and retested. Excessive database privileges, username enumeration, missing CSP, conditional dependency risks and unverified recovery controls remain priorities. The results do not establish that CyberAwareGaza is completely secure.

Evidence: [test matrix](test-matrix.md), [findings](findings.md), [check records](evidence/checks.json). Standards: [ASVS 5.0.0](https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json), [WSTG 4.2](https://owasp.github.io/www-project-web-security-testing-guide/v42/4-Web_Application_Security_Testing/).
