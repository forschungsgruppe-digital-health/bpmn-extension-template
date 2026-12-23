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
// In a repository created from the template, once package.json's "repository"
// names that repository, it also fails while CHANGELOG.md holds only the
// template's releases: Release Please would continue the template's version
// history there. `npm run version:reset` starts a history of its own.
//
// It only reads. It never repairs a value: Release Please owns all of them
// (see CONTRIBUTING.md, How a release happens). The places are read by
// tools/lib/versions.mjs.
//
// Not covered, on purpose: the namespace `uri` (the data-format version,
// changed by hand only) and demo/package.json (private, never published).
//
// Usage: node tools/check-versions.mjs [--root <dir>]   (default: the repository root)
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHANGELOG, MANIFEST, RELEASE_CONFIG, TEMPLATE_REPOSITORY, UNRELEASED, changelogOwner, releaseVersions, repositoryOf
} from './lib/versions.mjs';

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

const { problems, found, reference } = releaseVersions({ root });

let pkg = {};
try {
  pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
} catch {
  // Reported by releaseVersions().
}
const changelog = changelogOwner({ root, manifest: pkg });
if (changelog === 'template') {
  problems.push(
    `${CHANGELOG} holds the releases of ${TEMPLATE_REPOSITORY}, the template this repository was created from, ` +
      'and none of its own. Release Please would continue that history: a first release above the template\'s ' +
      'version, with a link to a tag this repository does not have. Run "npm run version:reset" once, before ' +
      'the first release (docs/using-the-template.md, Start your own version history).'
  );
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

// A copy of the template made before the template's first release has no
// CHANGELOG.md to tell it by, so this is a hint, not a failure.
const repository = repositoryOf(pkg);
if (changelog === 'none' && repository && repository !== TEMPLATE_REPOSITORY && reference.version !== UNRELEASED) {
  console.log(
    `     note: there is no ${CHANGELOG}, but Release Please takes ${reference.version} for your last release. ` +
      'If you have not released anything yet, run "npm run version:reset" ' +
      '(docs/using-the-template.md, Start your own version history).'
  );
}
