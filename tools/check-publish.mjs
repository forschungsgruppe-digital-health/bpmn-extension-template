#!/usr/bin/env node
//
// Publish check: can the next release reach the registries that are turned
// on, and where does each package go? With --pack, also pack the packages
// once, for the publish jobs of the release workflow.
//
// It reads the repository variables NPM_PUBLISH and GITHUB_PACKAGES_PUBLISH
// (tools/lib/publish.mjs says what their values mean) and, when either turns a
// registry on, fails on anything that would stop the publish:
//   - the template placeholders and packaging conventions
//     (`check-package-conventions.mjs --publish`, run from here);
//   - a version that is not SemVer, carries build metadata or is a prerelease
//     without a usable dist-tag ("latest" only for a stable version, else the
//     prerelease's first word: 1.0.0-rc.1 -> "rc");
//   - packages of one release with different versions;
//   - a repository.url other than the repository the release runs in (both
//     registries link a package by it, npm provenance rejects any other);
//   - npmjs.com on in a private repository (npm provenance needs a public one);
//   - GitHub Packages on and the main package outside the owner's scope
//     (@<owner>/...), or a lint plugin that would reach no registry;
//   - a package name with capital letters;
//   - a lifecycle script npm would run at pack or publish time (prepare,
//     prepack, prepublishOnly, ...): the release packs with --ignore-scripts;
//   - a publishConfig other than "access": "public", which would override
//     what the publish jobs set (registry, dist-tag, provenance);
//   - a repository on another host than github.com (GITHUB_SERVER_URL);
//   - a package marked "private": true;
//   - an unknown value of either variable or of --private (REPO_PRIVATE),
//     before anything else.
//
// The gate (validate.yml) runs it whenever one of the variables is set, so a
// problem fails the PR, or the `verify` job of release-please.yml, before
// Release Please tags anything. The release workflow's `pack` job runs it
// again with --pack: it writes one tarball per package and publish-plan.json
// into <dir>, and the publish jobs publish exactly these files, byte for
// byte the same to both registries.
//
// It cannot see what only the registries know: whether a trusted publisher is
// set up on npmjs.com, whether the scope exists there, or whether the
// organization lets workflows create packages on GitHub. The publish jobs
// report those (CONTRIBUTING.md, Publishing to npm and GitHub Packages).
//
// Usage:
//   node tools/check-publish.mjs [--npm true|stage|false] [--github-packages true|false]
//                                [--repository <owner>/<repo>] [--private true|false]
//                                [--pack <empty dir>] [--root <dir>]
// Each option overrides its environment variable: NPM_PUBLISH,
// GITHUB_PACKAGES_PUBLISH, GITHUB_REPOSITORY, REPO_PRIVATE (the workflows
// pass github.event.repository.private). GITHUB_SERVER_URL names the host
// (default https://github.com). --root defaults to the current directory, like
// check-package-conventions.mjs, which it runs there. Without a repository or
// its visibility, the checks that need them are skipped and named.
// Exit 0 = the release can be published (or publishing is off), 1 = it cannot,
// 2 = usage. With --pack under GitHub Actions, it also writes the sha256 of
// publish-plan.json as the step output plan-sha256 (GITHUB_OUTPUT), which the
// release workflow's later jobs check the downloaded plan against.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintPluginWorkspaces } from './lib/lint-plugins.mjs';
import { runNpm } from './lib/npm.mjs';
import { publishPlan, readSettings, REGISTRIES } from './lib/publish.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const USAGE = 'usage: node tools/check-publish.mjs [--npm true|stage|false] [--github-packages true|false] ' +
  '[--repository <owner>/<repo>] [--private true|false] [--pack <empty dir>] [--root <dir>]';
const PLAN_FILE = 'publish-plan.json';

const options = {};
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const m = /^--(npm|github-packages|repository|private|pack|root)(?:=(.*))?$/.exec(args[i]);
  const value = m && (m[2] ?? args[++i]);
  if (!m || value === undefined || (value.trim() === '' && ['pack', 'root', 'repository'].includes(m[1]))) {
    console.error(`error: ${m ? `--${m[1]} needs a value` : `unexpected argument "${args[i]}"`}\n${USAGE}`);
    process.exit(2);
  }
  options[m[1]] = value;
}

const root = resolve(options.root ?? process.cwd());
const inActions = process.env.GITHUB_ACTIONS === 'true';
// The data of a workflow command: %, CR and LF escaped, as the runner reads it.
const escapeData = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const fail = (message) => {
  console.error(`FAIL publish: ${message}`);
  if (inActions) console.log(`::error title=Publish check::${escapeData(message)}`);
};
const notice = (message) => {
  console.log(`note publish: ${message}`);
  if (inActions) console.log(`::notice title=Publish check::${escapeData(message)}`);
};

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const settings = readSettings({
  npm: options.npm ?? process.env.NPM_PUBLISH,
  githubPackages: options['github-packages'] ?? process.env.GITHUB_PACKAGES_PUBLISH
});
// A typo must not pass for "off": fix the variables before anything else.
if (settings.errors.length) {
  for (const message of settings.errors) fail(message);
  process.exit(1);
}
const visibility = options.private ?? process.env.REPO_PRIVATE ?? '';
if (!['true', 'false', ''].includes(visibility)) {
  fail(`--private (REPO_PRIVATE) is "${visibility}", but it must be "true", "false" or unset`);
  process.exit(1);
}
const isPrivate = visibility === 'true';
const repository = (options.repository ?? process.env.GITHUB_REPOSITORY ?? '').trim() || undefined;

