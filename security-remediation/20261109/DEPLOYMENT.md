# Review-only transition and data-preserving rollback

Nothing in this directory authorizes production execution. No production data,
permissions, credentials, hosting settings, commit, push or deployment were changed.

## Access model and boundaries

The application uses server-only Drizzle/node-postgres, not Supabase Auth or a
browser Data API client. Source inventory found no Supabase REST/RPC/Storage call
sites. `database-metadata.json` inventories schema ACLs, routines, inheritance and
defaults; `acl-metadata.json` captures exact direct API-role ACLs and grant options.
No public RPC exploit or publicly callable TRUNCATE was demonstrated.

`runtime-role.sql` creates a non-owning, initially NOLOGIN, NOINHERIT trusted
backend role. It receives only the current server's table commands. Content and
rubric definitions are read-only; score-revision maintenance has no runtime
grant. Administrator audit access is INSERT-only. Current public sequences and routines number zero. UUID defaults use
PostgreSQL built-ins; allocation counters use transactional rows. Unexpected
sequences/routines/ownership/RLS cause the preparation to abort for review.

RLS remains enabled. Explicit command policies target **only cag_runtime**; none
target PUBLIC, anon or authenticated. These policies permit the trusted server
to access the rows needed for authentication, signup, anonymous sessions,
assessment, analytics, imports, exports and authorized participant deletion.
They do not independently distinguish end users. Server session resolution,
participant ID predicates, `isParticipantOwner`, ownership checks on attempts,
and administrator/password-change guards remain the end-user authorization
boundary. Direct compromise of this credential can still perform its allowed
CRUD operations. Database enforcement of individual end-user ownership would
require a separately designed authenticated transaction context/DAL change;
no client-supplied session variable is trusted as an RLS identity here.

Runtime receives no TRUNCATE, MAINTAIN, REFERENCES, TRIGGER, schema CREATE,
ownership, role/database creation, replication or RLS-bypass privilege. Cluster
PUBLIC defaults (for example TEMP/CONNECT and built-in function EXECUTE) remain
inherited according to provider configuration; shared database-wide privileges
are not revoked speculatively. Runtime pool size remains one connection per warm
process, reusing the global pool across production server-component and route-handler
module graphs. The prior production-only omission of global caching created two
pools in the local Turbopack server; catalog measurements test the correction.
No schema owner is reassigned.

`api-grants.sql` removes direct grants on the 19 named application tables only,
including MAINTAIN (absent from information_schema's table-grant enumeration).
It reduces the executing migration owner's public table/sequence/function
defaults. It does not alter managed schemas, service_role, authenticator,
Supabase role memberships, global defaults, or another owner's defaults.
Supabase-admin public defaults remain inventoried rather than blindly changed.
No current public functions/sequences need API grants. Every later public object
migration must review ACLs; functions require explicit REVOKE EXECUTE FROM PUBLIC
where not intended, because schema-scoped defaults cannot negate the global
default PUBLIC EXECUTE grant. This is a continuing migration requirement.

## Reviewed release sequence (not executed)

1. Review the final evidence and registration decision. Confirm no additional
   Data API clients, external consumers, public routines, inherited grants,
   extensions, migration owners or schema drift exist in the actual project.
2. Take a **fresh encrypted backup** of the verified production database and
   repeat isolated restore verification. The saved snapshot covers only its
   own timestamp, never later submissions. Plan separate managed Auth/Storage
   recovery if those services are used.
3. Rehearse these SQL files against a separate PostgreSQL 17/Supabase staging
   project using its actual connection/pooler mode. Local tests used PostgreSQL
   18.6 and do not certify provider permission to create roles or authenticate
   custom roles through the production pooler.
4. With separately approved maintenance access, run `runtime-role.sql` as the
   application object owner. Keep owner/admin credentials exclusively in
   maintenance jobs. Create/set the new runtime secret interactively through
   the provider's secret workflow or psql `\password`, then enable LOGIN. Never
   put the password in SQL files, command arguments, evidence or Git. Do not grant
   memberships, BYPASSRLS or object ownership to make a denied query work.
5. Configure an isolated preview with the new runtime credential and no
   production maintenance credential. Run the complete synthetic verification,
   permitted/denied actor matrix, imports/exports/deletion, and latency checks.
6. Deploy the reviewed application to a preview with `CSP_MODE=report-only`.
   Inspect policy events/console, hydration and all bilingual flows. No reporting
   collector storing research URLs or bodies is added by this change. Review any
   production reporting/telemetry separately. Then set `CSP_MODE=enforce` (the
   code default) in the preview and repeat verification.
7. After explicit production approval, release application/CSP and transition
   only runtime DATABASE_URL to the non-owning role. Leave DIRECT_DATABASE_URL
   out of web runtime. Drain old instances/connections and check trusted TLS,
   submissions, auth, owned results/history, admin functions and latency.
8. In a separate reviewed step, apply `api-grants.sql` after consumer checks.
   Verify all direct/inherited API-role permissions using aclexplode and actual
   provider/Data API configuration, rather than only information_schema.
   Monitor legitimate operations and new submissions. Do not reset, reseed or
   recalculate scores as part of this transition.

The local forward/rollback/forward test preserves hashes of all 19 table contents.
Runtime/ACL preparation does not write research rows or change rubric/content.
Repository migration wrapper is not used: it pre-alters enum types before their
initial creation. Fresh labs use reviewed direct Drizzle migration and foundation
seeding against an explicitly empty synthetic database only.

## Rollback

- Roll back application code to a verified compatible deployment while keeping
  current database records. For CSP-only breakage, return the reviewed deployment
  to report-only temporarily and investigate the concrete violation; do not add
  broad production script exceptions.
- Prefer correcting a narrowly missing runtime grant/policy through review.
  If a credential transition must be reverted, restore the prior runtime
  configuration/deployment temporarily; this reintroduces F-01 and requires an
  explicit incident decision. Do not overwrite data with this snapshot.
- After draining the new runtime connections, `rollback-runtime-role.sql`
  disables its login and removes only its policies/grants. It keeps the disabled
  role for auditability. It drops no table/row and uses no DROP OWNED/CASCADE.
- `rollback-api-grants.sql` restores the exact direct/default ACL entries
  captured during this task, including grant options and MAINTAIN. It knowingly
  reintroduces F-02 and is for compatibility rollback only. Capture **fresh exact
  ACLs immediately before a later production transition**; do not use this file
  if grants, consumers or defaults have changed since capture.
- A backup restore is a disaster-recovery operation, not a normal release
  rollback. Restore only to a new isolated target, identify every newer record,
  and use a reviewed reconciliation/forward-fix procedure preserving those
  records. Never restore an old snapshot over a live collecting database.

## CSP and performance

Scripts use a cryptographically random per-response nonce and strict-dynamic;
production policy contains no unsafe-inline or unsafe-eval script allowance.
Proxy overwrites caller-supplied policy/nonce headers. Framework scripts are
nonced by Next's SSR support. Pages are explicitly dynamic and private/no-store;
the baseline already rendered these locale pages dynamically through session
cookies. Static assets remain outside Proxy. This still adds per-request Proxy
and nonce work; local performance measurements quantify it, not production cost.

Fonts, styles, application images and requests are local. Image data/blob sources
are confined to image rendering, never scripts. The deliberate style-src-attr
unsafe-inline exception preserves numeric progress widths and fixed-color
analytics charts; style elements require self/nonce. Forms are same-origin;
objects/base URLs/ancestor framing are denied. Development-only eval/WebSocket
exceptions are absent from production policy. Downloads remain authenticated
same-origin attachments.
