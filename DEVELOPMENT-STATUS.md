# PGSAFE v3.0.0 development status

## Baseline

- Working branch `feature/safe-migration-generator-v3` at `ab42536` with existing tracked and untracked work. No reset or checkout was used.
- Confirmed CLI 2.9.0, extension 0.9.7, Prisma 7.10.1, Drizzle ORM 0.45.4 and Effect 3.22.5.
- npm audit reported zero vulnerabilities in both the core and ORM trees.
- Day 6A.1 handoff preserved. Reproduced 533/533 with `npm run test:unit` and 534/534 with Docker-enabled `npm test`, including the PostgreSQL 14–18 assessment matrix.

## Modules

- Day 4B passed. Generated and wrote candidates for all five formats. PostgreSQL 16 applied raw expand, backfill and a valid concurrent index, and verified mismatches before and after a backfill retry. Prisma and Drizzle applied staged native expand files and recorded history. Prisma's standalone concurrent index succeeded. Drizzle returned SQLSTATE 25001 for a concurrent index in its transaction and left no index or history entry. ORM execution covered the pinned runners and fixture on PostgreSQL 16. Flyway and node-pg-migrate execution belongs to Day 6B.
- Day 4B regression passed 534/534. Core and ORM audits each reported zero vulnerabilities.
- Day 6B passed on PostgreSQL 16 with Flyway 13.13.0 and node-pg-migrate 9.0.0. Reviewed expand migrations and separately configured concurrent indexes applied successfully. Repeat deploy preserved exact migration history. The guarded node candidate was rejected and left no schema or history changes. Only these runner versions and the pinned fixture were exercised.
- Day 6B regression passed 533/533. The initial ORM audit reported two moderate advisories through glob and minimatch. The scoped glob override resolved both. Native runner checks passed again with the new lockfile and both audits reported zero vulnerabilities.
- Day 6C passed four recovery scenarios on PostgreSQL 16. Failed expand and backfill transactions rolled back. Retried batches updated 2, 1 and 0 rows, with zero mismatches. A failed unique concurrent index left an invalid entry, and reviewed cleanup and retry produced a valid index. A failed node-pg-migrate migration left neither the new column nor a history row. A reviewed retry recorded once. Destructive contract restoration and Flyway repair were outside this test.
- Day 6C regression passed 533/533. Both audits reported zero vulnerabilities.
- Day 6D passed 15/15 export and studio integration checks and 537/537 regression checks. Both audits reported zero vulnerabilities. The exporter validates names and destinations before creating a bundle, rejects redirects at the default path, uses exclusive file creation, and removes an incomplete bundle if workspace trust is revoked. Custom runner locations remain the operator's responsibility. Windows permissions inherit ACLs from the selected destination.
- Day 6E passed on disposable PostgreSQL 16. Verified explicit plaintext loopback opt-in, rejection of absent TLS, untrusted CA and hostname mismatch, accepted TLS with a trusted matching certificate, and extension discovery in a read-only transaction with a limited role. CLI errors excluded the generated credential. Regression passed 539/539. Both audits reported zero vulnerabilities. The verified test used one local certificate chain; externally managed auth and certificates were outside scope.
- Day 6F passed on PostgreSQL 14, 15, 16, 17 and 18 in disposable containers. Each major reported its actual server version and verified ordered DDL, the retained baseline row, a valid concurrent index and SQLSTATE 25001 when a concurrent index was run inside a transaction. A Docker readiness timeout now retries within a bounded startup budget. The extension queue test preserves its 1-second stalled-child timeout and checks the healthy queued child with the normal lint budget.
- Day 6F regression passed 540/540 and both audits reported zero vulnerabilities. The PostgreSQL matrix runs the fixture on each major. The native runner and TLS checks are pinned to PostgreSQL 16.
- Day 7 passed clean installation of the local core and scoped compatibility tarballs. Verified both executable names, the direct wrapper, legacy config, JSON diagnostic parity and exit codes 0, 1 and 2. The public unscoped registry name belongs to a different repository. The compatibility build targets PGSAFE's historical scoped name. The package manifest passed with 88 files after excluding nested local export bundles and adding the required verification fixtures. Both audits reported zero vulnerabilities and regression passed 540/540. The install used both tarballs because the matching new core version was local.
- Day 8 passed locally. Built and installed the exact `pgsafe@3.0.0` and `@subodh001/pg-safe-migrate@3.0.0` tarballs. The package manifest and Action structure passed. The Linux Node.js 18 release smoke check passed.
- Built VS Code extension `0.10.0` with the 3.0.0 runtime. The standalone driver and eight CLI checks passed before and after VSIX extraction. The extracted generator returned a review-required plan with a backfill. VSCE reported a nonblocking bundling advisory for the 228-file archive.
- Final `npm test` passed 541/541, including the real PostgreSQL 14–18 matrix. Both dependency audits reported zero vulnerabilities. `git diff --check` passed.
- The two tarballs, VSIX and SHA-256 manifest are in `.local-artifacts/pgsafe-v3-release/`. External GitHub workflow and Marketplace evidence remains pending. Worktree changes were preserved. No production database connection, package publication, Git push or deployment occurred.

## Independent release audit

- Original 541/541 reproduced. The audited candidate passed 542/542 after a release-blocker fix and regression test. The five PostgreSQL majors, five native candidate formats, isolated npm packages and the installed desktop VSIX all passed.
- The audited artifacts and checksums in `.local-artifacts/pgsafe-audited-release/` supersede the original local build. FINAL-RELEASE-AUDIT.md records the fixes and the NO-GO decision pending hosted release evidence and controls.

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
