# Your custom BPMN extension

Author your extension here. The parts:

- `model/` — the moddle descriptor (JSON) that defines the data your extension
  persists into the BPMN XML. This is the **required** core and the single
  source of truth. (`model/*.xsd` is *generated* from it by `npm run xsd:gen`
  for XSD-native validation and checked by `npm run validate`; regenerate and
  commit it after every descriptor change, never hand-edit it.)
- `lint/bpmnlint-plugin-myext/` — custom bpmnlint rules that enforce the
  semantics of your extension data, one file per rule under `rules/`, each
  with a RuleTester test under `test/rules/` (`npm run test:lint`, part of
  `npm run validate`; not published) and a negative fixture in
  `examples/invalid/myext/<rule>/` that only this rule rejects
  (`npm run lint:invalid:expect-fail` fails for a rule without one). `lib/`
  holds what the rules share: the namespace (`lib/namespace.js`, which must
  match the descriptor's `prefix` and `uri`) and where a report points
  (`lib/locate.js`).
  `no-unrecognized-extension-elements` reports myext data that bpmn-moddle
  left untyped, because the descriptor is not registered or the diagram uses
  another namespace URI; type-based rules never see such data.
  The plugin is published as its own npm package, `bpmnlint-plugin-myext`,
  with the release version (bpmnlint loads `plugin:myext/...` only from a
  package of that name); see "Linting diagrams with the plugin" in the root
  `README.md` for the consumer `.bpmnlintrc`. It has no dependencies: a rule
  may `require` only Node built-ins and the plugin's own files (`lib/`,
  `rules/`). Its `README.md` is the package's npm page (list each new rule
  there), and its `LICENSE` is a copy of the root `LICENSE`.
- `src/` — *optional* bpmn-js modules (custom renderer, palette entries,
  context-pad actions, modeling rules, properties-panel groups). These change
  the editor/viewer behaviour but are not needed for the data to be valid.
  They are published as two entry points (see the `exports` map in the root
  `package.json` and "Consuming the extension" in the root `README.md`):
  - `index.js` is the core module, the package's main entry
    (`bpmn-js-my-extension`). It may import only the required peers
    (`bpmn-js`, `diagram-js`). Put renderers, palette entries and modeling
    rules here. Empty in the sample.
  - `properties-panel.js` is the properties-panel module
    (`bpmn-js-my-extension/properties-panel`). It depends on the core module and
    registers `MyExtPropertiesProvider.js`, so everything that imports the
    optional peers `@bpmn-io/properties-panel` / `bpmn-js-properties-panel`
    stays behind this entry point. `npm run package:smoke` fails if the main
    entry reaches one of them.

  `MyExtPropertiesProvider.js` is a properties-panel group for editing the
  annotation. It batches each edit, including creating missing
  `extensionElements` / annotation, into one undo step via
  `properties-panel.multi-command-executor`, and never writes data the lint
  rule rejects. Keep both guarantees when you add entries.
  Try it live with the [`demo/`](../demo/) playground (`npm run demo`).
  Everything here is published, so `npm run validate` syntax-checks every script
  (`npm run src:syntax`) and bundles the module through the demo build
  (`npm run demo:build`); the build reaches only what `index.js` imports.
  Learn the pattern from the canonical bpmn.io examples:
  [custom-meta-model](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-meta-model)
  (the descriptor) and
  [properties-panel-extension](https://github.com/bpmn-io/bpmn-js-examples/tree/main/properties-panel-extension)
  (this provider).

Rename the placeholder extension (prefix `myext`, name `MyExtension`,
descriptor `myExtension.json`) to your own everywhere, with the checklist in
[Renaming the placeholder](../README.md#renaming-the-placeholder) in the root
`README.md`; it also covers `lib/namespace.js` in the lint plugin, which must
hold your descriptor's `prefix` and `uri`. Of the configuration, only
`.bpmnlintrc` (`moddleExtensions`), `package.json` (`exports`) and
`release-please-config.json` (`extra-files`) name the descriptor's path; the
tools, the tests and the demo read it from `.bpmnlintrc`. See the root
`README.md` for the full anatomy and workflow.
