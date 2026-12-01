const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const migrationsDir = path.join(root, 'test', 'fixtures', 'pg-matrix', 'migrations');
const expected = ['001_add_phone.sql', '002_add_email_index.sql'];
const actual = fs.readdirSync(migrationsDir).filter(name => name.endsWith('.sql')).sort();
if (JSON.stringify(actual) !== JSON.stringify(expected)) {
  console.error('Matrix fixtures changed. Review the safe migration allowlist:', actual);
  process.exit(1);
}
const supported = ['14', '15', '16', '17', '18'];
const versions = process.argv.length > 2 ? process.argv.slice(2) : supported;
if (versions.some(version => !supported.includes(version))) {
  console.error('Specify PostgreSQL 14, 15, 16, 17 or 18.');
  process.exit(1);
}
const baseline = path.join(root, 'examples', 'baseline.sql');
const fixtures = path.dirname(migrationsDir);
const cli = path.join(root, 'bin', 'cli.js');
// These two fixtures contain psql commands and are run only by the simulator.
const verifyFile = 'verify.psql';

function execute(version, args, expectedStatus) {
  const result = spawnSync(process.execPath, [
    cli, ...args, '--baseline', baseline, '--postgres-version', version
  ], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 180000 });
  if (result.error) throw result.error;
  assert.equal(result.status, expectedStatus, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

let failed = false;
for (const version of versions) {
  try {
    const report = execute(version, [
      '--assess', '--migrations-dir', migrationsDir, '--verify-sql', path.join(fixtures, verifyFile)
    ], 0);
    assert.equal(report.passed, true);
    assert.equal(report.lint.count, 0);
    const result = report.execution;
    assert.equal(result.isolated, true);
    assert.equal(result.disposable, true);
    assert.match(result.stdout, new RegExp(`^PGSAFE_SERVER=${version}\\s*$`, 'm'));
    assert.deepEqual(result.steps.map(step => [step.stage, path.basename(step.file), step.passed]), [
      ['baseline', 'baseline.sql', true],
      ...expected.map(name => ['migration', name, true]),
      ['verification', verifyFile, true]
    ]);

    const rejection = execute(version, ['--simulate', path.join(fixtures, 'transactional-index.psql')], 1);
    assert.equal(rejection.passed, false);
    assert.equal(rejection.stage, 'migration');
    assert.deepEqual(rejection.steps.map(step => step.passed), [true, false]);
    assert.match(rejection.stderr, /25001:.*cannot run inside a transaction block/i);
    console.log(`PASS: PostgreSQL ${version} server, ordered DDL, retained baseline row, valid concurrent index and SQLSTATE 25001 within a transaction.`);
  } catch (error) {
    failed = true;
    console.error(`PostgreSQL ${version} failed: ${error.message}`);
  }
}
process.exitCode = failed ? 1 : 0;
