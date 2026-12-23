# AGENTS.md

Canonical context for AI coding agents working in this repository. Codex and
Cursor read this file directly; tool-specific files (e.g. `CLAUDE.md`) import
it. Point other agents at it too.

## Project
A template for a custom BPMN 2.0 / bpmn.io extension with automated conformance
checks. Node 22.12+ (`engines`); CI tests Node 22 and 24, and the dev container,
the Pages build and the release's pack and publish jobs run on Node 24 (`.nvmrc`). ES modules.

- `extension/` — the custom extension you author (moddle model descriptor, lint plugin, optional bpmn-js modules).
- `examples/valid/` and `examples/invalid/` — abstract diagrams used as positive and negative validation fixtures.
- `docs/` — guides by task: `using-the-template.md` (set up a copy, rename, get later template changes), `validation.md`, `usage.md` (use the finished extension), `packaging.md`, `releasing.md`, `publishing.md`, `continuous-integration.md`, `concepts.md`, `repository-layout.md`, `adr/`; `docs/templates/` holds the README and `CITATION.cff` skeletons for a new repository, with links as seen from the repository root. `README.md` is the front page and a repository created from the template replaces it, so never link to a heading of it from another file; `npm run test:tools` fails on that and on every relative link whose file or heading does not exist.
- `tools/` — deterministic checkers; their exit code is the source of truth for pass/fail.
- `skills/` — agent skills that orchestrate the checkers (canonical copy; see *Skills*).
- `.claude/skills/`, `.agents/skills/` — relative symlinks to `skills/<name>`, where Claude Code and Codex discover project skills.
- `demo/` — private (non-published) bpmn-js modeler playground for trying the extension by hand; an npm workspace. Using it is NOT a pass/fail gate, but its production build (`npm run demo:build`) is part of `npm run validate`: it bundles `extension/src/` from source against bpmn-js (`npm run package:smoke` bundles the packed package's entry points).
- `.devcontainer/` + `.github/workflows/pages.yml` — reproducible dev/Codespaces env and the GitHub Pages deploy for `demo/`.
- `.nvmrc` — the Node.js major the dev container, `pages.yml` and the release's pack and publish jobs use. Change it together with the dev container image and the `node:` matrix in `validate.yml`; `npm run test:tools` fails if they disagree ([Node.js versions](docs/continuous-integration.md#nodejs-versions)).
- `.github/dependabot.yml` — weekly Dependabot update PRs against `dev` for the npm dependencies and the GitHub Actions.
- `package-lock.json` — the committed lockfile of the whole workspace; CI, the Pages build and the dev container install it with `npm ci`.

## Skills
Follow the matching procedure for these tasks:
- Validating or reviewing BPMN diagrams (in `examples/` or anywhere else), or checking extension changes before a commit or PR: `skills/bpmn-conformance/SKILL.md`.
- Creating or changing a descriptor under `extension/model/`: `skills/moddle-extension-review/SKILL.md`.
- Editing `package.json`, preparing a release or publishing: `skills/bpmn-naming-publishing/SKILL.md`.
- Reviewing non-trivial changes under `extension/src/` or `tools/`, or any change before merge: `skills/architecture-review/SKILL.md`.

Edit skills only under `skills/`. When adding or renaming a skill, keep the
directory name equal to the frontmatter `name`, and create or update both links
(`ln -s ../../skills/<name> .claude/skills/<name>`, same for `.agents/skills/`);
commit them as symlinks, not copies. `npm run test:tools` (part of
`npm run validate`) fails if a link is missing, a copy, stale or points
elsewhere, or if a frontmatter `name` differs from its directory.

## Always do
- Install with `npm ci`, which installs exactly the committed `package-lock.json`, the tree CI checks. When you add, remove or update a dependency, do it with `npm install`/`npm update` on the `.nvmrc` Node (npm 11; npm 10 rewrites the lockfile) and commit `package-lock.json` together with the `package.json` change. Never edit, delete or gitignore the lockfile, and never commit one that `npm ci` would reject ([Lockfile](CONTRIBUTING.md#lockfile)).
- Run `npm run validate` before proposing a commit or PR. It is the full gate, the same one CI runs.
- After changing the moddle descriptor, run `npm run xsd:gen` and commit the regenerated `extension/model/*.xsd` with it.
- Register every descriptor in `extension/model/` under `moddleExtensions` in `.bpmnlintrc`, keyed by its `prefix`. The round-trip, the XSD generator and its drift guard, `xsd:ext`, the version check, the tests and the demo (`virtual:moddle-extensions` in `demo/vite.config.js`) read the descriptors only from there (`tools/lib/config.mjs`) and fail on one that is not listed. Never hard-code the descriptor's path in `tools/`, `demo/` or an npm script; read it through `loadDescriptors()` (scratch trees in tests may use names of their own).
- When you add a file or directory at the repository root that copies should get with later updates, add it to `maintained` in `tools/lib/template-files.json`; `npm run test:tools` fails on an entry it does not know.
- When renaming the placeholder (`myext`, `MyExtension`, `myExtension.json`, `bpmn-js-my-extension`, the `example.com` URI), follow *Renaming the placeholder* in `docs/using-the-template.md` and leave that page, `tools/check-package-conventions.mjs` and its test unchanged: they explain and detect the template's placeholders.
- Keep extension data in every positive fixture (`examples/valid/`), in the descriptor's own namespace URI, and use every descriptor in at least one of them: `npm run roundtrip` fails otherwise. Never make a check pass by removing a fixture or its extension data.
- Put each negative fixture in `examples/invalid/<rule id>/`, named after the one rule that must reject it as bpmnlint reports it (e.g. `examples/invalid/myext/annotation-requires-category/`), and give every rule of the lint plugin at least one. It must violate only that rule and otherwise pass the round-trip, `xsd` and `xsd:ext`, which check `examples/invalid/` too. `npm run lint:invalid:expect-fail` fails if its rule reports nothing or any other rule reports anything.
- Keep custom data in its own namespace; never reuse the `bpmn:` prefix for extension data.
- Treat `tools/` output as the decision. Do not declare conformance from your own reading of a diagram.
- Keep `extension/src/index.js` (the package's main entry) free of imports of the optional properties-panel peers; that code goes behind `extension/src/properties-panel.js` (`./properties-panel`).
- Keep the lint plugin (`extension/lint/bpmnlint-plugin-myext/`, published as its own package `bpmnlint-plugin-myext`) free of dependencies: rules may `require` only Node built-ins and the plugin's own files (`lib/`, `rules/`; list any new top-level folder in its `files`), so inline small helpers (as `annotation-requires-category` does with `is()`). Keep its `LICENSE` identical to the root `LICENSE`. `npm run package:smoke` checks both.
- When bumping a peer (`bpmn-js`, `diagram-js`, the properties panels), change its root `devDependencies` range and, where the demo lists it, `demo/package.json` together (it does not list `diagram-js`, which it gets through `bpmn-js`), and update the peer table in `docs/packaging.md` (*Supported bpmn.io versions*), so root and demo resolve one copy.
- In `.github/workflows/`, keep `permissions: contents: read` at workflow level, grant any extra scope on the one job that needs it, and set `persist-credentials: false` on every `actions/checkout` step (see `docs/continuous-integration.md`). Only `validate.yml` may have a job named `validate`: the ruleset on `main` requires a check of that name, and a job of that name in any other workflow would satisfy it. There it is the job that aggregates the `gate (Node …)` matrix: keep its `if: always()` (a skipped job counts as a passed check) and its failure unless every gate job passed.
- Pin every action you add or change to the full commit SHA of a release, with that release in a comment (`uses: actions/checkout@<40-char sha> # v7.0.1`), and update every reference of the action together. Resolve the SHA with `gh api` as [Pinned actions](docs/continuous-integration.md#pinned-actions) shows; never guess or shorten it. `npm run test:tools` fails on an unpinned `uses:`.

## Ask first
- Running `npm run template:update`: it brings many files at once. Report `npm run template:status` first, and never edit `.template.json` by hand (`npm run template:update -- --record` writes it).
- Adding a runtime dependency (extensions should rely on `peerDependencies`).
- Changing the extension's `uri` or `prefix` (this breaks diagrams already in the wild). If approved, change `extension/lint/bpmnlint-plugin-myext/lib/namespace.js` with it; `npm run test:lint` fails until both match.
- Editing files under `examples/invalid/` (each must keep failing lint at exactly the rule its directory names).
- Removing or renaming an entry of the `exports` map in `package.json` (consumers import those paths).
- Raising `engines.node` in `package.json`: it is a breaking change, planned for when Node 22 reaches end-of-life ([Node.js versions](docs/continuous-integration.md#nodejs-versions)).

## Never do
- Never report "XSD passed" as "extension valid" — the XSD does not cover `<extensionElements>`.
- Never disable `myext/no-unrecognized-extension-elements` or drop `moddleExtensions` from `.bpmnlintrc` to make lint pass: without the descriptor the type-based rules see nothing.
- Never hand-edit anything Release Please owns: `.release-please-manifest.json`, `CHANGELOG.md`, `version` in the root `package.json` and in `extension/lint/bpmnlint-plugin-myext/package.json`, the descriptor `version` in `extension/model/myExtension.json`, the `x-release-please-version` line in `extension/model/myExtension.xsd` (`npm run xsd:gen` copies it from the descriptor), and the release version in `package-lock.json` (root, `packages[""]` and the lint plugin's workspace entry; npm writes them from the `package.json` files). [Version check](docs/validation.md#version-check) lists them; the extension files are the `extra-files` in `release-please-config.json`. When another file starts carrying the release version, add it to both; `tools/check-versions.mjs` reads the files to compare from `extra-files`. If `npm run versions` fails, report which file differs or which `extra-files` entry is missing or names a file that does not exist; never edit a version to make it pass. The one exception is `npm run version:reset`, once, in a repository created from the template, after the rename and before its first release (*Start your own version history* in `docs/using-the-template.md`); it refuses to run in the template and after a release.
- Never publish manually or outside the release workflow without an explicit request.
- Never put details of a not-yet-public vulnerability or a leaked secret in a public issue, PR or commit message; report it privately as `SECURITY.md` describes. Dependencies with an already published advisory can be handled in a normal issue or PR.

## Commits & releases
Use [Conventional Commits](https://www.conventionalcommits.org/). Below
`1.0.0`: `fix:`/`perf:` → patch, `feat:` → minor, breaking (`feat!:`, any
`<type>!:`, `BREAKING CHANGE:` footer) → minor. From `1.0.0` on: `fix:`/`perf:`
→ patch, `feat:` → minor, breaking → major. `docs:`, `chore:`, `refactor:`,
`test:`, `ci:`, `build:` and `style:` alone produce no release. Release Please
turns these into a release PR and tags the release on merge, but only after the
full gate (`validate.yml`, called as the `verify` job) passes on that commit.
Publishing is opt-in per registry: npmjs.com (repository variable
`NPM_PUBLISH`: `true`, or `stage` for a 2FA approval on npmjs.com; npm trusted
publishing in the environment `npm`) and GitHub Packages
(`GITHUB_PACKAGES_PUBLISH`: `true`; the main package must then be scoped to
the repository owner; the job runs in the environment `github-packages`).
Never set either variable, add or change `NPM_TOKEN`, or create or change the
environments `npm` and `github-packages` without an explicit request. Keep
the publish jobs of `release-please.yml` free of repository code: no job that
can publish checks out more than `.nvmrc`, installs dependencies or runs a
script; they publish only the tarballs of the `pack` job. See
[Publishing](docs/publishing.md).

PRs are squash-merged with the PR title as the commit title, so the **PR
title** is the Conventional Commit Release Please reads; branch commits only
end up in the squash body, where their types do not count but a
`BREAKING CHANGE:` footer in any of them still makes the PR breaking (write
one only for a breaking change). Open fix and feature PRs against `dev`. Give
every PR a title of the form `<type>[(scope)][!]: <description>` whose type
fits the change (mark breaking changes with `!` in the title), and fix a failing
`pr-title` check (`.github/workflows/pr-title.yml`) by editing the title. The
check proves only the format; choosing the type is up to you. See
[Pull requests](CONTRIBUTING.md#pull-requests).

A PR from `dev` into `main` lists every change since the previous one in a
commit override in its description; without it Release Please reads only its
title, plus every old `BREAKING CHANGE:` paragraph `dev` ever had. Right after
it is merged, record its squash commit on `dev` with `-s ours`, only through `npm run release:sync`, and after a release PR, merge `main` into `dev`
normally. Follow [Bringing `dev` into `main`](docs/releasing.md#bringing-dev-into-main). Keep the JSON files Release Please rewrites in the layout
it writes (`JSON.stringify`, two-space indent): `npm run test:tools` fails
otherwise.

## Commands
Prerequisites: Node >= 22.12 (`engines`; `.npmrc` sets `engine-strict=true`, so `npm ci` and `npm install` refuse older Node), `xmllint` on `PATH` for `xsd` and `xsd:ext`, and `bash` for `xsd` (`tools/validate-xsd.sh`). The dev container provides all three.

- Install: `npm ci` (exactly `package-lock.json`; run it before the checks below)
- Full check, the same gate CI runs: `npm run validate` (everything below except `xsd:gen`, `version:reset`, `template:status`, `template:update`, `publish:check` and the raw `lint:invalid`). CI then also runs `npm audit --audit-level=high`, which depends on the advisory database rather than on the change ([npm audit](docs/continuous-integration.md#npm-audit))
- Lint, valid (must pass): `npm run lint:valid`
- Lint, invalid (must fail): `npm run lint:invalid:expect-fail` asserts that each fixture, linted on its own, is rejected by exactly the rule its directory names and that every plugin rule has one; `npm run lint:invalid` is the raw run over all of them, which exits non-zero
- Round-trip: `npm run roundtrip`
- XSD core: `npm run xsd`
- Extension XSD (structure-only, part of the full check): generate `npm run xsd:gen`, drift-guard `npm run xsd:gen:check`, validate `npm run xsd:ext`
- A diagram outside `examples/` (the commands above, `npm run validate` included, never read it): `node tools/lint.mjs <file>...`, `npm run roundtrip -- <file>...`, `npm run xsd -- <file>...`, `npm run xsd:ext -- <file>...`, from the repository root; a path may also be a directory. Each fails on a path that does not exist or a directory without a diagram. Do not decide with `npx bpmnlint <file>`: it exits 0 on a path that matches no file
- Conventions (both packages): `npm run conventions`; publish guard against the template's placeholders and texts: `npm run conventions -- --publish` (fails on the template by design; without the flag, a repository created from the template gets its leftovers as a note)
- Version check (read-only; every file that carries the release version, `package-lock.json` included, agrees with `.release-please-manifest.json`, and every `extra-files` path in `release-please-config.json` exists and the list covers each registered descriptor, its XSD and the published lint plugin with its `package-lock.json` entry; no `CHANGELOG.md` inherited from the template): `npm run versions`
- Later changes of the template, in a repository created from it (not part of `validate`; both need the network): `npm run template:status` reports what is new and changes nothing (`-- --settings` also reads the GitHub settings with `gh`), `npm run template:update` merges it on a new branch without committing (*Getting later template changes* in `docs/using-the-template.md`). On another repository, from a checkout of the template: `node tools/template-status.mjs --root <dir>`
- Start the version history of a repository created from the template (once, before its first release; refuses in the template): `npm run version:reset`
- Tool smoke tests, plus the skill-link, action-pin, Node-version, publish-job-layout, release-JSON-layout and documentation-link guards: `npm run test:tools`
- Publish check (not part of `validate`; the gate runs it once `NPM_PUBLISH` or `GITHUB_PACKAGES_PUBLISH` is set; fails on the template by design): `npm run publish:check -- --npm <true|stage> --github-packages <true|false> --repository <owner>/<repo> --private false`
- Lint rule tests (bpmnlint RuleTester, one file per rule under `extension/lint/bpmnlint-plugin-myext/test/rules/`): `npm run test:lint`
- Editor module (`extension/src/`): syntax `npm run src:syntax`, bundle via the demo `npm run demo:build`
- Package smoke test (pack, install as a consumer, resolve `exports`, bundle the entry points, then lint the examples with the packed lint plugin; needs the npm registry or a warm cache): `npm run package:smoke`
