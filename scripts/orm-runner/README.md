# Optional real ORM migration verification

These integration tests run the actual Prisma, Drizzle, Flyway and node-pg-migrate runners. The ORM migration verification workflow runs the runner checks separately from `npm test`.

## Isolated verification

From a source checkout, install both locked dependency trees with `npm ci` and `npm ci --prefix scripts/orm-runner`. Use Node.js 22.12 or newer.

```sh
node scripts/orm-runner/verify-isolated.cjs
node scripts/orm-runner/verify-isolated.cjs --native-runners
node scripts/orm-runner/verify-isolated.cjs --recovery
node scripts/orm-runner/verify-isolated.cjs --connection-security
```

Each command starts its own PostgreSQL 16 container with a random loopback port and ignores any inherited database URL. The default command covers raw, Prisma and Drizzle. The native runner command uses Flyway 13.13.0 and node-pg-migrate 9.0.0 and checks repeat deployment and catalog history. Flyway uses a separate migration with `executeInTransaction=false` and advisory locking outside a transaction. node-pg-migrate uses `pgm.noTransaction()` for its separate index migration. The test deliberately stages only reviewed fixture files in runner directories.

The recovery command injects failures into expand, backfill and concurrent index stages. Check the schema and runner history after any interrupted migration. A failed transactional expand or batch can be retried once rollback is confirmed. Resume committed backfill work through the mismatch predicate and validate independently. A failed concurrent index can leave an invalid index, which requires a reviewed cleanup and correction of the underlying data or lock issue before retry. Keep source data and compatible writers until contract approval. Recovery after a destructive contract needs a separately tested restoration plan.

The connection security command generates a temporary certificate inside the disposable database container using its OpenSSL binary. It checks loopback opt-in, certificate trust, hostname matching, credential-safe errors, and read-only metadata access with a dedicated database role.

On Windows, use `npm.cmd ci` if PowerShell blocks the npm script shim. The same Node commands work from PowerShell.

## Expected checks

1. Prisma applies a baseline table migration.
2. Prisma applies a **separate** concurrent-index migration and the index exists.
3. The tested Drizzle node-postgres migrator rejects `CREATE INDEX CONCURRENTLY` inside its transaction with PostgreSQL `25001`.
4. The rejected Drizzle index is absent.
5. Temporary database schemas and local temporary files are cleaned up.

The verification entry point creates and drops schemas only in the database it provisions. Results depend on the exact Prisma, Drizzle, PostgreSQL and runner versions installed.
