-- The server stops every statement of the shop after 10 seconds (also waiting for a lock), instead of Supabase's 2 minutes.
-- A setting of the role in this database: the transaction pooler has no session of its own to keep a SET in.
-- It counts for new connections. Undo: ALTER ROLE <role> IN DATABASE <database> RESET statement_timeout.
-- Docs: https://supabase.com/docs/guides/database/postgres/timeouts , https://www.postgresql.org/docs/current/sql-alterrole.html
DO $$
BEGIN
  EXECUTE format('ALTER ROLE %I IN DATABASE %I SET statement_timeout = %L', current_user, current_database(), '10s');
END $$;
