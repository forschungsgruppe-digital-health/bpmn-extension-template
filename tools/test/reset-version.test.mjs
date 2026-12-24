// Test for tools/reset-version.mjs (npm run version:reset) and for the part of
// tools/check-versions.mjs that asks for it: a repository created from the
// template must start a version history of its own, and a repository that has
// released (or is the template) must never lose its version or its changelog.
//
// Runs on copies of this repository's files that carry the release version,
// so it holds after a rename and at any version.
//
// Run: npm run test:tools
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDescriptors } from '../lib/config.mjs';
import {
  LINE_VERSION, RELEASE_CONFIG, TEMPLATE_REPOSITORY, changelogOwner, releaseVersions, repositoryOf
} from '../lib/versions.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const RESET = join(ROOT, 'tools', 'reset-version.mjs');
const VERSIONS = join(ROOT, 'tools', 'check-versions.mjs');
const OWN = 'acme/bpmn-js-acme';
const url = (repository) => `git+https://github.com/${repository}.git`;
const entry = (repository, version, previous) =>
  `# Changelog\n\n## [${version}](https://github.com/${repository}/compare/x-v${previous}...x-v${version}) (2026-01-01)\n\n\n` +
  `### Features\n\n* a change ([abcdef0](https://github.com/${repository}/commit/abcdef0))\n`;

// Git exports GIT_DIR and GIT_INDEX_FILE to a hook or `git rebase --exec`: with
// them, the commands below would commit to the contributor's repository. Their
// own configuration (signed commits) does not apply here either.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_NOSYSTEM: '1'
};

let scratch;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'reset-version-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

const git = (dir, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
};
const readJson = (dir, file) => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const editJson = (dir, file, change) => {
  const data = readJson(dir, file);
  change(data);
  writeFileSync(join(dir, file), `${JSON.stringify(data, null, 2)}\n`);
};

/** A copy of the repository, at `version`, with the given repository and CHANGELOG.md. */
function copy(name, { version = '0.2.0', repository = OWN, changelog = null, config = () => {}, init = true } = {}) {
  const dir = join(scratch, name);
  const files = new Set([RELEASE_CONFIG, '.bpmnlintrc', ...releaseVersions({ root: ROOT }).found.map((f) => f.file)]);
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    cpSync(join(ROOT, file), join(dir, file));
  }
  // A descriptor from another package resolves only next to its node_modules.
  editJson(dir, '.bpmnlintrc', (rc) => {
    for (const { key, own } of loadDescriptors({ root: ROOT })) if (!own) delete rc.moddleExtensions[key];
  });
  editJson(dir, 'package.json', (pkg) => {
    if (repository) pkg.repository = { type: 'git', url: url(repository) };
    else delete pkg.repository;
  });
  editJson(dir, RELEASE_CONFIG, config);
  for (const { file, keys, line } of releaseVersions({ root: dir }).found) {
    if (keys) {
      editJson(dir, file, (data) => {
        keys.slice(0, -1).reduce((value, key) => value[key], data)[keys.at(-1)] = version;
      });
    } else {
      const lines = readFileSync(join(dir, file), 'utf8').split('\n');
      lines[line] = lines[line].replace(LINE_VERSION, version);
      writeFileSync(join(dir, file), lines.join('\n'));
    }
  }
  if (changelog) writeFileSync(join(dir, 'CHANGELOG.md'), changelog);
  if (init) {
    git(dir, 'init', '-q');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial commit');
  }
  return dir;
}

