# Using the template

How to turn a copy of this template into your own extension, up to the first
release, and how to take over later changes of the template. New to bpmn.io?
Read [Concepts](concepts.md) first.

1. [Create the repository](#1-create-the-repository)
2. [Set up the repository](#2-set-up-the-repository) on GitHub
3. [Make it yours](#3-make-it-yours): names, README, your own version history
4. [Build your extension](#4-build-your-extension)
5. [Release it](#5-release-it)
6. [Publish the demo](#6-publish-the-demo), if you want to

Later: [Getting later template changes](#getting-later-template-changes).

## Prerequisites

The [dev container](../.devcontainer/devcontainer.json), locally or in
Codespaces, has all of this. Otherwise you need:

- **Node.js 22 (from 22.12) or 24.** Node 24 is best: the repository itself uses
  it (`nvm use` reads `.nvmrc`). `npm ci` stops on any other version, because no
  check runs on it.
- **xmllint**, for the XSD checks. It is part of macOS. On Debian and Ubuntu:
  `sudo apt-get install libxml2-utils`.
- **bash.** On Windows use WSL, or Git Bash with an `xmllint` on the `PATH`.
- **Google Chrome**, for the [panel test](validation.md#panel-test), or the
  Chromium of Playwright.

The demo needs only Node.js. `npm run validate` also needs the npm registry.

## 1. Create the repository

1. On GitHub, press **Use this template** and create your repository. Leave
   *Include all branches* off, or `dev` can never be merged into `main`.
2. Clone it, and create the branch for your pull requests:

   ```bash
   git push origin main:dev && git fetch && git switch dev
   ```

3. Install everything: `npm ci`.

## 2. Set up the repository

A copy inherits none of the template's settings on GitHub. Set them before you
push anything of your own. You need admin rights and the GitHub CLI. In zsh, the
default shell of macOS, run `setopt interactivecomments` first. Otherwise each
comment line prints `command not found`.

```sh
R=<owner>/<repo>

# Warn about vulnerable dependencies, and open pull requests that fix them
gh api -X PUT repos/$R/vulnerability-alerts
gh api -X PUT repos/$R/automated-security-fixes

# Reject a push that contains a secret, such as an npm token
gh api -X PATCH repos/$R --input - <<'EOF'
{"security_and_analysis": {"secret_scanning": {"status": "enabled"},
                           "secret_scanning_push_protection": {"status": "enabled"}}}
EOF

# Let people report a vulnerability in private, as SECURITY.md says
gh api -X PUT repos/$R/private-vulnerability-reporting

# Only squash merges, with the title of the pull request: Release Please reads it
gh api -X PATCH repos/$R -F allow_squash_merge=true -F allow_merge_commit=false \
  -F allow_rebase_merge=false -f squash_merge_commit_title=PR_TITLE \
  -f squash_merge_commit_message=COMMIT_MESSAGES

# Let Release Please open its pull request; workflows can only read by default
gh api -X PUT repos/$R/actions/permissions/workflow \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true

# Protect main: pull requests only, and the check "validate" must pass
gh api -X POST repos/$R/rulesets --input - <<'EOF'
{"name": "Protect main", "target": "branch", "enforcement": "active",
 "conditions": {"ref_name": {"include": ["~DEFAULT_BRANCH"], "exclude": []}},
 "bypass_actors": [{"actor_type": "RepositoryRole", "actor_id": 5, "bypass_mode": "pull_request"}],
 "rules": [
   {"type": "deletion"},
   {"type": "non_fast_forward"},
   {"type": "pull_request", "parameters": {
     "allowed_merge_methods": ["squash"], "required_approving_review_count": 0,
     "dismiss_stale_reviews_on_push": false, "require_code_owner_review": false,
     "require_last_push_approval": false, "required_review_thread_resolution": false}},
   {"type": "required_status_checks", "parameters": {
     "strict_required_status_checks_policy": false,
     "required_status_checks": [{"context": "validate", "integration_id": 15368}]}}]}
EOF
```

If a command fails:

- **409 for the workflow permissions:** the organization forbids it. An owner
  must first allow GitHub Actions to create pull requests, in the organization's
  settings under *Actions → General*. Until then no release starts.
- **A private repository** has no private vulnerability reporting, and secret
  scanning and rulesets need a paid plan.

The ruleset lets admins merge a pull request whose checks cannot run. You find
all of this in the browser too, under *Settings*: *Advanced Security*, *General →
Pull Requests*, *Actions → General* and *Rules → Rulesets*.
`npm run template:status -- --settings` lists most of what is missing, and what
is left to do for [publishing](publishing.md): it reads the settings and changes
none.

**Optional:** let GitHub refuse every action that is not pinned to a commit. The
rule holds for all branches, so set it only when your workflows on every branch
are pinned, as they are in a fresh copy:

```sh
gh api -X PUT repos/$R/actions/permissions -F enabled=true -f allowed_actions=all -F sha_pinning_required=true
```

## 3. Make it yours

Do all of this in one pull request into `dev`, titled for example
`chore: make the template our own`. Then
[bring `dev` into `main`](releasing.md#bringing-dev-into-main): until you do,
visitors see the README of the template.

### Renaming the placeholder

The sample extension has placeholder names. Choose your own first. The examples
use the prefix `acme`:

| Placeholder | What it names | Example |
|-------------|---------------|---------|
| `http://example.com/schema/my-extension/` | the namespace of your data, without its version but with the `/` at the end. Take a URI you own: once diagrams use it, a change breaks them. | `https://schemas.acme.org/acme/` |
| `bpmn-js-my-extension` | the main package | `bpmn-js-acme` |
| `my-extension` | the same name elsewhere | `acme` |
| `myExtension` | the files of the descriptor and the XSD | `acme` |
| `MyExtension` | the name in the descriptor and in descriptions | `Acme` |
| `MyExt`, `myExt`, `Myext`, `MYEXT` | names in the JavaScript code | `Acme`, `acme`, `Acme`, `ACME` |
| `myext` | the prefix in the XML, and the lint plugin with its rules. Only lowercase letters and digits, no hyphen. | `acme` |

For GitHub Packages, the main package needs the scope of the repository's owner:
read [Choose the names](publishing.md#1-choose-the-names) now. In the command
below, write the `@` of a scope as `\@`: `\@acme-org/bpmn-js-acme`.

1. **Replace the names** in all files. This page and two files that search for
   the placeholders keep them. With Perl (macOS, Linux, Git Bash):

   ```sh
   git grep -lz -I -i -E 'my-?ext' -- . ':!docs/using-the-template.md' \
       ':!tools/check-package-conventions.mjs' \
       ':!tools/test/check-package-conventions.test.mjs' |
     xargs -0 perl -pi -e '
       s{http://example\.com/schema/my-extension/}{https://schemas.acme.org/acme/}g;
       s{bpmn-js-my-extension}{bpmn-js-acme}g; s/my-extension/acme/g;
       s/myExtension/acme/g; s/MyExtension/Acme/g;
       s/MyExt/Acme/g; s/myExt/acme/g; s/Myext/Acme/g; s/MYEXT/ACME/g;
       s/myext/acme/g'
   ```

2. **Rename the files and directories:**

   ```sh
   git mv extension/model/myExtension.json extension/model/acme.json
   git mv extension/model/myExtension.xsd extension/model/acme.xsd
   git mv extension/lint/bpmnlint-plugin-myext extension/lint/bpmnlint-plugin-acme
   git mv extension/src/MyExtPropertiesProvider.js extension/src/AcmePropertiesProvider.js
   git mv examples/invalid/myext examples/invalid/acme
   ```

3. **Install, generate, check:** on Node 24, or on Node 22 with
   `npx npm@11 install`:

   ```sh
   npm install && npm run xsd:gen && npm run validate
   ```

   Commit the changed `package-lock.json` too. These two commands must print
   nothing:

   ```sh
   git grep -l -I -i -E 'my-?ext' -- . ':!docs/using-the-template.md' ':!tools/*check-package-conventions*'
   git ls-files | grep -i -E 'my-?ext'
   ```

### Your README

`README.md` is the front page of your repository and the npm page of the main
package. Replace it with the skeleton, which has your names already:

```sh
cp docs/templates/README.md README.md
```

Fill in every `{{…}}`, and delete each note that starts with `template:` when you
have followed it.

- **Community project:** delete the *research block* (funding and citation).
- **Research project:** keep it, with the wording your funder requires. To make
  the software citable, also run `cp docs/templates/CITATION.cff CITATION.cff` and
  fill it in. With health data, say in the status line what the software must not
  be used for. Add a separate disclaimer only if your institution provides or has
  reviewed it: it is a legal text.

### Values only you know

| File | Set |
|------|-----|
| `package.json` | `description`, `keywords`, `author`; `repository.url`, `homepage` and `bugs` with your repository |
| `extension/lint/bpmnlint-plugin-myext/package.json` | `repository.url`; keep `directory` |
| `extension/lint/bpmnlint-plugin-myext/README.md` | the links to the template's `docs/usage.md` |
| `LICENSE`, and the one of the lint plugin | year and holder, the same in both. Leave `skills/architecture-review/LICENSE` alone: it belongs to that skill. |
| `SECURITY.md` | the link for reports (in a private repository, another private contact), the supported versions, the response times you can keep, who you are. Delete the line about repositories created from this template. |
| `AGENTS.md` | the first sentence under *Project*. Delete the rule about renaming the placeholder. |
| `.devcontainer/devcontainer.json` | `name` |

`npm run conventions -- --publish` lists most of what is left of the template,
your README included. Repeat it until it finds nothing: it reports the author and
the license only once `repository.url` is yours. It does not read `AGENTS.md` and
`devcontainer.json`, and in `SECURITY.md` only the links.

### Start your own version history

A copy starts with the version of the template, and with its changelog. Reset
both once, after you have set `repository.url` and before your first release:

```sh
npm run version:reset
```

Your first release is then `0.1.0`, whatever you commit. For another number,
change `initial-version` in `release-please-config.json` before it. After that,
the [titles of your pull requests](../CONTRIBUTING.md#pull-requests) decide, and
only Release Please changes a version.

## 4. Build your extension

1. **Describe your data** in the descriptor, `extension/model/<your>.json`, then
   run `npm run xsd:gen`. See
   [Descriptor conventions](../extension/README.md#descriptor-conventions).
2. **Write a lint rule** for every constraint a schema cannot express. See
   [Lint rules](../extension/README.md#lint-rules).
3. **Add example diagrams,** valid ones, and for each rule one that breaks it. See
   [Fixtures](validation.md#fixtures).
4. **Extend the editor,** if you want to. See
   [Editor modules](../extension/README.md#editor-modules).
5. **Try it:** `npm run demo`.
6. **Check it:** `npm run validate`, then open a pull request into `dev`.

### Leave out the properties panel

The lint plugin and the examples have to stay: the checks of this repository
expect them. The form next to the diagram can go. Do it after
[the rename](#renaming-the-placeholder) and before your first release: it
removes an import path, and before the rename one test of the template still
needs the provider file.

1. Delete `extension/src/properties-panel.js`,
   `extension/src/MyExtPropertiesProvider.js` and
   `extension/test/properties-panel.test.js`.
2. In `package.json`, remove `./properties-panel` from `exports`, and
   `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` from
   `peerDependencies` and `peerDependenciesMeta`. Leave `validate` as it is:
   `npm run test:panel` also runs other browser tests. Then run `npm install`, and
   commit `package-lock.json` too.
3. In `demo/src/main.js`, import `../../extension/src/index.js` instead of
   `../../extension/src/properties-panel.js`. The demo keeps the panel of
   bpmn-js, without a group of yours.
4. Remove the import path ending in `/properties-panel` from your README and from
   `docs/usage.md`: a test compares the table there with `exports`. In
   `extension/README.md`, delete everything from "To show a new" to the end: a link
   there leads to the deleted provider.

In a renamed repository, `npm run validate` then passes again.

## 5. Release it

[Releasing](releasing.md) has the steps. A release exists on GitHub only, until
you turn on npmjs.com or GitHub Packages: [Publishing](publishing.md).

Stay below `1.0.0` while import paths, peer ranges or the data format may still
change. Before that version, go through
[Before you release 1.0.0](releasing.md#before-you-release-100).

## 6. Publish the demo

The demo can run on GitHub Pages, where everybody can open it:

1. Under *Settings → Pages*, set *Source* to *GitHub Actions*.
2. Once, start *Actions → deploy-demo → Run workflow*. Do not re-run an older,
   skipped run: it would be skipped again.

After that, every push to `main` updates it.

## Getting later template changes

Your repository is a copy, so later changes of the template do not reach it by
themselves. Once the workflow `template-status` is on `main`, it looks for them
every week and keeps one issue about them. If you do not want the changes, close
the issue: it stays closed until the template changes again.

1. **See what is new:** `npm run template:status`. It changes nothing.
2. **Take it over,** from an up-to-date `dev` without uncommitted changes:

   ```sh
   npm run template:update
   ```

   This merges the changes on a new branch, under your names, and commits
   nothing. It touches only [the files the template
   maintains](../tools/lib/template-files.json), such as `tools/`, `docs/`, `demo/`,
   `skills/` and the release workflow, and three fields of `package.json`. What
   you changed there is kept, and a file you deleted stays deleted. Your extension
   (except `extension/README.md`), your examples and your README stay as they are.
   So do `validate.yml`, `pages.yml` and `dependabot.yml`, which you may have
   adapted: [what may differ](continuous-integration.md#what-a-copy-may-change),
   and what may not. The report of step 1 lists them when the template changed
   its own.
3. **Resolve the conflicts,** then `git add` the files: the commands below work only
   before that. No check tells you if a line of yours is lost.
   `git diff :1:AGENTS.md :2:AGENTS.md`, for example, lists your own changes in
   `AGENTS.md`. Decide for the whole file, not only at the marked places:

   - **You changed little:** take the new file with
     `git checkout --theirs AGENTS.md`, and put your changes in again.
   - **Most of it is yours:** keep it with `git checkout --ours AGENTS.md`.
     `git diff :1:AGENTS.md :3:AGENTS.md` shows what is new in the template.

   Look at the new files too, and remove what does not fit your repository, such as
   a page about releases if yours work in another way: `git rm -f <file>`, and its
   entry under `scripts` in `package.json`. It stays deleted in later updates.
4. **Install and check:** `npm install` on the Node version in `.nvmrc`, then
   `npm run validate` and what else your workflows check. If a new check rejects a
   file of yours, change it as the message says. If a file is missing that the
   update has listed as new in the template, commit first, then get it with
   `npm run template:update -- --include <path>`. A file you once deleted does not
   come back this way: copy it from the template.
5. **Commit, and open a pull request** into `dev`, titled for example
   `chore: update from the template`. Commit `.template.json` too: the next update
   starts from there.

To drop an update, run `git reset --hard`, switch back to `dev` and delete the
branch.

**If you have changed most of these files,** take what you want by hand. Then run
`npm run template:update -- --record`, which only notes that you have seen
everything up to now.

**If your repository does not have these commands,** run them from a checkout of
the template:

```sh
node tools/template-status.mjs --root ../my-repository
node tools/template-update.mjs --root ../my-repository
```

If it was created before 22 December 2026, add
`--include extension --include examples --include SECURITY.md --include package.json`
to the second command: the new checks need the template's changes there too.

If the commands cannot find the template commit you started from, they name a
likely one. Check it, then record it once with
`npm run template:update -- --record --start <sha>`.
