// Smoke test for tools/check-versions.mjs (issue #38).
//
// The check must fail whenever one of the files that carry the release version
// disagrees with .release-please-manifest.json, including the case the XSD
// drift guard cannot see (a missed descriptor updater leaves the descriptor and
// the XSD in step with each other, but behind the package) and the one npm does
// not report (a lockfile whose lint-plugin workspace entry kept the old
// version). It must not pass vacuously when a file, a version field or the
// XSD's version line is missing, and it must never write.
//
// Run: npm run test:tools
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateXsd } from '../moddle-to-xsd.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(repoRoot, 'tools', 'check-versions.mjs');
const xsdCli = join(repoRoot, 'tools', 'moddle-to-xsd.mjs');
const descriptor = JSON.parse(readFileSync(join(repoRoot, 'extension', 'model', 'myExtension.json'), 'utf8'));

const PLUGIN_DIR = 'extension/lint/bpmnlint-plugin-myext';
const PLUGIN = `${PLUGIN_DIR}/package.json`;
const LOCKFILE = 'package-lock.json';
const DESCRIPTOR = 'extension/model/myExtension.json';
const XSD = 'extension/model/myExtension.xsd';

let scratch;

// Writes a repository-shaped tree with one version per file. A version of
// undefined leaves the field out (for the XSD: the generator emits no version
// line); a file mapped to null is not written at all.
function tree(name, v) {
  const dir = join(scratch, name);
  const write = (file, content) => {
    if (content === null) return;
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  };
  const json = (data) => `${JSON.stringify(data, null, 2)}\n`;
  write('.release-please-manifest.json', v.manifest === null ? null : json({ '.': v.manifest }));
  write('package.json', v.root === null ? null : json({ name: 'bpmn-js-my-extension', version: v.root }));
  write(PLUGIN, v.plugin === null ? null : json({ name: 'bpmnlint-plugin-myext', version: v.plugin }));
  write(DESCRIPTOR, v.descriptor === null ? null : json({ ...descriptor, version: v.descriptor }));
  write(XSD, v.xsd === null ? null : generateXsd({ ...descriptor, version: v.xsd }).xsd);
  // A lockfile v3 of the workspace, as npm writes it: the root version, the
  // root package and the lint plugin's workspace entry (lockRoot, lockPlugin),
  // and the link npm installs for the workspace.
  write(
    LOCKFILE,
    v.lock === null
      ? null
      : json({
          name: 'bpmn-js-my-extension',
          version: v.lock,
          lockfileVersion: 3,
          requires: true,
          packages: {
            '': { name: 'bpmn-js-my-extension', version: v.lockRoot, workspaces: [PLUGIN_DIR] },
            [PLUGIN_DIR]: { name: 'bpmnlint-plugin-myext', version: v.lockPlugin },
            'node_modules/bpmnlint-plugin-myext': { resolved: PLUGIN_DIR, link: true }
          }
        })
  );
  return dir;
}

const all = (version) => ({
  manifest: version,
  root: version,
  plugin: version,
  descriptor: version,
  xsd: version,
  lock: version,
  lockRoot: version,
  lockPlugin: version
});

function run(args) {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: scratch, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

const differs = (file) => new RegExp(`^ +\\S+ +${file.replace(/[.]/g, '\\.')}\\S* .*<- differs$`, 'm');

before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'check-versions-'));
});

after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

test('passes when all eight places carry the same version', () => {
  const r = run(['--root', tree('same', all('0.2.0'))]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK {3}versions: 0\.2\.0 in all 8 places /m);
  assert.match(r.out, /myExtension\.xsd:4 \(x-release-please-version\)/);
  assert.match(r.out, /^ +package-lock\.json "version"$/m);
  assert.match(r.out, /^ +package-lock\.json packages\[""\]\.version$/m);
  assert.match(r.out, /^ +package-lock\.json packages\["extension\/lint\/bpmnlint-plugin-myext"\]\.version$/m);
});

test('reads pre-release and build versions on the XSD line in full', () => {
  const r = run(['--root', tree('prerelease', all('1.0.0-rc.1+build.5'))]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK {3}versions: 1\.0\.0-rc\.1\+build\.5 in all 8 places /m);
});

test('reads a pre-release with a hyphen inside it on the XSD line in full', () => {
  // Valid SemVer; Release Please's own line pattern would stop at "1.0.0-alpha".
  const r = run(['--root', tree('hyphen-prerelease', all('1.0.0-alpha-1'))]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^OK {3}versions: 1\.0\.0-alpha-1 in all 8 places /m);
});

test('fails on a missed descriptor updater, which the drift guard passes', () => {
  // The repro from #38: package and plugin bumped, descriptor and XSD left at
  // the old version. The two still agree, so xsd:gen:check sees no drift.
  const dir = tree('missed-descriptor', { ...all('0.2.0'), descriptor: '0.1.0', xsd: '0.1.0' });

  const guard = spawnSync(process.execPath, [xsdCli, '--check', '--strict', '--descriptor', join(dir, DESCRIPTOR)], {
    cwd: scratch,
    encoding: 'utf8'
  });
  assert.equal(guard.status, 0, `drift guard should pass here:\n${guard.stdout}${guard.stderr}`);

  const r = run(['--root', dir]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 2 place\(s\) differ from \.release-please-manifest\.json/m);
  assert.match(r.out, differs(DESCRIPTOR));
  assert.match(r.out, differs(XSD));
  assert.doesNotMatch(r.out, differs(PLUGIN));
});

