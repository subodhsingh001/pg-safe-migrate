import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseSqlFile } from '../../src/parser.js';
import { planStatements, renderPlan } from '../../src/generator.js';
import { applyContext } from '../../src/generator-context.js';
import exporter from '../../vscode-extension/migration-export.cjs';

export async function exportCandidates(root, framework, schema, table) {
  const statements = await parseSqlFile(
    `ALTER TABLE "${schema}"."${table}" RENAME COLUMN email TO email_address;
     CREATE INDEX pgsafe_native_email_idx ON "${schema}"."${table}" (email_address);`,
    { details: true }
  );
  const plan = applyContext(planStatements(statements), statements, {
    schemaVersion: 1,
    tables: [{
      schema, table,
      columns: [{ name: 'id', type: 'bigint' }, { name: 'email', type: 'text' }],
      backfill: { primaryKey: ['id'], batchSize: 2, stableKey: true, dualWritesReady: true }
    }]
  });
  const dir = await exporter.writeExport(
    root, exporter.buildNative(plan, framework, renderPlan(plan, 'markdown')), true
  );
  const manifest = JSON.parse(await fs.readFile(path.join(dir, 'migration-manifest.json'), 'utf8'));
  assert.equal(manifest.status, 'review-required');
  assert.equal(manifest.framework, framework);
  assert.equal(manifest.format, 'native-candidates');
  assert.deepEqual(manifest.candidates.map(({ phase, manual, execution }) => [phase, manual, execution]), [
    ['expand', false, 'separately-reviewed'],
    ['backfill', true, 'one-short-transaction-per-batch'],
    ['validate', true, 'read-only-review'],
    ['review', true, 'outside-transaction']
  ]);
  const [expand, backfill, validate, index] = manifest.candidates.map(({ file }) => path.join(dir, file));
  return { expand, backfill, validate, index };
}
