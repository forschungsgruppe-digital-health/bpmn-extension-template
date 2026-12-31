// Two lists in package.json are a promise, and each has a page that documents it:
//
//   - `scripts.validate` runs the checks of the table in docs/validation.md, in
//     that order. CI runs only this script, so a check that drops out of it no
//     longer runs anywhere.
//   - `exports` of the released package has the import paths of the table in
//     docs/usage.md. A path that drops out breaks applications with
//     ERR_PACKAGE_PATH_NOT_EXPORTED.
//
// A repository created from the template may delete either page; its test is
// skipped then.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { releasePackagePath } from '../lib/versions.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const needs = (page) => ({ skip: !existsSync(join(ROOT, page)) && `no ${page}` });

test('validate runs the documented checks, in that order', needs('docs/validation.md'), () => {
  const { scripts } = JSON.parse(read('package.json'));
  // A row of the table: | Name | `npm run <check>` | Fails if ... |
  const rows = [...read('docs/validation.md').matchAll(/^\| [^|]+ \| `npm run ([\w:-]+)` \|/gm)];
  assert.ok(rows.length > 10, 'the table of the checks was not found in docs/validation.md');
  assert.deepEqual(
    scripts.validate.split(' && '),
    rows.map(([, check]) => `npm run ${check}`),
    '"validate" in package.json and the table in docs/validation.md differ'
  );
  for (const [, check] of rows) {
    assert.ok(scripts[check], `package.json has no script "${check}"`);
  }
});

test('exports has the documented import paths', needs('docs/usage.md'), () => {
  const released = releasePackagePath({ root: ROOT });
  assert.equal(released.problem, undefined);
  const { name, exports } = JSON.parse(read(join(released.path, 'package.json')));
  // A row of the table: | `<package>[/<path>]` | Use it for ... |
  const paths = [...read('docs/usage.md').matchAll(/^\| `([^`]+)` \|/gm)]
    .map(([, path]) => path)
    .filter((path) => path === name || path.startsWith(`${name}/`));
  assert.ok(paths.length > 0, `no import path of ${name} was found in docs/usage.md`);
  assert.deepEqual(
    Object.keys(exports).sort(),
    paths.map((path) => `.${path.slice(name.length)}`).sort(),
    '"exports" in package.json and the table in docs/usage.md differ'
  );
  if ('./xsd' in exports) {
    assert.match(String(exports['./xsd']), /\.xsd$/, '"./xsd" must point to an XML Schema');
  }
});
