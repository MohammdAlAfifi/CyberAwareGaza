# Remaining decisions

## Registration enumeration (F-04)

The compatible immediate-sign-in flow remains. A successful signup issues an
authenticated HttpOnly/Secure/SameSite=Lax cookie and grants dashboard access;
duplicates do neither. API statuses are 200 versus 409; there is no API redirect
that masks the difference. The browser redirects after successful signup. The
PostgreSQL limiter bounds signup to five attempts per client address per 15
minutes, including duplicates; the sixth returns 429. This mitigates volume,
not the existence oracle, and distributed clients remain a limitation. Hosting
must supply a trusted, overwritten forwarded-client-address header.

Changing only error text/status cannot remediate the observable cookie/access
difference. No email verification, bogus success/session or silent registration
redesign was introduced.

Smallest concrete structural proposal retaining immediate sign-in:

- Remove the claim of a user-selected **unique login name** during public signup.
  Retain an optional display name, password and confirmation. Assign an
  unpredictable server-generated unique login identifier and sign in immediately.
- Show the identifier once prominently on the success/dashboard view, with
  “Save your login ID” / “احفظ معرّف تسجيل الدخول”. Explain that the display name
  does not identify the account for login. Keep the current password rules.
- Login accepts either a legacy username or a newly issued identifier and keeps
  generic failures. Existing accounts, IDs, results and research relationships
  remain unchanged; no historical rows need rewriting.
- Public signup then has no requested unique identifier whose availability can
  be probed. Handle generated collisions internally with bounded retries, never
  by disclosing another account. Review identifier usability and recovery before
  adoption, particularly for participants who lose it.

This changes the user-facing credential workflow and therefore remains a
proposal for review. F-04 is **mitigated with a remaining unresolved workflow
decision**, not fixed.

## Dependencies (F-06)

The per-advisory ledger records original conditions, vendor identity, patched
versions, applied updates and residual prerequisites. The remaining three
warnings need parent-package maintenance or deliberate major-version review:
esbuild in Drizzle tooling, unused UUID v3/v5/v6 buffer paths in ExcelJS's v4
usage, and minimatch in lint tooling. Do not force incompatible transitive major
versions simply to make the registry count zero. Development/migration servers
must remain private and cannot accept untrusted maps/globs/files.

## Recovery limits

Production identity was personally verified by the user using the Vercel
Production DATABASE_URL and local DATABASE_URL, with project ID
`prj_A76Hivtz0VzWfGyMof11TMnJzyPr`. This is user-attested identity, not an
independent hosting-API attestation. The backup covers application public/drizzle
schemas, not managed schemas or Storage binaries. Provider backup schedules,
retention and managed-resource recovery remain unverified. Decide those policies
and preserve the separately stored recovery key securely before relying on this
as a recurring backup service.
