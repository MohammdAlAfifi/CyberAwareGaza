# Verified local backup and restore

- Production identity: user personally compared Vercel Production DATABASE_URL
  with local `.env.local` DATABASE_URL. Project:
  `prj_A76Hivtz0VzWfGyMof11TMnJzyPr`. No credentials were printed. This is
  user-attested linkage, not independent control-plane verification.
- Location: `D:\CyberGaza_Backups\2026-11-09T20-32-48-120Z\`.
- Exported snapshot time: **2026-11-09 20:32:53.929 UTC**
  (**22:32:53.929 Asia/Hebron**).
- Source PostgreSQL: 17.6. pg_dump/pg_restore: 18.6 from the official EDB Windows
  binary distributor linked by postgresql.org. Download source, archive size and
  locally computed SHA-256 are in `backup-tools.json`; the hash is a local
  provenance record, not a claimed independently published vendor signature.
- Method: one REPEATABLE READ READ ONLY transaction exports a snapshot;
  pg_dump uses that snapshot and metadata/counts are captured in that same
  transaction. Custom compressed archive includes public/drizzle schema, data,
  constraints, indexes, grants, defaults, functions, triggers and RLS policies.
  No tables are filtered within these schemas. Lock wait is bounded to 3 seconds;
  normal submissions remain able to write during ACCESS SHARE logical export.
  There were no dump warnings. No post-backup live counts were used to judge it.

| Encrypted artifact | Bytes | SHA-256 |
|---|---:|---|
| application.pgdump.enc | 173204 | `40e1f1cded10ce741f9427a2c8f107499fcf78caf08456faeada763b7ae2d525` |
| snapshot-and-role-metadata.json.enc | 123417 | `6d31d3368382c2b7e7791c715a556b1a2e71584dbc7bf0390191fde057ef59a8` |

Encryption is AES-256-GCM with a fresh IV per artifact. Framing is 12-byte IV,
ciphertext, 16-byte authentication tag. The random 32-byte recovery key is held
in a separate restricted directory under
`C:\Users\OMEN\AppData\Local\CyberGazaRecovery\`, with the corresponding
timestamp filename ending `.key`. The key's contents are never in this report,
scripts, command arguments, Git, or evidence. Both directories have inherited
access removed and allow only OMEN and SYSTEM. Keep an authorized offline copy
of that separate recovery key; a lost key makes the encrypted archive unrecoverable.

The dump was encrypted as stdout streamed from pg_dump. No plaintext research
dump was written in the repository. For restore, ciphertext checksums and GCM
authentication were verified, and temporary plaintext was written only inside
the EFS-encrypted restricted restore directory outside Git; it was removed at
the end. A blanket EFS attribute check initially counted 1,285 unmarked native
PostgreSQL files; all are zero-byte placeholders. Every populated restore file
is EFS-encrypted, and the directory ACL remains restricted. An explicit cipher
pass also preserved all readable file hashes. The final recursive check records
zero unencrypted nonempty files/bytes in `restore-encryption.json`. All
restore clusters are stopped. They use separate loopback port 54921 and database
names `cyberaware_restore_snapshot`/`cyberaware_restore_reference`, not production
or the synthetic application-test database.

Restore verification (`restore-result.json`):

- pg_restore exits 0; all **19 public application table counts** match the
  original exported snapshot.
- **242 PostgreSQL 18 constraints**, **53 indexes**, **532 table-grant entries**,
  zero policies/functions/user triggers/public sequences match the independent
  same-archive reference restore. Original named constraints and all source
  grants/policies/functions/triggers are also compared with source metadata.
- **28 foreign-key relationships** have no orphan rows. Constraint validation is
  retained. Sequences number zero; identifiers use UUIDs and transactional
  allocation-counter rows included in the dump.
- Complete row-set/count checks match the same archive's independent restore for
  **all 20 public/drizzle tables**, including migration history. Allocation-counter
  values also match; no participant records or row values are written to reports.
- PostgreSQL 18 stores NOT NULL constraints in pg_constraint and deparses some
  casts differently from PostgreSQL 17. A second restore of the **same archive**
  supplies the same-version schema comparison; original snapshot table counts
  remain the count oracle. Cross-version textual differences were not silently
  ignored. Earlier harness/restore attempts are preserved separately.

Limits:

- Managed `auth`, `extensions`, `graphql`, `graphql_public`, `realtime`, `storage`
  and `vault` schemas are excluded. Provider setup/extensions may need separate
  recreation in another environment; this is not a full Supabase-project backup.
- **Storage binary objects are not included**, regardless of whether their
  metadata appears in a database. No Storage listing/object download was done;
  Storage use/provider inventory and recovery remain unverified. No Storage client
  call sites were found in application source.
- Accessible role definitions/attributes, role configuration, memberships and
  database-role settings were captured without passwords in encrypted metadata.
  Local roles were recreated inert (NOLOGIN, no elevated flags); managed/global
  roles and their production powers were never replayed. Role password hashes
  and provider-managed credentials are deliberately excluded.
- Provider schedules, retention, PITR, Auth recovery and disaster-recovery service
  guarantees remain unverified. This task created one independently verified
  application snapshot, not a recurring backup service.
- This backup contains only its snapshot. **Every newer submission must be kept.**
  Before any later production database transition, create and verify a fresh
  backup. Never overwrite production with this snapshot as routine rollback.
