
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import assert from 'node:assert/strict';
import { exportCandidates } from './native-candidates.mjs';

const runnerDir = path.dirname(fileURLToPath(import.meta.url));

const prismaSchema = `orm_test_prisma_${process.pid}`;
const drizzleSchema = `orm_test_drizzle_${process.pid}`;

const quote = (value) =>
  '"' + value.replaceAll('"', '""') + '"';

function exec(command, args, env, root) {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: false,
    timeout: 120000
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(
      `${command} failed with exit code ${result.status}`
    );
  }
}

function cleanupTemporaryDirectory(root) {
  try {
    fs.rmSync(root, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 500
    });
  } catch (error) {
    console.warn(
      `Warning: Could not remove temporary directory: ${root}`
    );
    console.warn(error.message);
  }
}

export async function verify(url) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-safe-orm-'));
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000, statement_timeout: 15000 });
  let prismaSchemaCreated = false;
  let drizzleSchemaCreated = false;

  try {
    // 1. Create isolated test schemas.
    await pool.query(
      `CREATE SCHEMA ${quote(prismaSchema)}`
    );
    prismaSchemaCreated = true;

    await pool.query(
      `CREATE SCHEMA ${quote(drizzleSchema)}`
    );
    drizzleSchemaCreated = true;

    // 2. Prepare Prisma migrations.
    const prismaUrl = new URL(url);
    prismaUrl.searchParams.set('schema', prismaSchema);

    const prismaDir = path.join(root, 'prisma');
    const prismaMigrationsDir = path.join(
      prismaDir,
      'migrations'
    );

    const prismaMigrationDir = path.join(
      prismaMigrationsDir,
      '202611170001_baseline'
    );

    fs.mkdirSync(prismaMigrationDir, {
      recursive: true
    });

    const prismaSchemaFile = path.join(
      prismaDir,
      'schema.prisma'
    );

    fs.writeFileSync(
      prismaSchemaFile,
      `datasource db {
  provider = "postgresql"
}
`
    );

    const prismaConfigFile = path.join(root, 'prisma.config.ts');
    fs.writeFileSync(prismaConfigFile, `export default {
  schema: "./prisma/schema.prisma",
  migrations: { path: "./prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL }
};
`);

    fs.writeFileSync(
      path.join(
        prismaMigrationsDir,
        'migration_lock.toml'
      ),
      'provider = "postgresql"\n'
    );

    // Prisma migration 1: create the table.
    fs.writeFileSync(
      path.join(prismaMigrationDir, 'migration.sql'),
      `CREATE TABLE orm_prisma_users (
  id bigint PRIMARY KEY,
  email text
);
`
    );

    // Prisma migration 2: create the index separately.
    const prismaIndexMigrationDir = path.join(
      prismaMigrationsDir,
      '202611170002_concurrent_index'
    );

    fs.mkdirSync(prismaIndexMigrationDir, {
      recursive: true
    });

    fs.writeFileSync(
      path.join(prismaIndexMigrationDir, 'migration.sql'),
      `CREATE INDEX CONCURRENTLY orm_prisma_users_email_idx
ON orm_prisma_users (email);
`
    );
    const prismaCandidate = await exportCandidates(root, 'prisma', prismaSchema, 'orm_prisma_users');
    const prismaExpandDir = path.join(prismaMigrationsDir, '202611170003_pgsafe_expand');
    fs.mkdirSync(prismaExpandDir);
    fs.copyFileSync(prismaCandidate.expand, path.join(prismaExpandDir, 'migration.sql'));

    // 3. Run the actual Prisma CLI using Node.js.
    const prismaCli = path.join(
      runnerDir,
      'node_modules',
      'prisma',
      'build',
      'index.js'
    );

    if (!fs.existsSync(prismaCli)) {
      throw new Error(
        `Prisma CLI not found: ${prismaCli}. Run npm install in scripts/orm-runner.`
      );
    }

    console.log('\nRunning Prisma migrate deploy...');

    exec(
      process.execPath,
      [
        prismaCli,
        'migrate',
        'deploy',
        '--config',
        prismaConfigFile
      ],
      {
        ...process.env,
        DATABASE_URL: prismaUrl.toString()
      },
      root
    );

    // 4. Verify Prisma table and concurrent index.
    const prismaResult = await pool.query(
      'SELECT to_regclass($1) AS name',
      [`${prismaSchema}.orm_prisma_users`]
    );

    if (!prismaResult.rows[0].name) {
      throw new Error(
        'Prisma migration did not create its table.'
      );
    }

    console.log('PASS: Prisma baseline migration.');

    const prismaIndex = await pool.query(
      'SELECT to_regclass($1) AS name',
      [`${prismaSchema}.orm_prisma_users_email_idx`]
    );

    if (!prismaIndex.rows[0].name) {
      throw new Error(
        'Prisma concurrent index was not created.'
      );
    }

    console.log('PASS: Prisma concurrent index created.');
    await pool.query(`SELECT email, email_address FROM ${quote(prismaSchema)}.orm_prisma_users`);
    const prismaHistory = await pool.query(
      `SELECT migration_name FROM ${quote(prismaSchema)}._prisma_migrations
       WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`
    );
    assert.deepEqual(prismaHistory.rows.map(row => row.migration_name), [
      '202611170001_baseline', '202611170002_concurrent_index', '202611170003_pgsafe_expand'
    ]);
    console.log('PASS: Prisma native expand candidate and migration history.');

    // 5. Prepare Drizzle migration.
    const drizzleFolder = path.join(root, 'drizzle');
    const drizzleMetaFolder = path.join(
      drizzleFolder,
      'meta'
    );

    fs.mkdirSync(drizzleMetaFolder, {
      recursive: true
    });

    fs.writeFileSync(
      path.join(drizzleFolder, '0000_baseline.sql'),
      `CREATE TABLE ${quote(drizzleSchema)}.orm_drizzle_users (
  id bigint PRIMARY KEY,
  email text
);
--> statement-breakpoint
CREATE INDEX CONCURRENTLY orm_drizzle_users_email_idx
ON ${quote(drizzleSchema)}.orm_drizzle_users (email);
`
    );

    fs.writeFileSync(
      path.join(drizzleMetaFolder, '_journal.json'),
      JSON.stringify(
        {
          version: '7',
          dialect: 'postgresql',
          entries: [
            {
              idx: 0,
              version: '7',
              when: 1760000000000,
              tag: '0000_baseline',
              breakpoints: true
            }
          ]
        },
        null,
        2
      )
    );

    // 6. Verify Drizzle's transaction restriction.
    console.log(
      '\nTesting Drizzle concurrent-index restriction...'
    );

    const db = drizzle(pool);

    let drizzleRejectedConcurrentIndex = false;

    try {
      await migrate(db, {
        migrationsFolder: drizzleFolder,
        migrationsSchema: drizzleSchema,
        migrationsTable: '__drizzle_migrations'
      });
    } catch (error) {
      // Drizzle wraps the underlying PostgreSQL error.
      let cause = error;

      while (cause?.cause) {
        cause = cause.cause;
      }

      if (cause?.code === '25001') {
        drizzleRejectedConcurrentIndex = true;

        console.log(
          'PASS: Drizzle migrator rejected CREATE INDEX CONCURRENTLY inside a transaction (PostgreSQL 25001).'
        );
      } else {
        throw error;
      }
    }

    if (!drizzleRejectedConcurrentIndex) {
      throw new Error(
        'Expected Drizzle migrator to reject the concurrent-index migration, but it succeeded.'
      );
    }

    // 7. Confirm the rejected migration did not create the index.
    const drizzleIndex = await pool.query(
      'SELECT to_regclass($1) AS name',
      [`${drizzleSchema}.orm_drizzle_users_email_idx`]
    );

    if (drizzleIndex.rows[0].name) {
      throw new Error(
        'Drizzle concurrent index unexpectedly exists after migration rejection.'
      );
    }

    console.log(
      'PASS: No Drizzle concurrent index was created.'
    );
    const history = `${quote(drizzleSchema)}.__drizzle_migrations`;
    assert.equal((await pool.query(`SELECT count(*) FROM ${history}`)).rows[0].count, '0');
    const table = `${quote(drizzleSchema)}.orm_drizzle_users`;
    await pool.query(`CREATE TABLE ${table} (id bigint PRIMARY KEY, email text)`);
    const drizzleCandidate = await exportCandidates(root, 'drizzle', drizzleSchema, 'orm_drizzle_users');
    fs.copyFileSync(drizzleCandidate.expand, path.join(drizzleFolder, '0000_pgsafe_expand.sql'));
    fs.writeFileSync(path.join(drizzleMetaFolder, '_journal.json'), JSON.stringify({
      version: '7', dialect: 'postgresql',
      entries: [{ idx: 0, version: '7', when: 1760000000000, tag: '0000_pgsafe_expand', breakpoints: true }]
    }));
    const drizzleOptions = {
      migrationsFolder: drizzleFolder, migrationsSchema: drizzleSchema, migrationsTable: '__drizzle_migrations'
    };
    await migrate(db, drizzleOptions);
    await migrate(db, drizzleOptions);
    await pool.query(`SELECT email, email_address FROM ${table}`);
    assert.equal((await pool.query(`SELECT count(*) FROM ${history}`)).rows[0].count, '1');
    console.log('PASS: Drizzle native expand candidate and idempotent migration history.');

    console.log(
      '\nAll ORM migration verification checks passed.'
    );

    console.log(
      'Prisma: standalone concurrent-index migration succeeded.'
    );

    console.log(
      'Drizzle: concurrent-index migration was correctly rejected.'
    );

  } finally {
    try {
      if (prismaSchemaCreated) await pool.query(`DROP SCHEMA IF EXISTS ${quote(prismaSchema)} CASCADE`);
      if (drizzleSchemaCreated) await pool.query(`DROP SCHEMA IF EXISTS ${quote(drizzleSchema)} CASCADE`);
      console.log('Temporary database schemas cleaned up.');
    } finally {
      try {
        await pool.end();
      } finally {
        cleanupTemporaryDirectory(root);
      }
    }
  }
}