const pkg = readJson(join(root, 'package.json'));
const packages = [
  { label: 'package.json', dir: '.', manifest: pkg },
  ...lintPluginWorkspaces({ root, pkg })
    .filter(({ manifest }) => !manifest.private)
    .map(({ dir, manifest }) => ({ label: `${dir}/package.json`, dir, manifest }))
];

const plan = publishPlan({
  packages,
  settings,
  repository,
  isPrivate,
  serverUrl: process.env.GITHUB_SERVER_URL || 'https://github.com'
});

if (settings.npm === 'off' && !settings.githubPackages) {
  if (options.pack !== undefined) {
    fail('--pack, but publishing is off (NPM_PUBLISH and GITHUB_PACKAGES_PUBLISH unset or "false"): nothing to pack');
    process.exit(1);
  }
  console.log('OK   publish: publishing is off (NPM_PUBLISH and GITHUB_PACKAGES_PUBLISH unset or "false"), nothing to check');
  process.exit(0);
}

let failed = plan.errors.length > 0;
for (const message of plan.errors) fail(message);
for (const message of plan.notices) notice(message);
if (visibility === '' && settings.npm !== 'off') {
  notice('the visibility of the repository is not known (REPO_PRIVATE or --private), so it is not checked; ' +
    'npmjs.com needs a public repository');
}

// The conventions of both packages, plus the template placeholders.
const conventions = spawnSync(process.execPath, [join(HERE, 'check-package-conventions.mjs'), '--publish'], {
  cwd: root,
  stdio: 'inherit'
});
if (conventions.status !== 0) {
  failed = true;
  fail('`check-package-conventions.mjs --publish` failed (see above): a template placeholder or a packaging ' +
    'convention stops the publish');
}

if (failed) process.exit(1);

const mode = { publish: 'publish', stage: 'stage (a maintainer approves each version with 2FA)' }[settings.npm];
console.log(`OK   publish: release ${pkg.version} with the dist-tag "${plan.tag}"` +
  (settings.npm === 'off' ? '' : `; npmjs.com: ${mode}`) +
  (settings.githubPackages ? `; GitHub Packages: publish${plan.scope ? ` (scope ${plan.scope.slice(0, -1)})` : ''}` : ''));
for (const p of plan.packages) {
  const where = p.registries.map((r) => REGISTRIES[r].label).join(' and ');
  console.log(`     ${p.name}@${p.version} -> ${where}`);
}

if (options.pack === undefined) process.exit(0);

// --- pack ---------------------------------------------------------------------
// One tarball per package, from the files as committed: --ignore-scripts, and
// the plan above refuses a package with a lifecycle script npm would run here
// (check-package-conventions.mjs reads the same file list). The destination
// must be empty, so the publish jobs find this run's files and nothing else.
const destination = resolve(options.pack);
let present;
try {
  mkdirSync(destination, { recursive: true });
  present = readdirSync(destination);
} catch (err) {
  fail(`cannot pack into ${destination}: ${err.message}`);
  process.exit(1);
}
if (present.length) {
  fail(`${destination} is not empty (${present.slice(0, 5).join(', ')}${present.length > 5 ? ', ...' : ''}); ` +
    'pack into an empty directory');
  process.exit(1);
}

const written = [];
for (const p of plan.packages) {
  const workspace = p.dir === '.' ? [] : ['--workspace', p.dir];
  const res = runNpm(['pack', '--json', '--ignore-scripts', '--loglevel=error', ...workspace,
    '--pack-destination', destination], { cwd: root });
  let entry;
  try {
    entry = res.status === 0 ? JSON.parse(res.stdout).find((e) => e.name === p.name) : undefined;
  } catch {
    entry = undefined;
  }
  if (!entry || entry.version !== p.version || !existsSync(join(destination, entry.filename))) {
    fail(`npm pack for ${p.name} failed or packed something else (exit ${res.status}): ` +
      `${(res.stderr || res.stdout || '').trim().slice(0, 500)}`);
    process.exit(1);
  }
  written.push({
    name: p.name,
    version: p.version,
    file: entry.filename,
    integrity: entry.integrity,
    shasum: entry.shasum,
    registries: p.registries
  });
  console.log(`     packed ${entry.filename} (${entry.entryCount} files, ${entry.integrity})`);
}

const planText = `${JSON.stringify({
  version: pkg.version,
  tag: plan.tag,
  npm: settings.npm,
  githubPackages: settings.githubPackages,
  repository: repository ?? null,
  packages: written
}, null, 2)}\n`;
writeFileSync(join(destination, PLAN_FILE), planText);
const planSha256 = createHash('sha256').update(planText).digest('hex');
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `plan-sha256=${planSha256}\n`);
console.log(`OK   publish: wrote ${written.length} tarball(s) and ${PLAN_FILE} (sha256 ${planSha256}) to ${destination}`);
