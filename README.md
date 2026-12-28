# PG Safe Migrate

**Catch risky PostgreSQL migrations before they reach production.**

Open-source, AST-based migration linting for Prisma, Drizzle, Flyway and raw SQL. Detect destructive changes, locking risks and transaction hazards before deployment.

[![npm version](https://img.shields.io/npm/v/pgsafe)](https://www.npmjs.com/package/pgsafe) [![VS Code](https://img.shields.io/visual-studio-marketplace/v/sukoaa.pg-safe-migrate-vscode)](https://marketplace.visualstudio.com/items?itemName=sukoaa.pg-safe-migrate-vscode) [![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Product website](https://pgsafe.sukoaa.com) · [SQL playground](https://pgsafe.sukoaa.com/playground) | [Integration guides](https://pgsafe.sukoaa.com/guides) | [Rule reference](docs/RULES.md) · [VS Code](https://marketplace.visualstudio.com/items?itemName=sukoaa.pg-safe-migrate-vscode) · [Report an issue](https://github.com/subodhsingh001/pg-safe-migrate/issues)

[Watch the 60-second stable demo](assets/pgsafe-stable-60-second-demo.gif)

![CLI demonstration](https://raw.githubusercontent.com/subodhsingh001/pg-safe-migrate/main/assets/pg-safe-migrate-demo.gif)

## Quick start

Requires Node.js 18 or later; use a maintained Node.js release for new installations.

```sh
npx pgsafe@3.0.0
```

Or install in your project:

```sh
npm install --save-dev --save-exact pgsafe@3.0.0
npx --no-install pgsafe prisma/migrations --advisor
```

Use `drizzle`, `db/migrations` or a specific SQL file instead of `prisma/migrations`. With no path, the CLI detects common migration directories.

### VS Code and generated migrations

Install [PGSAFE 0.10.0 from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=sukoaa.pg-safe-migrate-vscode) or run `code --install-extension sukoaa.pg-safe-migrate-vscode`. Open a migration SQL file to see diagnostics. The [Prisma and Drizzle guides](https://pgsafe.sukoaa.com/guides) show how to review generated SQL before it reaches deployment.

### Optional local rehearsal RC

The stable CLI is `3.0.0`. The opt-in `3.1.0-rc.1` adds local rehearsal in disposable Docker PostgreSQL. Install the exact RC in a separate practice project and run `npm exec -- pgsafe simulate --help`. See the [installation guide](https://pgsafe.sukoaa.com/guides).

### Optional Visual Dependency Explorer RC

The published CLI RC `3.2.0-rc.1` is available on `next-v32`. Stable stays at `3.0.0` on `latest`. The first rehearsal RC remains on `next`.

```sh
npm install --save-dev pgsafe@next-v32
npm exec -- pgsafe dependencies reviewed-baseline.sql --format svg --output dependencies.svg
npm exec -- pgsafe impact migration.sql --schema reviewed-baseline.sql --format html --output impact.html
```

Inspect direct and transitive dependencies, compare CASCADE and RESTRICT behavior, and verify rollback in disposable PostgreSQL. CI users can pin the exact `pgsafe@3.2.0-rc.1` version. Existing wrapper users can opt in through `@subodh001/pg-safe-migrate@next-v32`.

[60-second RC demo](assets/pgsafe-v32-60-second-demo.gif) | [Core package](https://www.npmjs.com/package/pgsafe/v/3.2.0-rc.1) | [Compatibility wrapper](https://www.npmjs.com/package/@subodh001/pg-safe-migrate/v/3.2.0-rc.1)

### Example

```sql
ALTER TABLE users DROP COLUMN email;
```

```text
unsafe.sql:1:1 [PG002] error: Dropping column "users.email" can break older application instances.
```

Remove application references before dropping the column in a later deployment. A passing lint check is not a guarantee of zero downtime.

### Existing installations

The standalone package name is `pgsafe`. The historical `@subodh001/pg-safe-migrate` package has a v3 compatibility build that delegates to the same CLI. Choose one as a direct dependency. The `pg-safe-migrate` executable, `pg-safe-migrate.config.json` filename and existing CLI options remain supported.

## GitHub Actions

Save as `.github/workflows/migration-lint.yml`:

```yaml
name: PostgreSQL migration safety
on:
  pull_request:
    paths:
      - '**/*.sql'
permissions:
  contents: read
jobs:
  migrations:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - name: Check changed SQL
        env:
          BASE_REF: ${{ github.base_ref }}
        run: npx --yes pgsafe@3.0.0 --changed "origin/$BASE_REF" --fail-on error
```

Start with reporting-only mode (`--fail-on none`) if introducing linting into an existing project. Review findings before enforcing a gate. See the [adoption guide](docs/ADOPTION-GUIDE.md).

## What it detects

| ID | Diagnostic | Default | Guidance |
|---|---|---|---|
| PG001 | Non-concurrent index creation | error | Use CREATE INDEX CONCURRENTLY outside a transaction. |
| PG002 | Dropping a column | error | Deprecate consumers before removing the column. |
| PG003 | Changing a column type | error | Check binary compatibility; consider expand/backfill/contract. |
| PG004 | Adding NOT NULL column without default | error | Add nullable, backfill, then enforce NOT NULL. |
| PG005 | Adding validated foreign key | error | Add NOT VALID then VALIDATE CONSTRAINT separately. |
| PG006 | Renaming an object | error | Use an expand/contract deployment. |
| PG007 | Dropping index without CONCURRENTLY | error | Use DROP INDEX CONCURRENTLY where supported. |
| PG008 | Concurrent index operation inside transaction | error | Run outside BEGIN/COMMIT. |
| PG010 | Adding UNIQUE constraint | error | Consider a concurrent unique index and attach it where applicable. |
| PG011 | Dropping a table | error | Verify retention and application dependencies. |
| PG012 | Adding validated CHECK constraint | error | Add NOT VALID and validate separately. |
| PG013 | Legacy SET NOT NULL diagnostic (superseded by PG025) | error | Validate an equivalent CHECK constraint first. |
| PG014 | Adding column with default on PostgreSQL 10 | error | Use controlled backfill or evaluate upgrading PostgreSQL. |
| PG015 | Prisma concurrent index migration | warning | Use a separately managed nontransactional migration. |
| PG016 | Drizzle concurrent index migration | warning | Use a separately managed nontransactional migration. |
| PG017 | Potential cross-file dependency or Flyway transaction advisory | warning | Review migration order; this is a heuristic. |
| PG019 | MERGE requires PostgreSQL 15+ | error | Use a compatible INSERT ... ON CONFLICT pattern where applicable. |
| PG020 | UNIQUE NULLS NOT DISTINCT requires PostgreSQL 15+ | error | Use a version-compatible uniqueness strategy. |
| PG021 | Volatile default may rewrite table | error | Add column, backfill in batches, then set default. |
| PG022 | SET LOGGED rewrites table | error | Schedule controlled maintenance and evaluate alternatives. |
| PG023 | TRUNCATE removes table rows | error | Confirm retention, backups and downstream dependencies. |
| PG024 | Dropping a constraint | error | Review dependent queries and data-integrity requirements. |
| PG025 | SET NOT NULL may scan table | error | Backfill and validate a CHECK constraint first where appropriate. |

See the [full rule reference](docs/RULES.md) for defaults, version constraints and legacy identifiers. PG013 is superseded by PG025; PG009 and PG018 are unused.

## Reporting and configuration

Example configuration (`pg-safe-migrate.config.json`):

```json
{
  "severity": "error",
  "postgresVersion": 16,
  "rules": { "PG015": "warning", "PG016": "warning" },
  "exclude": ["archive"]
}
```

Report options: `--format text|json|sarif|markdown`, `--output <file>`, `--advisor`, `--postgres-version <major>`, and `--fail-on warning|error|none`.

Each finding includes a description of the risk and a suggested safer migration approach.

A passing result means no configured patterns were detected, not that a migration is guaranteed to be safe.


## Inline Rule Suppression

Introduced in v2.7.0, inline suppression allows teams to acknowledge reviewed migration risks without disabling an entire safety rule.

Suppression is disabled by default.

### Enable suppression

Create or update `pg-safe-migrate.config.json`:

```json
{
  "suppression": {
    "enabled": true,
    "requireReason": true,
    "reportSuppressed": true,
    "protectedRules": ["PG011", "PG023"]
  }
}
```

### Suppress a reviewed finding

```sql
-- pg-safe-migrate-disable-next-line PG002 -- reason: DBA approved after application compatibility review
ALTER TABLE users DROP COLUMN legacy_email;
```

The directive applies only to the immediately following SQL statement.

Multiple rule IDs can be specified using commas.

### Built-in safeguards

- Mandatory suppression reasons.
- PostgreSQL AST-based statement targeting.
- SQL-aware comment scanning.
- Protected rule enforcement.
- Unknown rule detection.
- Rejected and unused directive reporting.
- Fail-closed handling of ambiguous SQL scanning.
- Audit reporting in terminal, JSON, SARIF and Markdown.
- Suppression-aware VS Code diagnostics.

### Generate an audit report

```sh
npx --no-install pgsafe migrations \
  --config pg-safe-migrate.config.json \
  --format json \
  --output migration-report.json
```

Suppressed findings remain available in the audit report.

### Enterprise Migration Governance

Teams can enforce additional suppression restrictions using a trusted gate policy.

Example `enterprise-policy.json`:

```json
{
  "name": "Production Migration Safety",
  "maxRiskScore": 60,
  "maxWarnings": 5,
  "blockedRules": ["PG002", "PG011", "PG023"],
  "suppression": {
    "protectedRules": ["PG008", "PG011", "PG023"],
    "maxSuppressedFindings": 2,
    "failOnRejected": true,
    "failOnUnused": true
  }
}
```

Run the enterprise gate:

```sh
npx --no-install pgsafe migrations \
  --config pg-safe-migrate.config.json \
  --gate-policy enterprise-policy.json \
  --format json \
  --output migration-report.json
```

Enterprise enforcement:

- Prevents suppression of blocked and protected rules.
- Includes suppressed findings in risk calculations.
- Enforces suppression limits.
- Rejects project exclusions and severity-weakening overrides.
- Can block a migration even when `--fail-on none` is supplied.

Use a separate trusted configuration for enterprise gates. Do not reuse ordinary lint configurations containing exclusions or warning/off rule overrides.

The CLI, policy, configuration and CI workflow must come from trusted sources.

### VS Code Integration

The PG Safe Migrate extension supports inline suppression through workspace configuration.

- Suppressed findings are removed from active diagnostics.
- Protected findings remain visible.
- Suppression audit counts appear in the PG Safe Migrate Output channel.
- Disabling suppression restores the original findings.

### Limitations

- Suppression is not evidence of migration safety.
- Some combinations of suppression, risk baselines and combined simulation are not supported.
- Static analysis cannot guarantee zero downtime.

## Advanced capabilities

- [Advanced usage, simulation, database inspection and limitations](docs/advanced.md)
- [Adoption and CI troubleshooting](docs/ADOPTION-GUIDE.md)
- [Release history](CHANGELOG.md)
- [Source checkout verification commands](https://github.com/subodhsingh001/pg-safe-migrate/blob/main/ALL-MILESTONES-TESTING.md)

## Development

```sh
npm ci
npm run test:release
npm pack --dry-run
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). MIT licensed.

### Advanced rules (opt-in)

Enable individually in `pg-safe-migrate.config.json` under `rules` using `warning` or `error`. Existing presets do not enable these rules.

| Rule | Scope |
|---|---|
| PG026 | Visible positive lock_timeout before selected DDL; session and explicit transaction tracking is conservative. External settings, implicit runner transactions and dynamic SQL are not proven. |
| PG027 | Integer primary keys declared in CREATE TABLE; no existing schema or sequence inspection. |
| PG028 | Concurrent index operations in multi-statement Prisma migrations; advisory, not proof of transaction wrapping. |
| PG029 | Bounded varchar and timestamp without time zone in CREATE TABLE or ALTER column definitions; legitimate uses exist. |

Example: `{"rules":{"PG026":"warning","PG027":"warning","PG028":"warning","PG029":"warning"}}`.

### Migration generator (development preview)

`node bin/cli.js generate examples/generator.sql --format markdown`

Use schema-qualified table names. Supports column rename, SET NOT NULL and column type change as review-only staged plans. Other statements are explicitly marked unsupported. JSON and Markdown output are available; `--output plan.md` creates a new file and refuses overwrite. The generator does not execute SQL, infer schema types, or generate destructive SQL. Exit 0 means report creation, not migration approval. Existing lint commands are unchanged except the reserved first argument `generate` (use `./generate` for a path of that name).

The primary npm package is `pgsafe`. The historical scoped package `@subodh001/pg-safe-migrate` is separately published; migrate explicitly with `npm install -D pgsafe`.

### Reviewed schema context (generator preview)

`node bin/cli.js generate examples/generator.sql --schema-context examples/generator-context.json --format markdown`

Context schema version 1 lists schema/table names, existing columns and reviewed built-in types. An optional `notNullCheckName` supplies a proposed constraint name; verify it is unused. Rename templates require a known source type and absent destination in the supplied context. NOT NULL templates separate CHECK NOT VALID and VALIDATE CONSTRAINT. No live schema inspection, destructive SQL, automatic execution, type conversion SQL or index templates are provided by this preview. Verify context against the database before use.

### Generator: additional review templates (development)

Schema context accepts bounded `varchar(n)` and `numeric(p,s)` with nonnegative scale no greater than precision. For integer widening (smallint to integer/bigint, integer to bigint), provide a reviewed unused `shadowColumn` in the table context. Only the nullable shadow column is generated; no conversion or backfill SQL is emitted. Other conversions require manual review. Simple named nonunique B-tree indexes on schema-qualified tables receive a concurrent creation template; complex indexes require manual review. Verify partitioning, dependencies, index names, live schema and transaction boundaries before use. Templates are independent review suggestions, not an ordered executable bundle.

### Review-only batched backfill (v3 development)

`node bin/cli.js generate examples/generator-backfill.sql --schema-context examples/generator-backfill-context.json`

Optional per-table `backfill` metadata declares `primaryKey` (one to eight existing columns), `batchSize` (1–10000, default 1000), `stableKey` and `dualWritesReady` (explicit booleans). These are operator assertions, not catalog verification. Supported rename types and integer widening can produce one bounded, null-aware batch and a mismatch count. Execute only after review, expansion and synchronized writers, one short transaction at a time. Retry transient failures with bounded backoff; throttle according to measured workload. A zero-row batch can mean rows were locked. No automatic execution, checkpoint storage, monitoring, NOT NULL replacement values or production safety guarantee is provided. Review triggers, partitioning, inheritance, collations, RLS, constraints and actual primary key metadata first. Do not use after source authority changes.

### Generator validation and recovery preview

`pgsafe generate examples/generator-backfill.sql --schema-context examples/generator-backfill-context.json --format json` includes per-operation `validation` and `recovery` fields. Validation status is always `not-executed`. Catalog checks inspect table shape, direct dependencies, supported index state and reviewed CHECK constraints. Review results with an appropriately privileged role; RLS and concurrent writes can invalidate conclusions. Recovery guidance is stage-specific and never executes or emits destructive rollback commands. Unsupported operations require manual review. No automatic readiness approval is provided.

### Generator framework guidance (v3 development)

`node bin/cli.js generate examples/generator-completion.sql --schema-context examples/generator-completion-context.json --framework prisma`

Choose `auto` (default), `prisma`, `drizzle`, `flyway` or `raw`. Auto uses conventional path segments only; custom layouts require an explicit selection. Reports include suggested migration layout, transaction guidance and recovery notes. Concurrent index templates require a nontransactional runner. Review installed framework versions and settings; no migration history, schema files or database state is modified. Reports are not executable migration bundles.

### Generator database verification (development)
From a source checkout, run `node scripts/verify-generator-db.cjs` with Docker available. The script starts a fresh network-disabled PostgreSQL 16 container, executes selected generated templates against synthetic data, checks batch bounds, NULL handling and repeatability, and removes the container. Concurrent worker and ORM runner verification remain separate checks.
