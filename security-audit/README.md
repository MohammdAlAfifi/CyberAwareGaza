# Audit evidence and reproduction

Start with [the thesis summary](THESIS_SECURITY_SUMMARY.md), [test matrix](test-matrix.md) and [findings](findings.md). `evidence/checks.json` is the canonical grouped-check ledger; JSON reports contain actual timestamps, observations and command/exit information where applicable.

The initial working tree was clean when the first read-only `git status --short` ran. That first launcher output was not saved to a local file; later `git-initial.json` was captured after creation of the audit directory and therefore shows audit-created files. The commit is recorded separately. The sandbox launcher failed before execution, so shell work used the approved external launcher. No security result is inferred from those tool-launch failures.

## Safe boundaries

Never run the repository's database-backed end-to-end scripts with its configured remote `.env.local`. The audit copied no environment file or research records. Every active database harness verifies loopback and the dedicated database name. Only `run.mjs metadata` intentionally reads configured remote credentials; it performs security metadata queries in an explicit read-only session/transaction. It does not query participant records. The production scripts issue only public GET/HEAD observations.

The portable runtime package was installed with:

```powershell
npm install --prefix tmp/security-runtime --no-save --ignore-scripts --package-lock=false embedded-postgres@18.6.0-beta.19
```

`local-environment.mjs` refuses to reuse an existing cluster directory. Run it only in a fresh disposable workspace/directory with the hard-coded loopback ports available. It verifies an empty database before migrations, uses Drizzle migration directly, runs the existing foundation seed, copies application source to `tmp/security-app`, and starts a loopback development server. Its temporary target file holds fresh test-only credentials and is removed during cleanup. Existing research credentials must never be substituted.

The baseline HTTP run was performed against the isolated copy **before** copying the local parser fix into it. The `original` argument labels evidence; it does not automatically restore source. Reproducing that baseline requires explicitly retrieving the baseline parser from the recorded commit into a separate disposable copy. Never overwrite existing original evidence when repeating an audit.

```powershell
node security-audit/run.mjs unit
node security-audit/run.mjs body-original
node security-audit/local-environment.mjs
# In a separate terminal after isolation/startup succeeds:
node security-audit/http-tests.mjs original
# Only after applying the reviewed parser fix to the isolated source copy:
node security-audit/run.mjs body-retest
node security-audit/http-tests.mjs retest
node security-audit/run.mjs local-unit
node security-audit/run.mjs browser
node security-audit/file-tests.mjs
node security-audit/supplemental.mjs
node security-audit/route-tests.mjs
```

`http-tests.mjs` resets only synthetic application rows after verifying the dedicated target. Do not run file/supplemental suites concurrently with a reset. Supporting unit integration tests use session-local tables in this separate cluster. Browser feedback UI suites deliberately simulate storage; real HTTP enforcement uses the database-backed harness.

`run.mjs static`, `run.mjs secrets-history`, `run.mjs standards`, and `pnpm audit --json` provide the static inputs. The initial programmatic cmd.exe advisory invocation failed due to shell syntax; `pnpm-audit-raw.json` and `pnpm-audit-exit.json` are the successful PowerShell invocation, retained separately. `triage.mjs` writes reviewer observations and advisory classifications; it is an evidence-authoring aid, not an automated proof of those judgments. `write-reports.mjs` derives the matrix and thesis table from the saved results. The human-readable findings contain the remediation rationale and limits.

## Sanitization and validity

No real participant records, credentials, cookies, tokens or password hashes are included in the evidence. Database records used for file exports are synthetic. Export binary checks supplement explicit selected-field source review; they do not constitute exhaustive semantic PDF extraction. Location-only secret candidates do not include candidate values. Known-credential history matching does not replace a generic full-history scanner.

Discarded harness attempts remain visible for reproducibility and are excluded from counts. Their assertion errors must not be reported as application findings. The supplemental source-map expectation required 404 but observed 403; the corrected HEAD check accepts denial by either status. All production requests remained low-volume and non-destructive.

Do not treat report-generation commands, scanner rules or individual HTTP requests as additional matrix tests. Exact accounting and remaining blockers are documented in the matrix. No production changes, commit, push or deployment are part of this audit.
