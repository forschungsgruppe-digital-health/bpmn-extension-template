# AGENTS.md

Context for AI coding agents that work in this repository. Codex and Cursor read
this file directly, `CLAUDE.md` imports it. Point other agents at it too.

## Project

A template for a custom BPMN 2.0 / bpmn.io extension with automated conformance
checks. ES modules, Node.js 22 (from 22.12) or 24; use Node 24 (`.nvmrc`).

| Path | Content |
|------|---------|
| `extension/` | the extension: data model (moddle descriptor), lint plugin, optional bpmn-js modules and their test in a real modeler |
| `examples/valid/`, `examples/invalid/` | diagrams that must pass, and diagrams that one rule must reject |
| `demo/` | a private modeler to try the extension by hand; its build and `demo/test/`, which opens the built page, are part of the checks |
| `tools/` | the checks. Their exit code decides, not your own reading. |
| `docs/` | guides, one per task; `docs/templates/` has the README skeleton for a new repository |
| `skills/` | the procedures below; `.claude/skills/` and `.agents/skills/` link to them |
| `.bpmnlintrc` | the descriptors and lint rules in use |
| `package.json` | exports, peers and the npm scripts |
| `.devcontainer/` | the development environment, locally or in Codespaces |
| `.github/workflows/` | checks, release and publishing, the demo on GitHub Pages, the weekly comparison with the template |

## Skills

Follow the matching procedure:

- Validate or review BPMN diagrams, in `examples/` or anywhere else, or check a
  change to the extension before a commit: `skills/bpmn-conformance/SKILL.md`.
- Create or change a descriptor in `extension/model/`:
  `skills/moddle-extension-review/SKILL.md`.
- Edit a `package.json`, prepare a release or publish:
  `skills/bpmn-naming-publishing/SKILL.md`.
- Review a non-trivial change in `extension/src/` or `tools/`, or any change
  before merge: `skills/architecture-review/SKILL.md`.

Edit skills only under `skills/`. To add or rename one, follow
[`skills/README.md`](skills/README.md).

## Commands

