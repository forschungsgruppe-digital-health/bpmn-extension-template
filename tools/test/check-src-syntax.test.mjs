// Smoke test for tools/check-src-syntax.mjs (issue #16).
//
// The checker must parse every script under the given directories, including
// files nothing imports (they still ship in the npm package), and must not pass
// vacuously when a directory is missing or holds no script.
//
// Run: npm run test:tools
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../check-src-syntax.mjs', import.meta.url));

let scratch;

// Builds <scratch>/<name>/ and returns <name>: the CLI runs with cwd = scratch,
// so relative paths keep its output stable (macOS resolves /var to /private/var).
function tree(name, files) {
  const dir = join(scratch, name);
  mkdirSync(dir);
  // Parse .js as ES modules, as the package root ("type": "module") does.
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return name;
}

function run(args) {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: scratch, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'check-src-syntax-'));
});

after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

test('passes when every script parses, without resolving imports', () => {
  const dir = tree('clean', {
    'index.js': "import x from 'no-such-package';\nexport default x;\n",
    'nested/Provider.mjs': 'export const answer = 42;\n',
    'nested/legacy.cjs': 'module.exports = {};\n',
    'README.md': 'not a script ((\n',
  });
  const r = run([dir]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK {3}syntax: 3 file\(s\) under clean /m);
});

test('fails on a syntax error in a file nothing imports', () => {
  const dir = tree('broken', {
    'index.js': 'export default {};\n',
    'unused/Broken.js': 'export function (\n',
  });
  const r = run([dir]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL syntax: broken[/\\]unused[/\\]Broken\.js$/m);
  assert.match(r.out, /SyntaxError/);
});

test('fails on a directory without scripts', () => {
  const dir = tree('empty', { 'notes.txt': 'nothing to parse\n' });
  const r = run([dir]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL syntax: no \.js\/\.mjs\/\.cjs files under empty;/m);
});

test('fails on a missing directory', () => {
  const r = run(['does-not-exist']);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL syntax: no such directory: does-not-exist\./m);
});

test('checks extension/src by default, from any working directory', () => {
  // Pass/fail of the real module is the src:syntax gate's job; here we only
  // require that the default target was checked and the exit code matches.
  const r = run([]);
  assert.match(r.out, /^(OK {3}|FAIL )syntax: /m, `no verdict:\n${r.out}`);
  assert.match(r.out, /extension[/\\]src/);
  assert.equal(r.code, /^OK {3}syntax: /m.test(r.out) ? 0 : 1, r.out);
});
