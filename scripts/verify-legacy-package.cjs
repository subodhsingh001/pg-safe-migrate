'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const legacyRoot = path.join(root, 'packages', 'legacy');
const { version } = require('../package.json');
const npm = process.env.npm_execpath;
assert.match(npm ?? '', /npm-cli\.js$/i, 'Run via npm run test:legacy-package');

function run(args, cwd, expectedStatus = 0) {
  const result = spawnSync(process.execPath, args, {
    cwd, encoding: 'utf8', windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expectedStatus, result.stderr || result.stdout);
  return result.stdout.trim();
}

function pack(project, destination) {
  const [artifact] = JSON.parse(run([npm, 'pack', '--json', '--ignore-scripts', '--pack-destination', destination], project));
  assert.equal(artifact.version, version);
  return path.join(destination, artifact.filename);
}

const inputs = process.argv.slice(2).map(file => path.resolve(file));
assert.ok(inputs.length === 0 || inputs.length === 2, 'Supply both core and legacy tarball paths, or neither');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pgsafe legacy verification '));
try {
  const [core, legacy] = inputs.length ? inputs : [pack(root, work), pack(legacyRoot, work)];
  fs.writeFileSync(path.join(work, 'package.json'), '{"name":"pgsafe-legacy-verification","private":true}\n');
  run([npm, 'install', '--ignore-scripts', '--prefer-offline', '--no-audit', '--no-fund', core, legacy], work);
  const modules = path.join(work, 'node_modules');
  const installedLegacy = path.join(modules, '@subodh001', 'pg-safe-migrate');
  const wrapper = path.join(installedLegacy, 'bin', 'cli.cjs');
  assert.equal(require(path.join(installedLegacy, 'package.json')).dependencies.pgsafe, version);
  assert.equal(run([wrapper, '--version'], work), version);
  for (const executable of ['pgsafe', 'pg-safe-migrate']) {
    assert.equal(run([npm, 'exec', '--offline', '--no', '--', executable, '--version'], work), version);
  }
  const sql = path.join(work, 'legacy fixture.sql');
  fs.writeFileSync(sql, 'ALTER TABLE users DROP COLUMN email;\n');
  const options = ['--format', 'json', sql];
  const original = path.join(modules, 'pgsafe', 'bin', 'cli.js');
  const direct = JSON.parse(run([original, ...options], work, 1));
  assert.deepEqual(JSON.parse(run([wrapper, ...options], work, 1)), direct);
  assert.deepEqual(direct.findings.map(finding => finding.ruleId), ['PG002']);
  assert.match(run([wrapper, '--help'], work), /Usage: pgsafe/);
  run([wrapper, 'missing.sql'], work, 2);
  fs.writeFileSync(path.join(work, 'pg-safe-migrate.config.json'), '{"rules":{"PG002":"off"}}\n');
  assert.deepEqual(JSON.parse(run([wrapper, ...options], work)).findings, []);
  console.log(`PASS: Fresh install of both local ${version} tarballs preserved the wrapper, CLI aliases, configuration, JSON and exit codes.`);
} finally {
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
