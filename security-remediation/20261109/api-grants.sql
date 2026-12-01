-- SEPARATE REVIEWED TRANSITION. Never execute blindly in a shared project.
-- Preconditions: control-plane Data API consumers reviewed; owner/global and
-- schema-scoped default ACLs inventoried; saved original ACLs for rollback.
-- Only these application tables are touched. Managed schemas/roles unchanged.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounts','admin_audit','assessment_attempts',
    'assessment_draft_answers','assessment_feedback','consents','content_versions',
    'counters','import_batches','import_rows','options','participants','rate_limits',
    'responses','rubric_entries','rubric_versions','scenarios','scoring_revision_audit','sessions'] LOOP
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM anon, authenticated',t);
  END LOOP;
END $$;
-- Global owner defaults in Supabase may cover managed schemas. Do not change
-- those blindly. Future public tables require explicit ACL review at migration.
-- Schema-scoped defaults for the executing migration owner can safely be reduced:
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
COMMIT;
