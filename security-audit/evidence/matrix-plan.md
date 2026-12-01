# Security test matrix

Prepared before security test execution. Source/environment reconnaissance preceded this matrix. All rows initially pending; the completed matrix will replace this plan while preserving the planned IDs in evidence/matrix-plan.md.

Scope: commit f28cc1dcb3af60ca356deaf76367479b9c0e5f4b; local source and isolated application/database only for mutations. Production https://cyberawaregaza.vercel.app: low-volume public GET/HEAD observations only. No infrastructure scanning. No production writes, migration, policy, privilege, or deployment changes.

Counting: one explicitly identified check per row; PASS/FAIL only are executed tests. BLOCKED, SKIPPED and NOT APPLICABLE are separate. Unit assertions, scanner rules and HTTP requests are supporting evidence, not additional matrix tests. Original outcomes and post-fix retests are counted separately. Review/static passes never imply runtime verification.

Standards: selected OWASP ASVS 5.0.0 and WSTG 4.2 requirements; exact references will be verified against the versioned source before reporting. No certification or full compliance claim.

| ID | Area | Planned check | Initial status |
|---|---|---|---|
| A01 | Authentication | Registration validation, Unicode and mass assignment | PENDING |
| A02 | Authentication | Duplicate and concurrent usernames | PENDING |
| A03 | Authentication | Argon2id hash configuration and verification | PENDING |
| A04 | Authentication | Login errors and username enumeration | PENDING |
| A05 | Authentication | Bounded rate-limit enforcement and availability controls | PENDING |
| A06 | Authentication | Session fixation and token rotation | PENDING |
| A07 | Authentication | Fixed expiry and expired sessions | PENDING |
| A08 | Authentication | Logout and revocation | PENDING |
| A09 | Authentication | Cookie flags | PENDING |
| A10 | Authentication | Existing administrator password change/revocation | PENDING |
| Z01 | Authorization | Unauthenticated direct pages and all API operations | PENDING |
| Z02 | Authorization | Two registered participants: results/history/feedback ownership and identifiers | PENDING |
| Z03 | Authorization | Two anonymous sessions: isolation | PENDING |
| Z04 | Authorization | Administrator allowed operations and participant denials | PENDING |
| Z05 | Authorization | Imports/exports/analytics/deletions; denial causes no DB changes | PENDING |
| Z06 | Authorization | Server Actions inventory and direct enforcement | PENDING |
| D01 | Database | Effective runtime role, RLS, Supabase API grants, verified TLS | PENDING |
| D02 | Database | Parameterized queries and injection sinks | PENDING |
| D03 | Database | Constraints, ownership, transactions and duplicate prevention | PENDING |
| D04 | Data protection | Secrets and credential exposure | PENDING |
| D05 | Data protection | Sensitive caching and error/log leakage | PENDING |
| D06 | Data protection | Backup configuration and isolated restoration | PENDING |
| I01 | Assessment | Eight scenarios, stable option identifiers, research specification | PENDING |
| I02 | Assessment | Incomplete/duplicate submission and ownership | PENDING |
| I03 | Assessment | Concurrent/replayed submissions | PENDING |
| I04 | Assessment | Server scores, classification boundaries and tampering | PENDING |
| F01 | Feedback | Integer ratings 1–5, consent, optional skipping | PENDING |
| F02 | Feedback | Ownership and duplicate/concurrent submissions | PENDING |
| F03 | Feedback | Comment handling, score separation, analytics/counting | PENDING |
| N01 | Inputs | SQL injection, reflected/stored/DOM XSS and Arabic/Unicode | PENDING |
| N02 | Inputs | CSRF and exact origin validation | PENDING |
| N03 | Inputs | SSRF, command injection, traversal, redirects and header injection | PENDING |
| N04 | Inputs | Malformed bodies, content types and size limits | PENDING |
| N05 | Files | CSV validation, consent exclusion, duplicate/partial imports | PENDING |
| N06 | Files | Spreadsheet formula injection and PDF/Excel disclosure | PENDING |
| P01 | Deployment | Public HTTPS/TLS and HTTP redirection | PENDING |
| P02 | Deployment | Headers, CSP/HSTS, framing and CORS | PENDING |
| P03 | Deployment | Sensitive files/source maps, debug and environment handling | PENDING |
| S01 | Analysis | SAST and manual confirmation | PENDING |
| S02 | Analysis | Secret scanning and manual confirmation | PENDING |
| S03 | Analysis | Dependency advisories and manual triage | PENDING |
| R01 | Regression | Existing relevant unit/integration suites | PENDING |
| R02 | Regression | Isolated HTTP/browser tests and bounded concurrency | PENDING |

Every completed row will include method, environment, UTC timestamp, exact procedure, expected and observed behavior, status/reason and evidence references. Missing isolation blocks dependent runtime tests even when source review is feasible.
