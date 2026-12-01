import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { runner } from 'node-pg-migrate';
import { exportCandidates } from './native-candidates.mjs';

const flywayImage = 'redgate/flyway:13.13.0';
const table = 'native_users';

async function verifyFlyway({ root, query, id, run, password }) {
  const schema = 'pgsafe_flyway';
  query(`CREATE SCHEMA ${schema}`);
  const candidates = await exportCandidates(root, 'flyway', schema, table);
  const migrations = await fs.mkdtemp(path.join(root, 'flyway-'));
  await fs.writeFile(path.join(migrations, 'V1__baseline.sql'),
    `CREATE TABLE ${schema}.${table} (id bigint PRIMARY KEY, email text);\n`);
  await fs.copyFile(candidates.expand, path.join(migrations, 'V2__pgsafe_expand.sql'));
  await fs.copyFile(candidates.index, path.join(migrations, 'V3__pgsafe_concurrent_index.sql'));
  await fs.writeFile(path.join(migrations, 'V3__pgsafe_concurrent_index.sql.conf'), 'executeInTransaction=false\n');

  const flyway = command => run('docker', [
    'run', '--rm', '--network', `container:${id}`, '--user', '0:0',
    '--mount', `type=bind,source=${migrations},target=/flyway/sql,readonly`,
    '--env', 'FLYWAY_PASSWORD', flywayImage,
    '-url=jdbc:postgresql://127.0.0.1:5432/postgres', '-user=postgres', `-schemas=${schema}`,
    '-postgresql.transactional.lock=false', command
  ], { env: { ...process.env, FLYWAY_PASSWORD: password } });
  flyway('migrate');
  flyway('validate');
  flyway('migrate');
  query(`SELECT email, email_address FROM ${schema}.${table}`);
  assert.equal(query(`SELECT version FROM ${schema}.flyway_schema_history WHERE success ORDER BY installed_rank`), '1\n2\n3');
  verifyIndex(query, schema);
  console.log(`PASS: Flyway ${flywayImage.split(':')[1]} native expand, standalone concurrent index and repeat migration history.`);
}

function verifyIndex(query, schema) {
  assert.equal(query(`SELECT indisvalid AND indisready FROM pg_index WHERE indexrelid =
    '${schema}.pgsafe_native_email_idx'::regclass`), 't');
}

async function verifyNodePgMigrate({ root, query, url }) {
  const schema = 'pgsafe_node';
  query(`CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.${table} (id bigint PRIMARY KEY, email text)`);
  const candidates = await exportCandidates(root, 'node-pg-migrate', schema, table);
  const migrations = await fs.mkdtemp(path.join(root, 'node-runner-'));
  const expand = path.join(migrations, '202612010001_pgsafe_expand.cjs');
  await fs.copyFile(candidates.expand, expand);
  const history = `${schema}.pgmigrations`;
  const options = {
    databaseUrl: url, dir: migrations, direction: 'up', schema,
    migrationsTable: 'pgmigrations', singleTransaction: false, log: () => {}
  };
  await assert.rejects(runner(options), /PGSAFE review required/);
  assert.equal(query(`SELECT count(*) FROM ${history}`), '0');
  assert.equal(query(`SELECT count(*) FROM information_schema.columns
    WHERE table_schema='${schema}' AND table_name='${table}' AND column_name='email_address'`), '0');

  const guard = "  throw new Error('PGSAFE review required');\n";
  const guarded = await fs.readFile(expand, 'utf8');
  assert.ok(guarded.includes(guard));
  // A fresh filename prevents Node's module cache from reusing the guarded fixture.
  await fs.rename(expand, path.join(root, 'guarded-candidate.cjs'));
  await fs.writeFile(path.join(migrations, '202612010002_pgsafe_expand.cjs'), guarded.replace(guard, ''));
  const index = JSON.stringify(await fs.readFile(candidates.index, 'utf8'));
  await fs.writeFile(path.join(migrations, '202612010003_pgsafe_index.cjs'),
    `exports.up = pgm => { pgm.noTransaction(); pgm.sql(${index}); };\n`);
  await runner(options);
  await runner(options);
  query(`SELECT email, email_address FROM ${schema}.${table}`);
  assert.equal(query(`SELECT name FROM ${history} ORDER BY id`),
    '202612010002_pgsafe_expand\n202612010003_pgsafe_index');
  verifyIndex(query, schema);
  console.log('PASS: node-pg-migrate guarded candidate, reviewed expand, standalone concurrent index and repeat migration history.');
}

export async function verifyNativeRunners(database) {
  await verifyFlyway(database);
  await verifyNodePgMigrate(database);
}
