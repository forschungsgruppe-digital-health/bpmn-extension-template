#!/usr/bin/env node
//
// Version-consistency check (ADR-0001): every file that carries the package
// release version must carry the SAME version.
//
// Release Please writes the version into these places in one release PR:
//   - .release-please-manifest.json ["."]  and  package.json "version"
//     (the node release type),
//   - the lint plugin's package.json "version" and the moddle descriptor's
//     "version" (json updaters under extra-files in release-please-config.json),
//   - the line marked x-release-please-version in the generated XSD (generic
//     updater; `npm run xsd:gen` copies the descriptor's version onto it).
// Release Please only logs a file it cannot find and carries on, so a stale or
// missing extra-files entry leaves that file at the old version without any
// error. For the lint plugin that is worse than a wrong number: the publish job
// publishes it with the version in its own package.json and skips a version
// that is already on npm, so no new plugin would be published at all. The
// drift guard (`npm run xsd:gen:check`) catches only an XSD that no longer
// matches the descriptor; it reads no other version. This check
// compares all five against the manifest, the release Release Please tracks,
// and fails on any difference. It runs in `npm run validate`, so on every PR,
// and in release-please.yml's `verify` job, before anything is tagged or
// published.
//
// It only reads. It never repairs a value: Release Please owns all of them
// (see CONTRIBUTING.md, How a release happens).
//
// Not covered, on purpose: the namespace `uri` (the data-format version,
// changed by hand only) and demo/package.json (private, never published).
//
// Usage: node tools/check-versions.mjs [--root <dir>]   (default: the repository root)
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The manifest first: it is the reference the other files are compared with.
// If you rename or move one of these files, or another file starts carrying the
// release version, change this list and the extra-files in
// release-please-config.json together.
const MANIFEST = '.release-please-manifest.json';
const JSON_SOURCES = [
  { file: 'package.json', key: 'version' },
  { file: 'extension/lint/bpmnlint-plugin-myext/package.json', key: 'version' },
  { file: 'extension/model/myExtension.json', key: 'version' }
];
const MARKED_SOURCES = ['extension/model/myExtension.xsd'];

const MARKER = 'x-release-please-version';
// semver.org's official pattern: the manifest must hold a full SemVer.
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;
// On a marked line, Release Please's generic updater replaces the first
// MAJOR.MINOR.PATCH (with any pre-release and build part), so that is the
// version the line carries. Read it with every character SemVer allows there,
// hyphens included. Release Please's own pattern stops at a hyphen inside a
// pre-release, so it would read a correct "1.0.0-alpha-1" as "1.0.0-alpha".
const LINE_VERSION = /\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?/;

const USAGE = 'usage: node tools/check-versions.mjs [--root <dir>]';
const args = process.argv.slice(2);
let root = fileURLToPath(new URL('..', import.meta.url));
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--root' && i + 1 < args.length) root = resolve(args[++i]);
  else {
    console.error(`error: unexpected argument "${args[i]}"\n${USAGE}`);
    process.exit(2);
  }
}

const problems = [];
// { where, version } for every place a version was read from.
const found = [];

function read(file) {
  try {
    return readFileSync(join(root, file), 'utf8');
  } catch (err) {
    problems.push(
      `cannot read ${file} (${err.code || err.message}). If you renamed or moved it, ` +
        'update the list at the top of tools/check-versions.mjs and its extra-files entry ' +
        'in release-please-config.json.'
    );
    return null;
  }
}

function readJson(file) {
  const text = read(file);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch (err) {
    problems.push(`${file} is not valid JSON: ${err.message}`);
    return null;
  }
}

function jsonVersion(file, key, label) {
  const data = readJson(file);
  if (data === null) return;
  const value = data && typeof data === 'object' ? data[key] : undefined;
  if (typeof value !== 'string') {
    problems.push(`${file}: no ${label} string (found ${JSON.stringify(value) ?? 'nothing'}).`);
    return;
  }
  found.push({ where: `${file} ${label}`, version: value });
}

// The reference.
jsonVersion(MANIFEST, '.', '"."');
const reference = found[0];
if (reference && !SEMVER.test(reference.version)) {
  problems.push(`${MANIFEST} "." is "${reference.version}", which is not a SemVer version.`);
}

for (const { file, key } of JSON_SOURCES) jsonVersion(file, key, `"${key}"`);

for (const file of MARKED_SOURCES) {
  const text = read(file);
  if (text === null) continue;
  let marked = 0;
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.includes(MARKER)) return;
    marked++;
    const match = line.match(LINE_VERSION);
    if (match) found.push({ where: `${file}:${i + 1} (${MARKER})`, version: match[0] });
    else problems.push(`${file}:${i + 1} is marked ${MARKER} but holds no version.`);
  });
  if (!marked) {
    problems.push(
      `${file} has no line marked ${MARKER}, so Release Please cannot update its version. ` +
        'Regenerate it with "npm run xsd:gen" (the descriptor needs a "version").'
    );
  }
}

const mismatched = reference ? found.filter((f) => f.version !== reference.version) : [];

if (problems.length || mismatched.length) {
  for (const p of problems) console.error(`FAIL versions: ${p}`);
  if (mismatched.length) {
    console.error(
      `FAIL versions: ${mismatched.length} place(s) differ from ${MANIFEST}, ` +
        'the release Release Please tracks (ADR-0001: one version across all artifacts):'
    );
    const width = Math.max(...found.map((f) => f.version.length));
    for (const f of found) {
      const note = f === reference ? '   (reference)' : f.version !== reference.version ? '   <- differs' : '';
      console.error(`     ${f.version.padEnd(width)}  ${f.where}${note}`);
    }
    console.error(
      '     Release Please sets all of these in one release PR. A place that differs was missed by an\n' +
        '     updater (check its extra-files entry in release-please-config.json) or edited by hand.\n' +
        '     Do not edit a version just to make this check pass; see CONTRIBUTING.md, How a release happens.'
    );
  }
  process.exit(1);
}

console.log(`OK   versions: ${reference.version} in all ${found.length} places that carry the release version:`);
for (const f of found) console.log(`     ${f.where}`);
