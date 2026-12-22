// The bpmnlint plugins of this repository and the rules they ship.
//
// A lint plugin of this repository is an npm workspace (the "workspaces" of
// the root package.json) whose package is named bpmnlint-plugin-<key> or
// @scope/bpmnlint-plugin-<key>. bpmnlint loads "plugin:<key>/<config>" only
// from a package of that name, and reports the plugin's rules as
// "<key>/<rule>" ("@scope/<key>/<rule>" for a scoped one).
//
// Its rules are the ones bpmnlint's resolver can load from it: every key of
// the `rules` map its main module exports, and every rules/<rule>.js.
//
// Used by the negative lint (tools/lint-expect-fail.mjs: every rule needs a
// negative fixture) and the package smoke test (tools/package-smoke.mjs: every
// published plugin is packed and installed).
import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ROOT } from './config.mjs';

/** The package name of a bpmnlint plugin: $1 the scope ("@scope/"), $2 the key. */
export const LINT_PLUGIN_NAME = /^(@[^/]+\/)?bpmnlint-plugin-(.+)$/;

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const posix = (p) => p.split('\\').join('/');

/**
 * The workspaces of `root` that are bpmnlint plugins, private ones included.
 * @param {{ root?: string, pkg?: object }} [options] the repository root
 *   (default: this checkout) and, if already read, its package.json
 * @returns {{ dir: string, manifest: object, key: string }[]} `dir` relative
 *   to `root`, with "/" as the separator; `key` as in "plugin:<key>/recommended"
 */
export function lintPluginWorkspaces({ root = ROOT, pkg = readJson(join(root, 'package.json')) } = {}) {
  const patterns = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages || [];
  return patterns
    .flatMap((pattern) => globSync(pattern, { cwd: root }))
    .map(posix)
    .filter((dir) => existsSync(join(root, dir, 'package.json')))
    .map((dir) => ({ dir, manifest: readJson(join(root, dir, 'package.json')) }))
    .filter(({ manifest }) => LINT_PLUGIN_NAME.test(manifest.name || ''))
    .map((plugin) => {
      const [, scope = '', key] = LINT_PLUGIN_NAME.exec(plugin.manifest.name);
      return { ...plugin, key: scope + key };
    });
}

/**
 * The rules a plugin workspace ships, as bpmnlint reports them
 * ("myext/annotation-requires-category"), sorted. Loads the plugin's main
 * module; an error while loading it is thrown.
 * @param {{ dir: string, key: string }} plugin from lintPluginWorkspaces()
 * @param {{ root?: string }} [options]
 * @returns {string[]}
 */
export function lintPluginRules(plugin, { root = ROOT } = {}) {
  const dir = join(root, plugin.dir);
  const names = new Set();
  const rulesDir = join(dir, 'rules');
  if (existsSync(rulesDir)) {
    for (const entry of readdirSync(rulesDir, { withFileTypes: true })) {
      if (entry.isFile() && !entry.name.startsWith('.') && entry.name.endsWith('.js')) {
        names.add(entry.name.slice(0, -'.js'.length));
      }
    }
  }
  const main = createRequire(join(dir, 'package.json'))(dir);
  for (const name of Object.keys(main?.rules || {})) names.add(name);
  return [...names].sort().map((name) => `${plugin.key}/${name}`);
}
