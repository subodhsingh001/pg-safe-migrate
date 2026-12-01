# PGSAFE repository guidance

- Read DEVELOPMENT-STATUS.md and PGSAFE-ROADMAP.md before continuing v3 work. Preserve existing worktree changes and historical project notes.
- Keep the CLI, extension, bundled runtime and release artifacts in sync when shared runtime behavior changes. From a clean checkout run `npm ci` and `node vscode-extension/build-standalone.cjs` before the regression suite. Keep the generated runtime out of Git.
- Use only disposable Docker databases created for verification. Never run project verification against production or a configured external database.
- Preserve the review boundary. Generated exports require operator review, and destructive contract stages stay manual.
- After each roadmap module, run focused integration checks, the full regression suite, and the core and ORM dependency audits. Record outcomes, counts and limitations in DEVELOPMENT-STATUS.md.
- Package and verify releases locally. Publishing, pushing, deploying and destructive operations on existing resources require explicit approval.
- On Windows use `npm.cmd` if PowerShell blocks the npm script shim.