function run(cli, dir, ...args) {
  const r = spawnSync(process.execPath, [cli, '--root', dir, ...args], { env, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
const changed = (dir) => spawnSync('git', ['status', '--porcelain'], { cwd: dir, env, encoding: 'utf8' }).stdout;

test('a copy with the template\'s release: resets every version, deletes the changelog, changes nothing else', () => {
  const dir = copy('released-template', { changelog: entry(TEMPLATE_REPOSITORY, '0.2.0', '0.1.0') });
  const failing = run(VERSIONS, dir);
  assert.equal(failing.code, 1, failing.out);
  assert.match(failing.out, /^FAIL versions: CHANGELOG\.md holds the releases of .*npm run version:reset/m);

  const before = releaseVersions({ root: dir }).found;
  const r = run(RESET, dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /The first release will be \S+ \("initial-version"/);
  const found = releaseVersions({ root: dir }).found;
  assert.deepEqual(found, before.map((f) => ({ ...f, version: '0.0.0' })));
  assert.ok(!existsSync(join(dir, 'CHANGELOG.md')));
  assert.equal(run(VERSIONS, dir).code, 0);

  // Only the lines that hold a version differ.
  const { stdout } = spawnSync('git', ['diff', '-U0', '--', '.', ':!CHANGELOG.md'], { cwd: dir, env, encoding: 'utf8' });
  const lines = stdout.split('\n').filter((l) => /^[+-](?![+-]{2} )/.test(l));
  assert.equal(lines.length, 2 * found.length, stdout);
  for (const line of lines) assert.match(line, line[0] === '+' ? /0\.0\.0/ : /0\.2\.0/);
});

test('a copy made before the template\'s first release: the version check hints, the reset works', () => {
  const dir = copy('unreleased-template', { version: '0.1.0' });
  const hint = run(VERSIONS, dir);
  assert.equal(hint.code, 0, hint.out);
  assert.match(hint.out, /note: there is no CHANGELOG\.md, but Release Please takes 0\.1\.0 for your last release/);
  assert.equal(run(RESET, dir).code, 0);
  const done = run(VERSIONS, dir);
  assert.equal(done.code, 0, done.out);
  assert.doesNotMatch(done.out, /note:/);
});

test('a released package in a workspace: resets its files, the YAML one included, and deletes its changelog', () => {
  const dir = join(scratch, 'workspace');
  const write = (file, content) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
  };
  write('.release-please-manifest.json', { extension: '0.6.0' });
  write(RELEASE_CONFIG, {
    'initial-version': '0.1.0',
    packages: { extension: { 'release-type': 'node', 'extra-files': [
      { type: 'yaml', path: '/CITATION.cff', jsonpath: '$.version' },
      { type: 'json', path: '/package-lock.json', jsonpath: "$.packages['extension'].version" }
    ] } }
  });
  write('package.json', { name: 'acme-workspace', private: true, workspaces: ['extension'] });
  write('extension/package.json', { name: '@acme/bpmn-extension-acme', version: '0.6.0', repository: { type: 'git', url: url(OWN) } });
  write('package-lock.json', { name: 'acme-workspace', lockfileVersion: 3, packages: { '': { name: 'acme-workspace' }, extension: { name: '@acme/bpmn-extension-acme', version: '0.6.0' } } });
  write('CITATION.cff', 'cff-version: 1.2.0\nversion: "0.6.0"\n');
  write('extension/CHANGELOG.md', entry(TEMPLATE_REPOSITORY, '0.6.0', '0.5.0'));
  write('CHANGELOG.md', '# Changelog\n\nBy hand, for the repository.\n');
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial commit');

  const failing = run(VERSIONS, dir);
  assert.equal(failing.code, 1, failing.out);
  assert.match(failing.out, /^FAIL versions: extension\/CHANGELOG\.md holds the releases of /m);
  const r = run(RESET, dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /deleted extension\/CHANGELOG\.md/);
  assert.deepEqual(releaseVersions({ root: dir }).found.map((f) => [f.file, f.version]), [
    ['.release-please-manifest.json', '0.0.0'], ['extension/package.json', '0.0.0'], ['CITATION.cff', '0.0.0'], ['package-lock.json', '0.0.0']
  ]);
  assert.equal(readFileSync(join(dir, 'CITATION.cff'), 'utf8'), 'cff-version: 1.2.0\nversion: "0.0.0"\n');
  assert.ok(!existsSync(join(dir, 'extension/CHANGELOG.md')));
  assert.ok(existsSync(join(dir, 'CHANGELOG.md')), 'the changelog of the repository is not the one Release Please writes');
  assert.equal(run(VERSIONS, dir).code, 0);
});

test('a second run changes nothing', () => {
  const dir = copy('twice', { version: '0.0.0' });
  const r = run(RESET, dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /0\.0\.0 already/);
  assert.equal(changed(dir), '');
});

test('refuses, and changes nothing', async (t) => {
  const inherited = entry(TEMPLATE_REPOSITORY, '0.2.0', '0.1.0');
  const cases = {
    'in the template itself': [{ repository: TEMPLATE_REPOSITORY, changelog: inherited }, /names the template/],
    'without a repository': [{ repository: null, changelog: inherited }, /has no "repository"/],
    'with a release tag': [{ changelog: inherited, tag: 'bpmn-js-acme-v0.1.0' }, /there is a release already \(tag bpmn-js-acme-v0\.1\.0\)/],
    'with a plain version tag': [{ tag: 'v1.0.0' }, /there is a release already/],
    'with a changelog of its own': [{ changelog: entry(OWN, '0.2.0', '0.1.0') }, /holds more than the template's releases/],
    'with an own release above the template\'s': [
      { changelog: `${entry(OWN, '0.3.0', '0.2.0')}${inherited}` }, /holds more than the template's releases/
    ],
    'with a hand-written release above the template\'s': [
      { changelog: `# Changelog\n\n## 1.0.0 (2026-02-01)\n\n* our own\n\n${inherited}` }, /holds more than the template's releases/
    ],
    'with a hand-written changelog': [{ changelog: '# Changelog\n\nBy hand.\n' }, /holds more than the template's releases/],
    'without an initial version': [
      { changelog: inherited, config: (c) => { delete c['initial-version']; } }, /has no "initial-version", so the first release would be 1\.0\.0/
    ],
    'with an extra-files path that does not exist': [
      { changelog: inherited, config: (c) => { c.packages['.']['extra-files'].push('gone.txt'); } }, /gone\.txt does not exist/
    ]
  };
  for (const [name, [{ tag, ...options }, message]] of Object.entries(cases)) {
    await t.test(name, () => {
      const dir = copy(`refuse-${name.replace(/\W+/g, '-')}`, options);
      if (tag) git(dir, 'tag', tag);
      const r = run(RESET, dir);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, message);
      assert.match(r.out, /Nothing was changed\.$/m);
      assert.equal(changed(dir), '');
    });
  }
});

test('refuses outside a git repository, where a release tag cannot be seen', () => {
  const dir = copy('no-git', { init: false });
  const r = run(RESET, dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /cannot list the git tags/);
  assert.equal(releaseVersions({ root: dir }).reference.version, '0.2.0');
});

test('the version check accepts a changelog once it holds a release of its own', () => {
  const dir = copy('own-release', { changelog: `${entry(OWN, '0.3.0', '0.2.0')}${entry(TEMPLATE_REPOSITORY, '0.2.0', '0.1.0')}` });
  assert.equal(run(VERSIONS, dir).code, 0);
  // The template's own changelog is no inherited one.
  const template = copy('template', { repository: TEMPLATE_REPOSITORY, changelog: entry(TEMPLATE_REPOSITORY, '0.2.0', '0.1.0') });
  assert.equal(run(VERSIONS, template).code, 0);
  assert.equal(changelogOwner({ root: template, manifest: readJson(template, 'package.json') }), 'own');
});

test('reads the repository in every form package.json allows', () => {
  for (const repository of [
    url('Acme/x'), { type: 'git', url: url('Acme/x') }, 'https://github.com/acme/x', 'git@github.com:acme/x.git', 'github:acme/x', 'acme/x'
  ]) assert.equal(repositoryOf({ repository }), 'acme/x', JSON.stringify(repository));
  assert.equal(repositoryOf({}), null);
});

test('release-please-config.json sets the first version of a reset repository', () => {
  assert.match(readJson(ROOT, RELEASE_CONFIG)['initial-version'] ?? '', /^\d+\.\d+\.\d+/);
});

test('rejects unknown arguments', () => {
  const r = run(RESET, scratch, '--force');
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^error: unexpected argument "--force"/m);
});
