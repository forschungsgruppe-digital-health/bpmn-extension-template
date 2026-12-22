// Guard for the JSON files Release Please rewrites.
//
// On every release, Release Please parses each JSON file it updates, sets the
// version and writes the whole file back with JSON.stringify, indented with the
// file's own indent (its jsonStringify keeps only the text before the first "{"
// and after the last "}"). A file in any other layout, such as an array or an
// object kept on one line, therefore comes back reformatted as a whole: the
// release PR changes far more than the version, and every one of those lines
// has to be merged back into `dev` afterwards (see "Bringing dev into main" in
// CONTRIBUTING.md). This test fails while one of these files is not already in
// the layout Release Please writes:
//
// - package.json and package-lock.json of each package with the node release
//   type (here the root), and the manifest, .release-please-manifest.json;
// - every "extra-files" entry of type "json" in release-please-config.json
//   (the lint plugin's package.json, the moddle descriptor).
//
// An extra-files entry given as a plain path (the XSD) is updated in place at
// its x-release-please-version marker and keeps its layout, so it is not
// checked. A listed file that does not exist is left to `npm run versions`.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { ROOT } from '../lib/config.mjs';

const CONFIG = 'release-please-config.json';
const DEFAULT_MANIFEST = '.release-please-manifest.json';

// How to rewrite a file in that layout (two-space indent, as in this
// repository); the data does not change.
const FIX =
  'node -e \'const fs=require("fs"),f=process.argv[1];' +
  'fs.writeFileSync(f,JSON.stringify(JSON.parse(fs.readFileSync(f,"utf8")),null,2)+"\\n")\'';

/**
 * The text Release Please writes for `text` when it leaves every value as it
 * is: the parsed data through JSON.stringify, indented with the file's indent
 * unit, with the text before the first "{" and after the last "}" kept. The
 * unit is the indentation of the first indented line; for a file already in
 * this layout that is the unit Release Please detects (detect-indent), so
 * `releasePleaseLayout(text) === text` holds exactly for the files Release
 * Please would only change at the version.
 */
function releasePleaseLayout(text) {
  const data = JSON.parse(text);
  const indent = /^([ \t]+)\S/m.exec(text.trim())?.[1] ?? '';
  return text.slice(0, text.indexOf('{')) + JSON.stringify(data, null, indent) + text.slice(text.lastIndexOf('}') + 1);
}

// The JSON files a release rewrites, relative to the repository root.
function rewrittenFiles(root = ROOT) {
  const config = JSON.parse(readFileSync(join(root, CONFIG), 'utf8'));
  const files = new Set([config['manifest-file'] ?? DEFAULT_MANIFEST]);
  for (const [dir, pkg] of Object.entries(config.packages ?? {})) {
    if ((pkg['release-type'] ?? config['release-type']) === 'node') {
      files.add(posix.join(dir, 'package.json'));
      files.add(posix.join(dir, 'package-lock.json'));
    }
    for (const entry of pkg['extra-files'] ?? []) {
      if (entry && typeof entry === 'object' && entry.type === 'json') files.add(posix.join(dir, entry.path));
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
  // the file's own indent unit is kept
  const tabs = '{\n\t"version": "0.1.0",\n\t"o": {\n\t\t"k": 1\n\t}\n}';
  assert.equal(releasePleaseLayout(tabs), tabs);
  const four = '{\n    "version": "0.1.0"\n}\n';
  assert.equal(releasePleaseLayout(four), four);
  // a file on one line stays on one line, spaces after ":" are dropped
  assert.equal(releasePleaseLayout('{"a":1}\n'), '{"a":1}\n');
  assert.notEqual(releasePleaseLayout('{ "a": 1 }\n'), '{ "a": 1 }\n');
});

test(`the JSON files a release rewrites include the root package and every json extra-file of ${CONFIG}`, () => {
  const files = rewrittenFiles();
  for (const file of ['package.json', 'package-lock.json', DEFAULT_MANIFEST]) {
    assert.ok(files.includes(file), `${file} is missing from ${files.join(', ')}`);
  }
  const config = JSON.parse(readFileSync(join(ROOT, CONFIG), 'utf8'));
  const jsonExtras = (config.packages?.['.']?.['extra-files'] ?? []).filter((e) => e?.type === 'json');
  assert.ok(jsonExtras.length > 0, `${CONFIG} lists no extra-files entry of type "json"`);
});

for (const file of rewrittenFiles()) {
  test(`${file} is in the JSON layout Release Please writes`, () => {
    const text = readFileSync(join(ROOT, file), 'utf8');
    assert.equal(
      text,
      releasePleaseLayout(text),
      `${file} is not in the layout Release Please writes it in, so the next release PR would reformat ` +
        'the whole file instead of changing only its version (see "Bringing dev into main" in ' +
        `CONTRIBUTING.md). Rewrite it in that layout, which keeps the data:\n  ${FIX} ${file}`
    );
  });
}
