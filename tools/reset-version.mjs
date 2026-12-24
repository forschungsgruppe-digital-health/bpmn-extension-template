#!/usr/bin/env node
//
// Start the version history of a repository created from the template.
//
// Such a repository inherits the template's release version and, once the
// template has made a release, its CHANGELOG.md. Release Please takes that
// version for the last release: the first release of the new repository would
// be one above the template's version, list the template's changes and link to
// a tag that does not exist.
//
// This command sets every place that carries the release version
// (tools/lib/versions.mjs) to 0.0.0 and deletes the inherited CHANGELOG.md.
// Release Please reads 0.0.0 as "never released": whatever the commits say, it
// proposes the "initial-version" of release-please-config.json for the first
// release (without that option: 1.0.0), and its changelog has no compare link.
//
// Run it once, after the rename and before the first release. It changes
// nothing and exits 1
//   - in the template itself, i.e. while package.json's "repository" names it;
//   - in a repository with a version tag, or with a CHANGELOG.md that holds
//     releases of its own: Release Please owns the version from then on;
//   - if the config has no "initial-version", or a place that carries the
//     version cannot be read (then `npm run versions` fails as well).
//
// Usage: node tools/reset-version.mjs [--root <dir>]   (default: the repository root)
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHANGELOG, LINE_VERSION, RELEASE_CONFIG, TEMPLATE_REPOSITORY, UNRELEASED,
  changelogOwner, releaseVersions, repositoryOf
} from './lib/versions.mjs';

const USAGE = 'usage: node tools/reset-version.mjs [--root <dir>]';
const args = process.argv.slice(2);
let root = fileURLToPath(new URL('..', import.meta.url));
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--root' && i + 1 < args.length) root = resolve(args[++i]);
  else {
    console.error(`error: unexpected argument "${args[i]}"\n${USAGE}`);
    process.exit(2);
  }
}

function refuse(...reasons) {
  for (const reason of reasons) console.error(`FAIL version:reset: ${reason}`);
  console.error('     Nothing was changed.');
  process.exit(1);
}

const readJson = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));

const { problems, found, path } = releaseVersions({ root });
if (problems.length) refuse(...problems);

// The released package: the root, or a workspace such as extension/.
const inPackage = (file) => (path === '.' ? file : `${path}/${file}`);
const PACKAGE_JSON = inPackage('package.json');
const CHANGELOG_FILE = inPackage(CHANGELOG);
const manifest = readJson(PACKAGE_JSON);
const repository = repositoryOf(manifest);
if (!repository) {
  refuse(`${PACKAGE_JSON} has no "repository". Set it to your repository first, so this command can tell a copy from the template.`);
}
if (repository === TEMPLATE_REPOSITORY) {
  refuse(
    `${PACKAGE_JSON}'s "repository" names the template, ${TEMPLATE_REPOSITORY}. In a repository created from it, ` +
      'set your own repository first (docs/using-the-template.md#values-only-you-know).'
  );
}

const git = spawnSync('git', ['tag', '--list'], { cwd: root, encoding: 'utf8' });
if (git.error || git.status !== 0) {
  refuse(`cannot list the git tags, so it is unknown whether there was a release: ${(git.error?.message ?? git.stderr).trim()}`);
}
const releases = git.stdout.split('\n').filter((tag) => /(?:^|[^\d.])\d+\.\d+\.\d+/.test(tag));
if (releases.length) {
  refuse(
    `there is a release already (tag ${releases.join(', ')}). From the first release on, Release Please owns the ` +
      'version (docs/releasing.md). If the tags are the template\'s, fetched by mistake, delete ' +
      'them locally with "git tag -d".'
  );
}
const changelog = changelogOwner({ root, manifest, path });
if (changelog === 'own') {
  refuse(`${CHANGELOG_FILE} holds more than the template's releases, so it is not deleted.`);
}

const config = readJson(RELEASE_CONFIG);
const initial = config.packages[path]['initial-version'] ?? config['initial-version'];
if (!initial) {
  refuse(`${RELEASE_CONFIG} has no "initial-version", so the first release would be 1.0.0. Add it, e.g. "initial-version": "0.1.0".`);
}

if (changelog === 'none' && found.every((f) => f.version === UNRELEASED)) {
  console.log(`OK   version:reset: every version is ${UNRELEASED} already. The first release will be ${initial}.`);
  process.exit(0);
}

for (const file of new Set(found.map((f) => f.file))) {
  const places = found.filter((f) => f.file === file);
  const text = readFileSync(join(root, file), 'utf8');
  if (places[0].keys) {
    // Written back as Release Please and npm write it (tools/test/release-json-format.test.mjs).
    const data = JSON.parse(text);
    for (const { keys } of places) {
      keys.slice(0, -1).reduce((value, key) => value[key], data)[keys.at(-1)] = UNRELEASED;
    }
    writeFileSync(join(root, file), `${JSON.stringify(data, null, 2)}\n`);
  } else {
    const lines = text.split('\n');
    for (const { line } of places) lines[line] = lines[line].replace(LINE_VERSION, UNRELEASED);
    writeFileSync(join(root, file), lines.join('\n'));
  }
}
if (changelog === 'template') rmSync(join(root, CHANGELOG_FILE));

console.log(`OK   version:reset: ${UNRELEASED} ("never released") in all ${found.length} places that carry the release version:`);
for (const f of found) console.log(`     ${f.where}   (was ${f.version})`);
if (changelog === 'template') console.log(`     deleted ${CHANGELOG_FILE}: it held the releases of ${TEMPLATE_REPOSITORY}`);
console.log(`     Commit this. The first release will be ${initial} ("initial-version" in ${RELEASE_CONFIG}).`);
