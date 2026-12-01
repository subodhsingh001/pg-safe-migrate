# PGSAFE compatibility package

This package keeps the historical `@subodh001/pg-safe-migrate` dependency name. Its `pg-safe-migrate` command uses the matching version of `pgsafe` directly and accepts the same options and configuration file.

New projects can use `pgsafe` directly. Choose one package as your direct dependency so that project scripts have a single owner for the `pg-safe-migrate` command.
