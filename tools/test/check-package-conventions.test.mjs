// Smoke test for tools/check-package-conventions.mjs (issue #7).
//
// npm provenance rejects a publish whose package.json has no "repository.url"
// (E422), after the release is already tagged. The conventions check runs in
// the gate and before publishing, so it must fail on a missing URL.
//
// Run: npm run test:tools
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../check-package-conventions.mjs', import.meta.url));
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const rootPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

let scratch;

// Runs the checker in <scratch>/<name>/ on the repo's package.json, changed by
// `edit`, so a failure can only come from that change.
function check(name, edit) {
  const dir = join(scratch, name);
  mkdirSync(dir);
  const pkg = structuredClone(rootPkg);
  edit(pkg);
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg, null, 2));
  const r = spawnSync(process.execPath, [cli], { cwd: dir, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'check-package-conventions-'));
});

after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

test('passes on the repository\'s package.json', () => {
  const r = spawnSync(process.execPath, [cli], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  assert.match(r.stdout, /^package\.json conventions OK$/m);
});

for (const [name, edit] of [
  ['no repository', (pkg) => { delete pkg.repository; }],
  ['repository without url', (pkg) => { pkg.repository = { type: 'git' }; }],
  ['blank repository.url', (pkg) => { pkg.repository.url = '  '; }],
]) {
  test(`fails on ${name}`, () => {
    const r = check(name.replaceAll(' ', '-').replaceAll('.', '-'), edit);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^ - missing "repository\.url" \(npm provenance rejects the publish without it\)/m);
    assert.doesNotMatch(r.out, /conventions OK/);
  });
}
