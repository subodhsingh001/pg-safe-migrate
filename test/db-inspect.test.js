import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectDatabase, inspectionConnectionConfig } from '../src/db-inspect.js';

test('read-only catalog inspection returns bounded table statistics', async () => {
  const calls=[];
  const result=await inspectDatabase(async (sql, params)=>{
    calls.push({sql,params});
    if(sql==='SHOW server_version_num') return {rows:[{server_version_num:'160004'}]};
    return {rows:[{schema_name:'public',table_name:'users',estimated_rows:'1200',bytes:'40960'}]};
  },{limit:10});
  assert.equal(result.postgresVersion,16);
  assert.deepEqual(result.tables,[{schema:'public',table:'users',estimatedRows:1200,bytes:40960}]);
  assert.deepEqual(calls[1].params,[10]);
  assert.match(calls[1].sql,/pg_catalog\.pg_class/);
});

test('rejects unbounded inspections',async()=>{
  await assert.rejects(()=>inspectDatabase(async()=>({rows:[]}),{limit:999}),/limit/);
});

test('database URLs enforce verified TLS and allow an explicit loopback exception', () => {
  const endpoint = 'postgresql://reader:p%40ss@db.example.test/review';
  assert.equal(inspectionConnectionConfig(endpoint).password, 'p@ss');
  assert.deepEqual(inspectionConnectionConfig(endpoint).ssl, { rejectUnauthorized: true });
  assert.deepEqual(inspectionConnectionConfig(endpoint + '?sslmode=require').ssl, { rejectUnauthorized: true });
  assert.equal(inspectionConnectionConfig('postgres://reader@[::1]:5433/review?sslmode=disable').ssl, false);
  for (const query of ['sslmode=disable', 'sslmode=no-verify', 'sslmode=prefer',
    'sslmode=verify-full&sslmode=disable', 'sslmode=verify-full&host=elsewhere.test',
    'ssl=true', 'options=-c+transaction_read_only%3Doff']) {
    assert.throws(() => inspectionConnectionConfig(endpoint + '?' + query), /TLS|sslmode/);
  }
});

test('connection URL validation does not echo credentials', () => {
  for (const url of ['postgres://reader:secret@[broken/review', 'https://reader:secret@localhost/review',
    'postgres://reader:secret@localhost', 'postgres://reader:secret@localhost/review%00']) {
    assert.throws(() => inspectionConnectionConfig(url), { message: 'Invalid PostgreSQL inspection URL' });
  }
});
