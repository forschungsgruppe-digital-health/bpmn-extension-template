# Validation pipeline

What `npm run validate` checks, how to check your own diagrams, and what no check
covers. [Concepts](concepts.md#what-each-check-sees) says why you need several.

## The checks

They run in this order, and the first failure stops the run. Its message says
what is wrong. To repeat one check, run its command alone.

| Check | Command | Fails if |
|-------|---------|----------|
| Valid examples | `npm run lint:valid` | a diagram in `examples/valid/` gets an error from `bpmnlint:recommended` or one of your rules. A warning does not count. |
| Invalid examples | `npm run lint:invalid:expect-fail` | a diagram in `examples/invalid/` is not rejected by exactly the rule its directory names, or one of your rules has no such diagram ([Fixtures](#fixtures)). |
| Round-trip | `npm run roundtrip` | bpmn-moddle, the library that loads and saves diagrams, does not know a name in your data, or changes something. Some values [change without a warning](concepts.md#values-that-change-without-a-warning): `reviewed="1"` becomes `false`. |
| BPMN schema | `npm run xsd` | the BPMN elements do not match the official schema, `BPMN20.xsd`. It skips your data. |
| Generated schema | `npm run xsd:gen:check` | the XSD in `extension/model/` is not up to date (run `npm run xsd:gen`), or the descriptor uses something the generator cannot express. |
| Extension schema | `npm run xsd:ext` | the names, structure or value types of your data do not match the generated XSD. |
| Conventions | `npm run conventions` | one of the two packages breaks a [packaging rule](packaging.md#naming-and-packaging-rules). |
| Versions | `npm run versions` | the release version is not the same everywhere, or nobody asked for it after a release candidate ([Version check](#version-check)). |
| Tool tests | `npm run test:tools` | a checker does not work, or the repository breaks one of [these rules](#what-the-tool-tests-guard). |
| Rule tests | `npm run test:lint` | a lint rule reports something else than its test expects, or `lib/namespace.js` of the plugin does not match the descriptor. |
| Syntax | `npm run src:syntax` | a script in `extension/src/` has a syntax error, even if nothing imports it. |
| Demo build | `npm run demo:build` | your editor modules import something that does not exist, for example after an update of bpmn-js. |
| Demo test | `npm run test:demo` | the built demo throws when it opens, does not show the annotation of the example, or hides a warning of the import, a failed export or a finding ([Demo test](#demo-test)). Needs Google Chrome. |
| Panel test | `npm run test:panel` | the properties panel in a real modeler does not show your group, or an edit there does not change the XML as [its test](#panel-test) expects. Needs Google Chrome. |
| Package test | `npm run package:smoke` | the packed packages do not work in another project: an import path is missing, the main entry needs the optional properties panel, or the lint plugin reports something else than here. Needs the npm registry or a filled npm cache. |

- **A check that finds no diagram** fails too.
- **A descriptor that is
  [not registered](../extension/README.md#descriptor-conventions)** fails the
  round-trip, both checks of the generated schema, the version check, the rule
  tests, the demo build and the panel test.
- **CI** runs the same checks on Node 22 and 24, then `npm audit`, which
  [can fail without a change of yours](continuous-integration.md#npm-audit).

The exit code decides, not how a diagram looks to you or to a coding agent.

## Checking your own diagrams

`npm run validate` reads only `examples/`. It says nothing about a diagram
anywhere else. For those, name files or directories, from the root of the
repository:

```bash
node tools/lint.mjs diagrams/order.bpmn
npm run roundtrip -- diagrams/order.bpmn
npm run xsd -- diagrams/order.bpmn
npm run xsd:ext -- diagrams/order.bpmn
```

You need all four, because each one sees something else. In a directory they
check every `.bpmn` file, also in subdirectories, except names that start with a
dot and linked directories. They list what they checked.

- **Do not decide with `npx bpmnlint <file>`.** It exits with 0 if the file does
  not exist, so a typing mistake looks like success. The four commands fail then.
- **Data of other extensions is not checked,** such as `camunda:`. Only the
  round-trip reads it, and it can miss a loss: text mixed with elements is
  reordered without a message.
- **In another project,** install the lint plugin there:
  [Linting diagrams with the plugin](usage.md#linting-diagrams-with-the-plugin).

## Fixtures

A *fixture* is an example diagram that the checks use as a test. Put it into
`examples/valid/` or `examples/invalid/`: the lint reads no other directory.

**A valid example must**

- pass every check;
- contain data of your extension, such as `<myext:annotation>`. Each descriptor
  needs at least one valid example that uses it;
- use exactly the namespace URI of the descriptor. With another version, such as
  `…/my-extension/2.0`, the data
  [has no type](concepts.md#data-without-a-type), and the checks would skip it.

**An invalid example must**

- lie in a directory named after the rule that rejects it, as bpmnlint prints it:
  `examples/invalid/myext/annotation-requires-category/missing-category.bpmn` for
  a rule of yours, `examples/invalid/label-required/<name>.bpmn` for one of
  bpmnlint's own;
- break this rule and no other. The rule must be set to `error`;
- be correct in every other way: `roundtrip`, `xsd` and `xsd:ext` read
  `examples/invalid/` too, and must pass.

Every rule of your plugin needs at least one invalid example. It proves that the
rule still works: a broken rule reports nothing, just like a correct diagram.

`npm run lint:invalid` shows all reports for the invalid examples, and always
exits with an error. To test a checker with a broken file, write a test in
`tools/test/`, not a fixture.

## Panel test

`npm run test:panel` opens a bpmn-js modeler with the properties panel in a
browser without a window, and uses the panel as a person does:
`extension/test/properties-panel.test.js` selects an element, types a category,
clicks "Reviewed", and compares the XML. It also opens the field that a finding is
about. The runner is
[Vitest](https://vitest.dev/guide/browser/), set up in `vitest.config.js`.

- **`properties-panel.test.js` belongs to the sample.** Rewrite it together with
  your data model and your provider. Without a properties panel, delete only this
  file. Leave `npm run test:panel` in `validate`: it also runs other browser tests.
- **Never replace bpmn-js or the panel with mocks.** A mock still passes when the
  real panel no longer shows your group.
- **The browser** is the installed Google Chrome, also in CI. Without Chrome, run
  `npx playwright install chromium` once and set `TEST_BROWSER_CHANNEL=chromium`.
  The dev container does this by itself.

## Demo test

`npm run test:demo` serves `demo/dist/`, the result of `npm run demo:build`, and
opens it in the same browser as the panel test. `demo/test/demo.test.mjs` expects
no error on the page, the category of the example in the properties panel, the
warning of the import for a misspelled element, "Export failed" for a wrong
namespace URI, and a finding for a missing category. The category in the panel is
skipped in a repository without `extension/src/properties-panel.js`. The finding
is skipped where bpm-plus-diagnostics, an optional dependency of the demo, is not
installed.

The test names the sample data, like the panel test: rewrite it with your data
model.

## Version check

A release gives the same version to everything, and Release Please writes it.
`npm run versions` compares these places with `.release-please-manifest.json`:

| File | Place |
|------|-------|
| `package.json` | `version` |
| `package-lock.json` | `version`, `packages[""].version` and the `version` of the lint plugin's entry |
| `extension/lint/bpmnlint-plugin-myext/package.json` | `version` |
| `extension/model/myExtension.json` | `version` |
| `extension/model/myExtension.xsd` | the line marked `x-release-please-version`, which `npm run xsd:gen` copies from the descriptor |

Release Please knows `package.json` and the first two places in the lockfile. The
others are in the list `extra-files` in `release-please-config.json`. If a path
there is wrong, Release Please goes on, and that file keeps its old version.

If the released package is a workspace (`"extension"` instead of `"."` in
`release-please-config.json`), the check starts there, as Release Please does: a
path in `extra-files` counts from that directory, and one with a leading `/` from
the root. The workspace's entry in the root `package-lock.json` must then be
listed too. A YAML file such as `CITATION.cff` is compared by its `version` line.

If the check fails, **never just edit a version to make it pass.** Find the cause:

- **You renamed or moved a file, or added a descriptor:** correct `extra-files`.
  A descriptor needs two entries, one for the JSON file and one for its XSD.
- **The versions differ:** see
  [When a release run fails](releasing.md#when-a-release-run-fails).
- **`CHANGELOG.md` still lists the releases of the template:**
  [start your own version history](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#start-your-own-version-history).
- **Nobody asked for the version:** after a release candidate, Release Please
  counts on by itself, to `1.0.1-rc.1` after `1.0.0-rc.1`. Do not merge the release
  pull request; [name the version you want](releasing.md#release-candidates).

If another kind of file starts to carry the release version, add it to
`extra-files` yourself: no check notices that it is missing. The `/1.0` at the end
of the namespace `uri` is not a release version. It names the data format
([why](adr/0001-versioning-and-release-please.md)).

## What the tool tests guard

Most of them test the checkers. The others fail if

- a skill has no correct link for Claude Code and Codex
  ([skills](../skills/README.md));
- a GitHub action is not [pinned](continuous-integration.md#pinned-actions);
- a file names a variable or secret that starts with `GITHUB_` and is not one of
  GitHub's own: GitHub refuses such a name;
- the [Node.js versions](continuous-integration.md#nodejs-versions) do not agree;
- the publish jobs do not
  [work as described](continuous-integration.md#how-a-release-is-published);
- `validate.yml` lacks something
  [every gate must have](continuous-integration.md#what-a-copy-may-change);
- a JSON file that Release Please writes has another layout than it uses, such as
  a list on one line;
- `validate` in `package.json` does not run the checks of [the table](#the-checks)
  in that order, or `exports` differs from the
  [import paths](usage.md#import-paths);
- a link in the documentation leads to nothing, or to a heading of the front page
  `README.md`, which copies replace;
- in the template only: `tools/lib/template-files.json` does not know a new file
  or directory in the root.

## What no check covers

- **"XSD passed" never means "extension valid".** `npm run xsd` skips your data.
  `npm run xsd:ext` checks its structure, but not whether something is missing
  ([details](concepts.md#the-generated-extension-xsd)). The round-trip and your
  lint rules must pass as well.
- **A constraint without a rule.** Whether a required attribute is there is
  checked only if you [write a lint rule](../extension/README.md#lint-rules).
- **Editor modules without a test.** The panel test and the demo test cover what
  they do, no more.
  A renderer or a palette entry is built, but never run: write a test for it in
  `extension/test/`, and try it with `npm run demo`.
