#!/usr/bin/env node
//
// Package smoke test: consume the extension the way an application does.
//
// Every other check reads the sources in place. This one tests the PUBLISHED
// shape of the package: the tarball, its `files`, its `exports` map, and
// whether the entry points bundle with the peers a consumer actually has.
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
//
// Exit 0 = every step passed; exit 1 = a step failed (the message says which).
// Needs a prior `npm install` (for the pinned peer versions and Vite, which
// comes from the demo workspace) and the npm registry or a warm npm cache: the
// consumer installs with --prefer-offline. Pass --keep to keep the scratch
// directory for debugging.
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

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

function install(consumer, pkgName, tarball, peers) {
  const dependencies = { [pkgName]: `file:${tarball}` };
  for (const name of peers) dependencies[name] = installedVersion(name);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({
    name: 'package-smoke-consumer',
    private: true,
    type: 'module',
    dependencies
  }, null, 2));
  npm([
    'install', '--prefix', consumer,
    '--no-audit', '--no-fund', '--no-package-lock', '--ignore-scripts',
    '--prefer-offline', '--loglevel=error'
  ], consumer);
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
