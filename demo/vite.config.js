import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import NodeResolver from 'bpmnlint/lib/resolver/node-resolver';
import compileLintConfig from 'bpmnlint/lib/support/compile-config';
import { defineConfig, normalizePath } from 'vite';
import { ConfigError, LINT_CONFIG, ROOT, loadDescriptors } from '../tools/lib/config.mjs';

// The moddle descriptors the demo registers come from the same place as for
// bpmnlint and every check: the "moddleExtensions" map in .bpmnlintrc, read by
// tools/lib/config.mjs. src/main.js imports them as the virtual module
// `virtual:moddle-extensions`, a { prefix: descriptor } map in .bpmnlintrc
// order, and passes it to the Modeler as is. So renaming, moving or adding a
// descriptor changes .bpmnlintrc only, nothing in demo/. The module imports
// each descriptor file, so the dev server reloads on a descriptor edit; it
// also reloads when .bpmnlintrc changes.
const MODDLE_EXTENSIONS = 'virtual:moddle-extensions';
const RESOLVED_MODDLE_EXTENSIONS = `\0${MODDLE_EXTENSIONS}`;

function moddleExtensions() {
  return {
    name: 'moddle-extensions',
    resolveId(id) {
      if (id === MODDLE_EXTENSIONS) return RESOLVED_MODDLE_EXTENSIONS;
    },
    load(id) {
      if (id !== RESOLVED_MODDLE_EXTENSIONS) return;
      this.addWatchFile(join(ROOT, LINT_CONFIG));
      let entries;
      try {
        entries = loadDescriptors();
      } catch (err) {
        if (!(err instanceof ConfigError)) throw err;
        this.error(`cannot register the moddle descriptors of ${LINT_CONFIG}:\n${err.message}`);
      }
      const imports = entries.map((e, i) => `import descriptor${i} from ${JSON.stringify(normalizePath(e.file))};`);
      const map = entries.map((e, i) => `  ${JSON.stringify(e.key)}: descriptor${i}`);
      return `${imports.join('\n')}\nexport default {\n${map.join(',\n')}\n};\n`;
    }
  };
}

// The findings below the diagram come from bpm-plus-diagnostics. It needs Node.js
// 24, so it is an optional dependency: on Node.js 22 npm leaves it out, and the
// demo runs without findings.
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
