# CyberAwareGaza

A bilingual cybersecurity awareness and risk-evaluation platform for academic institutions in Gaza.

**Live site:** https://cyberawaregaza.vercel.app

## About

CyberAwareGaza helps participants assess their cybersecurity awareness through guided scenarios in Arabic and English, then produces scored results that administrators can review in aggregate. It was built as a practical full-stack project with a focus on bilingual RTL/LTR experience, role-separated access, and careful handling of assessment data.

## Features

- Bilingual Arabic/English participant and administrator experiences
- Eight-scenario cybersecurity awareness assessment
- Persisted scoring traces and bounded administration records
- Private, role-separated sessions for participants and administrators
- PostgreSQL-backed data layer with migrations and seed tooling
- Automated unit, integration, and end-to-end tests

## Tech stack

- **Frontend:** Next.js, React, TypeScript
- **Backend:** Next.js server runtime, Drizzle ORM
- **Database:** PostgreSQL (Supabase)
- **Testing:** Vitest, Playwright
- **Tooling:** pnpm, ESLint, Prettier

## Development

## Current status

Phases 0–5 are complete and Phase 6 administration is implemented. The
application includes bilingual participant and administrator experiences,
private role-separated sessions, the approved eight-scenario assessment,
persisted Phase 5 scoring traces, and bounded administration records. Scenario
analytics remain Phase 7 work and CSV import/export remains Phase 8 work.

Section 7, “Exact Assessment Content,” of the supplied design specification is
authoritative for the exact bilingual S1-S8 question and option wording. The
approved Phase 5 rubric and revised S4 mapping are documented in
`docs/phase5-scoring-source-note.md`.

Read `docs/source-map.md` before adding research content. Stitch mock statistics, scenario rewrites, guessed scoring, and real respondent data must never become production fixtures.

## Requirements

- Node.js 24 or later
- pnpm 11, as pinned by `packageManager` in `package.json`
- A disposable development Supabase PostgreSQL project for database-backed checks

On Windows, use `npm.cmd` or `pnpm.cmd` if PowerShell blocks a `.ps1` shim.

## Install and verify

```text
pnpm install
pnpm format:check
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

Copy `.env.example` to `.env.local` only when database-backed runtime work begins. Do not commit `.env.local`.

## Database workflow

```text
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm db:check
pnpm db:provision-admin
```

- `db:generate` is offline and does not require credentials.
- `db:migrate`, `db:seed`, and `db:check` load `.env.local` and require `DIRECT_DATABASE_URL`.
- Local machines that do not trust the Supabase certificate chain can set `SUPABASE_CA_CERT_PATH` to the full downloaded certificate filename; all database commands and the server runtime use it with certificate verification enabled.
- The seed inserts only the two allocation counters; it never inserts questionnaire, rubric, or respondent data.
- Runtime server queries use `DATABASE_URL`. Browser code never receives either database URL.

See `docs/supabase-setup.md` for the full local/Supabase workflow and
`docs/deployment-and-recovery.md` for deployment separation and recovery
planning. See `docs/authentication.md` for session behavior and the private,
password-safe administrator provisioning procedure.

## Reference material

Non-public source material lives under `reference/`, not `public/`. Raw identifiable exports must remain outside the repository unless an approved data-handling decision says otherwise.
