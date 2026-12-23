# Validation pipeline

What `npm run validate` checks, how to check diagrams of your own, and what each
stage fails on.

| Stage | Command | What it proves |
|-------|---------|----------------|
| Lint (positive) | `npm run lint:valid` | Valid diagrams satisfy `bpmnlint:recommended` and your rules. |
| [Lint (negative)](#lint-negative) | `npm run lint:invalid:expect-fail` | Each broken diagram is rejected by exactly the rule its directory names. |
| [Round-trip](#round-trip) | `npm run roundtrip` | Your data survives a load and save through `bpmn-moddle` unchanged. |
| XSD core | `npm run xsd` | The standard BPMN structure validates against the official `BPMN20.xsd`. |
| XSD drift guard | `npm run xsd:gen:check` | The committed `extension/model/<name>.xsd` is what `npm run xsd:gen` generates from its descriptor, it compiles, and the generator raised no warning (`--strict`). |
| [XSD extension](#extension-xsd) | `npm run xsd:ext` | The **structure** of your custom data validates against the generated extension XSD. |
| Conventions | `npm run conventions` | Both published packages follow the bpmn.io naming and packaging rules in [Packaging rules](packaging.md). |
| [Version check](#version-check) | `npm run versions` | Every file that carries the release version carries the same one, and Release Please is set up to bump them all. |
| [Tool tests](#tool-tests) | `npm run test:tools` | The checkers themselves work, and the repository keeps the rules they rely on. |
| [Lint rule tests](#lint-rule-tests) | `npm run test:lint` | Each plugin rule reports exactly what it should, case by case. |
| Editor module syntax | `npm run src:syntax` | Every script under `extension/src/` parses (`node --check`), imported or not. Imports are not resolved. |
| [Editor module build](#editor-module-build) | `npm run demo:build` | `extension/src/` bundles against the real bpmn-js and properties-panel packages. |
| [Package smoke test](#package-smoke-test) | `npm run package:smoke` | The **packed** packages work for a consumer. |

`npm run validate` runs every stage above in this order and stops at the first
failure. CI runs the same script, on Node 22 and 24, so a green local
`validate` predicts a green gate in CI on your Node version; CI then also
audits the dependencies (`npm audit`, see
[Continuous integration](continuous-integration.md)). Run a single stage on its
own to narrow down a failure.

> **Important scope boundary.** The XSD core step (`npm run xsd`) validates the
> **BPMN core only**. Elements under `<extensionElements>` are parsed with
> `processContents="lax"`, so a stock validator does **not** check your custom
> data, and there is no official, freely runnable OMG conformance CLI. Your
> extension's correctness is established by the **round-trip** and the **lint
> plugin**: never read "XSD core passed" as "extension valid".

The tools are the source of truth: the pass/fail decision is deterministic and
made by `bpmnlint`, `bpmn-moddle`, and `xmllint` — not by a language model. The
agent skills only orchestrate and explain them, which keeps the workflow
reliable and independent of any particular agent or model.

## Checking your own diagrams

`npm run validate` and the plain stage scripts check the fixtures under
`examples/` only: a diagram anywhere else is never read, so their green result
says nothing about it. The four stages that check diagrams also run on the
files you name, from the repository root:

```bash
node tools/lint.mjs diagrams/order.bpmn
npm run roundtrip -- diagrams/order.bpmn
npm run xsd -- diagrams/order.bpmn
npm run xsd:ext -- diagrams/order.bpmn
```

They run bpmnlint with this repository's `.bpmnlintrc`, the bpmn-moddle
round-trip, the BPMN core XSD, and the core plus the extension XSD.

- Each takes one or more paths. A file is checked whatever its name; a
  directory stands for every diagram under it, found by the same rule as in
  `examples/` (see [Fixtures](#fixtures)). Each check names every file it
  checked in its output.
- Each exits 1, without checking anything, if a path does not exist, a
  directory holds no diagram, or a path contains glob syntax. Use
  `tools/lint.mjs` rather than `npx bpmnlint diagrams/order.bpmn` to decide:
  bpmnlint lints nothing and exits 0 on a path that matches no file, so a
  misspelled path passes.
- With paths, the round-trip applies the fixture rules only to files under
  `examples/valid/`: any other file needs no extension data. The check that
  every descriptor is used by a positive fixture runs only without arguments.
- The checks use this repository's `.bpmnlintrc` and descriptors. Data in a
  namespace it does not register (e.g. `camunda:`) is not validated: the lint
  and both XSD stages do not check it, and the round-trip only checks that it
  survives a load and save unchanged.

The `bpmn-conformance` [agent skill](../skills/README.md) runs these four stages on
the diagrams you name and reports the files each one checked.

## Fixtures

A check that finds nothing to check fails instead of passing, so a moved,
emptied or renamed fixture set, or a new descriptor, cannot turn the gate
green by accident:

- **Which diagrams.** Every check finds the diagrams with one rule
  ([`tools/lib/diagrams.mjs`](../tools/lib/diagrams.mjs)): every file under
  `examples/` (positive ones in `examples/valid/`, negative ones in
  `examples/invalid/`), at any depth, whose name ends in `.bpmn` in any letter
  case, except hidden files and directories. An empty or missing
  `examples/valid/` fails the positive lint and the round-trip, an empty or
  missing `examples/invalid/` the negative lint, and an `examples/` without any
  diagram every check over it. A file name with glob syntax (`[ ]`, `{ }`,
  `*`, `\`) fails too: bpmnlint would read it as a pattern instead of the file.
- **Which descriptors.** The descriptors are the entries of
  `"moddleExtensions"` in `.bpmnlintrc`
  ([`tools/lib/config.mjs`](../tools/lib/config.mjs)). Each entry's key must be
  the descriptor's `prefix`, and every `extension/model/*.json` must be
  listed, or the round-trip, `xsd:gen`, `xsd:gen:check` and `xsd:ext` fail.
- **Positive fixtures** (`examples/valid/`) must hold data that bpmn-moddle
  reads as a type of one of your descriptors (an element such as
  `<myext:annotation>`, or an attribute of an `extends` type), and each
  descriptor must appear in at least one of them. They must not bind a
  registered prefix to another URI, and must not use another format version
  of your namespace (`…/my-extension/2.0`) under any prefix: bpmn-moddle reads
  such data as untyped generic elements, which no check would see. Data in
  another format version belongs in a negative fixture, as
  `examples/invalid/myext/no-unrecognized-extension-elements/other-namespace-version.bpmn`
  shows.
- **Negative fixtures** (`examples/invalid/`) sit in a directory named after
  the one rule that must reject them, as bpmnlint reports it:
  `examples/invalid/<rule id>/<name>.bpmn`, e.g.
  `examples/invalid/myext/annotation-requires-category/missing-category.bpmn`
  for a plugin rule or `examples/invalid/end-event-required/<name>.bpmn` for
  a bpmnlint core rule. The negative lint
  ([`tools/lint-expect-fail.mjs`](../tools/lint-expect-fail.mjs)) lints each one
  on its own and fails unless that rule, set to `error` in `.bpmnlintrc`, is
  the only one that reports anything. So a rule that stops firing fails its
  own fixture, even while the other fixtures still fail lint. Every rule your
  lint plugin ships (each `rules/<rule>.js` of a `bpmnlint-plugin-*`
  workspace) needs at least one. A negative fixture must
  be broken **only** in the way its rule checks: it must parse without an
  import warning (the negative lint fails otherwise) and pass the round-trip,
  `xsd` and `xsd:ext`, which check every diagram under `examples/`,
  `examples/invalid/` included. The one exception is data in another format
  version of your namespace, which the round-trip accepts outside
  `examples/valid/`. The structural checks are tested against broken
  diagrams in `tools/test/` (`npm run test:tools`), not with fixtures here.

## What each stage fails on

Every stage that reads diagrams also fails if `examples/` (or the half of it
the stage reads) is missing or holds no diagram; see [Fixtures](#fixtures).

### Lint (negative)

Every diagram under `examples/invalid/<rule id>/` is linted on its own. The
stage fails if

- its rule reports nothing: the rule is broken, switched off or set to `warn`;
- any other rule reports anything, or bpmnlint or a rule crashes;
- the diagram reports a parse error or an import warning;
- its directory is not named after a configured rule;
- a rule of your lint plugin has no fixture.

`npm run lint:invalid` is the raw lint run over all of them at once, for
debugging; it exits non-zero.

### Round-trip

Every example goes through `bpmn-moddle` (`fromXML`, `toXML`, `fromXML` again)
with your descriptors registered. The stage fails on

- any import warning, and any difference between the first and the re-imported
  model;
- a value moddle changes while reading: a `Boolean` other than `true`/`false`
  (read as `false`), an `Integer` or `Real` that becomes `NaN` or another
  number, a repeated single-valued child element (only the last is kept);
- a diagram that binds a registered prefix to another URI;
- a [positive fixture](#fixtures) without data of your types, or with data in
  another format version of your namespace;
- a descriptor that no positive fixture uses.

### Extension XSD

The XSD core step (`npm run xsd`) validates the **BPMN core only**. `npm run
xsd:gen` therefore derives an XSD from the moddle descriptor
(`extension/model/<name>.xsd`, committed and shipped for XSD-native consumers),
and `npm run xsd:ext` validates the examples against `BPMN20.xsd` + that XSD in
one pass (via a driver schema; `BPMN20.xsd` is never patched). The descriptor
stays the single source of truth.

- `processContents="lax"` skips whatever the validator holds no declaration
  for, so xmllint alone accepts a misspelled `<myext:annotationn>`. `xsd:ext`
  also fails on every element or attribute in your namespace that the XSD does
  not declare, and on a diagram that binds your prefix to another URI (e.g.
  `…/1.1`), whose data the XSD would not cover.
- Built-in self-checks fail loudly, with xmllint's own message, if the schemas
  do not compile, if the `lax` wildcard skips your schema, or if an undeclared
  name gets through. If the XSD declares nothing a canary can break (e.g. only
  `extends` attributes of type `String`), `xsd:ext` warns loudly that it cannot
  prove xmllint applies your schema.
- `Boolean` and `Real` are narrower than the XSD built-ins: a `Boolean` is
  `true` or `false` (`xsd:boolean` would also admit `1` and `0`, which moddle
  reads as `false`), and a `Real` excludes `INF`/`-INF` (read as `NaN`). An
  out-of-range `Real` such as `1e400`, which moddle reads as `Infinity`, still
  passes the XSD; the round-trip rejects it.
- It covers **structure** only. Required attributes and cross-element rules stay
  in the lint plugin. See [Concepts](concepts.md#the-generated-extension-xsd).

### Version check

Compared with `.release-please-manifest.json`: `version` in the root
`package.json`, the two root versions in `package-lock.json`, and every
`extra-files` entry of `release-please-config.json` (the lint plugin's
`package.json` and its workspace entry in `package-lock.json`, the descriptor's
`version`, the XSD line marked `x-release-please-version`). It catches an
updater Release Please skipped, which the drift guard misses when descriptor and
XSD were both left behind. It also fails on

- an `extra-files` path that does not exist (Release Please only logs it and
  stops bumping that file, e.g. after a rename);
- a registered descriptor, its XSD or the published lint plugin (`package.json`
  and lockfile entry) that `extra-files` does not list;
- an entry it cannot read the way Release Please does (no `type`, a glob,
  another updater, a path Release Please rejects);
- a `CHANGELOG.md` that still holds the releases of the template this repository
  was created from (see [Start your own version history](using-the-template.md#start-your-own-version-history)).

It only reads. Never edit a version to make it pass
([How a release happens](../CONTRIBUTING.md#how-a-release-happens)).

### Tool tests

`tools/test/**/*.test.mjs` run every checker against small trees and scratch
copies of the repository, and make sure that it fails when it should:

- **XSD generator and `xsd:ext`:** the generator runs via relative, absolute and
  symlinked paths; its XSDs compile, accept what bpmn-moddle writes and reject
  what bpmn-moddle would change; undeclared names and broken schemas fail.
- **Round-trip, lints, `xsd`:** lossy or changed data, a rule switched off or set
  to `warn`, a fixture in the wrong directory, a structural error in a negative
  fixture, an unregistered second descriptor and an empty fixture set all fail.
  Given [paths](#checking-your-own-diagrams), exactly the diagrams named are
  checked.
- **Version, conventions and publish checks:** every mismatch and every rule
  fails on its own, and a complete rename passes. The publish check reads its
  variables strictly, picks the dist-tag and the registries, and writes the
  tarballs and the plan the publish jobs read.

Repository guards run with them:

- the agent skill links ([`skills/README.md`](../skills/README.md));
- every action under `.github/` is pinned to a full commit SHA with its version
  in a comment ([Pinned actions](../CONTRIBUTING.md#pinned-actions));
- the Node.js versions agree: `.nvmrc`, the `validate.yml` matrix, the `engines`
  floor and the dev container image
  ([Node.js versions](../CONTRIBUTING.md#nodejs-versions));
- the publish jobs of `release-please.yml` keep their layout and behave as
  documented, run with a stand-in for npm
  ([Publishing](../CONTRIBUTING.md#publishing-to-npm-and-github-packages));
- the JSON files Release Please rewrites are already in the layout it writes, so
  a release PR changes only their versions;
- every relative link in the documentation points at a file and a heading that
  exist.

### Lint rule tests

They run through bpmnlint's RuleTester: for example, a missing, empty or
whitespace-only `category` is rejected, every bad annotation gets its own report
with a path, and an id-less parent is reported on its closest ancestor with an
id. `myext:` data that bpmn-moddle leaves untyped (descriptor not registered,
another namespace URI) is reported. They also fail if `lib/namespace.js` no
longer matches the `prefix` and `uri` of the descriptor `.bpmnlintrc` registers.

### Editor module build

Every import must resolve and every named import must exist, so an export dropped
by a bpmn-js or properties-panel upgrade fails here before it is published. The
build reaches what `extension/src/properties-panel.js` and, through it,
`extension/src/index.js` import. It does not run the module: a removed service
method or a runtime error still passes.

### Package smoke test

1. Packs the main package and installs the tarball into a scratch project
   outside the repository with only the required peers. Every `exports` entry
   must resolve from there, `./moddle` must import as JSON in Node, and the main
   entry must bundle with Vite; it fails if the main entry imports an optional
   peer.
2. Installs the optional peers and bundles `./properties-panel`.
3. Packs the lint plugin, installs it with the main package and bpmnlint into a
   second consumer (npm's linked install strategy, so a rule that requires an
   undeclared package fails to load) and lints the examples there with the
   [consumer `.bpmnlintrc`](usage.md#linting-diagrams-with-the-plugin). The
   reports must equal the repository's own lint run.

It needs the npm registry or a warm npm cache (after `npm ci`, the cache has
every package it needs). It bundles only; it does not run the editor modules.
