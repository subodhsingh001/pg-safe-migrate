# Changelog

## [0.10.0] — release candidate

- Bundle the PGSAFE 3.0.0 runtime with staged migration plans and schema context.
- Add Migration Studio, live catalog comparison and dependency inspection, and saved connections through VS Code SecretStorage.
- Export review bundles and guarded native candidates. Validate export destinations and remove incomplete exports when workspace trust is revoked.
- Verify TLS and read-only catalog access using a disposable database.

## [0.8.0]

### Added

- Statement-level inline rule suppression.

- Workspace suppression configuration support.

- Suppression-aware SQL diagnostics.

- Suppression audit reporting in the Output panel.

- Protected rule enforcement.

- Reporting of rejected and unused suppression directives.

### Improved

- Bundled CLI runtime updated to v2.7.0.

- Compatibility with enterprise migration safety policies.

- Regression coverage and standalone runtime verification.

### Notes

- Suppression is disabled by default.

- Suppression is not evidence of migration safety.

- Existing diagnostics, cancellation, timeout and workspace trust protections remain available.

## [0.7.0]

* Bounded lint scheduling, cancellation, timeout and output safeguards.
* Saved SQL file size limit and configurable concurrency.
* Unicode-aware diagnostics and improved transaction tracking.
* Restricted workspace support disabled; machine-scoped Node executable; no workspace ancestor CLI discovery.
* Expanded isolated runtime verification.

## 0.6.0

* Standalone bundled CLI and SQL diagnostics with advisory quick fixes.
