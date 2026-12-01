#!/usr/bin/env node
'use strict';

const { pathToFileURL } = require('node:url');

async function run() {
  await import(pathToFileURL(require.resolve('pgsafe/bin/cli.js')).href);
}

run().catch(() => {
  console.error('Unable to load PGSAFE. Reinstall the scoped compatibility package.');
  process.exitCode = 2;
});
