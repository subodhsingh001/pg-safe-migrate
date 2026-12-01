import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { runner } from 'node-pg-migrate';
import { exportCandidates } from './native-candidates.mjs';

export async function verifyRecovery({ root, url }) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
  const count = async sql => (await client.query(sql)).rows[0].count;
  try {
    await client.connect();
    await client.query(`CREATE TABLE public.recovery_users (id bigint PRIMARY KEY, email text);
      INSERT INTO public.recovery_users VALUES (1, 'duplicate'), (2, 'duplicate'), (3, 'distinct');`);
    const candidates = await exportCandidates(root, 'raw', 'public', 'recovery_users');
    const read = file => fs.readFile(file, 'utf8');
    const expand = await read(candidates.expand);
    const validate = await read(candidates.validate);
    const backfill = await read(candidates.backfill);
    const columnCount = () => count(`SELECT count(*) FROM information_schema.columns WHERE
      table_schema='public' AND table_name='recovery_users' AND column_name='email_address'`);

    await client.query('BEGIN');
    await client.query(expand);
    await assert.rejects(client.query('SELECT 1 / 0'), { code: '22012' });
    await client.query('ROLLBACK');
    assert.equal(await columnCount(), '0');
    await client.query(expand);
    assert.equal(await columnCount(), '1');
    console.log('PASS: PostgreSQL rolled back a failed expand transaction and accepted a reviewed retry.');

    await client.query('BEGIN');
    assert.equal((await client.query(backfill)).rowCount, 2);
    await assert.rejects(client.query('SELECT 1 / 0'), { code: '22012' });
    await client.query('ROLLBACK');
    assert.equal(await count(validate), '3');
    for (const expected of [2, 1, 0]) {
      assert.equal((await client.query(backfill)).rowCount, expected);
    }
    assert.equal(await count(validate), '0');
    console.log('PASS: Failed backfill batch rolled back and bounded retries resumed from the mismatch predicate.');

    const uniqueIndex = 'CREATE UNIQUE INDEX CONCURRENTLY recovery_email ON public.recovery_users (email_address)';
    await assert.rejects(client.query(uniqueIndex), { code: '23505' });
    const indexValid = async () => (await client.query(
      "SELECT indisvalid FROM pg_index WHERE indexrelid='public.recovery_email'::regclass"
    )).rows[0].indisvalid;
    assert.equal(await indexValid(), false);
    await client.query('DROP INDEX CONCURRENTLY public.recovery_email');
    await client.query("UPDATE public.recovery_users SET email = 'reconciled', email_address = 'reconciled' WHERE id = 2");
    await client.query(uniqueIndex);
    assert.equal(await indexValid(), true);
    assert.equal(await count(validate), '0');
    console.log('PASS: Failed concurrent index left an invalid catalog entry. Reviewed cleanup and retry produced a valid index.');

    const migrationDir = await fs.mkdtemp(path.join(root, 'recovery-runner-'));
    const failed = path.join(migrationDir, '202612010001_failed.cjs');
    const sql = 'ALTER TABLE public.recovery_users ADD COLUMN verified_at timestamptz';
    await fs.writeFile(failed, `exports.up = pgm => { pgm.sql(${JSON.stringify(sql)}); pgm.sql('SELECT 1/0'); };\n`);
    const options = {
      databaseUrl: url, dir: migrationDir, direction: 'up', migrationsTable: 'recovery_history',
      singleTransaction: false, log: () => {}
    };
    await assert.rejects(runner(options), /division by zero/);
    assert.equal(await count('SELECT count(*) FROM public.recovery_history'), '0');
    assert.equal(await count(`SELECT count(*) FROM information_schema.columns WHERE
      table_schema='public' AND table_name='recovery_users' AND column_name='verified_at'`), '0');
    await fs.rename(failed, path.join(root, 'failed-migration.cjs'));
    await fs.writeFile(path.join(migrationDir, '202612010002_reviewed_retry.cjs'),
      `exports.up = pgm => pgm.sql(${JSON.stringify(sql)});\n`);
    await runner(options);
    await runner(options);
    await client.query('SELECT verified_at FROM public.recovery_users');
    assert.equal(await count('SELECT count(*) FROM public.recovery_history'), '1');
    console.log('PASS: Failed node-pg-migrate transaction left no column or history row. Reviewed retry recorded once.');
  } finally {
    await client.end();
  }
}
