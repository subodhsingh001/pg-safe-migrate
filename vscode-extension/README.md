# PG Safe Migrate — VS Code Extension

Standalone PostgreSQL migration linting for `.sql` files, powered by the bundled PG Safe Migrate CLI.

## Features

* Automatically lint SQL files when opened or saved (enabled by default).
* Show PostgreSQL migration findings in VS Code's Problems panel, including rule IDs such as PG011.
* Use the editor's lightbulb / Quick Fix menu to view guidance; SQL is not automatically rewritten.
* Manually run **PG Safe Migrate: Lint Current SQL File** from the Command Palette.

## Requirements

* VS Code 1.85 or newer.
* Node.js 18 or newer available on PATH, or set `pgSafeMigrate.nodePath` to its executable.
* No separate CLI installation or CLI source checkout is required for the packaged standalone extension.

## Settings

* `pgSafeMigrate.autoLint` (default `true`): lint on open and save.
* `pgSafeMigrate.debounceMs` (default `350`): debounce in milliseconds.
* `pgSafeMigrate.nodePath` (default `node`): Node.js executable.

### v0.7.0 safeguards

- `pgSafeMigrate.timeoutMs`: 30000 ms (1000–120000).
- `pgSafeMigrate.maxConcurrentLints`: 1 (1–4 per extension host).
- `pgSafeMigrate.maxFileSizeMB`: 2 MiB (1–16); not a memory cap.
- CLI output limits: 16 MiB stdout and 1 MiB stderr.
- Restricted workspaces are unsupported; executable selection is machine-scoped.
- Check Output → PG Safe Migrate when diagnostics are missing. A skipped or failed lint is not a safe result.

## Build and verify from source

From the repository's `vscode-extension` directory:

```sh
npm run build:standalone
npm run verify:standalone
npm run package:standalone
```

`build:standalone` copies the sibling CLI project into `runtime/` and installs its production dependencies. The packaging command rebuilds and verifies the runtime before packaging with VSCE 4.1.1. The resulting VSIX bundles the CLI and parser WASM, so it can lint SQL files in unrelated workspaces.

## Install locally

In VS Code, open **Extensions → ... → Install from VSIX** and select the generated `pg-safe-migrate-vscode-0.7.0.vsix`.

Open any `.sql` file, enter `DROP TABLE users;`, save it, and check **Problems** for PG011. Check the lightbulb guidance as well.

## Before Marketplace publication

Verify the publisher `sukoaa` is owned by your Marketplace account; inspect VSIX contents, install in a fresh VS Code profile, and confirm the extension README and license are accurate. Marketplace publication requires separate authentication.

## Example: migration diagnostics

```sql
TRUNCATE TABLE customers;                 -- PG023: destructive TRUNCATE
ALTER TABLE users ALTER COLUMN email SET NOT NULL; -- PG025: validate/backfill first
ALTER TABLE orders DROP CONSTRAINT orders_customer_id_fkey; -- PG024: integrity risk
```

PG025 supersedes the older PG013 warning for the same `SET NOT NULL` statement. Diagnostics point to the beginning of the relevant SQL statement. The tool does **not** execute migrations or apply fixes automatically.

## Release workflow

The release workflow builds and verifies a VSIX. A `vscode-v*` tag or manual dispatch from main with a nonempty `publish_version` can trigger Marketplace OIDC publication, subject to environment protections and authentication. Leave the input empty for build-only manual dispatch. Do not push release tags until approved.

## Safety limitations

Large SQL inputs can consume substantial memory even below the file size limit. Concurrency and timeout settings are not hard process memory limits.

Linting and disposable-database simulations cannot guarantee production safety, zero downtime, or automatic rollback. Review migration plans and backups before deploying changes.

### Migration plan preview (development)
Rebuild the standalone runtime before testing. Open a saved SQL file in a trusted workspace and select **PGSAFE: Generate Migration Plan** from the command palette or editor context menu. Select framework, optional reviewed JSON context, and Markdown or JSON. The report opens as an untitled text document; use normal VS Code Copy and Save As to export it. No SQL is executed and no migration is edited. The preview is editable text, not an approved migration. Only one generator request runs at a time, with a 30-second timeout and 4 MiB output limit.

### Generate from Quick Fix
On a saved SQL file in a trusted workspace, press Ctrl+. on a PGSAFE diagnostic and select **PGSAFE: Generate Migration Plan**. Existing advisory guidance remains available. The command checks the selected document and version, then opens a separate review-only report. No automatic edits or SQL execution.

