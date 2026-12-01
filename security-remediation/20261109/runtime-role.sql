-- REVIEW ARTIFACT ONLY. Tested only against the isolated synthetic database.
-- Run as the existing application object owner/migration administrator.
-- Does not change any table owner, row, score, enum, managed schema or API role.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '15s';
CREATE ROLE cag_runtime NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO cag_runtime;
DO $$ BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO cag_runtime', current_database());
END $$;

-- Only commands used by the current server are allowed. No schema CREATE,
-- TRUNCATE, REFERENCES, TRIGGER, role membership or grant options.
-- Immutable content/scoring definitions are maintenance-owned and read-only.
DO $$
DECLARE t text; commands text[]; cmd text;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounts','participants','sessions','assessment_attempts',
    'assessment_draft_answers','consents','responses','assessment_feedback',
    'counters','rate_limits','admin_audit','import_batches','import_rows',
    'content_versions','rubric_versions','rubric_entries','scenarios','options'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity AND NOT c.relforcerowsecurity
        AND pg_get_userbyid(c.relowner)=current_user) THEN
      RAISE EXCEPTION 'Unexpected ownership/RLS state on %; review schema drift', t;
    END IF;
    commands := CASE
      WHEN t IN ('content_versions','rubric_versions','rubric_entries','scenarios','options') THEN ARRAY['SELECT']
      WHEN t = 'admin_audit' THEN ARRAY['INSERT']
      WHEN t = 'assessment_feedback' THEN ARRAY['SELECT','INSERT']
      WHEN t = 'counters' THEN ARRAY['SELECT','INSERT','UPDATE']
      WHEN t IN ('import_batches','import_rows') THEN ARRAY['SELECT','INSERT','UPDATE']
      WHEN t IN ('consents','responses') THEN ARRAY['SELECT','INSERT','DELETE']
      ELSE ARRAY['SELECT','INSERT','UPDATE','DELETE'] END;
    FOREACH cmd IN ARRAY commands LOOP
      EXECUTE format('GRANT %s ON TABLE public.%I TO cag_runtime',cmd,t);
      -- This is a private trusted-backend policy, never TO PUBLIC/anon/authenticated.
      -- End-user ownership and administrator authorization stay in the server DAL.
      -- It is intentionally NOT claimed as per-participant database isolation.
      EXECUTE format('CREATE POLICY %I ON public.%I FOR %s TO cag_runtime %s',
        'cag_runtime_'||lower(cmd),t,cmd,
        CASE WHEN cmd='INSERT' THEN 'WITH CHECK (true)'
             WHEN cmd='UPDATE' THEN 'USING (true) WITH CHECK (true)'
             ELSE 'USING (true)' END);
    END LOOP;
  END LOOP;
  -- Current schema uses UUIDs and allocation counters, not SQL sequences.
  -- Fail closed on additions; review USAGE on each actually required sequence.
  IF EXISTS (SELECT 1 FROM pg_sequences WHERE schemaname='public') THEN
    RAISE EXCEPTION 'Sequence inventory changed; review explicit runtime grants';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public') THEN
    RAISE EXCEPTION 'Public function inventory changed; review EXECUTE privileges';
  END IF;
END $$;
-- No permission on scoring_revision_audit: score recalculation is maintenance-only.
COMMIT;
