---
name: bpmn-conformance
description: Check .bpmn diagrams, in examples/ or anywhere else, with this repository's deterministic checks (bpmnlint with its .bpmnlintrc, the moddle round-trip, the BPMN 2.0 core XSD and the extension XSD), each run on the files you name; or run the full gate over the template's own fixtures and packages before a commit or PR. Use when checking, validating, or reviewing BPMN diagrams or extension changes.
---

# BPMN conformance check

Run the checks and report the result of each, with the files it checked. The tools
decide, never your own reading.

## Pick the mode

- **Diagrams the user names**, inside or outside `examples/`: run
  [Checking diagrams](#checking-diagrams) on exactly these files. Never use
  `npm run validate` for them: it reads only `examples/`, so its green result says
  nothing about the user's file.
- **A change to the extension or to this repository**, before a commit or pull
  request: run [The full gate](#the-full-gate).

## Checking diagrams

Run all four from the root of the repository, with the same paths. A path is a file,
or a directory with all `.bpmn` files below it, except names that start with a dot
and linked directories.

| Check | Command |
|-------|---------|
| Lint | `node tools/lint.mjs <file>...` |
| Round-trip | `npm run roundtrip -- <file>...` |
| XSD, BPMN core | `npm run xsd -- <file>...` |
| XSD, extension data | `npm run xsd:ext -- <file>...` |

Do not replace the first one: `npx bpmnlint <file>` exits 0 on a path that matches no
file, and `npm run lint:valid -- <file>` checks `examples/valid/` as well.

How to read the output:

- **Lint:** `Import warning` and `Parse error` mean that a part of the diagram could
  not be read. `myext/no-unrecognized-extension-elements` means extension data in
  another namespace URI, for example another format version: the other rules did
  **not** check this data. Say so.
- **Lint and round-trip, `unparsable content <…>`:** bpmn-moddle dropped this element.
  An application that saves the diagram loses it. Report it as data loss.
- **Lint and round-trip, `unknown attribute <…>`:** the attribute is kept on save, but
  no descriptor defines it.
- Both warnings mean a typo, or a diagram from a newer version of the extension
  ([Changing the data format later](../../docs/concepts.md#changing-the-data-format-later)).
- **Round-trip:** a `note:` that the descriptor coverage is skipped is normal when you
  give paths.
- **`xsd:ext`:** `WARNING: self-check SKIPPED` means it is not proven that the
  extension XSD was applied. Say so in the report.
- **Exit 1 for a path** that does not exist, holds no diagram or contains `[ ]`, `{ }`,
  `*` or `\`: nothing was checked. Report "not checked", with the reason.

Data in a namespace that `.bpmnlintrc` does not list, such as `camunda:`, is not
checked. Only the round-trip reads it, and it can miss a loss.

## The full gate

`npm run validate` runs all checks in the order of the table in
[`docs/validation.md`](../../docs/validation.md) and stops at the first failure. Run
the next checks one by one to see more. What a failure means:

| Output | Meaning |
|--------|---------|
| `roundtrip`: a problem that starts with `fixture:` | A gap in the examples: without this data, the other checks would pass without checking anything. |
| `roundtrip`, `xsd` or `xsd:ext` fails on a file in `examples/invalid/` | The example is broken. No rule has fired. |
| `lint:invalid:expect-fail` | The rule is broken or switched off, or the example breaks another rule too. |
| `xsd:gen:check`: `STRICT` | The descriptor uses something the XSD generator cannot express. |
| `xsd:gen:check`: `INVALID` | The generated XSD does not compile. |
| `versions` | Report the file or the entry of `extra-files` it names. Never edit a version, unless you are asked for a repair in `docs/releasing.md`. |
| `versions`: the changelog holds only releases of the template | `npm run version:reset` has not run yet. It runs once, before the first release. |
| `test:tools`: links, pinned actions, Node.js versions, release files | A rule of the repository is broken. This is no finding about a diagram. |

A pass has limits too: `conventions` does not mean "ready to publish", since the
placeholder names pass. `src:syntax`, `demo:build` and `package:smoke` check that the
editor code loads and bundles, not that it works. `test:demo` opens the built demo
and `test:panel` runs the properties panel in a real modeler; each covers only what
its test does.

## Report

One row per check, with the command as you ran it:

| Check | Command | Exit | Verdict | Files checked |
|-------|---------|------|---------|---------------|
| Lint | `node tools/lint.mjs diagrams/order.bpmn` | 1 | FAIL | `diagrams/order.bpmn` |
| Round-trip | `npm run roundtrip -- diagrams/order.bpmn` | 0 | PASS | `diagrams/order.bpmn` |

- Take the files from the output of the tool. Name every file that no check lists as
  not checked. For a check that reads no diagrams, say what it checked.
- Quote the message of each failure, and propose the smallest fix. Do not edit files
  unless asked.
- State this in every report: `npm run xsd` checks the BPMN core only, not the data
  in `<extensionElements>`. `xsd:ext` adds the structure of that data, never its
  meaning. Never report "XSD passed" as "the extension is valid".
