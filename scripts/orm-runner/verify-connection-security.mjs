import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import liveSchema from '../../vscode-extension/live-schema.cjs';

const cli = fileURLToPath(new URL('../../bin/cli.js', import.meta.url));
const serverCert = '/tmp/pgsafe-verify.crt';
const serverKey = '/tmp/pgsafe-verify.key';

export async function verifyConnectionSecurity({ root, url, id, run, query }) {
  const password = randomBytes(24).toString('hex');
  const endpoint = new URL(url);
  endpoint.username = 'pgsafe_reader';
  endpoint.password = password;
  query(`CREATE ROLE pgsafe_reader LOGIN PASSWORD '${password}';
    CREATE TABLE public.connection_fixture (id bigint PRIMARY KEY, email text);
    GRANT SELECT ON public.connection_fixture TO pgsafe_reader;`);
  const invoke = (address, override = {}) => {
    const env = { ...process.env, DATABASE_URL: address.toString(), ...override };
    const result = spawnSync(process.execPath, [cli, '--inspect-db'], { cwd: root, env, encoding: 'utf8', timeout: 20000 });
    if (result.error) throw result.error;
    const output = result.stdout + result.stderr;
    assert.equal(output.includes(password), false, 'CLI exposed a disposable database credential');
    return result;
  };
  const insecure = new URL(endpoint);
  insecure.searchParams.set('sslmode', 'disable');
  const local = invoke(insecure);
  assert.equal(local.status, 0, local.stderr);
  assert.ok(JSON.parse(local.stdout).tables.some(row => row.table === 'connection_fixture'));
  assert.equal(invoke(endpoint).status, 2, 'CLI must reject a server without TLS when TLS is required');

  run('docker', ['exec', '-u', 'postgres', id, 'openssl', 'req', '-x509', '-newkey', 'rsa:2048',
    '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost',
    '-keyout', serverKey, '-out', serverCert]);
  query(`ALTER SYSTEM SET ssl_cert_file = '${serverCert}'`);
  query(`ALTER SYSTEM SET ssl_key_file = '${serverKey}'`);
  query('ALTER SYSTEM SET ssl = on');
  assert.equal(query('SELECT pg_reload_conf()'), 't');
  for (let attempt = 0; query('SHOW ssl') !== 'on'; attempt++) {
    assert.ok(attempt < 20, 'Test database did not start TLS');
    await new Promise(resolve => setTimeout(resolve, 250));
  }

  const cert = run('docker', ['exec', id, 'cat', serverCert]);
  const ca = path.join(root, 'test-ca.crt');
  await fs.writeFile(ca, cert + '\n');
  const namedEndpoint = new URL(endpoint);
  namedEndpoint.hostname = 'localhost';
  assert.equal(invoke(namedEndpoint, { NODE_EXTRA_CA_CERTS: '' }).status, 2, 'Untrusted certificate accepted');
  assert.equal(invoke(endpoint, { NODE_EXTRA_CA_CERTS: ca, NODE_TLS_REJECT_UNAUTHORIZED: '0' }).status, 2,
    'An IP that does not match the certificate was accepted');
  const secure = invoke(namedEndpoint, { NODE_EXTRA_CA_CERTS: ca, PGSSLMODE: 'no-verify', PGREPLICATION: 'true' });
  assert.equal(secure.status, 0, secure.stderr);
  assert.equal(JSON.parse(secure.stdout).postgresVersion, 16);
  console.log('PASS: CLI required TLS, rejected unknown CA and hostname mismatch, and accepted a trusted matching certificate.');

  const config = liveSchema.connectionConfig({
    host: namedEndpoint.hostname, port: namedEndpoint.port, database: 'postgres',
    user: 'pgsafe_reader', password, tls: 'verified'
  });
  config.ssl.ca = cert;
  let readOnly = false;
  class ObservedClient extends pg.Client {
    async query(sql, args) {
      const result = await super.query(sql, args);
      if (sql === 'BEGIN READ ONLY') {
        readOnly = (await super.query('SHOW transaction_read_only')).rows[0].transaction_read_only === 'on';
      }
      return result;
    }
  }
  const result = await liveSchema.inspect(
    config, ['public', 'connection_fixture', 'email', 'email_address'], ObservedClient
  );
  assert.equal(result.key, 'id');
  assert.equal(result.type, 'text');
  assert.equal(readOnly, true);
  console.log('PASS: Extension discovered PostgreSQL metadata over verified TLS with a least-privilege role and read-only transaction.');
}
