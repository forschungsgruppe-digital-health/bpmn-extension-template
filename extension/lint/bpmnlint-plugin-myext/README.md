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

```bash
npx bpmnlint "diagrams/**/*.bpmn"
```

Needs bpmnlint 11.5 or later, the first release that reads
`moddleExtensions`. Without that entry bpmnlint does not know the `myext:`
types, and these rules report nothing.

## Rules

| Rule | `recommended` | Reports |
|------|---------------|---------|
| `annotation-requires-category` | `error` | a `myext:Annotation` whose `category` attribute is missing, empty or whitespace only |

More in
[Linting diagrams with the plugin](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template#linting-diagrams-with-the-plugin).