test('fails on a missed XSD updater', () => {
  const r = run(['--root', tree('missed-xsd', { ...all('0.2.0'), xsd: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 1 place\(s\) differ/m);
  assert.match(r.out, differs(XSD));
});

test('fails on a missed lint-plugin updater', () => {
  const r = run(['--root', tree('missed-plugin', { ...all('0.2.0'), plugin: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, differs(PLUGIN));
});

test('fails on a missed lockfile updater for the lint plugin workspace', () => {
  // The node release type updates the lockfile's root version; the plugin's
  // workspace entry needs its own extra-files entry. npm ci accepts the stale
  // entry, so only this check reports it.
  const r = run(['--root', tree('missed-lock-plugin', { ...all('0.2.0'), lockPlugin: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 1 place\(s\) differ/m);
  assert.match(
    r.out,
    /^ +0\.1\.0 +package-lock\.json packages\["extension\/lint\/bpmnlint-plugin-myext"\]\.version +<- differs$/m
  );
});

test('fails on a lockfile root that differs from package.json', () => {
  const r = run(['--root', tree('stale-lock-root', { ...all('0.2.0'), lock: '0.1.0', lockRoot: '0.1.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: 2 place\(s\) differ/m);
  assert.match(r.out, /^ +0\.1\.0 +package-lock\.json "version" +<- differs$/m);
  assert.match(r.out, /^ +0\.1\.0 +package-lock\.json packages\[""\]\.version +<- differs$/m);
});

test('fails when package.json was edited by hand', () => {
  const r = run(['--root', tree('hand-edit', { ...all('0.2.0'), root: '0.3.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^ +0\.2\.0 +\.release-please-manifest\.json "\." +\(reference\)$/m);
  assert.match(r.out, /^ +0\.3\.0 +package\.json "version" +<- differs$/m);
});

test('fails when the descriptor has no version, so the XSD has no version line', () => {
  const r = run(['--root', tree('no-version', { ...all('0.2.0'), descriptor: undefined, xsd: undefined })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: extension\/model\/myExtension\.json: no "version" string/m);
  assert.match(r.out, /^FAIL versions: extension\/model\/myExtension\.xsd has no line marked x-release-please-version/m);
});

test('fails when a file is missing', () => {
  const r = run(['--root', tree('missing-plugin', { ...all('0.2.0'), plugin: null })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: cannot read extension\/lint\/bpmnlint-plugin-myext\/package\.json \(ENOENT\)/m);
});

test('fails once, with advice, when package-lock.json is missing', () => {
  const r = run(['--root', tree('missing-lock', { ...all('0.2.0'), lock: null })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: cannot read package-lock\.json \(ENOENT\)\. Run "npm install" /m);
  assert.equal(r.out.match(/cannot read package-lock\.json/g).length, 1, r.out);
});

test('fails when the lockfile has no entry for the lint plugin workspace', () => {
  // E.g. the plugin's folder was renamed without running npm install.
  const r = run(['--root', tree('lock-no-plugin', { ...all('0.2.0'), lockPlugin: undefined })]);
  assert.equal(r.code, 1, r.out);
  assert.match(
    r.out,
    /^FAIL versions: package-lock\.json: no packages\["extension\/lint\/bpmnlint-plugin-myext"\]\.version string \(found nothing\)\. Run "npm install" /m
  );
});

test('fails when the manifest is missing, instead of comparing nothing', () => {
  const r = run(['--root', tree('missing-manifest', { ...all('0.2.0'), manifest: null })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: cannot read \.release-please-manifest\.json/m);
});

test('fails when the manifest does not hold a SemVer version', () => {
  const r = run(['--root', tree('not-semver', { ...all('0.2.0'), manifest: 'v0.2.0', root: 'v0.2.0' })]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^FAIL versions: \.release-please-manifest\.json "\." is "v0\.2\.0", which is not a SemVer version\./m);
});

test('never writes', () => {
  const dir = tree('read-only', { ...all('0.2.0'), descriptor: '0.1.0', xsd: '0.1.0' });
  const files = ['.release-please-manifest.json', 'package.json', PLUGIN, DESCRIPTOR, XSD, LOCKFILE];
  const before = files.map((f) => readFileSync(join(dir, f), 'utf8'));
  assert.equal(run(['--root', dir]).code, 1);
  assert.deepEqual(files.map((f) => readFileSync(join(dir, f), 'utf8')), before);
});

test('rejects unknown arguments', () => {
  const r = run(['--rot', '.']);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /^error: unexpected argument "--rot"/m);
});

test('checks the repository by default, from any working directory', () => {
  // Pass/fail of the real files is the gate's job (npm run versions); here we
  // only require that, run from another directory (the scratch dir), the
  // default reads the repository's files: the same verdict and output as an
  // explicit --root, and no file it could not find.
  const r = run([]);
  const explicit = run(['--root', repoRoot]);
  assert.match(r.out, /^(OK {3}|FAIL )versions: /m, `no verdict:\n${r.out}`);
  assert.doesNotMatch(r.out, /cannot read/, r.out);
  assert.equal(r.code, explicit.code, r.out);
  assert.equal(r.out, explicit.out);
  if (r.code === 0) assert.match(r.out, / in all 8 places /);
});
