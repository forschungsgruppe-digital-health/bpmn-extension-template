#!/usr/bin/env node
//
// Version-consistency check (ADR-0001): every file that carries the package
// release version must carry the SAME version, and Release Please must be set
// up to bump every one of them.
//
// Release Please writes the version into these places in one release PR:
//   - .release-please-manifest.json ["."], package.json "version", and
//     "version" and packages[""].version in package-lock.json (the node
//     release type),
//   - every "extra-files" entry of the "." package in
//     release-please-config.json: json updaters (the lint plugin's
//     package.json, its workspace entry in package-lock.json, the moddle
//     descriptor's "version") and generic updaters (the line marked
//     x-release-please-version in the generated XSD, which `npm run xsd:gen`
//     copies from the descriptor's version).
// This check reads the files to compare from that same extra-files list, so it
// sees exactly what Release Please updates, and nothing in this file names a
// descriptor, an XSD or a plugin directory.
//
// Release Please only logs an extra-files path it cannot find and carries on,
// so a stale entry (a file renamed or moved, the entry left behind) leaves that
// file at the old version without any error. For the lint plugin that is worse
// than a wrong number: `npm run publish:check` stops a release whose plugin
// has another version than the main package, and the publish jobs skip a
// version that is already in a registry, so no new plugin would be published
// at all. This check therefore fails
//   - on an extra-files path that does not exist, and
//   - on a file that carries the release version but is not in extra-files:
//     every descriptor of this repository that .bpmnlintrc registers under
//     "moddleExtensions" (tools/lib/config.mjs) as a json updater with
//     "jsonpath": "$.version", the XSD generated next to it (<name>.xsd) as a
//     generic updater, and for every published (not private) lint-plugin
//     workspace (tools/lib/lint-plugins.mjs) its package.json ("$.version")
//     and its entry in package-lock.json ("$.packages['<dir>'].version") as
//     json updaters.
// Both catch a rename or a move on the PR that makes it, not only when the
// next release PR leaves a file behind. An entry is read the way Release
// Please reads it (a plain .json path is a json updater on "$.version", an
// object needs a "type"), and an entry this check cannot read the same way
// (a glob, another updater type, a path Release Please rejects or cannot
// find) fails instead of being skipped.
//
// Then it compares every version it read with the manifest, the release
// Release Please tracks, and fails on any difference. The drift guard
// (`npm run xsd:gen:check`) catches only an XSD that no longer matches the
// descriptor; it reads no other version. Nor does npm: `npm ci` installs a
// lockfile whose workspace entry holds an old version without a word, and the
// next `npm install` rewrites it in some unrelated PR. This check runs in
// `npm run validate`, so on every PR, and in release-please.yml's `verify`
// job, before anything is tagged or published.
//
// It only reads. It never repairs a value: Release Please owns all of them
// (see CONTRIBUTING.md, How a release happens).
//
// Not covered, on purpose: the namespace `uri` (the data-format version,
// changed by hand only) and demo/package.json (private, never published).
//
// Usage: node tools/check-versions.mjs [--root <dir>]   (default: the repository root)
import { existsSync, readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, LINT_CONFIG, loadDescriptors } from './lib/config.mjs';
import { lintPluginWorkspaces } from './lib/lint-plugins.mjs';

// The manifest first: it is the reference the other files are compared with.
const MANIFEST = '.release-please-manifest.json';
const RELEASE_CONFIG = 'release-please-config.json';
const LOCKFILE = 'package-lock.json';
// What to do about a file that is missing or lacks a version, where the
// default advice (a renamed file, a stale entry) does not fit.
const HINTS = {
  [LOCKFILE]:
    'Run "npm install" (on the Node version in .nvmrc) and commit the package-lock.json it writes ' +
    '(CONTRIBUTING.md, Lockfile).'
};
// The one Release Please package (component) of this repository: the root.
const PACKAGE = '.';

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
// The jsonpath forms read here: "$" followed by .key, ['key'] or ["key"]
// steps, e.g. "$.version" or "$.packages['extension/lint/x'].version".
const JSONPATH_STEP = /\.([A-Za-z_$][\w$-]*)|\['([^'\\]*)'\]|\["([^"\\]*)"\]/y;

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
    problems.push(`cannot read ${file} (${err.code || err.message}).${HINTS[file] ? ` ${HINTS[file]}` : ''}`);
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

// "$.version" -> ["version"]; "$.packages['a/b'].version" -> ["packages", "a/b", "version"];
// null for any other form.
function jsonpathKeys(jsonpath) {
  if (typeof jsonpath !== 'string' || !jsonpath.startsWith('$')) return null;
  const keys = [];
  JSONPATH_STEP.lastIndex = 1;
  while (JSONPATH_STEP.lastIndex < jsonpath.length) {
    const m = JSONPATH_STEP.exec(jsonpath);
    if (!m) return null;
    keys.push(m[1] ?? m[2] ?? m[3]);
  }
  return keys.length ? keys : null;
}

