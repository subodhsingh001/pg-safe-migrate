# PGSAFE v3.0.0 final release audit

**2026-12-01 · NO-GO for publication.** The approved feature-branch push and its two hosted verification workflows succeeded. Consumer verification and publisher approval controls still gate publication. The local audit used disposable databases and isolated npm and VS Code profiles. No publication, tag or merge has been performed.

## Scope

The review starts at `902cf1d`, before the v3 generator foundation. It covers the 18 commits through `ab42536`, the current v3 working-tree changes and the required untracked sources. The review covered the CLI plan and validation path, quoting and backfill logic, framework-specific stages, generated runtime parity, extension commands and Webviews, metadata discovery and catalog queries, profiles and export writes, test harnesses, dependencies, package manifests, public docs and release workflows. The existing unrelated local work and historical notes were preserved.

## Confirmed findings and fixes

| Finding | Resolution and evidence |
| --- | --- |
| Database safety · The public CLI tarball included development verification code whose default entry point accepted an ambient `DATABASE_URL` and created and dropped schemas. | The public tarball now excludes developer runners and fixtures. The source verification command and hosted ORM job provision their own database. The imported Prisma/Drizzle verifier receives the generated URL from the provisioning script. All four isolated modes passed with an inherited URL pointing at an invalid host. |
| Migration safety · `VALIDATE CONSTRAINT` could receive a framework-native candidate filename even though validation is described as manual. | Export now treats that phase as a separately reviewed manual SQL candidate. A regression test exercises all five formats. The installed VSIX contains the fix. |
| Packaging · Broad example globs admitted arbitrary top-level files with matching extensions. The packaged README also linked to an omitted adoption guide. | The npm manifest lists public examples explicitly, includes the adoption guide and omits developer code and fixtures. The package verification gate enforces the boundary. The final core tarball contains 71 files and the legacy tarball contains four. |
| Publication control · A matching VS Code tag could enter the publish job without an explicit publication dispatch. | Tags build and package only. The publish job requires an explicit version on a manual dispatch from `main` and still uses the `vscode-marketplace` environment. Required reviewers and other environment controls are hosted settings that need confirmation. [GitHub environment protection documentation](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) |

## Regression and database evidence

The original `npm test` rerun passed **541/541**. The rebuilt candidate passed **542/542**, with zero failures or skips. The difference is the manual constraint-validation test. The worktree logs are `.local-artifacts/independent-541.log` and `.local-artifacts/independent-final.log`.

| Test class | Actual execution |
| --- | --- |
| Live database tests counted by `npm test` | One Node test-runner entry, `scripts/test-pg-matrix.cjs`, exercised PostgreSQL 14, 15, 16, 17 and 18. For each major it ran a successful assessment and a separate failing transaction in fresh containers. It checked the actual server major, ordered DDL, preserved row, valid and ready index, and SQLSTATE 25001. All five majors passed on both runs. |
| Remaining `npm test` entries | 540 original and 541 final entries ran without live database connections. They include pure tests, real SQL parsing and local CLI/Git/filesystem processes, mocked VS Code APIs, mocked SecretStorage, injected catalog drivers and mocked Docker process results. Real local process tests are distinct from database tests. |
| Separate PostgreSQL 16 runs | The five native candidate formats, failure/recovery and TLS were run separately on real PostgreSQL. These do not inflate the `npm test` total. |

### Native candidates and recovery

The runner generated candidate SQL through the parser, planner and reviewed schema context, then wrote and consumed the actual export files. Only the fixture stages selected for review entered runner directories.

| Format | Observed result |
| --- | --- |
| Raw / psql | Applied generated expand, bounded backfill and concurrent index. Mismatch validation changed from one row to zero and stayed at zero on retry. The index was valid. |
| Prisma 7.10.1 | Applied the generated expand as `migration.sql` and checked exact migration history. A separate concurrent-index fixture succeeded. |
| Drizzle 0.45.4 | Applied the generated expand with a fixture journal and recorded one history row after retry. The transactional concurrent-index fixture returned 25001 and left no index or migration history row. |
| Flyway 13.13.0 | Applied the generated expand and generated concurrent index with explicit nontransactional configuration. Validation and repeat deployment passed, and history and index readiness were checked. |
| node-pg-migrate 9.0.0 | The original guarded CommonJS candidate refused execution with no column or history entry. The reviewed copy and a separate index using `pgm.noTransaction()` applied. Repeat migration preserved the expected history and valid index. |

