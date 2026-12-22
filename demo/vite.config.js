import { join } from 'node:path';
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

// On GitHub Pages the app is served from the site's base path: /<repo>/ for a
// project site, / for a <owner>.github.io repository or a custom domain, and
// assets must be requested from there. The Pages workflow sets BASE_PATH from
// actions/configure-pages; locally (dev / preview) it defaults to "/".
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [moddleExtensions()],
  resolve: {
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