| To | Run |
|----|-----|
| install exactly what CI uses | `npm ci` |
| run every check, as CI does | `npm run validate` |
| update the XSD after a change to a descriptor | `npm run xsd:gen` |
| check a diagram outside `examples/` | `node tools/lint.mjs <file>`, and `npm run roundtrip`, `npm run xsd` and `npm run xsd:ext`, each with `-- <file>` |
| see later changes of the template, in a repository made from it | `npm run template:status` |
| check the packages before publishing is turned on | `npm run publish:check` with [its options](docs/publishing.md#2-run-the-publish-check); it fails on the template by design |

- `npm run validate` never reads a diagram outside `examples/`. Do not decide with
  `npx bpmnlint <file>`: it exits 0 on a path that matches no file.
- [Validation pipeline](docs/validation.md) lists the single checks. `xsd` and
  `xsd:ext` need `xmllint`, `xsd` also `bash`; `test:demo` and `test:panel` need
  Google Chrome; `package:smoke` needs the npm registry.

## Always do

**Every change**

- Run `npm run validate` before you propose a commit or a pull request.
- Never make a check pass by removing a fixture or its extension data.
- Keep documents short. A document says what a person does; how a tool or a
  workflow works stands in its comments. Give each fact one home, and link to it.
- Never link from another file to a heading of `README.md`: a repository made from
  the template replaces that page.
- Add a new file or directory at the repository root, and each new file under
  `.github/`, that copies should get to `maintained` in
  `tools/lib/template-files.json`.
- To rename the placeholder (`myext`, `MyExtension`, `bpmn-js-my-extension`, the
  `example.com` URI), follow
  [Renaming the placeholder](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#renaming-the-placeholder).
  Leave that page, `tools/check-package-conventions.mjs` and its test unchanged.

**Data model and diagrams**

- Commit the regenerated `extension/model/*.xsd` with the descriptor.
- List every descriptor in `.bpmnlintrc` under `moddleExtensions`, keyed by its
  `prefix`. Everything reads the descriptors from there, through
  `loadDescriptors()`; never write the path of one into `tools/`, `demo/` or an
  npm script. Only tests may, for files they create themselves.
- Keep custom data in its own namespace, never under the `bpmn:` prefix.
- Every valid example holds extension data in the descriptor's namespace, and every
  descriptor is used in one.
- An invalid example is in `examples/invalid/<rule id>/`, for example
  `examples/invalid/myext/annotation-requires-category/`. It breaks that rule only
  and passes the round-trip, `xsd` and `xsd:ext`. Every rule of the lint plugin has
  one.

**Code and dependencies**

- Keep `extension/src/index.js`, the main entry, free of imports of the properties
  panel. That code belongs behind `extension/src/properties-panel.js`.
- When you change what the properties panel shows or writes, change
  `extension/test/properties-panel.test.js` with it. Never replace bpmn-js or the
  panel with mocks there.
- The lint plugin has no dependencies. Its rules `require` only Node built-ins and
  its own files; list a new top-level folder in its `files`. Its `LICENSE` is
  identical to the one in the root.
- Change dependencies with `npm install` or `npm update` on the Node version in
  `.nvmrc` (npm 11), and commit `package-lock.json` with `package.json`. Never edit,
  delete or ignore the lockfile. See [Lockfile](CONTRIBUTING.md#lockfile).
- When you raise a peer (`bpmn-js`, `diagram-js`, the properties panels), change its
  range in the root `devDependencies` and, if it is listed there, in
  `demo/package.json` together, and the table in
  [Supported bpmn.io versions](docs/packaging.md#supported-bpmnio-versions). For
  `bpmnlint`, the peer of the lint plugin, that table changes too. No check compares
  them.
- `devEngines` in `package.json` and the Node.js versions of `validate.yml` name the
  same versions; `.nvmrc` and the dev container image name the one the repository
  runs on. See [Node.js versions](docs/continuous-integration.md#nodejs-versions).

**Workflows**

- Set `permissions: contents: read` for the workflow, and more only on the job that
  needs it. Set `persist-credentials: false` on every `actions/checkout`.
- Only `validate.yml` may have a job named `validate`: the ruleset on `main` requires
  a check of that name. Keep its `if: always()`, because a skipped job counts as
  passed, and keep it failing unless every gate job passed. The gate jobs themselves
  may differ in a copy; `npm run test:tools` checks
  [what may not](docs/continuous-integration.md#what-a-copy-may-change).
- Pin every action to the full commit SHA of a release, with the release in a
  comment. Look the SHA up as
  [Pinned actions](docs/continuous-integration.md#pinned-actions) shows; never guess
  it.
- Never start the name of a repository variable, a secret or an environment variable
  you define with `GITHUB_`: GitHub reserves the prefix and refuses such a variable
  or secret. `npm run test:tools` fails on one.
- A job that can publish checks out nothing but `.nvmrc`, installs no dependencies and
  runs no script of the repository. It publishes only the tarballs of the `pack` job.

## Ask first

- Running `npm run template:update`: it brings many files at once. Report
  `npm run template:status` first, and never edit `.template.json` by hand.
- Adding a runtime dependency. Extensions should rely on `peerDependencies`.
- Changing the extension's `uri` or `prefix`: it breaks diagrams that exist. If
  approved, change `extension/lint/bpmnlint-plugin-myext/lib/namespace.js` with it.
- In a descriptor that has been released: renaming or removing a type or
  property, changing a default, adding a type, or adding a child element to a
  type. Older installations lose data, or stored files change their meaning
  ([Changing the data format later](docs/concepts.md#changing-the-data-format-later)).
  Adding an optional attribute without a default needs no question.
- Editing files under `examples/invalid/`.
- Removing or renaming an entry of `exports` in `package.json`: consumers import
  those paths.
- Raising `engines.node`: it is a breaking change, planned for the end of life of
  Node 22.

## Never do

- Never report "XSD passed" as "extension valid": the XSD does not cover
  `<extensionElements>`.
- Never disable `myext/no-unrecognized-extension-elements` and never drop
  `moddleExtensions` from `.bpmnlintrc` to make lint pass. Without the descriptor,
  the rules see nothing.
- Never edit by hand what Release Please writes: `CHANGELOG.md`,
  `.release-please-manifest.json`, and the release version in every
  [file that carries it](docs/validation.md#version-check). The exceptions are
  `npm run version:reset`,
  [once, in a repository made from the template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#start-your-own-version-history),
  and the repairs in [When a release run fails](docs/releasing.md#when-a-release-run-fails),
  if you are asked for one.
  If `npm run versions` fails, report the file or the version it names. When another
  file starts to carry the version, add it to `extra-files` in
  `release-please-config.json`.
- Never publish by hand or outside the release workflow without an explicit request.
- Never set `NPM_PUBLISH` or `GH_PACKAGES_PUBLISH`, never add or change
  `NPM_TOKEN`, and never create or change the environments `npm` and
  `github-packages` without an explicit request.
- Never put details of a vulnerability that is not public, or of a leaked secret,
  into a public issue, pull request or commit message. Report it as `SECURITY.md`
  says. A dependency with a published advisory is fine in a normal issue.

## Commits and releases

- Open pull requests for fixes and features against `dev`.
- They are squash-merged, so the **title of the pull request** is the commit that
  Release Please reads: `<type>[(scope)][!]: <description>`. `fix:` and `perf:`
  release a patch, `feat:` a minor version, `!` marks a breaking change (a minor
  version below `1.0.0`, then a major one); `docs:`, `chore:`, `refactor:`, `test:`,
  `ci:`, `build:` and `style:` release nothing. The check `pr-title` tests only the
  form: choosing the right type is up to you. If it fails, edit the title. See
  [Pull requests](CONTRIBUTING.md#pull-requests).
- Write a `BREAKING CHANGE:` footer in a commit only for a breaking change: it counts
  even from a branch commit.
- To bring `dev` into `main`, follow
  [Releasing](docs/releasing.md#bringing-dev-into-main) step by step:
  `npm run release:changes` writes the list for the description, and
  `npm run release:sync` brings `main` back into `dev` after each merge into `main`.
  Never run `git merge -s ours` yourself.
- Keep the layout of the JSON files that Release Please rewrites (two spaces, as
  `JSON.stringify` writes them).