The recovery run confirmed transactional expand and backfill rollback, bounded retries of 2, 1 and 0 rows with no remaining mismatch, cleanup and retry of an invalid concurrent index, and one recorded node-pg-migrate history row after a corrected retry. Two additional PostgreSQL 16 scripts passed generated expansion and NULL handling, rollback, locked-row skipping, concurrent composite-key workers, synchronized writes and final reconciliation. The tests use synthetic data and do not cover production workloads, destructive contract restoration or Flyway repair.

## Security review

- **Connections and credentials.** Real TLS checks rejected a server without TLS, an untrusted certificate and a hostname mismatch. A trusted matching certificate passed. Extension catalog discovery used a limited role and PostgreSQL reported a read-only transaction. Plaintext requires explicit loopback selection. The CLI emitted sanitized errors. SecretStorage save/load/delete and separation from profile names in global state were verified with mocks. The desktop OS keychain and persistence across restart were outside this test.
- **SQL and process execution.** The generator consumes parsed statement shapes, quotes source identifiers, limits supported types and batch sizes, and leaves contract decisions manual. Catalog discovery uses fixed queries and bound relation names. The extension invokes its bundled CLI with an argument array and no shell, and the generator process removes `NODE_OPTIONS` and `NODE_PATH`. Review SQL before submitting it to another runner.
- **Paths and symlinks.** Filesystem tests covered traversal, reserved filenames, case collisions, redirected defaults, migration-directory aliases, exclusive creation and cleanup on trust loss. Static discovery checks candidate path components for symlinks. An export destination must be controlled by the operator. The Windows ACLs of the selected parent and concurrent edits by another local process remain outside the tested isolation boundary.
- **Database isolation.** Matrix simulations use an unnetworked container without published ports or host mounts. Native runners use a fresh password and ephemeral loopback port. Flyway joins the disposable database network namespace and receives a read-only fixture mount. The simulator is intended for trusted SQL. Docker, VS Code, system TLS and the operating system are part of the trust boundary.
- **Dependencies and scans.** Core and ORM lockfile audits and both isolated npm installation audits reported zero vulnerabilities. Archive path and content scans checked for environment files, secret-key files and common provider token signatures. Signature scans and registry advisories cover known patterns and advisories at audit time.

## Install, documentation and artifact evidence

