#!/usr/bin/env node
//
// Fast syntax check for the bpmn-js editor module under extension/src/.
//
// package.json "files" publishes all of extension/, so every script under
// extension/src/ ships in the npm package, whether or not anything imports it.
// The demo build (npm run demo:build) bundles the module against the real
// bpmn-js stack and catches wrong imports and removed APIs, but only for files
// reachable from extension/src/index.js. This check parses EVERY .js, .mjs and
// .cjs file under the given directories with `node --check` and fails on any
// syntax error. It neither resolves imports nor runs the code; that is the
// demo build's job.
//
// Usage: node tools/check-src-syntax.mjs [dir ...]   (default: extension/src)
// A missing directory or one without scripts fails, so a moved or emptied
// module cannot pass vacuously.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_EXTS = new Set(['.js', '.mjs', '.cjs']);
const DEFAULT_DIR = fileURLToPath(new URL('../extension/src', import.meta.url));

// Paths inside the working directory are shown relative to it, others absolute.
const show = (p) => {
  const rel = relative(process.cwd(), p);
  return rel === '' ? '.' : rel.startsWith('..') || isAbsolute(rel) ? p : rel;
};
const args = process.argv.slice(2);
const dirs = args.length ? args.map((d) => resolve(d)) : [DEFAULT_DIR];

let failed = false;
function fail(message, details = '') {
  failed = true;
  console.error(`FAIL syntax: ${message}`);
  if (details) {
    details
      .split('\n')
      .filter((l) => l.trim())
      .forEach((l) => console.error(`     ${l}`));
  }
}

const files = [];
for (const dir of dirs) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    fail(
      `no such directory: ${show(dir)}. If the package no longer ships an editor ` +
        `module, drop this check, demo:build and test:demo from "npm run validate" ` +
        `and their rows in docs/validation.md.`
    );
    continue;
  }
  const found = readdirSync(dir, { recursive: true })
    .filter((entry) => SCRIPT_EXTS.has(extname(entry)))
    .filter((entry) => !entry.split(sep).includes('node_modules'))
    .map((entry) => join(dir, entry))
    .filter((p) => statSync(p).isFile())
    .sort();
  if (!found.length) fail(`no .js/.mjs/.cjs files under ${show(dir)}; nothing to check.`);
  files.push(...found);
}

for (const file of files) {
  const res = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (res.error) {
    fail(`could not run node --check on ${show(file)}: ${res.error.message}`);
  } else if (res.status !== 0) {
    fail(show(file), (res.stderr || '').trim());
  }
}

if (failed) process.exit(1);

console.log(`OK   syntax: ${files.length} file(s) under ${dirs.map(show).join(', ')} parse (node --check)`);
