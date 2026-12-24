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
  `bpmndi`, `dc` or `di`. The `uri` is stable, belongs to the owner of the
  extension and ends in the version of the data format, such as `/1.0`.
- **Lint plugin.** `PREFIX` and `NAMESPACE_URI` in
  `extension/lint/bpmnlint-plugin-myext/lib/namespace.js` equal `prefix` and `uri`;
  `NAMESPACE_BASE` is the `uri` without the format version at its end.
- **Types.** A type under `bpmn:extensionElements` has `"superClass": ["Element"]`.
  Attributes have `"isAttr": true`, repeatable children `"isMany": true`, text
  content `"isBody": true`.
- **`extends`.** An attribute of yours on a BPMN element, such as
  `<bpmn:task myext:priority="3">`, is defined in a type with `"extends"`. A type
  that extends a BPMN element only adds attributes to it, and
  needs `tagAlias: "lowerCase"`. Report every attempt to extend `bpmn:Definitions`
  (the BPMN schema does not cleanly allow it) or an element that takes no foreign
  attributes, such as `bpmn:Documentation` and `dc:Bounds`.
- **Defined.** Every element and attribute of the prefix that `examples/`, the docs
  and `extension/src/` use is a type or property in the descriptor. The round-trip
  checks only the examples.
- **Changes after a release.** Compare the descriptor with the one of the last
  release tag (`git diff <tag> -- extension/model/`). Report each of these as
  unsafe: a type or property that is renamed or removed, a changed default, a new
  type, and a new child element (a property without `isAttr` and `isBody`) in an
  existing type. Older installations drop such data on save, or stored files
  change their meaning. Only a new optional attribute without a default passes.
  More structure belongs in a new element with its own namespace and descriptor.
  See [Changing the data format later](../../docs/concepts.md#changing-the-data-format-later).
- **Version.** `version` is the release version and belongs to Release Please. Report
  a difference, never correct the value. The version at the end of the `uri` is
  another one: that of the data format.
- **Path.** `tools/`, `demo/` and the npm scripts read the descriptors from
  `.bpmnlintrc`. Report a path that is written there directly, except in tests.

Report what you find, with the exact field. Do not edit unless asked.