// ['version'] -> "version"; ['packages', '', 'version'] -> packages[""].version
function pathLabel(keys) {
  if (keys.length === 1) return JSON.stringify(keys[0]);
  const inner = keys.slice(1, -1).map((key) => `[${JSON.stringify(key)}]`).join('');
  return `${keys[0]}${inner}.${keys.at(-1)}`;
}

// The version at `keys` in a JSON file.
function jsonVersion(file, keys) {
  const label = pathLabel(keys);
  const data = readJson(file);
  if (data === null) return;
  let value = data;
  for (const key of keys) value = value && typeof value === 'object' ? value[key] : undefined;
  if (typeof value !== 'string') {
    const hint = HINTS[file] ? ` ${HINTS[file]}` : '';
    problems.push(`${file}: no ${label} string (found ${JSON.stringify(value) ?? 'nothing'}).${hint}`);
    return;
  }
  found.push({ where: `${file} ${label}`, version: value });
}

function markedVersions(file) {
  const text = read(file);
  if (text === null) return;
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
        (/\.xsd$/i.test(file)
          ? 'Regenerate it with "npm run xsd:gen" (the descriptor needs a "version").'
          : `Mark the line that holds the version with a "${MARKER}" comment.`)
    );
  }
}

// Release Please looks an extra-files path up in the repository as written
// (addPath in its src/strategies/base.ts). For the root package it drops
// leading and trailing slashes, and it stops with "illegal pathing
// characters" on a "." or ".." segment or a leading "~". It resolves neither a
// backslash nor an empty segment, so it never finds a file under such a path.
const ILLEGAL_PATH = /((^|\/)\.{1,2}|^~|^\/*)+\//;

// The path Release Please looks up for `raw`, or null after recording why it
// cannot use it.
function releasePath(raw, at) {
  const path = raw.replace(/^\/+/, '');
  const trimmed = path.replace(/\/+$/, '');
  if (ILLEGAL_PATH.test(path) || raw.includes('\\') || trimmed.split('/').includes('')) {
    problems.push(
      `${at}: Release Please cannot use the path "${raw}" (it rejects a "." or ".." segment and a leading "~", ` +
        'and finds no file under a path with a backslash or an empty segment). Write it relative to the ' +
        'repository root, with "/" between the segments.'
    );
    return null;
  }
  return trimmed;
}

/**
 * The "extra-files" of the root package, each as { type, path, keys? },
 * in config order, read the way Release Please reads them. Release Please
 * applies top-level options to every package unless the package sets its own.
 */
function extraFiles(config) {
  const pkg = config.packages?.[PACKAGE];
  if (!pkg || typeof pkg !== 'object') {
    problems.push(`${RELEASE_CONFIG} has no "packages" entry "${PACKAGE}", the package this repository releases.`);
    return [];
  }
  const list = pkg['extra-files'] ?? config['extra-files'] ?? [];
  if (!Array.isArray(list)) {
    problems.push(`${RELEASE_CONFIG}: "extra-files" must be a list.`);
    return [];
  }
  const entries = [];
  list.forEach((entry, i) => {
    const at = `${RELEASE_CONFIG}: extra-files[${i}]`;
    if (typeof entry === 'string') {
      // A plain path gets its updater from its extension: "$.version" for
      // .json (plus the generic updater, which needs a marker JSON cannot
      // carry), updaters of their own for .yaml, .yml, .toml and .xml, and
      // the generic updater for any other file.
      const path = releasePath(entry, at);
      if (path === null) return;
      if (entry.endsWith('.json')) {
        entries.push({ type: 'json', path, keys: ['version'] });
      } else if (/\.(?:ya?ml|toml|xml)$/.test(entry)) {
        problems.push(
          `${at} (${entry}): Release Please updates this file type with an updater this check cannot read; ` +
            'extend tools/check-versions.mjs before you use one.'
        );
      } else {
        entries.push({ type: 'generic', path });
      }
      return;
    }
    if (!entry || typeof entry !== 'object' || typeof entry.path !== 'string' || !entry.path) {
      problems.push(`${at} is neither a path nor an object with a "path".`);
      return;
    }
    if (entry.glob) {
      problems.push(
        `${at} (${entry.path}): this check cannot expand a "glob" entry; list the files one by one, or ` +
          'extend tools/check-versions.mjs before you use one.'
      );
      return;
    }
    const { type } = entry;
    if (type === undefined) {
      problems.push(
        `${at} (${entry.path}) has no "type", and Release Please stops with "unsupported extraFile type" on it. ` +
          'Give it "type": "json" (with "jsonpath") or "type": "generic".'
      );
      return;
    }
    const path = releasePath(entry.path, `${at} (${entry.path})`);
    if (path === null) return;
    if (type === 'json') {
      const keys = jsonpathKeys(entry.jsonpath);
      if (!keys) {
        problems.push(
          `${at} (${entry.path}): this check reads a json updater's "jsonpath" only as "$" followed by .key ` +
            `or ['key'] steps, e.g. "$.version" (found ${JSON.stringify(entry.jsonpath) ?? 'nothing'}).`
        );
        return;
      }
      entries.push({ type, path, keys });
    } else if (type === 'generic') {
      entries.push({ type, path });
    } else {
      problems.push(
        `${at} (${entry.path}): this check cannot read a "${type}" updater; extend tools/check-versions.mjs ` +
          'before you use one.'
      );
    }
  });
  return entries;
}

/**
 * The entries that must be in extra-files, each as { type, path, keys?, why }:
 * the descriptors .bpmnlintrc registers, their XSDs, and the package.json and
 * lockfile entry of each published lint plugin.
 */
function requiredExtraFiles() {
  const required = [];
  try {
    for (const { path, own } of loadDescriptors({ root })) {
      if (!own) continue;
      required.push({ type: 'json', path, keys: ['version'], why: `the moddle descriptor ${LINT_CONFIG} registers` });
      required.push({ type: 'generic', path: path.replace(/\.json$/, '.xsd'), why: `the XSD generated from ${path}` });
    }
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    for (const p of err.problems) problems.push(p);
  }
  try {
    for (const { dir, manifest } of lintPluginWorkspaces({ root })) {
      if (manifest.private) continue;
      const plugin = `the published lint plugin ${manifest.name}`;
      const workspace = posix.normalize(dir);
      required.push({ type: 'json', path: `${workspace}/package.json`, keys: ['version'], why: plugin });
      required.push({ type: 'json', path: LOCKFILE, keys: ['packages', workspace, 'version'], why: `the workspace entry of ${plugin}` });
    }
  } catch (err) {
    problems.push(`cannot read the lint-plugin workspaces of package.json: ${err.message}`);
  }
  return required;
}

// The reference.
jsonVersion(MANIFEST, [PACKAGE]);
const reference = found[0];
if (reference && !SEMVER.test(reference.version)) {
  problems.push(`${MANIFEST} "${PACKAGE}" is "${reference.version}", which is not a SemVer version.`);
}

// The node release type's own files: package.json and the committed lockfile
// (CONTRIBUTING.md, Lockfile), its root and the root package.
jsonVersion('package.json', ['version']);
jsonVersion(LOCKFILE, ['version']);
jsonVersion(LOCKFILE, ['packages', '', 'version']);

// Every extra-files entry: it must exist, and it is read the way its updater writes it.
const config = readJson(RELEASE_CONFIG);
const listed = config && typeof config === 'object' ? extraFiles(config) : [];
const RENAMED =
  'Release Please only logs an extra-files path it cannot find and carries on, so nothing would bump ' +
  'that file\'s version any more. If you renamed or moved the file, point the entry at its new path ' +
  '(README, Using the template: the rename checklist).';
for (const entry of listed) {
  if (!existsSync(join(root, entry.path))) {
    // A file already read above (the lockfile) was reported there, with its own advice.
    if (!parsed.has(entry.path)) {
      problems.push(`${RELEASE_CONFIG}: the extra-files path ${entry.path} does not exist. ${RENAMED}`);
    }
  } else if (entry.type === 'json') {
    jsonVersion(entry.path, entry.keys);
  } else {
    markedVersions(entry.path);
  }
}

// Every file that carries the release version must be in extra-files, with the right updater.
const sameKeys = (a, b) => a.length === b.length && a.every((key, i) => key === b[i]);
// The jsonpath to suggest: ['packages', 'a/b', 'version'] -> $.packages['a/b'].version
const jsonpathOf = (keys) =>
  `$${keys.map((key) => (/^[A-Za-z_$][\w$-]*$/.test(key) ? `.${key}` : `['${key}']`)).join('')}`;
for (const { type, path, keys, why } of requiredExtraFiles()) {
  const label = type === 'json' && !sameKeys(keys, ['version']) ? `${path} ${pathLabel(keys)}` : path;
  const entries = listed.filter((e) => e.path === path);
  const expected =
    type === 'json'
      ? `{ "type": "json", "path": "${path}", "jsonpath": "${jsonpathOf(keys)}" }`
      : `"${path}" (a generic updater)`;
  if (!entries.length) {
    problems.push(
      `${label} (${why}) carries the release version, but it is not in the "extra-files" of ` +
        `${RELEASE_CONFIG}, so Release Please would never bump it. Add ${expected}.`
    );
  } else if (!entries.some((e) => e.type === type && (type !== 'json' || sameKeys(e.keys, keys)))) {
    problems.push(`${RELEASE_CONFIG}: list ${label} (${why}) in "extra-files" as ${expected}.`);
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
console.log(
  `     ${RELEASE_CONFIG}: every extra-files path exists, and the list covers each registered descriptor, ` +
    'its XSD and each published lint plugin'
);
