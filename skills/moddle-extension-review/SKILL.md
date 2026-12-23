---
name: moddle-extension-review
description: Review a moddle extension descriptor (the JSON model file) for correct structure and namespace hygiene. Use when creating or changing files under extension/model/.
---

# Moddle extension descriptor review

1. Read *Descriptor conventions* in `extension/README.md` and compare each
   `extension/model/*.json` with it.
2. Run `npm run roundtrip`, `npm run xsd:gen:check`, `npm run xsd:ext`,
   `npm run versions` and `npm run test:lint`. Their exit codes decide.
3. Check by hand what these commands do not see or do not explain:

- **Element names.** With `"xml": { "tagAlias": "lowerCase" }`, the type `Annotation`
  is written `<myext:annotation>`; without it, `<myext:Annotation>`. Compare the XML
  of the diagrams in `examples/`. Only one mismatch gives a warning: without
  `tagAlias`, a lowercase element is unknown and its data is dropped. With it, an
  element in PascalCase is read silently and written back in lowercase.
- **Namespace.** `name`, `prefix` and `uri` are all set. The `prefix` is never `bpmn`,
  `bpmndi`, `dc` or `di`. The `uri` is stable and belongs to the owner of the
  extension.
- **Lint plugin.** `PREFIX` and `NAMESPACE_URI` in
  `extension/lint/bpmnlint-plugin-myext/lib/namespace.js` equal `prefix` and `uri`;
  `NAMESPACE_BASE` is the `uri` without the format version at its end.
- **Types.** A type under `bpmn:extensionElements` has `"superClass": ["Element"]`.
  Attributes have `"isAttr": true`, repeatable children `"isMany": true`, text
  content `"isBody": true`.
- **`extends`.** A type that extends a BPMN element only adds attributes to it, and
  needs `tagAlias: "lowerCase"`. Report every attempt to extend `bpmn:Definitions`
  (the BPMN schema does not cleanly allow it) or an element that takes no foreign
  attributes, such as `bpmn:Documentation` and `dc:Bounds`.
- **Version.** `version` is the release version and belongs to Release Please. Report
  a difference, never correct the value. The version at the end of the `uri` is
  another one: that of the data format.
- **Path.** `tools/`, `demo/` and the npm scripts read the descriptors from
  `.bpmnlintrc`. Report a path that is written there directly, except in tests.

Report what you find, with the exact field. Do not edit unless asked.
