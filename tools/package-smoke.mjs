#!/usr/bin/env node
//
// Package smoke test: consume the extension the way an application does.
//
// Every other check reads the sources in place. This one tests the PUBLISHED
// shape of the package: the tarball, its `files`, its `exports` map, and
// whether the entry points bundle with the peers a consumer actually has. It
// does the same for the lint plugin, which is published as a package of its
// own: does it load from its tarball and lint like it does in the repo?
//
//   1. `npm pack` the package (the tarball `npm publish` would upload) and
//      check that every `exports` target is in it.
//   2. Install the tarball into a scratch consumer project OUTSIDE the repo,
//      with only the REQUIRED peers, pinned to the versions installed here.
//      npm does not install optional peers, so the properties-panel packages
//      are absent, as they are for an application without a properties panel.
//   3. From that consumer, resolve every `exports` entry with Node and compare
//      the file with the repo copy; import the "./moddle" descriptor as JSON.
//   4. Bundle the main entry (".") plus "./moddle" with Vite into a bpmn-js
//      Modeler. It must not reach an optional peer: Vite replaces a missing
//      optional peer with a stub, and the build fails on its first named import.
//   5. If "./properties-panel" is exported: install the optional peers too and
//      bundle that entry together with bpmn-js-properties-panel.
//   6. For every workspace that is a bpmnlint plugin (bpmnlint-plugin-*, a
//      package of its own): `npm pack` it, check that the tarball has its
//      "main" and a LICENSE, and install it with the main package and bpmnlint
//      into a second consumer with npm's linked install strategy, where a
//      package sees only what it declares (as under pnpm). Lint the examples
//      there with the repo's .bpmnlintrc, its "moddleExtensions" paths turned
//      into the package's exports ("bpmn-js-my-extension/moddle"): the reports
//      must equal the repo's own lint run, and examples/invalid/ must fail with
//      an error from the plugin. This is the consumer .bpmnlintrc the README
//      documents.
//
// Exit 0 = every step passed; exit 1 = a step failed (the message says which).
// Needs a prior `npm install` (for the pinned peer versions and Vite, which
// comes from the demo workspace) and the npm registry or a warm npm cache: the
// consumer installs with --prefer-offline. Pass --keep to keep the scratch
// directory for debugging.
import { spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual, stripVTControlCharacters } from 'node:util';
import { DiagramsError, findDiagrams } from './lib/diagrams.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KEEP = process.argv.includes('--keep');

// Vite's stand-in for an optional peer that is not installed.
const OPTIONAL_PEER_STUB = '__vite-optional-peer-dep';

class SmokeError extends Error {}

function fail(message) {
  throw new SmokeError(message);
}

