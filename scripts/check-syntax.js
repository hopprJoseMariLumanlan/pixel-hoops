#!/usr/bin/env node
// Dependency-free syntax check: runs `node --check` on every src/*.js
// file and vite.config.js, exiting non-zero on the first failure.
import { spawnSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const files = [];

const srcDir = path.join(root, 'src');
if (existsSync(srcDir)) {
  for (const entry of readdirSync(srcDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (entry.isFile() && entry.name.endsWith('.js')) {
      files.push(path.join(srcDir, entry.name));
    }
  }
}

const viteConfig = path.join(root, 'vite.config.js');
if (existsSync(viteConfig)) {
  files.push(viteConfig);
}

if (files.length === 0) {
  console.error('check-syntax: no files found to check');
  process.exit(1);
}

for (const file of files) {
  const rel = path.relative(root, file);
  const result = spawnSync(process.execPath, ['--check', file], {
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(`check-syntax: failed to run node --check on ${rel}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`check-syntax: syntax error in ${rel}`);
    process.exit(result.status || 1);
  }
  console.log(`ok ${rel}`);
}

console.log(`check-syntax: ${files.length} file(s) OK`);
