import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import NodeResolver from 'bpmnlint/lib/resolver/node-resolver';
import compileLintConfig from 'bpmnlint/lib/support/compile-config';
import { defineConfig } from 'vite';
import { LINT_CONFIG, ROOT } from '../tools/lib/config.mjs';
import { moddleExtensions } from '../tools/lib/vite-moddle-extensions.mjs';

// The findings below the diagram come from bpm-plus-diagnostics. It is an optional
// dependency, so that one `npm uninstall` is enough to do without it (README.md):
// the demo then runs without findings.
function hasDiagnostics() {
  try {
    createRequire(import.meta.url).resolve('@forschungsgruppe-digital-health/bpm-plus-diagnostics');
    return true;
  } catch {
    return false;
  }
}

// `virtual:bpmnlint-config`: the rules that .bpmnlintrc turns on, as a module for
// the browser. The rules are CommonJS, so the dev server has to bundle them. It
// does that at each start: restart it after a change of a rule or of .bpmnlintrc.
const LINT_MODULE = 'virtual:bpmnlint-config';
const RESOLVED_LINT_MODULE = `\0${LINT_MODULE}`;

async function lintConfig() {
  const config = JSON.parse(readFileSync(join(ROOT, LINT_CONFIG), 'utf8'));
  const code = await compileLintConfig(
    { ...config, moddleExtensions: {} },
    new NodeResolver({ require: createRequire(import.meta.url) })
  );
  const rules = [...code.matchAll(/^import \w+ from '(.+)';$/gm)].map(([, rule]) => rule);
  return {
    name: 'bpmnlint-config',
    config: () => ({ optimizeDeps: { include: ['bpmnlint', ...rules], force: true } }),
    resolveId(id) {
      if (id === LINT_MODULE) return RESOLVED_LINT_MODULE;
    },
    load(id) {
      if (id === RESOLVED_LINT_MODULE) return code;
    }
  };
}

const diagnostics = hasDiagnostics();

// On GitHub Pages the app is served from the site's base path: /<repo>/ for a
// project site, / for a <owner>.github.io repository or a custom domain, and
// assets must be requested from there. The Pages workflow sets BASE_PATH from
// actions/configure-pages; locally (dev / preview) it defaults to "/".
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [moddleExtensions(), diagnostics && lintConfig()],
  resolve: {
    alias: {
      'virtual:diagnostics': fileURLToPath(
        new URL(diagnostics ? './src/diagnostics.js' : './src/no-diagnostics.js', import.meta.url)
      )
    },
    // extension/src lives outside demo/ and resolves bare imports from the repo
    // root. If npm nests these packages under demo/node_modules instead of
    // hoisting them, the build would otherwise see two copies (or an empty
    // optional-peer stub). Dedupe forces a single copy for the whole bundle.
    dedupe: [
      'bpmn-js',
      'diagram-js',
      'bpmn-js-properties-panel',
      '@bpmn-io/properties-panel'
    ]
  }
});
