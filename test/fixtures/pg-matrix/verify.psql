SELECT (current_setting('server_version_num')::integer / 10000) AS server_major
\gset
\echo PGSAFE_SERVER=:server_major

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users'
      AND column_name = 'phone' AND data_type = 'text' AND is_nullable = 'YES'
  ) THEN
    RAISE EXCEPTION 'Expected nullable users.phone text column';
  END IF;
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_index
    WHERE indrelid = 'public.users'::regclass
      AND indexrelid = 'public.idx_users_email'::regclass AND indisvalid AND indisready
  ) THEN
    RAISE EXCEPTION 'Expected valid users email index';
  END IF;
  IF (SELECT count(*) FROM public.users WHERE id = 1 AND email = 'example@example.com' AND phone IS NULL) <> 1 THEN
    RAISE EXCEPTION 'Expected original fixture row to be preserved';
  END IF;
END $$;
