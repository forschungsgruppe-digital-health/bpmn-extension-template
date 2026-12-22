---
name: moddle-extension-review
description: Review a moddle extension descriptor (the JSON model file) for correct structure and namespace hygiene. Use when creating or changing files under extension/model/.
---

# Moddle extension descriptor review

Check every `extension/model/*.json` descriptor against these rules:

- `name`, `uri`, and `prefix` are all present; the `uri` is a stable, owned URI.
- `xml.tagAlias` matches the element names used in the XML. With `"xml": { "tagAlias": "lowerCase" }`, type `Annotation` is written as `<myext:annotation>`; without it, element names must equal the type names (`<myext:Annotation>`). Compare against the diagrams in `examples/`. A mismatch shows up as `unparsable content … unknown type` warnings, and the data is dropped on import.
- `version` is present and equals the root `package.json` version. Release Please owns it (`extra-files` in `release-please-config.json`, `$.version`): report a mismatch or a hand edit, never fix the value yourself. Do not confuse it with the data-format version at the end of the `uri`.
- Types that attach under `bpmn:extensionElements` declare `"superClass": ["Element"]`.
- Attributes use `"isAttr": true`; repeatable children use `"isMany": true`; text content uses `"isBody": true`.
- The `prefix` is never `bpmn`, `bpmndi`, `dc`, or `di` — custom data must live in its own namespace.
- Flag any attempt to extend top-level `bpmn:Definitions`: the stock XSD does not cleanly allow it.

Confirm the descriptor still parses by running `npm run roundtrip`.
Report findings; do not edit unless asked.
