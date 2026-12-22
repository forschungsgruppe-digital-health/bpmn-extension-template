---
name: moddle-extension-review
description: Review a moddle extension descriptor (the JSON model file) for correct structure and namespace hygiene. Use when creating or changing files under extension/model/.
---

# Moddle extension descriptor review

Check every `extension/model/*.json` descriptor against these rules:

- `name`, `uri`, and `prefix` are all present; the `uri` is a stable, owned URI.
- The descriptor is registered in `.bpmnlintrc` under `moddleExtensions`, keyed by its `prefix` (`"myext": "./extension/model/myExtension.json"`). The tools, the tests and the demo read the descriptors only from there; `npm run roundtrip`, `npm run xsd:gen:check`, `npm run xsd:ext` and `npm run versions` fail on one that is not listed. A descriptor path hard-coded anywhere else in `tools/`, `demo/` or an npm script is a finding.
- At least one diagram in `examples/valid/` holds data of its types, in its own `uri`; `npm run roundtrip` fails otherwise.
- `prefix` and `uri` equal `PREFIX` and `NAMESPACE_URI` in `extension/lint/bpmnlint-plugin-myext/lib/namespace.js`, and `NAMESPACE_BASE` there is the `uri` without its trailing format version. `myext/no-unrecognized-extension-elements` matches the namespace by these values, and `npm run test:lint` fails when they drift.
- `xml.tagAlias` matches the element names used in the XML. With `"xml": { "tagAlias": "lowerCase" }`, type `Annotation` is written as `<myext:annotation>`; without it, element names must equal the type names (`<myext:Annotation>`). Compare against the diagrams in `examples/` by reading the XML, because only one direction of a mismatch produces a warning: without `tagAlias`, lowercase elements give `unparsable content … unknown type` warnings and the data is dropped on import; with `tagAlias: "lowerCase"`, PascalCase elements import without a warning but are written back in lowercase.
- `version` is present, equals the root `package.json` version (`npm run versions` decides this, together with the manifest, the lint plugin, the XSD and `package-lock.json`), and the descriptor is listed under `extra-files` in `release-please-config.json` (json updater, `"jsonpath": "$.version"`), its XSD as well (generic updater); `npm run versions` fails on a missing entry and on an entry whose file does not exist (after a rename or move). Release Please owns the value: report a mismatch, a missing or stale `extra-files` entry or a hand edit, and never fix the value yourself. Do not confuse it with the data-format version at the end of the `uri`.
- Types that attach under `bpmn:extensionElements` declare `"superClass": ["Element"]`.
- Attributes use `"isAttr": true`; repeatable children use `"isMany": true`; text content uses `"isBody": true`.
- The `prefix` is never `bpmn`, `bpmndi`, `dc`, or `di` — custom data must live in its own namespace.
- Flag any attempt to extend top-level `bpmn:Definitions`: the stock XSD does not cleanly allow it.
- A type with `"extends"` (e.g. `["bpmn:Task"]`) adds attributes to the extended BPMN element. It should have only `"isAttr": true` properties, and `xml.tagAlias` must be `"lowerCase"` when it extends `bpmn:` types, or bpmn-moddle writes the element as `<bpmn:Task>`. Flag `extends` of elements that `BPMN20.xsd` gives no foreign attributes (e.g. `bpmn:Documentation`, `dc:Bounds`). `npm run xsd:gen:check` reports all three as generator warnings.

Confirm with `npm run roundtrip` that the descriptor still parses and that the examples' extension data comes back unchanged.
Report findings; do not edit unless asked.
