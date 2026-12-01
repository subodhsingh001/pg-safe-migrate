# Concurrent backfill verification

Run `npm ci` then `node scripts/verify-concurrent-backfill.cjs` from the repository root with Docker running. This opt-in test starts a fresh PostgreSQL 16 container with no network or published ports, uses only synthetic data and removes its container in finally. It does not use saved connections. Docker may need to pull the image. Do not run against a production database.

The test uses the actual CLI-generated composite-key batch SQL, verifies rollback and a deliberately held row lock, then runs two worker loops and a synchronized writer in separate sessions. It reconciles after all sessions finish and checks counts, expected values and NULL preservation. The lock test is timing-sensitive on heavily loaded hosts. The test does not establish throughput, production safety, crash recovery, or actual ORM compatibility. Timeouts are configured, not exhaustively tested. No npm or extension version change.
