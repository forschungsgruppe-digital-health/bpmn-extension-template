# bpmnlint-plugin-myext

[bpmnlint](https://github.com/bpmn-io/bpmnlint) rules for the MyExtension BPMN
extension (`myext:` namespace). They check the semantics of the extension data
under `<bpmn:extensionElements>`, which the BPMN XSD does not validate.

## Usage

The rules need the extension's moddle descriptor. The main package,
`bpmn-js-my-extension`, exports it as `bpmn-js-my-extension/moddle`:

```bash
npm install --save-dev bpmnlint bpmnlint-plugin-myext bpmn-js-my-extension
```

A package from GitHub Packages has the scope of its owner (`@<owner>/…`) and
installs only with that scope's registry and a token with `read:packages` in
`.npmrc` (see
[Install](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/usage.md#install)).

`.bpmnlintrc`:

```json
{
  "extends": [
    "bpmnlint:recommended",
    "plugin:myext/recommended"
  ],
  "moddleExtensions": {
    "myext": "bpmn-js-my-extension/moddle"
  }
}
```

Lint every diagram under `diagrams/`, or a single file:

```bash
npx bpmnlint "diagrams/**/*.bpmn"
npx bpmnlint diagrams/order.bpmn
```

bpmnlint lints nothing and exits 0 when a path or glob matches no file, and
prints nothing for a file without problems, so a misspelled path or an empty
directory passes silently. Make sure the paths name the files you mean.

Needs bpmnlint 11.5 or later, the first release that reads
`moddleExtensions`. Without that entry bpmnlint does not know the `myext:`
types: `annotation-requires-category` then checks nothing, and
`no-unrecognized-extension-elements` reports every `myext:` element as not
recognised.

## Rules

| Rule | `recommended` | Reports |
|------|---------------|---------|
| `annotation-requires-category` | `error` | a `myext:Annotation` whose `category` attribute is missing, empty or whitespace only |
| `no-unrecognized-extension-elements` | `error` | `myext:` data that bpmnlint could not type: the descriptor is not registered (`moddleExtensions`), or the diagram uses another namespace URI, e.g. another format version |

More in
[Linting diagrams with the plugin](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/usage.md#linting-diagrams-with-the-plugin).