- In a core-only isolated project, both `pgsafe` and `pg-safe-migrate` reported `3.0.0`. In a separate legacy-only project, the historical shim pointed to the scoped package and reported `3.0.0`. That project's test-only npm override supplied the yet-unpublished matching core tarball. The co-install check also compared direct and delegated JSON, legacy configuration and exit codes 0, 1 and 2.
- Desktop VS Code 1.148.0 x64 installed the rebuilt VSIX into fresh user-data and extension directories and listed `sukoaa.pg-safe-migrate-vscode@0.10.0`. Its installed CLI reported `3.0.0`. The standalone build passed its driver and eight CLI checks. Interactive Webview and keychain behavior were covered through source review and mocks. VSCE emitted a nonblocking bundling advisory for the 228-file archive. [VS Code CLI documentation](https://code.visualstudio.com/docs/configure/command-line)
- Reviewed README, both changelogs, RELEASE.md, public guides, license, current standalone installation instructions and all package metadata. The CLI tarball contains four runtime dependencies and no bundled `node_modules`. The legacy tarball depends only on `pgsafe@3.0.0`. The VSIX includes the runtime dependencies it needs.
- All three original hashes matched the original manifest. Use the **audited rebuilds** in `.local-artifacts/pgsafe-audited-release/`. The three rebuilt hashes were independently recomputed and are recorded in that directory's `SHA256SUMS` and in the review ZIP.

## Source completeness and release controls

The ZIP includes required untracked source: `packages/legacy/`, `vscode-extension/migration-export.cjs`, the native/recovery/TLS runner sources and `scripts/verify-legacy-package.cjs`, plus export security tests and PostgreSQL verification fixtures. It includes AGENTS.md, PGSAFE-ROADMAP.md, DEVELOPMENT-STATUS.md, this report and the audited release checksums. Generated runtime trees, dependencies, Git metadata, old package archives, local schema drafts, test reports, exports and private files are excluded. The generated runtime can be recreated from the included `bin/`, `src/`, manifest and lockfile.

Syntax checks passed for 64 changed or untracked JavaScript sources. Before release preparation, all 40 previously tracked runtime files matched the canonical inputs after normalizing line endings. The release revision excludes those generated copies and CI rebuilds the runtime before extension regression tests.

The audit extracted the ZIP with Windows tar into a fresh directory. From that source, `npm ci`, `node vscode-extension/build-standalone.cjs`, `node vscode-extension/verify-standalone.cjs` and `npm run test:action-release` passed. The package check again found 71 files. The full `npm test` run was performed in the reviewed worktree. The real native runner checks also require `npm ci --prefix scripts/orm-runner` and Docker.

The repository has separate read-only release and ORM verification workflows, a build/package job, and a scoped Marketplace OIDC publish job. Public npm queries returned `E404` for both requested 3.0.0 versions. The public Gallery resolved the expected publisher and extension and did not list 0.10.0. These checks do not establish ownership or ability to publish.

Release preparation matched all 275 staged source paths against the audited review ZIP. Git's index excludes the generated runtime, old VSIX files, generated assessment and empty local placeholder. Their local copies and unrelated edits were preserved. The release and ORM workflows are configured to run when the reviewed feature branch is pushed. Remote preflight found the feature branch at `ab42536`, the parent of the prepared release commit.

Both public npm maintainer lookups listed `sukoaa`. The local npm identity check returned HTTP 401. Authenticated npm access, Marketplace publisher access and GitHub environment approval controls remain unverified.

## Hosted verification

The user-approved feature-branch push advanced the repository to `d2c6baa4f65607afa408ce1996bd5425bbeed3d3`. Both runs below are successful push runs with that exact `head_sha`.

| Workflow | GitHub evidence |
| --- | --- |
| Release verification | [Run 46586186724](https://github.com/subodhsingh001/pg-safe-migrate/actions/runs/46586186724) passed across Node.js 20, 22 and 24 on Ubuntu and Windows, the PostgreSQL 14–18 jobs and SARIF generation. Uploading SARIF is restricted to `main` and was skipped on this branch. |
| ORM migration verification | [Run 46586186856](https://github.com/subodhsingh001/pg-safe-migrate/actions/runs/46586186856) passed the hosted native-runner, recovery and connection checks. |

The exact commit was exported with `git archive` and rebuilt in a clean scratch directory. The resulting CLI tarball has 71 files, the scoped compatibility tarball has four, and the VSIX has 228. The package manifest and credential-signature checks passed. The npm installation verified the wrapper, executable aliases, configuration and exit codes. VS Code installed the VSIX in an isolated profile and the bundled CLI reported 3.0.0. The rebuilt artifacts, provenance and checked SHA-256 hashes are in `.local-artifacts/pgsafe-d2c6baa-release/`.

An authenticated repository administrator read the `vscode-marketplace` environment. It has a deployment branch policy allowing `main` and `vscode-v*` tags. The API lists no required reviewers. The release workflow still allows a publish job only by explicit dispatch from `main`. The independent approval gate requires an authorized reviewer configuration. The public Marketplace listing identifies `sukoaa` as publisher. Authenticated Marketplace access remains unverified. npm lists `sukoaa` for both packages, and the local npm session returned HTTP 401 on `npm whoami`.

## Disposable GitHub Action verification

The [private consumer repository](https://github.com/subodhsingh001/pgsafe-consumer-audit-f1901373) contains synthetic SQL only and pins the Action to `d2c6baa4f65607afa408ce1996bd5425bbeed3d3`. The first [safe-case run](https://github.com/subodhsingh001/pgsafe-consumer-audit-f1901373/actions/runs/46587102211) failed before running the Action. Git-over-HTTPS could not authenticate the private repository with the example bearer header. The trusted and separated examples now use an origin-scoped Basic header with the derived credential masked. The trusted base checkout remains in place and the workflow fetches PR Git objects for analysis.

| Consumer check | Observed hosted result |
| --- | --- |
| Safe SQL | The Action reported `passed` with one SQL file and emitted no PR comment. [Run 46587670694](https://github.com/subodhsingh001/pgsafe-consumer-audit-f1901373/actions/runs/46587670694) |
| Unsafe SQL | The Action reported `blocked` with one SQL file and failed its step, as asserted by the test harness. The read-only job emitted no PR comment. [Run 46587673257](https://github.com/subodhsingh001/pgsafe-consumer-audit-f1901373/actions/runs/46587673257) |
| Comment permissions | An explicit publish attempt with a read-only token failed and emitted no comment. [Run 46587675039](https://github.com/subodhsingh001/pgsafe-consumer-audit-f1901373/actions/runs/46587675039) |
| Comment creation and update | The bot created one report comment. A new commit updated the same comment ID in place and displayed the new head SHA. [Comment 7302461459](https://github.com/subodhsingh001/pgsafe-consumer-audit-f1901373/pull/4#issuecomment-7302461459) |
| Stale report | Re-running the original publish job after the PR advanced failed. The existing comment retained the newer SHA and the same ID. [Run 46587677740, attempt 2](https://github.com/subodhsingh001/pgsafe-consumer-audit-f1901373/actions/runs/46587677740/attempts/2) |
| Fork restriction | The local publisher, composite-action and handoff fork tests passed as part of 55/55 focused Action tests. A hosted fork PR still requires an authorized second GitHub namespace. |

The verified workflow-example correction is in local commit `330fa9ac0108fded04a591e6ab97225817b83b4b`. The composite Action implementation is unchanged from the SHA tested in the private consumer. I rebuilt all three artifacts from a clean archive of the corrected revision, checked package contents and credential signatures, compared the two packed examples with their Git blobs, and verified the npm commands and installed VSIX in isolated environments. The artifacts, provenance and verified SHA-256 manifest are in `.local-artifacts/pgsafe-330fa9a-release/`.

## PR workflow failure follow-up

The reported PR jobs scanned two PostgreSQL matrix fixtures as ordinary SQL. Their psql commands caused the parser error. The fixtures now use `.psql` paths and the matrix still executes their original contents. The PR safety workflow also captures the CLI result explicitly before Bash can terminate on a nonzero exit, so the enforcement step receives the actual result.

The reviewed baseline retains the previous fingerprint and adds nine confirmed findings from seven deliberately risky generator examples. Both repository PR checks apply that baseline. The enterprise gate still rejects project exclusions and evaluates new findings.

The reproduced PR workflow commands passed locally with exit 0 for the release branch, exit 1 for a new PG002 violation, and exit 2 for malformed SQL. The full suite passed 542/542, including the real PostgreSQL 14–18 matrix.

**Decision remains NO-GO.** The corrected revision needs an approved branch push and fresh hosted evidence. A live fork PR, authenticated publisher access and the Marketplace environment reviewer control remain open.

---

## Final publication record - 2026-12-01

**Status: RELEASED - post-publication verification in progress.**

This record supersedes earlier NO-GO decisions.
Historical audit evidence is retained.

### Published distributions

- pgsafe@3.0.0: published, latest verified.
- @subodh001/pg-safe-migrate@3.0.0: published, latest verified.
- VS Code extension 0.10.0: published and installed.
- GitHub release v3.0.0: published.
- GitHub Action v3: tag published.
- VS Code tag vscode-v0.10.0: published.

### Release provenance

Audited source:
ab3d4838bf884cbfd967ecf671f81a75f0eb30ba

Published commit:
c07709d6fc40f7afab99289963228dce1e482cd2

Both revisions have identical tracked content.
All three release tags resolve to the published commit.

### Verification evidence

- PR #12 merged successfully.
- 542 automated release tests passed.
- PostgreSQL 14-18 verification passed.
- Five native migration integration paths tested.
- Both public npm installations verified.
- Both installation audits reported zero vulnerabilities.
- Legacy wrapper uses pgsafe 3.0.0.
- Safe fork workflow 46601867356 passed.
- Unsafe fork workflow 46601880798 blocked the migration.
- Fork analysis used read-only permissions.
- Fork report publishing was skipped.
- Marketplace publication run 46608157253 succeeded.
- Duplicate run 46608888353 was cancelled.
- VS Code tag build 46610937031 succeeded.
- All five GitHub release assets uploaded.
- GitHub release package digests match audited artifacts.

### Publication controls

The maintainer approved a solo-maintainer release policy.
The Marketplace environment requires reviewer subodhsingh001,
permits self-review and disables administrator bypass.

Marketplace publication used OIDC Trusted Publishing.
npm packages were published directly to latest rather than
using the previously proposed candidate-tag procedure.

The hosted fork belongs to the same maintainer's organization.
Independent third-party approval has not been performed.

### Remaining verification

- Public VS Code functional smoke tests.
- Consumer tests using the published GitHub Action v3 tag.
- Registry tarball checksum comparison.
- Marketplace and local VSIX binary equivalence.

PGSAFE does not guarantee zero downtime.
Generated migrations require review and validation.

Official release:
https://github.com/subodhsingh001/pg-safe-migrate/releases/tag/v3.0.0

Historical publication commands must not be rerun for
already published versions.
