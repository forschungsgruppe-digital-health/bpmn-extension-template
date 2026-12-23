// Release Please writes each JSON file it changes back as a whole, with
// JSON.stringify and the file's own indent. A file in another layout, for example
// with an array on one line, would change in many more lines than the version, and
// all of them would have to be merged back into `dev`. So these files must already
// have that layout: package.json, package-lock.json, the manifest and every JSON
// file in "extra-files".
//
// The XSD is not checked: Release Please changes only its marked line. A file that
// does not exist is reported by `npm run versions`. Line endings do not count,
// because Git may check the files out with CRLF on Windows.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { ROOT } from '../lib/config.mjs';

const CONFIG = 'release-please-config.json';
const MANIFEST = '.release-please-manifest.json';
// Files the node release type writes back through JSON.stringify.
const NODE_FILES = ['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'samples/package.json'];

// How to rewrite a file in that layout (two-space indent, as in this
// repository); the data does not change.
const FIX =
  'node -e \'const fs=require("fs"),f=process.argv[1];' +
  'fs.writeFileSync(f,JSON.stringify(JSON.parse(fs.readFileSync(f,"utf8")),null,2)+"\\n")\'';

/**
 * The text Release Please writes for `text` when it leaves every value as it
 * is: the parsed data through JSON.stringify, indented with the file's indent
 * unit, with the text before the first "{" and after the last "}" kept. The
 * unit is the indentation of the first indented line, which for a file in
 * this layout is the unit Release Please detects (detect-indent), for a tab
 * and for two or more spaces. A one-space unit is not accepted: detect-indent
 * reads some such files as indented by two spaces, so the expected text then
 * uses two.
 */
function releasePleaseLayout(text) {
  const data = JSON.parse(text);
  const found = /^([ \t]+)\S/m.exec(text.trim())?.[1] ?? '';
  const indent = found === ' ' ? '  ' : found;
  return text.slice(0, text.indexOf('{')) + JSON.stringify(data, null, indent) + text.slice(text.lastIndexOf('}') + 1);
}

// The file as Release Please reads it: the committed text, which is LF.
const committedText = (text) => text.replace(/\r\n/g, '\n');

// A path in release-please-config.json, relative to the repository root.
const releasePath = (dir, path) => posix.join(dir, path.replace(/^\/+/, '').replace(/\/+$/, ''));

// The JSON files a release rewrites, relative to the repository root.
function rewrittenFiles(root = ROOT) {
  const config = JSON.parse(readFileSync(join(root, CONFIG), 'utf8'));
  const files = new Set([MANIFEST]);
  for (const [dir, pkg] of Object.entries(config.packages ?? {})) {
    if ((pkg?.['release-type'] ?? config['release-type'] ?? 'node') === 'node') {
      for (const file of NODE_FILES) files.add(releasePath(dir, file));
    }
    const extra = pkg?.['extra-files'] ?? config['extra-files'] ?? [];
    for (const entry of Array.isArray(extra) ? extra : []) {
      if (typeof entry === 'string' && entry.endsWith('.json')) files.add(releasePath(dir, entry));
      else if (entry && typeof entry === 'object' && entry.type === 'json' && typeof entry.path === 'string') {
        files.add(releasePath(dir, entry.path));
      }
    }
  }
  return [...files].filter((file) => existsSync(join(root, file)));
}

test('releasePleaseLayout matches what Release Please writes', () => {
  const canonical = '{\n  "version": "0.1.0",\n  "list": [\n    "a"\n  ],\n  "empty": []\n}\n';
  assert.equal(releasePleaseLayout(canonical), canonical);
  // an array kept on one line comes back expanded
  const inline = '{\n  "version": "0.1.0",\n  "list": ["a"]\n}\n';
  assert.notEqual(releasePleaseLayout(inline), inline);
  assert.equal(releasePleaseLayout(inline), '{\n  "version": "0.1.0",\n  "list": [\n    "a"\n  ]\n}\n');
  // the file's own indent unit is kept: a tab, four spaces
  const tabs = '{\n\t"version": "0.1.0",\n\t"o": {\n\t\t"k": 1\n\t}\n}';
  assert.equal(releasePleaseLayout(tabs), tabs);
  const four = '{\n    "version": "0.1.0"\n}\n';
  assert.equal(releasePleaseLayout(four), four);
  // a one-space unit is not accepted (detect-indent may read it as two)
  const one = '{\n "version": "0.1.0",\n "o": {\n  "k": 1\n }\n}\n';
  assert.notEqual(releasePleaseLayout(one), one);
  // a file on one line stays on one line, spaces after ":" are dropped
  assert.equal(releasePleaseLayout('{"a":1}\n'), '{"a":1}\n');
  assert.notEqual(releasePleaseLayout('{ "a": 1 }\n'), '{ "a": 1 }\n');
  // a CRLF checkout of a file in this layout is not a layout problem
  const crlf = canonical.replace(/\n/g, '\r\n');
  assert.notEqual(releasePleaseLayout(crlf), crlf);
  assert.equal(releasePleaseLayout(committedText(crlf)), committedText(crlf));
});

test(`the JSON files a release rewrites include the root package and every JSON extra-file of ${CONFIG}`, () => {
  const files = rewrittenFiles();
  for (const file of ['package.json', 'package-lock.json', MANIFEST]) {
    assert.ok(files.includes(file), `${file} is missing from ${files.join(', ')}`);
  }
  const config = JSON.parse(readFileSync(join(ROOT, CONFIG), 'utf8'));
  const extra = config.packages?.['.']?.['extra-files'] ?? config['extra-files'] ?? [];
  const jsonExtras = extra.filter((e) => e?.type === 'json' || (typeof e === 'string' && e.endsWith('.json')));
  assert.ok(jsonExtras.length > 0, `${CONFIG} lists no JSON extra-files entry`);
  for (const e of jsonExtras) {
    const file = releasePath('.', typeof e === 'string' ? e : e.path);
    if (existsSync(join(ROOT, file))) assert.ok(files.includes(file), `${file} is missing from ${files.join(', ')}`);
  }
});

for (const file of rewrittenFiles()) {
  test(`${file} is in the JSON layout Release Please writes`, () => {
    const text = committedText(readFileSync(join(ROOT, file), 'utf8'));
    assert.equal(
      text,
      releasePleaseLayout(text),
      `${file} is not in the layout Release Please writes it in, so the next release PR would reformat ` +
        'the whole file instead of changing only its version. ' +
        `Rewrite it in that layout, which keeps the data:\n  ${FIX} ${file}`
    );
  });
}
