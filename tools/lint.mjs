#!/usr/bin/env node
//
// Run bpmnlint, with the repo's .bpmnlintrc, over every diagram under a
// directory: `npm run lint:valid` (examples/valid/) and the raw
// `npm run lint:invalid` (examples/invalid/).
//
// The diagrams are found with the discovery rule all checks share
// (tools/lib/diagrams.mjs) and given to bpmnlint as a list of files, not as a
// glob for bpmnlint to expand its own way: its glob matches ".bpmn" only in
// lowercase, so it would skip a diagram that the round-trip checks.
//
// Exit code: bpmnlint's (0 = no error). 1 without running bpmnlint if the
// directory does not exist or holds no diagram. bpmnlint on a glob that matches
// nothing lints nothing and exits 0, so an empty or moved examples/valid/ used
// to pass.
//
// Usage: node tools/lint.mjs <dir>
// Requires a prior `npm install`.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { DiagramsError, findDiagrams } from './lib/diagrams.mjs';

const args = process.argv.slice(2);
if (args.length !== 1 || args[0].startsWith('-')) {
  console.error('usage: node tools/lint.mjs <dir>');
  process.exit(2);
}
const [dir] = args;

let files;
try {
  files = findDiagrams(dir);
} catch (err) {
  if (!(err instanceof DiagramsError)) throw err;
  console.error(`FAIL lint: ${err.message}`);
  process.exit(1);
}
if (!files.length) {
  console.error(`FAIL lint: no diagram (*.bpmn) under ${dir}/, so there is nothing to lint.`);
  process.exit(1);
}

let bin;
try {
  bin = createRequire(import.meta.url).resolve('bpmnlint/bin/bpmnlint.js');
} catch {
  console.error("FAIL lint: bpmnlint is not installed. Run 'npm install' first.");
  process.exit(1);
}

console.log(`bpmnlint: ${files.length} diagram(s) under ${dir}/`);
files.forEach((f) => console.log(`  ${f}`));
const res = spawnSync(process.execPath, [bin, ...files], { stdio: 'inherit' });
if (res.error) {
  console.error(`FAIL lint: could not run bpmnlint: ${res.error.message}`);
  process.exit(1);
}
process.exit(res.status ?? 1);
