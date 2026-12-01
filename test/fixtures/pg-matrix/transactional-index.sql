\set VERBOSITY verbose
BEGIN;
CREATE INDEX CONCURRENTLY invalid_tx_idx ON public.users(email);
COMMIT;
