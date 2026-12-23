---
name: bpmn-conformance
description: Check .bpmn diagrams, in examples/ or anywhere else, with this repository's deterministic checks (bpmnlint with its .bpmnlintrc, the moddle round-trip, the BPMN 2.0 core XSD and the extension XSD), each run on the files you name; or run the full gate over the template's own fixtures and packages before a commit or PR. Use when checking, validating, or reviewing BPMN diagrams or extension changes.
---

# BPMN conformance check

Run the deterministic checks and report results per stage, with the files each
stage checked. The pass/fail decision comes from the tools, never from your own
reading.

## Pick the mode

- **Diagrams the user names** (one or more `.bpmn` files, inside or outside
  `examples/`): run [Checking diagrams](#checking-diagrams) on exactly those
  files. Do not run `npm run validate` or the plain `npm run lint:valid`,
  `roundtrip`, `xsd` or `xsd:ext` for them. Without paths, these check only
  `examples/` and never read the user's file, so their green result says
  nothing about it.
- **A change to the extension or the template** (`extension/`, `tools/`, the
  fixtures under `examples/`, before a commit or PR): run
  [The full gate](#the-full-gate).

Both modes check against what this repository registers: the rules of its
`.bpmnlintrc` and the descriptors it lists under `"moddleExtensions"`.

## Checking diagrams

Run from the repository root: bpmnlint reads `.bpmnlintrc` from the current
directory, and `npm run` runs the scripts there, so relative paths are
resolved from the root. Give every stage the same paths. A path is a file,
whatever its name, or a directory, which stands for every `.bpmn` file under
it, in any letter case and at any depth, except hidden files and
directories.

1. `node tools/lint.mjs <file>...` — bpmnlint with this repository's
   `.bpmnlintrc` (`bpmnlint:recommended` plus the plugin rules, with the
   descriptors registered). It prints `bpmnlint: N diagram(s) from …` and lists
   each file before bpmnlint's report. `Import warning` and `Parse error` rows
   mean bpmn-moddle cannot read part of the diagram (e.g.
   `unparsable content <bpmn:bogus/>`). The last column of the other rows names
   the rule. `myext/no-unrecognized-extension-elements` means myext data that
   bpmn-moddle left untyped (another namespace URI, e.g. another format
   version), which the other plugin rules therefore did not check. Do not
   decide with `npx bpmnlint <file>`: bpmnlint lints nothing and exits 0 when a
   path matches no file, so a typo passes. `npm run lint:valid -- <file>` would
   lint `examples/valid/` as well.
2. `npm run roundtrip -- <file>...` — bpmn-moddle `fromXML`, `toXML` and
   `fromXML` again with the descriptors registered. Fails on any warning, on an
   extension value moddle changes while reading (a Boolean other than
   `true`/`false`, an Integer or Real that becomes `NaN` or another number, a
   repeated single-valued child element), on any difference after the second
   import, and on a registered prefix bound to another URI. `OK` and `FAIL`
   lines name each file. A file outside `examples/valid/` needs no extension
   data. The `note:` line saying that the descriptor coverage check is skipped
   is expected with paths: that check is about the fixture set, not about the
   user's file. A file under `examples/valid/` is still held to the fixture
   rules (`fixture:` problems).
3. `npm run xsd -- <file>...` — the BPMN **core** against the official
   `BPMN20.xsd` (xmllint), one `XSD core: <file>` line per file. Data under
   `<extensionElements>` and attributes in other namespaces are skipped (`lax`).
4. `npm run xsd:ext -- <file>...` — `BPMN20.xsd` **and** the extension XSD
   generated from each registered descriptor: the structure of the extension
   data, including any element or attribute in the extension namespace that the
   XSD does not declare, and the extension prefix bound to another URI. Its
   self-checks run first. A `WARNING: self-check SKIPPED` line means it is not
   proven that xmllint applies the extension XSD: say so in the report. `OK`
   and `FAIL` lines name each file.

Each of the four stages exits 1, and checks nothing, when a path does not
exist, a directory holds no diagram, or a path contains glob syntax (`[ ]`,
`{ }`, `*`, `\`). Report that as "not checked: <reason>", never as a pass. A
target file that no stage lists was not checked.

These stages do not cover:

- the semantics of data in namespaces that `.bpmnlintrc` does not register
  (e.g. `camunda:`): lint and both XSD stages skip it, and the round-trip
  only proves that it survives a load and save unchanged;
- the rest of [the full gate](#the-full-gate) (the negative lint, the drift
  guard, conventions, versions, the tests, the editor module and package
  checks). They check the template, not the diagram, so do not report them as
  passed for it.

## The full gate

`npm run validate` runs all thirteen stages below in this order and stops at the
first failure; it is the same gate CI runs. (CI then also runs `npm audit`, a
dependency check that says nothing about conformance.) It reads the diagrams
under `examples/` and nothing else. Run a single stage on its own to narrow
down or report a failure.

1. `npm run lint:valid` — bpmnlint (`recommended` + plugin rules) over `examples/valid/`. Must pass. It fails if that directory is missing or holds no diagram; report that as "no positive fixtures", not as a lint error. A `myext/no-unrecognized-extension-elements` error means bpmn-moddle left myext data untyped (the descriptor is not registered in `.bpmnlintrc`, or the diagram uses another namespace URI), so the type-based rules did not check that data; report it as such.
2. `npm run lint:invalid:expect-fail` — negative test over `examples/invalid/`. Each fixture sits in `examples/invalid/<rule id>/` (e.g. `examples/invalid/myext/annotation-requires-category/`) and is linted on its own; the step passes only if each one is rejected by exactly that rule, with an error, and reported by no other rule, and if every rule of the lint plugin has a fixture. It fails if a rule reports nothing on its fixture (the rule is broken, switched off or set to `warn`), if another rule reports anything, if bpmnlint or a rule crashes, if a fixture reports a parse error or import warning, if a fixture is not in a directory named after a configured rule, or if a plugin rule has no fixture. A pass shows that each rule named in its output fires on its fixtures in a real diagram; the edge cases of a rule are step 10's. `npm run lint:invalid` is the raw lint run over all fixtures at once and exits non-zero.
3. `npm run roundtrip` — moddle `fromXML`, `toXML` and `fromXML` again with the custom extension registered. Fails on any warning, on an extension value moddle changes while reading (a Boolean other than `true`/`false`, an Integer or Real that becomes `NaN` or another number, a repeated single-valued child element), and on any difference between the first and the re-imported model. It also fails when a diagram binds a registered prefix to another URI, when a positive fixture holds no data of the descriptors (`fixture:`) or data in another format version of their namespace, and when a descriptor is used by no positive fixture; then the other steps would pass without checking that data, so report it as a gap in the fixtures. It proves the data survives a bpmn-js load and save; it does not check the data's semantics (step 1).
4. `npm run xsd` — validates the BPMN **core** against the official BPMN20.xsd. Fails if `examples/` holds no diagram.
5. `npm run xsd:gen:check` — drift guard, for every descriptor registered in `.bpmnlintrc`: the committed extension XSD must match what `npm run xsd:gen` generates from the moddle descriptor and must compile, and the generator must not warn (it runs with `--strict`). A `STRICT` result means the descriptor uses a feature the generator cannot express; `INVALID` means the generated schema does not compile.
6. `npm run xsd:ext` — validates the examples against the BPMN core XSD **and** the extension XSD generated from the moddle descriptor, so structural errors in the custom data are caught too. It also fails on any element or attribute in the extension namespace that the XSD does not declare, which `lax` would skip, and on a diagram that binds the extension prefix to another URI. Its self-checks fail, with xmllint's message, when the schemas do not compile or the extension XSD is not applied. A `WARNING: self-check SKIPPED` line means the XSD declares nothing a canary can break, so it is not proven that xmllint applies it: say so in the report. Still structure-only; semantics stay in steps 1 and 2.
7. `npm run conventions` — both published packages (the root `package.json` and the lint plugin) follow the bpmn.io naming and packaging conventions, checked against the files `npm pack --dry-run` lists: names, license, `repository.url`, the bpmn.io UI stack as peers only, entry points in the tarball, and a declaration for every package a shipped script imports. It runs without `--publish`, so the template's placeholder names pass; that says nothing about whether the package is ready to publish.
8. `npm run versions` — the release version is the same in `.release-please-manifest.json`, the root and lint-plugin `package.json`, the descriptor's `version`, the XSD line marked `x-release-please-version` and the three version fields of `package-lock.json`; it reads the extension files from `extra-files` in `release-please-config.json`. A difference means Release Please missed a file or a version was edited by hand; report the file and never fix the value yourself. Step 5 does not cover this: it only compares the XSD with the descriptor. It also fails when an `extra-files` path does not exist or a registered descriptor, its XSD or the published lint plugin (its `package.json` and its `package-lock.json` entry) is not listed (typically after a rename): report the entry to fix; Release Please would skip that file without an error. In a repository created from the template it also fails while `CHANGELOG.md` holds only the template's releases: report that `npm run version:reset` has not been run; it runs once, before the first release.
9. `npm run test:tools` — smoke tests for the checkers in `tools/` themselves (e.g. the XSD generator CLI entry point, that the round-trip fails on lossy or changed data, that `xsd:ext` rejects undeclared extension names, that no check passes on missing diagrams, an unregistered descriptor or fixtures without extension data, that the diagram checks run on the paths given and fail on a path that names no diagram, and that the negative lint fails a fixture whose rule is switched off or that another rule rejects too). It also runs repository guards: the agent skill links, the pinning of every GitHub Action to a commit SHA, the agreement of the Node.js versions (`.nvmrc`, the CI matrix, the dev container image), the layout of the publish jobs in `release-please.yml` the layout of the JSON files Release Please rewrites, and the links between the Markdown files; a failure there is not a conformance finding.
10. `npm run test:lint` — RuleTester tests for the lint plugin's rules (`extension/lint/bpmnlint-plugin-myext/test/rules/`). Each case asserts the exact reports for one small diagram, so this is where the edge cases of each rule are verified; step 2 proves that each rule fires on its fixtures in a full diagram.
11. `npm run src:syntax` — `node --check` over every script in `extension/src/`, the published bpmn-js editor module, including files nothing imports. Syntax only.
12. `npm run demo:build` — bundles `extension/src/` with the demo against the real bpmn-js and properties-panel packages, so a wrong import or a removed export fails. It does not run the module, so a removed service method or a runtime error still passes.
13. `npm run package:smoke` — the published packages work for a consumer: packs the main package, installs the tarball outside the repo with only the required peers, resolves every `exports` entry, and bundles the main entry with Vite (then `./properties-panel` with the optional peers). Then packs the lint plugin, installs it with the main package and bpmnlint, and lints the examples with the consumer `.bpmnlintrc`; the reports must equal the repo's own lint run. For the editor modules it checks resolution and bundling, not runtime behaviour. Needs the npm registry or a warm npm cache.

Steps 11 to 13 cover the editor modules and the packages' entry points only.
They say nothing about whether a diagram or the extension data conforms (step
13 lints the same examples as steps 1 and 2, only from the installed packages).

bpmnlint (steps 1 and 2), the tools of steps 3, 5, 6 and 8, the tests of
steps 9 and 10 and the demo of step 12 use the descriptors listed under
`"moddleExtensions"` in `.bpmnlintrc` and no others: a descriptor under
`extension/model/` that is not listed there fails steps 3, 5, 6 and 8 ("is
not registered"). Steps 1, 2, 3, 4 and 6, and the lint run of step 13, find
the diagrams with the same rule (`tools/lib/diagrams.mjs`: any `.bpmn` file in
any letter case, at any depth), so they all check the same files. Step 5
reads no diagrams. Steps 3, 4 and 6 check the negative fixtures under
`examples/invalid/` too, which must be broken only in the way their rule
checks: a failure there on such a file means the fixture is structurally
broken, so report it as a broken fixture, not as a rule that fired.

## Report

For every stage you ran, give the command exactly as run, its exit code, the
verdict, and the files it checked, as the tool printed them: the list after
`bpmnlint: N diagram(s) from …` for the lint, the `OK` and `FAIL` lines for the
round-trip and `xsd:ext`, the `XSD core:` lines for `xsd`. For a stage that
prints no list of diagrams (step 5 and steps 7 to 13 of the full gate), name
what it checked instead, e.g. "both packages" for `npm run conventions`. For
example:

| Stage | Command | Exit | Verdict | Files checked |
|-------|---------|------|---------|---------------|
| Lint | `node tools/lint.mjs diagrams/order.bpmn` | 1 | FAIL | `diagrams/order.bpmn` |
| Round-trip | `npm run roundtrip -- diagrams/order.bpmn` | 0 | PASS | `diagrams/order.bpmn` |

Name every target file that no stage lists as not checked.

## Scope boundary — state this in every report
The plain XSD stage (`npm run xsd`) checks the BPMN core only. Data under
`<extensionElements>` is parsed with `processContents="lax"` and is NOT covered
by it. The `xsd:ext` stage adds *structural* validation of the extension data
but never its *semantics*. Extension correctness is established by the lint and
the round-trip (and, structurally, `xsd:ext`). Never report "XSD passed" as
"the extension is valid".

## On failure
Summarise each failing stage, quote the tool's own message, and propose a
minimal fix. Do not edit files unless asked.
