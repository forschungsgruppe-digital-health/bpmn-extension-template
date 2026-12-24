// Vite plugin for the module `virtual:moddle-extensions`: the moddle
// descriptors as a { prefix: descriptor } map, in .bpmnlintrc order, ready for
// the `moddleExtensions` option of a bpmn-js Modeler.
//
// The descriptors come from the same place as for bpmnlint and every check:
// the "moddleExtensions" map in .bpmnlintrc, read by config.mjs. So renaming,
// moving or adding a descriptor changes .bpmnlintrc only. The demo
// (demo/vite.config.js) and the panel test (vitest.config.js) use it.
//
// The module imports each descriptor file, so the dev server reloads on a
// descriptor edit. It also reloads when .bpmnlintrc changes.
import { join } from 'node:path';
import { ConfigError, LINT_CONFIG, ROOT, loadDescriptors } from './config.mjs';

const ID = 'virtual:moddle-extensions';
const RESOLVED_ID = `\0${ID}`;

export function moddleExtensions() {
  return {
    name: 'moddle-extensions',
    resolveId(id) {
      if (id === ID) return RESOLVED_ID;
    },
    load(id) {
      if (id !== RESOLVED_ID) return;
      this.addWatchFile(join(ROOT, LINT_CONFIG));
      let entries;
      try {
        entries = loadDescriptors();
      } catch (err) {
        if (!(err instanceof ConfigError)) throw err;
        this.error(`cannot register the moddle descriptors of ${LINT_CONFIG}:\n${err.message}`);
      }
      // Vite wants "/" in an import path, on Windows too.
      const imports = entries.map((e, i) => `import descriptor${i} from ${JSON.stringify(e.file.replaceAll('\\', '/'))};`);
      const map = entries.map((e, i) => `  ${JSON.stringify(e.key)}: descriptor${i}`);
      return `${imports.join('\n')}\nexport default {\n${map.join(',\n')}\n};\n`;
    }
  };
}
