# The extension

Everything you author lives here. All of it is published, except the tests and
this page.
[Concepts](../docs/concepts.md) explains the ideas behind the parts.

| Part | Required? | What it is |
|------|-----------|------------|
| `model/` | Yes | The moddle descriptor (JSON): the data the extension stores in the BPMN XML. It is the single source of truth; `model/*.xsd` is generated from it. |
| `lint/bpmnlint-plugin-myext/` | Recommended | bpmnlint rules for the semantics of that data, published as a package of its own. |
| `src/` | Optional | bpmn-js modules: renderer, palette entries, context-pad actions, modeling rules, properties-panel groups. They change how the data is shown and edited, not whether it is valid. |

## Descriptor conventions

[`model/myExtension.json`](model/myExtension.json) defines an `Annotation` with
a `category`, a `reviewed` flag and nested notes:

```xml
<myext:annotation category="quality" reviewed="true">
  <myext:note author="example">Looks good.</myext:note>
</myext:annotation>
```

- `"xml": { "tagAlias": "lowerCase" }` gives every type an XML element name
  that starts with a lowercase letter: type `Annotation` is written as
  `<myext:annotation>`, type `Note` as `<myext:note>`. Without it, element names
  must spell the type name exactly (`<myext:Annotation>`). bpmn-moddle then
  warns about the lowercase XML above
  (`unparsable content <myext:annotation> detected … unknown type`) and drops
  that data on import. Attribute names are the property names and are not
  affected. The generated extension XSD (`npm run xsd:gen`) uses the same
  element names.
- `version` is the package release version (SemVer). Release Please updates it
  through `extra-files` in `release-please-config.json`, together with the root
  `package.json`, and `npm run versions` fails if they differ. Do not edit it by
  hand. It is not the data-format version: that is the `/1.0` at the end of the
  `uri`, which you change only when you break the format on purpose (see
  [ADR-0001](../docs/adr/0001-versioning-and-release-please.md)).
- Types that hang off `extensionElements` use `"superClass": ["Element"]`.
- XML attributes use `"isAttr": true`, repeatable children use
  `"isMany": true`, and element text uses `"isBody": true`.
- A type with `"extends": ["bpmn:Task"]` adds attributes to an existing BPMN
  element instead of defining a new one: bpmn-moddle writes them prefixed on
  that element (`<bpmn:task myext:priority="3">`). Give such a type only
  `"isAttr": true` properties (anything else is written outside
  `extensionElements`, which `BPMN20.xsd` rejects) and keep
  `"xml": { "tagAlias": "lowerCase" }`, or bpmn-moddle writes `<bpmn:Task>`.
  A few elements (e.g. `bpmn:Documentation`, `dc:Bounds`) accept no foreign
  attributes in `BPMN20.xsd`, so do not extend those.
- `npm run xsd:gen` covers a subset of the descriptor format, listed at the top
  of [`tools/moddle-to-xsd.mjs`](../tools/moddle-to-xsd.mjs), and warns about
  anything else. The drift guard `npm run xsd:gen:check` runs it with
  `--strict`, so CI fails on any such warning and on a schema that does not
  compile, instead of shipping an XSD that does not match what bpmn-moddle
  writes.
- Run `npm run xsd:gen` after every descriptor change and commit the XSD with it;
  never edit the XSD by hand.

## Lint rules

One file per rule under `rules/`. Each rule needs

- a RuleTester test under `test/rules/<rule>.test.mjs` (`npm run test:lint`; not
  published), like the one for `annotation-requires-category`;
- a negative fixture in `examples/invalid/myext/<rule>/` that only this rule
  rejects (`npm run lint:invalid:expect-fail` fails without one);
- a row in the rules table of the plugin's `README.md`, its npm page.

`lib/` holds what the rules share: the namespace (`lib/namespace.js`, which must
match the descriptor's `prefix` and `uri`) and where a report points
(`lib/locate.js`).

A rule may `require` only Node built-ins and the plugin's own files (`lib/`,
`rules/`), because the plugin has no dependencies; see
[Naming and packaging rules](../docs/packaging.md#naming-and-packaging-rules).
Its `LICENSE` is a copy of the root `LICENSE`.

The rules see your types only because `.bpmnlintrc` registers the descriptor
under `moddleExtensions`, which bpmnlint honours from **11.5** on. Without the
registration, bpmn-moddle keeps your data as untyped generic elements, which
type-based rules do not match. `no-unrecognized-extension-elements` reports such
data, and data in a namespace URI the descriptor does not declare (e.g.
`…/2.0`), so the lint fails instead of passing silently. Keep it enabled. The
repository requires `bpmnlint` `^12.2.0`; 12.0.0 and 12.1.0 need Node 24 and are
excluded by that range.

## Editor modules

The scripts are published as two entry points (the `exports` map in the root
`package.json`, see [Using the extension](../docs/usage.md#import-paths)):

- `index.js` is the core module, the package's main entry
  (`bpmn-js-my-extension`). It may import only the required peers (`bpmn-js`,
  `diagram-js`). Put renderers, palette entries and modeling rules here. Empty in
  the sample.
- `properties-panel.js` is the properties-panel module
  (`bpmn-js-my-extension/properties-panel`). It depends on the core module and
  registers `MyExtPropertiesProvider.js`. Everything that imports the optional
  peers `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` stays behind
  this entry point; `npm run package:smoke` fails if the main entry reaches one
  of them.

`npm run validate` checks the syntax of every script (`npm run src:syntax`) and
bundles the modules through the demo (`npm run demo:build`). That build starts
at `properties-panel.js` and reaches what it and `index.js` import, so register a
new module in one of the two.

`MyExtPropertiesProvider.js` is a properties-panel group for editing the
annotation. It batches each edit, including creating missing
`extensionElements` or the annotation, into one undo step via
`properties-panel.multi-command-executor`, and never writes data the lint rule
rejects. Keep both guarantees when you add entries. The patterns come from the
bpmn.io examples
[custom-meta-model](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-meta-model)
(the descriptor) and
[properties-panel-extension](https://github.com/bpmn-io/bpmn-js-examples/tree/main/properties-panel-extension)
(this provider). Try it with `npm run demo` ([`demo/`](../demo/README.md)).
