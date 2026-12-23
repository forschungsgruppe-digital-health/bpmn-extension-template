# Using the template

How to turn a copy of this template into your own extension, from the first
click to the first release, and how to take over later changes of the template.

This page keeps the template's placeholder names (`myext`,
`bpmn-js-my-extension`, …): the [rename](#renaming-the-placeholder) leaves it
out, so its instructions still work afterwards. New to bpmn.io? Read
[Concepts](concepts.md) first.

1. [Create the repository](#1-create-the-repository)
2. [Set up the repository](#2-set-up-the-repository): security, merges, release
   pull requests. A copy inherits none of these settings.
3. [Make it yours](#3-make-it-yours): names, your own values, your own version
   history
4. [Build your extension](#4-build-your-extension): data, rules, fixtures,
   editor
5. [Release it](#5-release-it): first release, demo, registries

Then, whenever you need it:
[Getting later template changes](#getting-later-template-changes).

## Prerequisites

The [dev container](../.devcontainer/devcontainer.json) (locally or in Codespaces)
sets all of this up for you. For a local checkout you need:

- **Node.js >= 22.12** (with npm). `package.json` declares it in `engines`, and
  the tracked `.npmrc` sets `engine-strict=true`, so `npm ci` (and
  `npm install`) stops with `EBADENGINE` on an older Node instead of
  installing and failing later.
  Node 24, the version in [`.nvmrc`](../.nvmrc) (`nvm use` reads it), is the one
  the dev container, the Pages build and the release's pack and publish jobs run on; CI runs the
  gate on Node 22 and 24. Node 22 reaches end-of-life on 2027-04-30, and the
  floor then moves to 24 (see
  [Node.js versions](../CONTRIBUTING.md#nodejs-versions)).
- **xmllint**, for `npm run xsd` and `npm run xsd:ext` (both part of
  `npm run validate`). Debian/Ubuntu: `sudo apt-get install libxml2-utils`.
  macOS: preinstalled as `/usr/bin/xmllint`. Check with `xmllint --version`.
- **bash**, because `npm run xsd` runs `tools/validate-xsd.sh`. Preinstalled on
  macOS and Linux. On Windows, work in Git Bash (bash only; you still need an
  `xmllint` on `PATH`) or in WSL (install Node and `libxml2-utils` there).

The demo (`npm run demo`) needs only Node; xmllint and bash are for the checks.
`npm run validate` also installs the packed package into a scratch directory
(`npm run package:smoke`), so it needs the npm registry or a warm npm cache;
after `npm ci`, the cache holds every package it installs.

## 1. Create the repository

1. On GitHub, press **Use this template** and create your repository. Leave
   *Include all branches* off: each branch would get a history of its own, and
   `dev` could never be merged into `main`. Clone it.
2. Create a `dev` branch: `git push origin main:dev`. Pull requests and
   Dependabot's version updates target it (see
   [Dependency updates](../CONTRIBUTING.md#dependency-updates-and-pinned-actions)).
3. Install the dependencies: `npm ci`. It installs exactly the committed
   `package-lock.json`, the tree CI checks; to change a dependency, see
   [Lockfile](../CONTRIBUTING.md#lockfile). It also installs the bpmn-js UI
   stack and Vite for the demo. That is expected: the published package ships
   only `extension/`.

## 2. Set up the repository

Do this before you push anything of your own: push protection is then on, and
the first merged pull request already has the right title.

### Repository security settings

GitHub security features are repository settings. A repo created from this
template does not inherit them; it starts with its owner's defaults, which
often leave them off. Enable them in the new repo under **Settings**, section
*Security* (the page is called *Advanced Security*, formerly *Code security*):

- **Dependency graph**: Dependabot needs it. Check that it is on even in a
  public repo; an owner's settings can turn it off.
- **Dependabot alerts**: warns about vulnerable dependencies.
- **Dependabot security updates**: opens pull requests that fix those
  dependencies.
- **Secret scanning** and **push protection**: push protection rejects pushes
  that contain a detected secret, such as an npm access token.
- **Private vulnerability reporting**: the private channel `SECURITY.md` sends
  reporters to.
- *(Optional)* **Code scanning → CodeQL default setup** (JavaScript/TypeScript,
  GitHub Actions). This template repo does not enable it.
- *(Optional)* under **Settings → Actions → General**: require actions to be
  pinned to a full-length commit SHA, so GitHub refuses to run a workflow with
  an unpinned action, and allow only actions created by GitHub plus
  `googleapis/release-please-action` and `amannn/action-semantic-pull-request`
  (the `pr-title` check). The workflows here already pin every
  action, and `npm run test:tools` checks it on every PR (see
  [Continuous integration](continuous-integration.md)). The SHA requirement
  applies to the workflow files of every branch, so turn it on only once the
  pinned workflows are on every branch that runs them (e.g. `main` and `dev`).

With an admin token you can do the same with the GitHub CLI:

```sh
R=<owner>/<repo>
gh api -X PUT repos/$R/vulnerability-alerts
gh api -X PUT repos/$R/automated-security-fixes
gh api -X PUT repos/$R/private-vulnerability-reporting
gh api -X PATCH repos/$R --input - <<'EOF'
{"security_and_analysis": {"secret_scanning": {"status": "enabled"},
                           "secret_scanning_push_protection": {"status": "enabled"}}}
EOF
```

Optional: CodeQL, and only pinned actions, from GitHub plus the two third-party
actions the workflows use:

```sh
gh api -X PATCH repos/$R/code-scanning/default-setup -f state=configured
gh api -X PUT repos/$R/actions/permissions -F enabled=true -f allowed_actions=selected -F sha_pinning_required=true
gh api -X PUT repos/$R/actions/permissions/selected-actions -F github_owned_allowed=true \
  -F verified_allowed=false -f 'patterns_allowed[]=googleapis/release-please-action@*' \
  -f 'patterns_allowed[]=amannn/action-semantic-pull-request@*'
```

These features are free for public repositories. Private vulnerability
reporting exists only for public repositories, and private repositories need
GitHub Secret Protection / Code Security for secret scanning and CodeQL.

### Merge settings

Release Please reads the commits on `main`. With squash merges, each commit
there is titled with its PR title, and the `pr-title` workflow checks that the
title is a Conventional Commit (see
[Squash merges](../CONTRIBUTING.md#squash-merges-the-pr-title-is-the-commit) in
`CONTRIBUTING.md`). A repo created from this template does not inherit merge
settings either, so set them under **Settings → General → Pull Requests**:

- Allow only **squash merging**; turn off merge commits and rebase merging.
  Their commits land on `main` with subjects nobody checked.
- Under squash merging, set the default commit message to **Pull request
  title and commit details**. With GitHub's *Default message*, a PR with a
  single commit is squashed under that commit's subject instead of the
  checked PR title.

With the GitHub CLI (same `R` as above):

```sh
gh api -X PATCH repos/$R -F allow_squash_merge=true -F allow_merge_commit=false \
  -F allow_rebase_merge=false -f squash_merge_commit_title=PR_TITLE \
  -f squash_merge_commit_message=COMMIT_MESSAGES
```

### Release pull requests

Release Please opens the release pull request from a workflow, and GitHub can
forbid that. The setting is off by default in a personal account; a repository
in an organization inherits the organization's choice. While it is off, the
`release-pr` job fails and no release starts. If the organization has it off
(the default for a new one), an organization owner must allow it there first,
on the same page of the organization's settings; until then the repository's
checkbox is greyed out and the command below fails with 409. Turn it on under **Settings →
Actions → General → Workflow permissions**: *Allow GitHub Actions to create and
approve pull requests*. Leave the default permissions at *Read*: every workflow
here requests what it needs.

```sh
gh api -X PUT repos/$R/actions/permissions/workflow \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true
```

### Protect `main`

Under **Settings → Rules → Rulesets**, create a branch ruleset for the default
branch (a private repository needs a paid plan for this):

- restrict deletions and block force pushes;
- require a pull request, with *Squash* as the only allowed merge method;
- require the status check `validate`, and `pr-title` if a wrong title should
  block the merge (both from GitHub Actions; `pr-title` also runs on every push
  to the pull request, so the check exists for its latest commit);
- add the *Repository admin* role to the bypass list, *for pull requests only*.
  The checks of a release pull request wait until someone with write access
  presses *Approve workflows to run* on it; the bypass is for the case that they
  cannot run (see
  [CI on release PRs](../CONTRIBUTING.md#ci-on-release-prs-optional-release_please_token)).

## 3. Make it yours

Do all of this in one pull request into `dev`, titled for example
`chore: make the template our own`, and bring `dev` into `main` right after it
(see [Bringing `dev` into `main`](../CONTRIBUTING.md#bringing-dev-into-main)):
until then, visitors of your repository see the template's README. The title
type `chore:` releases nothing.

### Renaming the placeholder

The sample extension goes by these placeholders. Pick your own value for each
first; the examples below use the prefix `acme`.

| Placeholder | What it names | Example |
|-------------|---------------|---------|
| `http://example.com/schema/my-extension/` | the namespace `uri` without its format version (`1.0`): in the descriptor, `lib/namespace.js`, every diagram's `xmlns:myext` and the tests | `https://schemas.acme.org/acme/`, a URI you own |
| `bpmn-js-my-extension` | the main package's `name` and its entry points (`bpmn-js-my-extension/moddle`, `…/properties-panel`); the demo workspace is `bpmn-js-my-extension-demo` | `bpmn-js-acme` |
| `my-extension` | the name elsewhere, e.g. `…/my-extension/1.1` in comments | `acme` |
| `myExtension` | the descriptor and XSD files, `extension/model/myExtension.json` and `.xsd` | `acme` |
| `MyExtension` | the descriptor's `name` and the descriptions of the lint plugin and the demo | `Acme` |
| `MyExt`, `myExt`, `Myext`, `MYEXT` | JavaScript identifiers: `MyExtPropertiesProvider` (file and function), the service `myExtPropertiesProvider`, `MyExtModule`, `myExtPropertiesPanelModule`, test helpers | `Acme`, `acme`, `Acme`, `ACME` |
| `myext` | the prefix: the descriptor's `prefix`, the lint plugin's key (`bpmnlint-plugin-myext`, `plugin:myext/recommended`, rule ids `myext/<rule>`), the `.bpmnlintrc` keys, the XML (`xmlns:myext`, `<myext:annotation>`), the type string `myext:Annotation`, the provider's ids (`myext-annotation`, …) | `acme` |

To publish to GitHub Packages, the main package needs the scope of the
repository owner, in lowercase (`@acme-org` for the owner `Acme-Org`): replace
`bpmn-js-my-extension` with `@<owner>/bpmn-js-acme` instead, e.g.
`s{bpmn-js-my-extension}{\@acme-org/bpmn-js-acme}g` in the command of step 1
(escape the `@` for Perl). That also names the private demo workspace
`@acme-org/bpmn-js-acme-demo`, which is harmless. The lint plugin may keep its
unscoped name and then goes to npmjs.com only, or take the scope as well; that
changes its rule ids to `@<owner>/<prefix>/<rule>`, its config to
`plugin:@<owner>/<prefix>/recommended` and its fixture directory to
`examples/invalid/@<owner>/<prefix>/` (see
[Package names and the scope](../CONTRIBUTING.md#package-names-and-the-scope)).

1. **Replace the text** in every tracked file, case-sensitively and in the
   order of the table (longest first), except in this page and in
   `tools/check-package-conventions.mjs` and
   `tools/test/check-package-conventions.test.mjs`: they detect the
   template's placeholders for `npm run conventions -- --publish` and must
   keep them. With Perl (macOS, Linux, Git Bash):

   ```sh
   git grep -lz -I -i -E 'my-?ext' -- . ':!docs/using-the-template.md' \
       ':!tools/check-package-conventions.mjs' \
       ':!tools/test/check-package-conventions.test.mjs' |
     xargs -0 perl -pi -e '
       s{http://example\.com/schema/my-extension/}{https://schemas.acme.org/acme/}g;
       s/bpmn-js-my-extension/bpmn-js-acme/g; s/my-extension/acme/g;
       s/myExtension/acme/g; s/MyExtension/Acme/g;
       s/MyExt/Acme/g; s/myExt/acme/g; s/Myext/Acme/g; s/MYEXT/ACME/g;
       s/myext/acme/g'
   ```

2. **Rename the files and directories** that carry a placeholder
   (`git ls-files | grep -i -E 'my-?ext'` lists them), with the same values
   as in step 1. The negative fixtures sit in
   `examples/invalid/<prefix>/<rule>/`, the id of the rule they must fail at.

   ```sh
   git mv extension/model/myExtension.json extension/model/acme.json
   git mv extension/model/myExtension.xsd extension/model/acme.xsd
   git mv extension/lint/bpmnlint-plugin-myext extension/lint/bpmnlint-plugin-acme
   git mv extension/src/MyExtPropertiesProvider.js extension/src/AcmePropertiesProvider.js
   git mv examples/invalid/myext examples/invalid/acme
   ```

3. **Reinstall, regenerate, check:** `npm install` on the Node version in
   `.nvmrc` (on Node 22: `npx npm@11 install`, see
   [Lockfile](../CONTRIBUTING.md#lockfile)), because the plugin's workspace
   moved; commit the `package-lock.json` it rewrites, or `npm ci` fails in CI.
   Then `npm run xsd:gen` (the XSD is generated from the renamed descriptor)
   and `npm run validate`. Nothing may be left: the `git grep`
   of step 1 without `-z` and the `git ls-files` of step 2 print nothing (both
   patterns are written so that step 1 does not rewrite them), and
   `npm run conventions -- --publish`, which `npm run publish:check` runs in
   the gate and the release workflow, fails on a placeholder left in what you
   publish (e.g. an `example.com` URI).

[Where the names are](#where-the-names-are) lists the places, for reviewing the
diff or renaming by hand.

### Your README

`README.md` is the front page of your repository and the npm page of the main
package. The template's own describes the template, so replace it with the
skeleton in `docs/templates/`, which the rename has
already given your names:

```sh
cp docs/templates/README.md README.md
```

Then fill in every `{{…}}`, and delete the notes that start with `template:`
as you follow them. The skeleton fits both kinds of project:

- **Community project:** delete the *research block* (funding and citation).
- **Research project:** keep that block and state the funding as your funder
  requires. To make the software citable, also run
  `cp docs/templates/CITATION.cff CITATION.cff` and fill that file in; GitHub
  then shows *Cite this repository*. If the project works with health data, say
  in the status line what the software must not be used for. A separate
  `DISCLAIMER.md` is a legal text: add one only if your institution provides or
  has reviewed it.

`npm run conventions -- --publish` fails while a `{{…}}` or a note is left.

### Values only you know

These say who you are and what you built, so no rename can set them. Change them
by hand:

| File | Set |
|------|-----|
| `package.json` | `description` (it still describes the template), `keywords`, `author`; `repository.url`, `homepage` and `bugs` with your repository |
| `extension/lint/bpmnlint-plugin-myext/package.json` | `repository.url`; keep `directory` |
| `extension/lint/bpmnlint-plugin-myext/README.md` | The two links to the template's `docs/usage.md` |
| `LICENSE` and `extension/lint/bpmnlint-plugin-myext/LICENSE` | Copyright year and holder, the same in both (npm ships only the `LICENSE` in a package's own directory; `npm run package:smoke` fails while the two differ). Leave `skills/architecture-review/LICENSE` alone: it is the notice of the vendored skill. |
| `SECURITY.md` | The reporting link (or another private contact if your repository is private), the supported versions, the response times you can commit to and who you are ("small research group"). Remove the scope line on repositories created from this template. |
| `AGENTS.md` | The first sentence under *Project*: coding agents read it as what this repository is. Remove the rule on renaming the placeholder. |
| `.devcontainer/devcontainer.json` | `name` |

Once `repository.url` names your repository, `npm run conventions` (part of
`npm run validate`) lists most of what still describes the template.
`npm run conventions -- --publish` fails on it, and the gate runs that once
publishing is on. Neither reads `AGENTS.md` or `devcontainer.json`, and in
`SECURITY.md` they check only the links, so go through the table by hand.

npm provenance rejects a `repository.url` other than the repository the release
runs in, and `npm run publish:check` compares both. Choose the namespace `uri`
with care: once diagrams use it, changing it is a breaking change of the data
format ([ADR-0001](adr/0001-versioning-and-release-please.md)).

### Start your own version history

A copy starts with the version the template had, and with the template's
`CHANGELOG.md` once the template has made a release. Release Please would take
that version for your own last release: your first release would be `0.3.0` after
a template at `0.2.0`, list the template's changes in your changelog and link to
a tag you do not have. Reset both once, after the rename and before your first
release:

```sh
npm run version:reset
```

It sets the version to `0.0.0` in every file that carries it and deletes the
template's `CHANGELOG.md`. For Release Please, `0.0.0` means *never released*:
whatever you commit, the first release pull request then proposes the
`initial-version` from `release-please-config.json`, `0.1.0`. To start with
another version, change that entry before the first release. From the second
release on, the [commit types](../CONTRIBUTING.md#commit-messages--conventional-commits)
decide.

From then on, Release Please owns these versions. The command
refuses to run in a repository that has a tag or a changelog of its own, and
`npm run versions` fails while your `CHANGELOG.md` holds only the template's
releases, once `repository` in `package.json` names your repository.

## 4. Build your extension

1. **Model your data** in `extension/model/<your>.json` (see
   [Descriptor conventions](../extension/README.md#descriptor-conventions)) and
   register it in `.bpmnlintrc` under `moddleExtensions`, keyed by its `prefix`.
   That entry is the single list of descriptors; every check and the demo read
   it. Then run `npm run xsd:gen` and commit the generated
   `extension/model/<your>.xsd` with it. A descriptor you add next to the
   sample's also goes into `extra-files` in `release-please-config.json`, with
   its XSD (`npm run versions` fails until it does).
2. **Write rules** in the lint plugin for every constraint a schema cannot
   express, each with a RuleTester test. See
   [Lint rules](../extension/README.md#lint-rules).
3. **Add fixtures:** a positive diagram in `examples/valid/`, and for every rule
   a broken one in `examples/invalid/<rule id>/` that violates only that rule.
   See [Fixtures](validation.md#fixtures).
4. *(Optional)* **Extend the editor** with bpmn-js modules under
   `extension/src/`. Anything that needs the properties panel goes behind
   `properties-panel.js`, everything else into `index.js`. See
   [Editor modules](../extension/README.md#editor-modules).
5. **Try it** in the [demo](../demo/README.md): `npm run demo`.
6. **Run the full check:** `npm run validate`, the same gate CI runs
   ([Validation pipeline](validation.md)). Then open a pull request into `dev`.

## 5. Release it

1. **Bring `dev` into `main`** with one pull request that lists the changes
   ([how](../CONTRIBUTING.md#bringing-dev-into-main)). Release Please then opens
   the release pull request; merging it creates the tag and the GitHub Release
   ([How a release happens](../CONTRIBUTING.md#how-a-release-happens)).
2. *(Optional)* **Publish the demo** on GitHub Pages: set **Settings → Pages →
   Source: GitHub Actions**, then run **Actions → deploy-demo → Run workflow**
   once. Until Pages is on, `pages.yml` skips the deploy on every push to `main`
   instead of failing.
3. *(Optional)* **Publish to npmjs.com and GitHub Packages.** Publishing is off
   until you set the repository variable `NPM_PUBLISH` (`true`, or `stage` for
   an approval of each version with 2FA) or `GITHUB_PACKAGES_PUBLISH` (`true`),
   so a fresh copy never publishes the placeholder names. Try the values before
   you set them:

   ```sh
   npm run publish:check -- --npm stage --github-packages true --repository <owner>/<repo> --private false
   ```

   Accounts, tokens and environments the registries need are described step by
   step in
   [Publishing to npm and GitHub Packages](../CONTRIBUTING.md#publishing-to-npm-and-github-packages).

## Getting later template changes

Your repository is a copy, not a fork: later fixes of the template do not reach
it by themselves. Two commands do the work.

1. **See what is new:** `npm run template:status`. It changes nothing. It finds
   the template commit your repository started from and lists what the template
   has changed since, what you can take as it is, what you have changed as well,
   and which protections your files lack (unpinned actions, no Dependabot, …).
   `npm run template:status -- --settings` also reads your
   [repository settings](#2-set-up-the-repository), with the GitHub CLI.

   The workflow `template-status` runs the same check once a week and keeps one
   issue about it. Close the issue if the changes are not for you: it stays
   closed until the template changes again.
2. **Take it over:** start from an up-to-date `dev` without uncommitted changes
   and run `npm run template:update`. On a new branch, git merges the template's
   changes, under your names, into the files the template maintains:
   - `tools/`, `docs/`, `demo/`, `skills/`, `.github/`, `.devcontainer/`,
     `extension/README.md`
   - `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `release-please-config.json`
     and dotfiles such as `.nvmrc` and `.gitignore`
     ([the whole list](../tools/lib/template-files.json))
   - of `package.json`: `engines`, `scripts` and `devDependencies`

   What you have changed in them is kept, and a file you have deleted stays
   deleted. Everything else is yours and stays as it is: the rest of
   `extension/`, `examples/`, `README.md`, `SECURITY.md`, `LICENSE`, the
   changelog and every version. The command lists where the template changed or
   added something there. To merge that too, name the file or directory:
   `npm run template:update -- --include extension/lint` (`--include` can be
   repeated). This also works later, once the update is committed.
3. **Resolve the conflicts,** where you and the template changed the same lines
   or the template removed a file you have changed, and `git add` the files. For
   an entry of `package.json` that both changed, yours is kept and the command
   prints both.
4. **Install and check:** `npm install` on the Node version in `.nvmrc`, which
   updates the lockfile, then `npm run validate`. A check that is new in the
   template may fail on a file of yours: change the file as the message says. If
   it misses a file, the update has listed it as new in the template but not
   taken over: commit, then get it with `--include`.
5. **Commit and open a pull request** into `dev`, titled for example
   `chore: update from the template`. It includes `.template.json`, which records
   the template commit: the next update starts there.

To drop an update, run `git reset --hard`, switch back to `dev` and delete the
branch.

If you have changed most of these files, merging is not worth it. Take what you
want by hand and run `npm run template:update -- --record`: it only records that
you have seen everything up to now. Commit both together.

**A repository without these commands** was created before they existed. Run them
from a checkout of the template, and name the repository:

```sh
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-template.git
cd bpmn-extension-template
node tools/template-status.mjs --root ../my-repository
node tools/template-update.mjs --root ../my-repository
```

If your repository was created before 2026-12-22, `demo/` and the tests in
`tools/test/` need files your extension does not have yet. Add
`--include extension --include examples --include SECURITY.md --include package.json`:
this merges the changes of the sample extension as well, so expect conflicts
where yours differs. It also brings the lint plugin a `LICENSE`: replace it with
a copy of your own.

If no template commit has the files of your first commit, the commands say so and
name the template commit to start from, by date. Check it, then record it once
with `--record --start <sha>`.

## Where the names are

- `package.json`: `name`, the plugin's directory in `workspaces`, and the `exports` targets of `./moddle` and `./xsd` (the
  descriptor and its XSD).
- `demo/package.json`: `name` and `description`.
- `.bpmnlintrc`: the plugin key in `plugin:myext/recommended`, and the
  `moddleExtensions` entry, keyed by the descriptor's `prefix`, with the
  descriptor's path. The checks and the demo take the descriptor from this
  entry alone: the round-trip, `xsd:gen` and its drift guard, `xsd:ext`, the
  version check, the tests and the demo (`virtual:moddle-extensions` in
  `demo/vite.config.js`) read it through `tools/lib/config.mjs`. No npm
  script, tool or demo file names the descriptor's path.
- `release-please-config.json`: the `extra-files` (the plugin's
  `package.json`, the plugin's workspace entry in `package-lock.json`, whose
  `jsonpath` names the plugin's directory, the descriptor, the XSD). Release
  Please only logs an `extra-files` path it cannot find and stops bumping that
  file, so `npm run versions` fails on a path that does not exist, and on a
  registered descriptor, its XSD or a published lint plugin (`package.json`
  and lockfile entry) that is not listed.
- `package-lock.json`: the package names and the plugin's directory; step 1
  rewrites them and the `npm install` of step 3 writes the rest.
- `.github/workflows/release-please.yml` names no package and no directory:
  its `pack` job takes the packages from `package.json` and its workspaces
  (`tools/check-publish.mjs`).
- The descriptor: `name`, `prefix` and `uri`; then regenerate the XSD
  (`npm run xsd:gen`).
- The lint plugin, `extension/lint/bpmnlint-plugin-myext/`: `name`,
  `description` and `repository.directory` in its `package.json`; its
  `README.md` (package names, the consumer `.bpmnlintrc`); `lib/namespace.js`
  (`PREFIX`, `NAMESPACE_URI`, and `NAMESPACE_BASE`: the `uri` without its
  format version; `npm run test:lint` fails until they match the descriptor
  `.bpmnlintrc` registers under `PREFIX`); the type string `myext:Annotation`
  in `rules/annotation-requires-category.js`; the tests in `test/rules/`.
- `extension/src/`: `MyExtPropertiesProvider.js` (file and function), the
  service id `myExtPropertiesProvider` in `properties-panel.js` (in
  `__init__` and as its key), `ANNOTATION_TYPE = 'myext:Annotation'`, the
  group id and label (`myext-annotation`, `Annotation (myext)`) and the entry
  ids (`myext-category`, `myext-reviewed`) of the sample provider, and the
  module names in comments (`MyExtModule`, `MyExtPropertiesPanelModule`).
- `demo/`: `index.html` (title, toolbar label, hint), the
  `myExtPropertiesPanelModule` import in `src/main.js`, `README.md`.
- `examples/`: `xmlns:myext` with the namespace URI and the `<myext:…>`
  elements in every diagram, and the directory `examples/invalid/myext/`.
- `tools/test/`: the diagrams and descriptors the tests build from the
  sample (its prefix, URI and types). Elsewhere in `tools/` only comments and
  examples in messages name the sample; the two placeholder detectors stay
  as they are (step 1).
- The docs: `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `SECURITY.md`, `docs/`
  (except this page), `skills/` and the `README.md` files under `extension/` and `demo/`.
