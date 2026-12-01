# PGSAFE v3.0.0 roadmap

| Module | Acceptance criteria |
| --- | --- |
| Day 4B | Verify native exports for all formats. Run reviewed raw, Prisma and Drizzle candidates against disposable PostgreSQL and confirm schema, history and manual stages. |
| Day 6B | Run reviewed Flyway and node-pg-migrate candidates in native runners. Verify history and concurrent-index transaction handling. |
| Day 6C | Inject migration failures, verify rollback and residual state, and verify the documented recovery and retry procedure. |
| Day 6D | Harden the export destination, file creation and review boundary. Exercise filesystem edge cases and workspace trust. |
| Day 6E | Verify secure metadata connection settings, read-only access and credential handling. |
| Day 6F | Exercise supported migrations against real PostgreSQL 14, 15, 16, 17 and 18. |
| Day 7 | Verify install and CLI compatibility for consumers of the legacy npm package name. |
| Day 8 | Prepare and verify local release artifacts and upgrade notes. Keep publishing and deployment behind explicit approval. |

Historical evidence remains in ALL-MILESTONES-TESTING.md, RELEASE.md, docs/internal and scripts/orm-runner/DAY6A.md. DEVELOPMENT-STATUS.md records current gates and evidence.

All eight modules passed locally. RELEASE.md records the external gates and approval boundary for publication.