### Streamlined migration Quick Fix

Generate Migration Plan defaults to automatic path-based framework selection and Markdown. Choose no context, enter a reviewed existing column's schema/table/name/type, or select an existing context JSON. Interactive context is temporary and does not infer primary keys, writer readiness, or live schema. JSON output remains available through the CLI. For a single simple schema-qualified nonunique CREATE INDEX in a raw-looking SQL path, PG001 also offers a reviewed concurrent index editor edit. Confirm the table is ordinary and nonpartitioned, the index name is unused, and the actual runner does not wrap the statement in a transaction. Path detection is not proof of runner behavior. No database connection or SQL execution occurs. Complex changes remain guidance only.

### Migration Assistant form
Choose Enter reviewed column details to open a dedicated editor panel. Simple schema-qualified renames prefill identifiers. Select the existing type and review the details. Optionally provide a single-column primary key, its type, batch size and explicit stable-key and synchronized-writer confirmations. The generator still produces review-only SQL; no database is connected. Composite keys and other advanced context remain available via reviewed JSON. Closing the panel cancels generation.

The Migration Assistant attempts conservative static discovery for simple schema-qualified column renames in the containing workspace. It reads conventional Prisma schema files, simple SQL schema files, or a single Drizzle PostgreSQL snapshot, without executing project code. Ambiguous or unsupported candidates fall back to manual entry. Discovered values are suggestions, not live schema evidence; readiness confirmations remain unchecked. Multiple Drizzle snapshots, custom paths, complex SQL and Prisma native types require manual review.

### Live PostgreSQL metadata (experimental)
Choose **Inspect live PostgreSQL metadata** in the generator. Enter connection settings in the Connection Manager and use a dedicated least-privilege role. Verified TLS is required except for explicit local loopback connections. Fixed catalog queries run in a read-only transaction. Simple schema-qualified renames of ordinary non-RLS tables are supported. Unsupported types, existing destinations and unsupported table kinds fail closed. Composite keys are detected and remain available for review. Confirm writer readiness independently.

### Live connection manager
Live inspection opens a side-by-side form with host, port, database, role, password and TLS settings. Test Connection checks connectivity. Connect & Discover inspects supported metadata. Errors remain in the form for retry. Credentials persist only when you explicitly save a profile. Verified TLS is the default, and unencrypted connections are restricted to loopback addresses.

### Connection diagnostics and metadata review
The connection panel reports the current stage and a sanitized error code in the PGSAFE Connection output channel while the panel remains open. Raw driver errors and credentials are not logged. Successful discovery shows metadata before the user explicitly continues. Failed attempts retain form values for manual retry. Packaging verification checks that the isolated PostgreSQL driver loads. The connection is still read-only; metadata is a snapshot, not migration approval.

### Saved connections
Explicitly save or update a named connection in the Connection Manager. Connection details and password are stored together in VS Code SecretStorage; only profile names are in global state. Loading does not connect. Delete removes the saved secret. Static comparison covers only discovered type and single-key fields, not full schema drift. Live provenance is session-specific and does not establish migration readiness.

### Advanced database intelligence (preview)
Connect & Discover additionally reads server version, approximate row count, relation and index sizes, columns/defaults, incoming and outgoing constraints, indexes, user triggers and direct catalog dependencies. These are bounded catalog results, not a full dependency graph; row estimates may be stale or unknown. Definitions can be truncated. Metadata stays in the inspection preview and does not automatically authorize or modify generated SQL. Existing ordinary-table and supported rename restrictions remain. Composite keys are displayed but are not automatically used for backfill. Catalog queries run in the existing read-only transaction with per-query timeouts; permissions or query failures abort inspection. Review metadata before sharing it.

### Export Center
Choose a framework, review bundle or native migration candidates, and a destination. The default is `pgsafe-exports` in the first local workspace folder. Use a writable folder you control, outside all migration runner locations. PGSAFE rejects existing bundles, common migration directories and redirects from the default folder. A native candidate can execute if submitted to a runner. Node-pg-migrate candidates deliberately throw until reviewed. Backfill, validation and concurrent indexes remain separate manual SQL candidates. PGSAFE leaves migration journals untouched. Success notifications offer folder, manifest and copy-path actions.
