# bpmnlint-plugin-myext

[bpmnlint](https://github.com/bpmn-io/bpmnlint) rules for the MyExtension BPMN
extension. They check its data, the `myext:` elements under
`<bpmn:extensionElements>`, which the official BPMN schema does not check.

## Usage

The rules need the descriptor from the main package, `bpmn-js-my-extension`, so
install both:

```bash
npm install --save-dev bpmnlint bpmnlint-plugin-myext bpmn-js-my-extension
```

If your application already has `bpmn-js-my-extension`, leave it out here:
`--save-dev` would move it to `devDependencies`.

Packages from GitHub Packages are named `@<owner>/…` and need a token: see
[Install](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/usage.md#install).

Create a `.bpmnlintrc`:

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

Then lint your diagrams:

```bash
npx bpmnlint "diagrams/**/*.bpmn"
```

Check the path yourself: bpmnlint prints nothing and exits with 0 when no file
matches, which looks like success.

You need bpmnlint 11.5 or later: older versions ignore `moddleExtensions`.
Without it, `annotation-requires-category` checks nothing, and
`no-unrecognized-extension-elements` reports every `myext:` element.

## Rules

| Rule | In `recommended` | Reports |
|------|------------------|---------|
| `annotation-requires-category` | `error` | a `myext:Annotation` whose `category` is missing, empty or only whitespace |
| `no-unrecognized-extension-elements` | `error` | `myext:` data that bpmnlint does not know: `moddleExtensions` is missing, or the diagram uses another namespace URI, such as another version of the format |

More under
[Linting diagrams with the plugin](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/usage.md#linting-diagrams-with-the-plugin).
