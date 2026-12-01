# PGSAFE 3.0.0 - Stable Release

The release consists of `pgsafe@3.0.0`, `@subodh001/pg-safe-migrate@3.0.0` and VS Code extension `0.10.0`. The extension bundles the 3.0.0 CLI. The scoped package depends on the matching CLI version and keeps the `pg-safe-migrate` command. The GitHub Action is distributed from the repository.

## Upgrade notes

- Choose `pgsafe` or the historical scoped package as the direct dependency. Existing command options and `pg-safe-migrate.config.json` remain supported.
- For CLI catalog inspection, use a hostname matching a trusted PostgreSQL certificate. Use `sslmode=disable` only for a local plaintext loopback database. The v3 URL parser accepts one `sslmode` parameter.
- Review each migration stage independently. Native export directories must stay outside runner locations. Keep application deployment, backfill, validation and contract stages separate.

## Local release gates

From a clean checkout, run `npm ci` and `node vscode-extension/build-standalone.cjs` before `npm test`. Run `npm run test:action-release`, `npm run test:legacy-package` and both dependency audits. Follow the isolated runner commands in `scripts/orm-runner/README.md`. Run standalone verification and package the extension with the pinned tool in its release workflow. Inspect and hash both npm tarballs and the VSIX.

The audited npm tarballs, VSIX, review ZIP and checksums are in `.local-artifacts/pgsafe-audited-release/`. [FINAL-RELEASE-AUDIT.md](FINAL-RELEASE-AUDIT.md) records the authoritative release decision. Rebuild and verify the publication artifacts from the final reviewed revision after hosted verification.

## External release gates

Record successful GitHub workflow runs on the reviewed release revision. Verify the separate GitHub Action reporting and permission boundaries in a disposable consumer repository. Confirm npm and Marketplace version availability and ownership before release. Marketplace publication requires an explicit dispatch from `main` with `publish_version` and approval through the `vscode-marketplace` environment. Configure that environment with required reviewers. A tag runs build and packaging only. Publishing packages, pushing Git changes and deploying require explicit approval. Publish the core package before the scoped compatibility package once approved.

## Historical PGSAFE 2.8.0 release candidate

Not published. The GitHub Action is distributed from the Git repository, not the npm tarball. Proposed action tag: `action-v1.0.0`; use an immutable reviewed commit SHA in consumer workflows.

## Local gates

Run `npm ci`, `npm test`, `npm run test:action-release`, `npm audit`, and `git diff --check`. Inspect the npm pack manifest and install the packed tarball in a clean directory; run both CLI aliases. Confirm the version is unused with `npm view pgsafe@2.8.0 version` (only a confirmed not-found response means it is unused).

## Live gates (manual evidence required)

- Release verification matrix and ORM migration verification workflow green on the release commit.
- In a disposable consumer repository, use the reviewed SHA in `examples/trusted-action-workflow.yml`. Verify safe SQL passes, destructive SQL blocks, missing/invalid report fails, and a fork PR cannot publish. Never checkout PR code under pull_request_target.
- In this repository, review and activate the separated example. Verify same-repository comment creation and update, stale head rejection, missing token/permission failure, fork skip, and blocked gate independent of publishing. Verify required checks attach to the intended PR head before enabling branch protection.
- Record run URLs and reviewed SHA. No stable tag or npm publication until all gates pass. No downtime guarantee.

## Publish only after approval

Use `npm publish --access public` from the reviewed release commit after checking npm ownership and authentication. Create immutable tags `v2.8.0` and `action-v1.0.0` on that commit; never move existing tags. Verify clean external installation and GitHub release notes. If a gate fails, stop and fix it before publishing.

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
