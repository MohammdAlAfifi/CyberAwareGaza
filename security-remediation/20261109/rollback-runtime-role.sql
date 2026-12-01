-- REVIEW ONLY. Drain/switch application connections before removing runtime access.
-- No tables or rows are dropped, restored, reseeded or rewritten.
BEGIN;
SET LOCAL lock_timeout = '2s';
ALTER ROLE cag_runtime NOLOGIN;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname,tablename,policyname FROM pg_policies
    WHERE schemaname='public' AND roles::text[] = ARRAY['cag_runtime']::text[] AND policyname IN
      ('cag_runtime_select','cag_runtime_insert','cag_runtime_update','cag_runtime_delete') LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I',r.policyname,r.schemaname,r.tablename);
  END LOOP;
END $$;
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM cag_runtime;
REVOKE USAGE ON SCHEMA public FROM cag_runtime;
DO $$ BEGIN EXECUTE format('REVOKE CONNECT ON DATABASE %I FROM cag_runtime',current_database()); END $$;
-- Leave the disabled, non-owning role for auditability. No DROP OWNED/CASCADE.
COMMIT;
