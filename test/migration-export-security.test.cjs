const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { buildNative, exportReview, writeExport } = require('../vscode-extension/migration-export.cjs');

test('constraint validation stays outside runner-native migration paths', () => {
  const plan = {
    schemaVersion: 1, status: 'review-required', limitations: [],
    operations: [{ kind: 'set-not-null', steps: [
      { phase: 'validate-constraint', sql: 'ALTER TABLE public.users VALIDATE CONSTRAINT users_email_check;' }
    ] }]
  };
  for (const framework of ['raw', 'prisma', 'drizzle', 'flyway', 'node-pg-migrate']) {
    const files = buildNative(plan, framework, 'report');
    const [candidate] = JSON.parse(files.get('migration-manifest.json')).candidates;
    assert.equal(candidate.manual, true);
    assert.equal(candidate.file, 'statement-1-stage-1-review.sql');
    assert.equal(candidate.execution, 'separately-reviewed');
  }
});

async function withDirectory(check) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pgsafe-export-security-'));
  try {
    await check(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

test('rejects device filenames, case collisions and mixed review content before writing', async () => {
  await withDirectory(async root => {
    const cases = [
      new Map([['guide.md', 'review'], ['CON.md', 'device']]),
      new Map([['README.md', 'one'], ['readme.md', 'two']]),
      new Map([['guide.md', 'review'], ['candidate.sql', 'SELECT 1']]),
      new Map([['guide.md', Buffer.from('binary')]])
    ];
    for (const files of cases) await assert.rejects(writeExport(root, files), /Invalid export/);
    assert.deepEqual(await fs.readdir(root), []);
  });
});

test('rejects migration destinations reached through aliases and creates no bundle', async () => {
  await withDirectory(async root => {
    const migrations = path.join(root, 'Migration');
    const alias = path.join(root, 'exports');
    await fs.mkdir(migrations);
    await fs.symlink(migrations, alias, 'junction');
    await assert.rejects(writeExport(alias, new Map([['readme.md', 'review']])), /dedicated export folder/);
    assert.deepEqual(await fs.readdir(migrations), []);
  });
});

test('cancels an in-flight export on trust loss and removes its partial bundle', async () => {
  await withDirectory(async root => {
    let checks = 0;
    const assertTrusted = () => {
      if (++checks === 4) throw Error('Workspace trust changed');
    };
    await assert.rejects(
      writeExport(root, new Map([['readme.md', 'review'], ['plan.md', 'plan']]), false, assertTrusted),
      /trust changed/
    );
    assert.deepEqual(await fs.readdir(root), []);
  });
});

test('the default export path refuses a redirected workspace folder', async () => {
  await withDirectory(async root => {
    const external = path.join(root, 'outside');
    await fs.mkdir(external);
    await fs.symlink(external, path.join(root, 'pgsafe-exports'), 'junction');
    const choices = ['raw', 'Review bundle', 'Default: pgsafe-exports'];
    const vscode = {
      window: { showQuickPick: async () => choices.shift() },
      workspace: { isTrusted: true, workspaceFolders: [{ uri: { scheme: 'file', fsPath: root } }] }
    };
    const plan = { schemaVersion: 1, status: 'review-required', operations: [], limitations: [] };
    await assert.rejects(exportReview(vscode, plan, 'report'), /default location must be a local directory/);
    assert.deepEqual(await fs.readdir(external), []);
  });
});
