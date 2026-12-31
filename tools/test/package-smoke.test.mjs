// The package smoke test (tools/package-smoke.mjs) is only ever run on a
// healthy package, where it passes. These tests feed it a broken one: each case
// copies what the script reads into a scratch directory, with node_modules
// linked, breaks one file there, and runs the script in the copy.
//
// The first and the last case stop before anything is installed. The other two
// install packages, so they need the npm registry or a warm npm cache, as
// `npm run package:smoke` does.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ownLintPlugin } from '../lib/lint-plugins.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const { exports = {} } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

const PARTS = [
  '.bpmnlintrc', 'LICENSE', 'README.md', 'package.json', 'release-please-config.json',
  'demo/package.json', 'examples', 'extension', 'tools'
];

// Run the script on a copy of the repository in which `change` rewrote `file`.
function smoke(t, file, change, args = []) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'smoke-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const part of PARTS) cpSync(join(ROOT, part), join(dir, part), { recursive: true });
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'junction');

  const text = readFileSync(join(dir, file), 'utf8');
  const changed = change(text);
  assert.notEqual(changed, text, `${file} was not changed: the test no longer fits it`);
  writeFileSync(join(dir, file), changed);

  return spawnSync(process.execPath, [join(dir, 'tools/package-smoke.mjs'), ...args], {
    cwd: dir, encoding: 'utf8'
  });
}

function assertFails({ status, stdout, stderr }, message) {
  assert.match(stderr, message, stdout + stderr);
  assert.match(stderr, /^FAIL package smoke test: /m);
  assert.equal(status, 1);
}

test('fails on an entry of exports that is not in the package', (t) => {
  const target = exports['./moddle'];
  assert.equal(typeof target, 'string', 'the test needs the entry "./moddle"');
  const result = smoke(t, 'package.json', (text) => text.replace(
    `"./moddle": "${target}"`, '"./moddle": "./extension/model/no-such-file.json"'
  ));
  assertFails(result, /exports\["\.\/moddle"\] -> \.\/extension\/model\/no-such-file\.json is not in the tarball/);
});

// Without a properties panel, the package has no optional peer to import.
test('fails on a main entry that imports an optional peer', {
  skip: !exports['./properties-panel'] && 'the package has no entry "./properties-panel"'
}, (t) => {
  const result = smoke(t, 'extension/src/index.js',
    (text) => `import '@bpmn-io/properties-panel';\n${text}`);
  assertFails(result, /imports an optional peer/);
});

test('fails on a packed lint plugin that reports something else than the repository', (t) => {
  // The copy packs its own plugin, and its own lint run loads the plugin of
  // this repository through the linked node_modules.
  const { dir } = ownLintPlugin({ root: ROOT });
  const result = smoke(t, join(dir, 'rules/annotation-requires-category.js'),
    (text) => text.replace('is missing a "category" attribute', 'has no "category" attribute'));
  assertFails(result, /reports something else on examples\/invalid\/ than in the repo/);
});

test('--lowest fails on a peer range that names no version', (t) => {
  const result = smoke(t, 'package.json',
    (text) => text.replace(/("peerDependencies": \{\s*"bpmn-js": )"[^"]+"/, '$1"*"'), ['--lowest']);
  assertFails(result, /--lowest: "bpmn-js" has no peer range with a version/);
});
