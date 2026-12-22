#!/usr/bin/env node
//
// Version-consistency check (ADR-0001): every file that carries the package
// release version must carry the SAME version.
//
// Release Please writes the version into these places in one release PR:
//   - .release-please-manifest.json ["."], package.json "version", and
//     "version" and packages[""].version in package-lock.json (the node
//     release type),
//   - the lint plugin's package.json "version", the moddle descriptor's
//     "version" and the lint plugin's workspace entry in package-lock.json
//     (json updaters under extra-files in release-please-config.json),
//   - the line marked x-release-please-version in the generated XSD (generic
//     updater; `npm run xsd:gen` copies the descriptor's version onto it).
// Release Please only logs a file it cannot find and carries on, so a stale or
// missing extra-files entry leaves that file at the old version without any
// error. For the lint plugin that is worse than a wrong number: the publish job
// publishes it with the version in its own package.json and skips a version
// that is already on npm, so no new plugin would be published at all. The
// drift guard (`npm run xsd:gen:check`) catches only an XSD that no longer
// matches the descriptor; it reads no other version. Nor does npm: `npm ci`
// installs a lockfile whose workspace entry holds an old version without a
// word, and the next `npm install` rewrites it in some unrelated PR. This check
// compares all eight against the manifest, the release Release Please tracks,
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
const PLUGIN_DIR = 'extension/lint/bpmnlint-plugin-myext';
const LOCKFILE = 'package-lock.json';
// `path`: the keys that lead to the version inside the file.
const JSON_SOURCES = [
  { file: 'package.json', path: ['version'] },
  { file: `${PLUGIN_DIR}/package.json`, path: ['version'] },
  { file: 'extension/model/myExtension.json', path: ['version'] },
  // The committed lockfile (CONTRIBUTING.md, Lockfile): its root, the root
  // package and the lint plugin's workspace entry.
  { file: LOCKFILE, path: ['version'] },
  { file: LOCKFILE, path: ['packages', '', 'version'] },
  { file: LOCKFILE, path: ['packages', PLUGIN_DIR, 'version'] }
];
// What to do about a file that is missing or lacks a version, where the
// default advice (a renamed file, a stale list) does not fit.
const HINTS = {
  [LOCKFILE]:
    'Run "npm install" (on the Node version in .nvmrc) and commit the package-lock.json it writes ' +
    '(CONTRIBUTING.md, Lockfile).'
};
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
      `cannot read ${file} (${err.code || err.message}). ` +
        (HINTS[file] ??
          'If you renamed or moved it, update the list at the top of tools/check-versions.mjs and ' +
            'its extra-files entry in release-please-config.json.')
    );
    return null;
  }
}

// Each file is read and parsed once, however many versions it carries, so a
// missing or broken file is reported once.
const parsed = new Map();
function readJson(file) {
  if (parsed.has(file)) return parsed.get(file);
  let data = null;
  const text = read(file);
  if (text !== null) {
    try {
      data = JSON.parse(text);
    } catch (err) {
      problems.push(`${file} is not valid JSON: ${err.message}`);
    }
  }
  parsed.set(file, data);
  return data;
}

// ['version'] -> "version"; ['packages', '', 'version'] -> packages[""].version
function pathLabel(path) {
  if (path.length === 1) return JSON.stringify(path[0]);
  const inner = path.slice(1, -1).map((key) => `[${JSON.stringify(key)}]`).join('');
  return `${path[0]}${inner}.${path.at(-1)}`;
}

function jsonVersion(file, path) {
  const label = pathLabel(path);
  const data = readJson(file);
  if (data === null) return;
  let value = data;
  for (const key of path) value = value && typeof value === 'object' ? value[key] : undefined;
  if (typeof value !== 'string') {
    const hint = HINTS[file] ? ` ${HINTS[file]}` : '';
    problems.push(`${file}: no ${label} string (found ${JSON.stringify(value) ?? 'nothing'}).${hint}`);
    return;
  }
  found.push({ where: `${file} ${label}`, version: value });
}

// The reference.
jsonVersion(MANIFEST, ['.']);
const reference = found[0];
if (reference && !SEMVER.test(reference.version)) {
  problems.push(`${MANIFEST} "." is "${reference.version}", which is not a SemVer version.`);
}

for (const { file, path } of JSON_SOURCES) jsonVersion(file, path);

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
