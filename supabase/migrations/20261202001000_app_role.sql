-- The FastAPI server connects with this role. It is not a public anon key and
-- its password is set outside migrations, in the hosting environment.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bym_app') THEN
    CREATE ROLE bym_app LOGIN;
  END IF;
END $$;

GRANT CONNECT ON DATABASE postgres TO bym_app;
GRANT USAGE, CREATE ON SCHEMA public TO bym_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO bym_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO bym_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO bym_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO bym_app;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = r.tablename AND policyname = 'bym_app_all'
    ) THEN
      EXECUTE format(
        'CREATE POLICY bym_app_all ON public.%I FOR ALL TO bym_app USING (true) WITH CHECK (true)',
        r.tablename
      );
    END IF;
  END LOOP;
END $$;