function ok(message) {
  console.log(`  ok   ${message}`);
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

const posix = (p) => p.split('\\').join('/');

// Is `child` inside `parent` (or equal to it)?
function isInside(parent, child) {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

// --- npm ---------------------------------------------------------------------

// Run npm with the same CLI that runs this script (`npm run` sets
// npm_execpath), so it also works where `npm` is a .cmd shim (Windows).
function npm(args, cwd) {
  const cli = process.env.npm_execpath;
  const viaNode = cli && /npm-cli\.[cm]?js$/.test(cli);
  const res = spawnSync(viaNode ? process.execPath : 'npm', viaNode ? [cli, ...args] : args, {
    cwd,
    encoding: 'utf8',
    shell: !viaNode && process.platform === 'win32'
  });
  if (res.error) fail(`could not run npm ${args[0]}: ${res.error.message}`);
  if (res.status !== 0) {
    fail(`npm ${args.join(' ')} exited ${res.status}:\n${(res.stderr || res.stdout).trim()}`);
  }
  return res.stdout;
}

function installedVersion(name) {
  const file = join(ROOT, 'node_modules', name, 'package.json');
  if (!existsSync(file)) {
    fail(`peer "${name}" is not installed in the repo. Run 'npm install' first ` +
      '(every peer is also a root devDependency).');
  }
  return readJson(file).version;
}

// Write a consumer package.json with `dependencies` and install them.
function installDependencies(consumer, dependencies, npmArgs = []) {
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({
    name: 'package-smoke-consumer',
    private: true,
    type: 'module',
    dependencies
  }, null, 2));
  npm([
    'install', '--prefix', consumer,
    '--no-audit', '--no-fund', '--no-package-lock', '--ignore-scripts',
    '--prefer-offline', '--loglevel=error', ...npmArgs
  ], consumer);
}

function install(consumer, pkgName, tarball, peers) {
  const dependencies = { [pkgName]: `file:${tarball}` };
  for (const name of peers) dependencies[name] = installedVersion(name);
  installDependencies(consumer, dependencies);
  return peers.map((name) => `${name}@${dependencies[name]}`).join(', ');
}

// --- exports -----------------------------------------------------------------

// Every file path a subpath can resolve to, across all conditions.
function exportTargets(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(exportTargets);
  if (value && typeof value === 'object') return Object.values(value).flatMap(exportTargets);
  return [];
}

function exportSubpaths(exportsField) {
  if (typeof exportsField === 'string' || Array.isArray(exportsField)) {
    return { '.': exportsField };
  }
  const keys = Object.keys(exportsField);
  // Conditions only ({ "import": ..., "default": ... }) describe ".".
  if (keys.length && keys.every((k) => !k.startsWith('.'))) return { '.': exportsField };
  return exportsField;
}

const specifier = (pkgName, subpath) => (subpath === '.' ? pkgName : `${pkgName}/${subpath.slice(2)}`);

// Resolves specifiers and imports the descriptor from INSIDE the consumer, so
// Node applies the installed package's `exports` exactly as an application's
// own code would. Prints one JSON object.
const RESOLVE_SCRIPT = `
import { fileURLToPath } from 'node:url';
const { specifiers, json } = JSON.parse(process.argv[2]);
const result = { resolved: {}, json: {} };
for (const s of specifiers) {
  try {
    result.resolved[s] = { path: fileURLToPath(import.meta.resolve(s)) };
  } catch (err) {
    result.resolved[s] = { error: (err.code ? err.code + ': ' : '') + err.message };
  }
}
for (const s of json) {
  try {
    result.json[s] = { value: (await import(s, { with: { type: 'json' } })).default };
  } catch (err) {
    result.json[s] = { error: (err.code ? err.code + ': ' : '') + err.message };
  }
}
process.stdout.write(JSON.stringify(result));
`;

function resolveInConsumer(consumer, specifiers, json) {
  const script = join(consumer, 'resolve-exports.mjs');
  writeFileSync(script, RESOLVE_SCRIPT);
  const res = spawnSync(process.execPath, [
    '--disable-warning=ExperimentalWarning', script, JSON.stringify({ specifiers, json })
  ], { cwd: consumer, encoding: 'utf8' });
  if (res.status !== 0) fail(`resolving the exports from the consumer crashed:\n${res.stderr.trim()}`);
  return JSON.parse(res.stdout);
}

// --- bundling ----------------------------------------------------------------

// Vite is a devDependency of the demo workspace; resolve it from there.
async function loadVite() {
  for (const base of [join(ROOT, 'demo', 'package.json'), join(ROOT, 'package.json')]) {
    try {
      return await import(pathToFileURL(createRequire(base).resolve('vite')).href);
    } catch {
      // try the next location
    }
  }
  fail("cannot load Vite (a devDependency of demo/). Run 'npm install' first.");
}

async function bundle(vite, consumer, label, entry, expectedFiles) {
  const entryFile = join(consumer, `${label}-entry.js`);
  writeFileSync(entryFile, entry);

  let result;
  try {
    result = await vite.build({
      configFile: false,
      root: consumer,
      logLevel: 'silent',
      build: {
        write: false,
        minify: false,
        reportCompressedSize: false,
        lib: { entry: entryFile, formats: ['es'], fileName: label }
      }
    });
  } catch (err) {
    const hint = err.message.includes(OPTIONAL_PEER_STUB)
      ? `\nHint: "${OPTIONAL_PEER_STUB}:<peer>" means the ${label} entry imports an optional peer ` +
        'that is not installed. Keep such imports behind a separate entry point (e.g. "./properties-panel").'
      : '';
    fail(`Vite could not bundle the ${label} entry:\n${err.message}${hint}`);
  }

  const outputs = [].concat(result).flatMap((r) => r.output || []);
  const ids = outputs
    .filter((o) => o.type === 'chunk')
    .flatMap((c) => c.moduleIds || Object.keys(c.modules || {}))
    .map(posix);

  const stubs = ids.filter((id) => id.includes(OPTIONAL_PEER_STUB));
  if (stubs.length) {
    fail(`the ${label} bundle imports an optional peer that a consumer may not have:\n` +
      stubs.map((s) => `  ${s}`).join('\n'));
  }
  // Virtual modules ("\0..." or bare ids) are not files; only check real paths.
  const fromRepo = ids.filter((id) => isAbsolute(id) && isInside(ROOT, id));
  if (fromRepo.length) {
    fail(`the ${label} bundle used files from the repo checkout instead of the installed package:\n` +
      fromRepo.slice(0, 5).map((s) => `  ${s}`).join('\n'));
  }
  const missing = expectedFiles.filter((f) => !ids.includes(posix(f)));
  if (missing.length) {
    fail(`the ${label} bundle does not contain the package file(s) it imports:\n` +
      missing.map((s) => `  ${s}`).join('\n'));
  }
  return ids.length;
}

// --- lint plugins ------------------------------------------------------------

// bpmnlint loads "plugin:<key>/<config>" only from an installed package named
// bpmnlint-plugin-<key> (@scope/bpmnlint-plugin-<key> for "@scope/<key>").
const LINT_PLUGIN_NAME = /^(@[^/]+\/)?bpmnlint-plugin-(.+)$/;

// The workspaces that are bpmnlint plugins, i.e. packages of their own.
function lintPluginWorkspaces(pkg) {
  const patterns = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages || [];
  return patterns
    .flatMap((pattern) => globSync(pattern, { cwd: ROOT }))
    .filter((dir) => existsSync(join(ROOT, dir, 'package.json')))
    .map((dir) => ({ dir: posix(dir), manifest: readJson(join(ROOT, dir, 'package.json')) }))
    .filter(({ manifest }) => !manifest.private && LINT_PLUGIN_NAME.test(manifest.name || ''))
    .map((plugin) => {
      const [, scope = '', key] = LINT_PLUGIN_NAME.exec(plugin.manifest.name);
      return { ...plugin, key: scope + key };
    });
}

// Plugin keys a bpmnlint config uses: "myext" for an extends entry
// "plugin:myext/recommended" or a rule "myext/annotation-requires-category".
function configuredPluginKeys(config) {
  const keys = new Set();
  for (const entry of [].concat(config.extends || [])) {
    const m = /^plugin:(.+)\/[^/]+$/.exec(entry);
    if (m) keys.add(m[1]);
  }
  for (const rule of Object.keys(config.rules || {})) {
    const i = rule.lastIndexOf('/');
    if (i > 0) keys.add(rule.slice(0, i));
  }
  return keys;
}

// Run the bpmnlint CLI installed for `cwd` on `files` (relative to `cwd`), with
// the .bpmnlintrc in `cwd`. The absolute paths bpmnlint prints are made
// relative to `cwd`, so two runs on copies of the same files compare equal.
function bpmnlint(cwd, files) {
  const bin = createRequire(join(cwd, 'package.json')).resolve('bpmnlint/bin/bpmnlint.js');
  const res = spawnSync(process.execPath, ['--no-warnings', bin, ...files], { cwd, encoding: 'utf8' });
  if (res.error) fail(`could not run bpmnlint: ${res.error.message}`);
  const clean = (text) => stripVTControlCharacters(text || '')
    .split(realpathSync(cwd) + sep).join('<cwd>/')
    .trimEnd();
  return { status: res.status, stdout: clean(res.stdout), stderr: clean(res.stderr) };
}

// bpmnlint reports a rule that throws while it loads (e.g. on a require of an
// undeclared package) only as "cannot resolve rule <name> from <plugin>".
// Load that rule in the consumer directly to show the underlying error.
function ruleLoadHint(consumer, stderr) {
  const m = /cannot resolve rule <([^>]+)> from <([^>]+)>/.exec(stderr);
  if (!m) return '';
  const [, rule, plugin] = m;
  const pluginName = LINT_PLUGIN_NAME.test(plugin) ? plugin : plugin.replace(/^(@[^/]+\/)?/, '$1bpmnlint-plugin-');
  const id = `${pluginName}/rules/${rule}`;
  const res = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(id)})`], { cwd: consumer, encoding: 'utf8' });
  if (res.status === 0) return '';
  const error = res.stderr.split('\n').find((l) => /^\w*Error\b/.test(l)) || res.stderr.trim();
  return `\nrequire("${id}") in the consumer: ${error}\nHint: the rule file and every plugin file it ` +
    'requires (e.g. under lib/) must be in the tarball ("files"), and a rule may require only Node ' +
    'built-ins, files of its plugin and packages the plugin declares in "dependencies" or ' +
    '"peerDependencies".';
}

// The repo's .bpmnlintrc as a consumer writes it: a "moddleExtensions" path
// into this repo becomes the package specifier that exports the same file
// ("./extension/model/myExtension.json" -> "bpmn-js-my-extension/moddle").
function consumerLintConfig(pkg, subpaths, config) {
  const moddleExtensions = {};
  for (const [prefix, ref] of Object.entries(config.moddleExtensions || {})) {
    if (!/^\.\.?\//.test(ref)) {
      moddleExtensions[prefix] = ref;
      continue;
    }
    const file = resolve(ROOT, ref);
    const subpath = Object.keys(subpaths).find((s) => !s.includes('*') &&
      exportTargets(subpaths[s]).some((target) => resolve(ROOT, target) === file));
    if (!subpath) {
      fail(`.bpmnlintrc: moddleExtensions["${prefix}"] -> ${ref} is not exported by ${pkg.name}, ` +
        'so a consumer of the lint plugin cannot register it. Add it to "exports".');
    }
    moddleExtensions[prefix] = specifier(pkg.name, subpath);
  }
  return { ...config, moddleExtensions };
}

// Pack a lint-plugin workspace, install it from the tarball the way a consumer
// does, and lint the examples with it. The install uses npm's linked strategy:
// every package sees only its own declared dependencies (as under pnpm), so a
// rule that requires a package the plugin does not declare fails to load.
// The result must equal the repo's own lint run, report for report.
function smokeLintPlugin({ scratch, packDir, pkg, subpaths, tarball, plugin }) {
  const { dir, manifest, key } = plugin;

  const rc = join(ROOT, '.bpmnlintrc');
  if (!existsSync(rc)) fail(`there is no .bpmnlintrc to lint with the plugin ${manifest.name}.`);
  const config = readJson(rc);
  if (!configuredPluginKeys(config).has(key)) {
    fail(`.bpmnlintrc does not use the lint plugin ${manifest.name} ` +
      `(no "plugin:${key}/..." in "extends", no "${key}/..." rule), so its rules are never run.`);
  }

  const [packed] = JSON.parse(npm([
    'pack', '--json', '--workspace', dir, '--pack-destination', packDir, '--loglevel=error'
  ], ROOT));
  const pluginTarball = join(packDir, basename(packed.filename));
  const files = new Set(packed.files.map((f) => posix(f.path)));
  ok(`npm pack --workspace ${dir}: ${basename(pluginTarball)} (${files.size} files)`);

  const main = posix(manifest.main || 'index.js').replace(/^\.\//, '');
  if (![main, `${main}.js`, `${main}/index.js`].some((f) => files.has(f))) {
    fail(`${manifest.name}: its "main" ${main} is not in the tarball (check "files").`);
  }
  // npm ships only the LICENSE in the package's own directory, not the repo's.
  if (!files.has('LICENSE')) {
    fail(`${manifest.name}: the tarball has no LICENSE. Add ${dir}/LICENSE (a copy of the root LICENSE).`);
  }
  if (manifest.license === pkg.license && existsSync(join(ROOT, 'LICENSE')) &&
      !readFileSync(join(ROOT, dir, 'LICENSE')).equals(readFileSync(join(ROOT, 'LICENSE')))) {
    fail(`${dir}/LICENSE differs from the root LICENSE; keep the copy in step.`);
  }
  ok(`${manifest.name} tarball ships ${main} and LICENSE`);

  const consumer = join(scratch, `lint-consumer-${basename(dir)}`);
  mkdirSync(consumer);
  // Only the required peers of the main package: npm would otherwise install
  // the newest bpmn-js, which may not be in the cache.
  const peers = Object.keys(pkg.peerDependencies || {})
    .filter((p) => !pkg.peerDependenciesMeta?.[p]?.optional);
  const dependencies = {
    [manifest.name]: `file:${pluginTarball}`,
    [pkg.name]: `file:${tarball}`,
    bpmnlint: installedVersion('bpmnlint')
  };
  for (const name of peers) dependencies[name] = installedVersion(name);
  installDependencies(consumer, dependencies, ['--install-strategy=linked']);
  ok(`install ${manifest.name} + ${pkg.name} + bpmnlint@${dependencies.bpmnlint} (linked strategy)`);

  const consumerConfig = consumerLintConfig(pkg, subpaths, config);
  writeFileSync(join(consumer, '.bpmnlintrc'), JSON.stringify(consumerConfig, null, 2));
  cpSync(join(ROOT, 'examples'), join(consumer, 'examples'), { recursive: true });
  const refs = Object.entries(consumerConfig.moddleExtensions).map(([k, v]) => `${k}: ${v}`).join(', ');

  // A report row "  <id>  error  <message>  <key>/<rule>"; the id may be empty.
  // The lookahead stops an id-less "warning"/"info"/"rule-error" row whose
  // message starts with "error" from counting (see tools/lint-expect-fail.mjs).
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pluginError = new RegExp(
    `^\\s+(?:(?!(?:warning|info|rule-error)\\s)\\S+\\s+)?error\\s+.*\\s${escapedKey}/\\S+\\s*$`, 'm'
  );

  for (const [kind, mustFail] of [['valid', false], ['invalid', true]]) {
    // The same files the repo's own lint run checks (tools/lint.mjs), found
    // with the shared discovery rule; the consumer has a copy of examples/.
    const dir = `examples/${kind}`;
    let files;
    try {
      files = findDiagrams(dir, { cwd: ROOT });
    } catch (err) {
      if (!(err instanceof DiagramsError)) throw err;
      fail(err.message);
    }
    if (!files.length) fail(`no diagram under ${dir}/ to lint with the installed ${manifest.name}.`);
    const pattern = `${dir}/`;
    const got = bpmnlint(consumer, files);
    const want = bpmnlint(ROOT, files);
    if (got.stderr || got.status !== (mustFail ? 1 : 0)) {
      fail(`bpmnlint with the installed ${manifest.name} exited ${got.status} on ${pattern} ` +
        `(expected ${mustFail ? 1 : 0}):\n${got.stderr || got.stdout}${ruleLoadHint(consumer, got.stderr)}`);
    }
    if (mustFail && !pluginError.test(got.stdout)) {
      fail(`bpmnlint with the installed ${manifest.name} rejected ${pattern}, but no rule of the plugin ` +
        `reported an error:\n${got.stdout}`);
    }
    if (got.status !== want.status || got.stdout !== want.stdout || got.stderr !== want.stderr) {
      fail(`bpmnlint with the installed ${manifest.name} reports something else on ${pattern} than in ` +
        `the repo:\n--- repo (exit ${want.status})\n${want.stdout}${want.stderr}\n` +
        `--- consumer (exit ${got.status})\n${got.stdout}${got.stderr}`);
    }
  }
  ok(`lint the examples with the installed ${manifest.name} (${refs}): same reports as in the repo`);
}

// --- main --------------------------------------------------------------------

async function main() {
  const pkg = readJson(join(ROOT, 'package.json'));
  console.log(`package smoke test: ${pkg.name}@${pkg.version}`);

  if (!pkg.exports) {
    fail('package.json has no "exports" map, so consumers can only deep-import internal files.');
  }
  const subpaths = exportSubpaths(pkg.exports);
  for (const required of ['.', './moddle', './package.json']) {
    if (!(required in subpaths)) fail(`"exports" has no "${required}" entry.`);
  }
  const concrete = Object.keys(subpaths).filter((s) => !s.includes('*'));

  const scratch = mkdtempSync(join(realpathSync(tmpdir()), 'package-smoke-'));
  try {
    if (isInside(ROOT, scratch)) {
      fail(`the scratch directory ${scratch} is inside the repo; node_modules lookups would ` +
        'reach the repo\'s own packages. Point TMPDIR elsewhere.');
    }

    // 1. pack
    const packDir = join(scratch, 'pack');
    mkdirSync(packDir);
    const [packed] = JSON.parse(npm(['pack', '--json', '--pack-destination', packDir, '--loglevel=error'], ROOT));
    const tarball = join(packDir, basename(packed.filename));
    const packedFiles = new Set(packed.files.map((f) => posix(f.path)));
    ok(`npm pack: ${basename(tarball)} (${packedFiles.size} files)`);

    for (const subpath of concrete) {
      for (const target of exportTargets(subpaths[subpath])) {
        const file = posix(target).replace(/^\.\//, '');
        if (!packedFiles.has(file)) {
          fail(`exports["${subpath}"] -> ${target} is not in the tarball ` +
            '(missing file, or not covered by "files").');
        }
      }
    }
    ok(`every "exports" target is in the tarball (${concrete.join(', ')})`);

    // 2. install with the required peers only
    const peers = Object.keys(pkg.peerDependencies || {});
    const optional = new Set(peers.filter((p) => pkg.peerDependenciesMeta?.[p]?.optional));
    const requiredPeers = peers.filter((p) => !optional.has(p));

    const consumer = join(scratch, 'consumer');
    mkdirSync(consumer);
    ok(`install the tarball with the required peers only: ${install(consumer, pkg.name, tarball, requiredPeers) || '(none)'}`);
    const installedDir = realpathSync(join(consumer, 'node_modules', ...pkg.name.split('/')));
    for (const p of optional) {
      if (existsSync(join(consumer, 'node_modules', p))) {
        fail(`optional peer "${p}" was installed anyway; the check would not prove the main entry works without it.`);
      }
    }

    // 3. resolve every export from the consumer
    const moddleSpec = specifier(pkg.name, './moddle');
    const { resolved, json } = resolveInConsumer(
      consumer, concrete.map((s) => specifier(pkg.name, s)), [moddleSpec]
    );
    const resolvedFile = {};
    for (const subpath of concrete) {
      const spec = specifier(pkg.name, subpath);
      const r = resolved[spec];
      if (r.error) fail(`"${spec}" does not resolve from a consumer: ${r.error}`);
      if (!isInside(installedDir, r.path)) fail(`"${spec}" resolves outside the installed package: ${r.path}`);
      const rel = posix(relative(installedDir, r.path));
      const repoFile = join(ROOT, rel);
      if (rel === 'package.json') {
        const shipped = readJson(r.path);
        if (shipped.name !== pkg.name || !isDeepStrictEqual(shipped.exports, pkg.exports)) {
          fail(`"${spec}" is not this package's package.json.`);
        }
      } else if (!existsSync(repoFile) || !readFileSync(r.path).equals(readFileSync(repoFile))) {
        fail(`"${spec}" resolves to ${rel}, which differs from the repo copy.`);
      }
      resolvedFile[subpath] = realpathSync(r.path);
      ok(`resolve "${spec}" -> ${rel}`);
    }

    const descriptor = json[moddleSpec];
    if (descriptor.error) fail(`"${moddleSpec}" cannot be imported as JSON in Node: ${descriptor.error}`);
    if (!isDeepStrictEqual(descriptor.value, readJson(resolvedFile['./moddle']))) {
      fail(`importing "${moddleSpec}" as JSON does not yield the descriptor.`);
    }
    const { prefix, uri } = descriptor.value;
    if (typeof prefix !== 'string' || typeof uri !== 'string') {
      fail(`"${moddleSpec}" is not a moddle descriptor (no "prefix"/"uri").`);
    }
    ok(`import "${moddleSpec}" as JSON in Node (prefix "${prefix}", uri ${uri})`);

    // 4. bundle the main entry without the optional peers
    const vite = await loadVite();
    const coreModules = await bundle(vite, consumer, 'main', [
      "import BpmnModeler from 'bpmn-js/lib/Modeler';",
      `import MyExtModule from '${pkg.name}';`,
      `import myExtModdle from '${moddleSpec}';`,
      '',
      'export function createModeler(container) {',
      '  return new BpmnModeler({',
      '    container,',
      '    additionalModules: [MyExtModule],',
      `    moddleExtensions: { ${JSON.stringify(prefix)}: myExtModdle }`,
      '  });',
      '}',
      ''
    ].join('\n'), [resolvedFile['.'], resolvedFile['./moddle']]);
    ok(`bundle "${pkg.name}" + "${moddleSpec}" with Vite, required peers only (${coreModules} modules)`);

    // 5. bundle the properties-panel entry with the optional peers installed
    if ('./properties-panel' in subpaths) {
      if (optional.size) {
        ok(`install the optional peers too: ${install(consumer, pkg.name, tarball, peers)}`);
      }
      const panelSpec = specifier(pkg.name, './properties-panel');
      const withPanel = peers.includes('bpmn-js-properties-panel');
      const panelModules = await bundle(vite, consumer, 'properties-panel', [
        "import BpmnModeler from 'bpmn-js/lib/Modeler';",
        withPanel
          ? "import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';"
          : '',
        `import MyExtPropertiesPanelModule from '${panelSpec}';`,
        `import myExtModdle from '${moddleSpec}';`,
        '',
        'export function createModeler(container, parent) {',
        '  return new BpmnModeler({',
        '    container,',
        '    propertiesPanel: { parent },',
        '    additionalModules: [',
        withPanel ? '      BpmnPropertiesPanelModule, BpmnPropertiesProviderModule,' : '',
        '      MyExtPropertiesPanelModule',
        '    ],',
        `    moddleExtensions: { ${JSON.stringify(prefix)}: myExtModdle }`,
        '  });',
        '}',
        ''
      ].join('\n'), [resolvedFile['./properties-panel'], resolvedFile['./moddle']]);
      ok(`bundle "${panelSpec}" with Vite and the properties panel (${panelModules} modules)`);
    }

    // 6. lint plugins: install each packed plugin and lint the examples with it
    const plugins = lintPluginWorkspaces(pkg);
    if (!plugins.length) console.log('  skip no bpmnlint-plugin-* workspace to check');
    for (const plugin of plugins) {
      smokeLintPlugin({ scratch, packDir, pkg, subpaths, tarball, plugin });
    }

    console.log('package smoke test OK');
  } finally {
    if (KEEP) console.log(`scratch directory kept: ${scratch}`);
    else rmSync(scratch, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (err) {
  if (!(err instanceof SmokeError)) throw err;
  console.error(`FAIL package smoke test: ${err.message}`);
  process.exitCode = 1;
}
