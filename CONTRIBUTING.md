# Contributing

Thanks for contributing. This project enforces conformance automatically, so
most rules are checked for you — keep the pipeline green and follow the commit
convention.

Found a vulnerability that is not public yet, or a leaked secret? Do not
describe it in a public issue or pull request; report it privately as described
in [`SECURITY.md`](SECURITY.md).

## Development setup

Prerequisites (the [dev container](.devcontainer/devcontainer.json) provides
all of them; details in the README under
[Prerequisites](README.md#prerequisites)):

- **Node.js >= 22.12** with npm. The `engines` field declares it and `.npmrc`
  sets `engine-strict=true`, so `npm ci` and `npm install` fail with
  `EBADENGINE` on an older Node. CI tests Node 22 and 24; the dev container,
  the Pages build and the release's pack and publish jobs use Node 24, from
  `.nvmrc` (see
  [Node.js versions](#nodejs-versions)).
- **xmllint** for `npm run xsd` and `npm run xsd:ext` (both run by
  `npm run validate`): `libxml2-utils` on Debian/Ubuntu, preinstalled on macOS.
- **bash** for `npm run xsd` (`tools/validate-xsd.sh`): on Windows use Git Bash
  or WSL.

```bash
npm ci             # Node 22.12+ (24 in .nvmrc); installs package-lock.json, workspaces included (lint plugin + demo)
npm run validate   # full gate, the same one CI runs
npm run demo       # optional: interactive modeler playground at http://localhost:5173
```

`package-lock.json` is committed, and `npm ci` installs exactly the tree it
pins, the same one CI, the Pages build and the dev container install. To add,
remove or update a dependency, see [Lockfile](#lockfile).

`npm run validate` chains every check CI enforces, in this order: positive lint,
negative lint, round-trip, XSD core, extension-XSD drift guard, XSD core +
extension, conventions, the version check, the tool smoke tests, the lint rule
tests, the `extension/src/` syntax check, the demo build, and the package smoke
test. It stops at the first failure. CI runs it on Node 22 and 24 and then
also runs `npm audit --audit-level=high` (see
[npm audit in CI](#npm-audit-in-ci)).
Individual checks:

| Command | Purpose |
|---------|---------|
| `npm run lint:valid` | `examples/valid/` must pass lint; fails if it holds no diagram |
| `npm run lint:invalid:expect-fail` | every fixture in `examples/invalid/<rule id>/`, linted on its own, must be rejected by exactly that rule (set to `error`) and reported by no other; a crash, parse error or import warning counts as a failure, and so does a rule of the lint plugin without a fixture (negative test) |
| `npm run lint:invalid` | raw lint run over all of `examples/invalid/` at once; exits non-zero (for debugging the negative test) |
| `npm run roundtrip` | extension data round-trips through `bpmn-moddle` unchanged: no warning, no value moddle converts lossily on read, no difference after `toXML` and a second `fromXML`; no registered prefix bound to another URI; every positive fixture holds data of a descriptor, and every descriptor is used by one |
| `npm run xsd` | BPMN core validates against `BPMN20.xsd`; fails if `examples/` holds no diagram |
| `npm run xsd:gen` | regenerate `extension/model/*.xsd` from every registered descriptor; commit the result |
| `npm run xsd:gen:check` | every committed extension XSD is up to date and compiles, and the generator raised no warning (drift guard, `--strict`) |
| `npm run xsd:ext` | examples validate against BPMN core + each extension XSD, use no extension element or attribute the XSD does not declare, and bind no extension prefix to another URI |
| `npm run conventions` | both published packages (root `package.json` and the lint plugin) follow the bpmn.io naming and packaging rules: names, `license` and LICENSE file, the `repository.url` npm provenance needs, the bpmn.io UI stack as peers only, an entry point (`exports` with a `.` entry, or `main`) whose targets are in the tarball (`npm pack --dry-run`), and a declaration for every package a shipped script imports. `npm run conventions -- --publish` (run by `npm run publish:check`) also fails on the template's placeholders |
| `npm run versions` | every file that carries the release version carries the one in `.release-please-manifest.json`: `version` in the root `package.json`, the root and root-package versions in `package-lock.json`, and every `extra-files` entry of `release-please-config.json` (the lint-plugin `package.json`, the lint-plugin workspace entry in `package-lock.json`, the descriptor's `version`, the XSD line marked `x-release-please-version`). Also fails on an `extra-files` path that does not exist, on a registered descriptor, its XSD or the published lint plugin (`package.json` and lockfile entry) that `extra-files` does not list, and on an entry it cannot read the way Release Please does (no `type`, a glob, another updater, a path Release Please rejects). Read-only (see *How a release happens*) |
| `npm run test:tools` | smoke tests for the checkers in `tools/` (`tools/test/**/*.test.mjs`, `node --test`), plus five repository guards: the skill links, that every action under `.github/` is pinned to a full commit SHA (see [Pinned actions](#pinned-actions)), that the Node.js versions agree (see [Node.js versions](#nodejs-versions)), that the publish jobs of `release-please.yml` keep their layout and behave (no job that can publish runs repository code or installs dependencies, each publishes only the packed tarballs and waits for `attest`; the plan reader and the run steps of `attest` and the publish jobs are run, each with its own `env:` and `if:`, with a stand-in for npm; see [Publishing to npm and GitHub Packages](#publishing-to-npm-and-github-packages)), and that the JSON files Release Please rewrites are already in the layout it writes them in (see [How a release happens](#how-a-release-happens)) |
| `npm run test:lint` | RuleTester tests for the lint plugin's rules (`extension/lint/**/test/**/*.test.mjs`, `node --test`) |
| `npm run src:syntax` | every script under `extension/src/` parses (`node --check`), imported or not |
| `npm run demo:build` | the demo bundles `extension/src/` against the real bpmn-js / properties-panel stack, so broken imports and removed exports fail |
| `npm run package:smoke` | packs the package, installs the tarball into a scratch consumer with only the required peers, resolves every `exports` entry and bundles the main entry with Vite (then `./properties-panel` with the optional peers). Then packs the lint plugin, installs it with the main package and bpmnlint (npm's linked strategy) and lints the examples with the consumer `.bpmnlintrc`; the reports must equal the repo's. Needs the npm registry or a warm npm cache |
| `npm run publish:check` | not part of `npm run validate`: whether a release can reach the registries the repository variables `NPM_PUBLISH` and `GITHUB_PACKAGES_PUBLISH` turn on, and where each package goes. Fails on an unknown value of either variable, a template placeholder (`conventions -- --publish`), a version without a usable dist-tag, packages with different versions, a name with capital letters, a package marked `"private": true`, a `repository.url` of another repository, npmjs.com in a private repository, a main package outside the owner's scope with GitHub Packages on, a lint plugin that would reach no registry, a lifecycle script npm would run when packing or publishing, a `publishConfig` other than `"access": "public"` and a host other than github.com. CI runs it in the gate whenever one of the variables is set; to try a setting before you set it, pass it: `npm run publish:check -- --npm stage --github-packages true --repository <owner>/<repo> --private false`. See [Publishing to npm and GitHub Packages](#publishing-to-npm-and-github-packages) |
| `npm run demo` | (optional) interactive modeler playground — not a pass/fail gate |

Without arguments, the checks above read the diagrams under `examples/` only,
which is what the gate runs. To check a diagram anywhere else, name it: `node tools/lint.mjs <file>...`,
`npm run roundtrip -- <file>...`, `npm run xsd -- <file>...` and
`npm run xsd:ext -- <file>...` take files or directories and fail on a path
that does not exist or a directory without a diagram (see
[Checking your own diagrams](README.md#checking-your-own-diagrams)).

bpmnlint, the round-trip, the XSD generator (and its drift guard),
`xsd:ext`, the version check, the tests and the demo read the descriptors from
`"moddleExtensions"` in `.bpmnlintrc` and nothing else (`tools/lib/config.mjs`;
no npm script names a descriptor), so register a new descriptor there under
its prefix; the round-trip, the XSD generator, `xsd:ext` and the version check
fail on an `extension/model/*.json` that is not listed. Every check that reads the example diagrams (both lint
runs, the round-trip, `xsd`, `xsd:ext` and the package smoke test) finds them
with one rule (any `.bpmn` file under `examples/`, in any letter case and at
any depth), and fails instead of passing when there is none. Each positive fixture must hold data of
your types, in the descriptor's own namespace URI: one without it, or with data
in another format version of the namespace, fails the round-trip. See
[Fixtures](README.md#fixtures) in the README.

For every lint rule you add, add a positive fixture in `examples/valid/` **and**
a deliberately broken one in `examples/invalid/<rule id>/`, the rule's id as
bpmnlint reports it (`examples/invalid/myext/<rule>/<name>.bpmn` for a rule
of the plugin), plus a RuleTester test in
`extension/lint/bpmnlint-plugin-myext/test/rules/<rule>.test.mjs`. The broken
fixture must violate that rule and nothing else: `npm run lint:invalid:expect-fail`
lints each fixture on its own and fails if its rule reports nothing, if any
other rule reports anything, and if a rule under the plugin's `rules/` has no
fixture. It must also be structurally sound, since the round-trip, `xsd` and
`xsd:ext` check `examples/invalid/` too (see [Fixtures](README.md#fixtures));
tests of the structural checks against broken diagrams go in `tools/test/`.
The fixtures prove the rule fires in a real diagram; the test pins down each
valid and invalid case and the exact report (`id`, `message`, `path`). Copy
`annotation-requires-category.test.mjs`: it runs bpmnlint's
`bpmnlint/lib/testers/rule-tester` under `node --test` and fails any case whose
diagram imports with warnings or whose `<myext:annotation>` elements do not
come out as typed `myext:Annotation`, so a case cannot pass because the
descriptor was not applied. A rule about data the descriptor does *not* type
needs cases parsed without it as well; `no-unrecognized-extension-elements.test.mjs`
shows how. Test files are not published
(`"!extension/**/test"` in the root `files`; the plugin's own `files` lists
only `index.js`, `lib` and `rules`).

The plugin is published as a package of its own (`bpmnlint-plugin-myext`) and
declares no dependencies, only a `bpmnlint` peer. A rule may therefore
`require` only Node built-ins and files of the plugin (`lib/`, `rules/`);
inline small helpers instead (`annotation-requires-category` inlines `is()`
from `bpmnlint-utils`). A new dependency of the plugin is a runtime
dependency, so ask first (`AGENTS.md`). A new top-level folder of the plugin
must also go into its `files`. `npm run package:smoke` loads the rules from
the packed plugin in an install where a package sees only what it declares,
and fails on any other `require` and on a file missing from the tarball.

When you bump a peer (`bpmn-js`, `diagram-js`, `@bpmn-io/properties-panel`,
`bpmn-js-properties-panel`), change its range in the root `devDependencies` and,
where it is listed, in `demo/package.json` together, then update the peer table
under [Versioning & publishing](README.md#versioning--publishing). Matching
ranges keep a single installed copy for `extension/src/` and the demo. Run
`npm run demo:build` and `npm run package:smoke` afterwards: they are the steps
that bundle `extension/src/` against the bpmn-js stack.

Code in `extension/src/index.js` (the package's main entry) may import only the
required peers. Anything that needs the properties panel goes behind
`extension/src/properties-panel.js` (the `./properties-panel` entry point). A
new public import path needs an entry in the `exports` map of `package.json`;
removing or renaming one is a breaking change.

## Pull requests

- Branch from `dev` and open fix and feature PRs against `dev`; keep PRs
  focused.
- `npm run validate` must pass locally before opening the PR.
- CI (`.github/workflows/validate.yml`) runs the same `npm run validate` on the
  PR, then `npm audit --audit-level=high` (see [npm audit in CI](#npm-audit-in-ci)).
- The PR title must be a Conventional Commit: it becomes the commit Release
  Please reads, and the `pr-title` check enforces the format (see below).
- Record non-obvious architectural decisions as an ADR under `docs/adr/`.

### Squash merges: the PR title is the commit

Every PR is squash-merged. The repository allows no merge commits and no
rebase merges, and the ruleset on `main` allows only squash. The squash commit
takes the **PR title** as its subject and the PR's commit messages as its body
(*Settings → General → Pull Requests*: only *Allow squash merging*, with the
default commit message *Pull request title and commit details*). That commit
is what lands on the branch and what Release Please reads, so the PR title is
the Conventional Commit that decides the release (see
[Commit messages](#commit-messages--conventional-commits) for what each type
releases):

- Write the title as `<type>[(scope)][!]: <description>`, for example
  `fix(lint): reject blank categories` or `feat!: rename prefix`. A title has
  one line, so mark a breaking change with `!` in the title. Footers in
  branch commits end up in the squash body, and Release Please reads them
  differently: a `BREAKING CHANGE:` paragraph counts anywhere in the
  message, so one in any branch commit makes the whole PR breaking, whatever
  its title says; a `Release-As:` footer counts only among the footers at
  the very end of the message (see the end of
  [Commit messages](#commit-messages--conventional-commits)).
- The `pr-title` check (`.github/workflows/pr-title.yml`, using
  [`amannn/action-semantic-pull-request`](https://github.com/amannn/action-semantic-pull-request))
  runs when a PR is opened, reopened or edited and on every push to it. It
  fails unless the title parses as a Conventional Commit with a subject and
  one of the types `feat`, `fix`, `perf`, `docs`, `style`, `refactor`,
  `test`, `build`, `ci`, `chore` or `revert` (lowercase; a scope is
  optional). A title such as `Add severity attribute`, `feature: …` or
  `Fix: …` fails, and so does the `Revert "…"` title GitHub's *Revert*
  button suggests (use `revert: …`). To fix it, edit the PR title; the edit
  runs the check again.
- The check only proves the title is well formed, not that its type is
  right. Pick the type by what the change does to the published packages: a
  `chore:` on a breaking descriptor change releases nothing, and a `fix:` on
  it releases the wrong bump.
- When merging, keep the commit title GitHub fills in: the PR title followed
  by the PR number, `(#<number>)`. To change it, change the PR title and let
  the check run again, so the title that lands is the one that was checked.
- The commits on the branch need no particular format, but keep their
  messages meaningful: they become the body of the squash commit. Their
  types do not count, but write a `BREAKING CHANGE:` paragraph in one only
  if the PR really is breaking (see above).
- A PR from `dev` into `main` lands as one commit too, whatever it
  contains. On its own, Release Please would take the type from that
  commit's title only: the commits squashed into its body (GitHub lists them
  as bullet points) would not count as commits of their own, though a
  `BREAKING CHANGE:` footer in any of them would still make the release
  breaking. So such a PR needs the title of its largest change and a commit
  override in its description that lists every change; see
  [Bringing `dev` into `main`](#bringing-dev-into-main).
- Bots need Conventional titles as well. `.github/dependabot.yml` sets a
  `commit-message` prefix with `include: scope`, so Dependabot's version
  updates are titled `build(deps): …`, `build(deps-dev): …` or
  `ci(deps): …` and pass the check; without it they would be titled
  `Bump …` and fail. Its security updates skip those settings (see
  [Dependabot](#dependabot)), so give such a PR a Conventional title before
  you merge it.
- The workflow runs on `pull_request`, so it comes from the PR's own branch:
  a PR could change it to skip its own check. Before merging, make sure
  `pr-title` ran on the PR and passed; never merge a PR whose `pr-title`
  check failed.

### Bringing `dev` into `main`

Fix and feature PRs land on `dev`; `main` gets them through one PR from
`dev` into `main`, squash-merged like every PR. Release Please reads only
`main`, so on its own it would see that PR as a single commit:

- Its **title** would be the only line the changes get in the changelog.
- Its **body** would be GitHub's default squash message: the messages of
  every commit the PR lists. Squash merges never make the commits of `dev`
  part of the history of `main`, so a PR from `dev` lists every commit `dev`
  has ever had, including those that earlier `dev` → `main` PRs already
  released. A `BREAKING CHANGE:` paragraph counts anywhere in the message,
  so an old one would make the next release breaking again.

A **commit override** in the PR description avoids both: when the
description of a merged PR holds one, Release Please reads it instead of the
squash commit's message, and it reads the description again on every run.
Bring `dev` into `main` like this:

1. **Merge `main` into `dev` first if `main` has anything `dev` lacks**, such
   as the merge commit of a release PR or a fix merged straight into `main`.
   Use a normal merge, so `dev` gets those changes. With a clean working
   tree, run:

   ```sh
   git fetch origin && git switch dev && git pull --ff-only origin dev && git merge origin/main
   ```

   The chain stops at the first command that fails, so nothing is merged
   into another branch. Where a file that Release Please owns conflicts (see
   [How a release happens](#how-a-release-happens)), keep the version from
   `main`. Run `npm run validate`, then push the merge to `dev` directly: a
   PR would be squash-merged, and its squash commit would not record `main`
   as a parent. Once `git merge-tree --write-tree origin/main dev` exits with
   0, the PR into `main` will have no conflicts.
2. **Open the PR** from `dev` into `main`, titled after its largest change:
   `feat!:` if any change is breaking, else `feat:` if any adds a feature,
   else `fix:` or `perf:` if any fixes something in the packages, else a
   no-release type such as `chore:`.
3. **List its changes.** They are the commits on `dev` after the head commit
   of the previous `dev` → `main` PR, without merge commits:

   ```sh
   prev=$(gh pr list --base main --head dev --state merged --limit 100 \
     --json headRefOid,mergedAt,isCrossRepository \
     --jq 'map(select(.isCrossRepository | not)) | max_by(.mergedAt) | .headRefOid // empty')
   : "${prev:?no merged dev -> main PR found}" &&
     git log --first-parent --no-merges --reverse --format='%h %s' "$prev"..origin/dev
   ```

   `prev` is the head of the `dev` → `main` PR merged last (`gh pr list`
   sorts by creation, hence `max_by(.mergedAt)`); check that it is the
   previous one. Before the first such PR there is none, and the command
   stops: after step 1, use `prev=origin/main` instead. Leave out a commit
   whose change is already on `main`, such as a fix that was also merged
   into `main` on its own.
4. **Write the commit override** at the end of the description: the first
   change right after the opening line, every other change in a nested
   block of its own. A change is the commit's subject. For a breaking one
   (a `!` in its subject, or a real `BREAKING CHANGE:` paragraph in its
   message: `git log -1 --format=%B <commit>`), keep or add the `!` and add
   a blank line and that paragraph:

   ```
   BEGIN_COMMIT_OVERRIDE
   feat!: add package entry points and a separate properties-panel export (#66)

   BREAKING CHANGE: deep imports such as
   bpmn-js-my-extension/extension/src/index.js now fail with
   ERR_PACKAGE_PATH_NOT_EXPORTED; import the exported paths instead.

   BEGIN_NESTED_COMMIT
   fix(lint): reject blank categories and give each annotation its own report (#63)
   END_NESTED_COMMIT
   BEGIN_NESTED_COMMIT
   docs: add SECURITY.md and document per-repo security settings (#67)
   END_NESTED_COMMIT
   END_COMMIT_OVERRIDE
   ```

   List the no-release changes as well; the changelog leaves them out. Two
   rules keep Release Please from misreading the block:
   - Put every change after the first in a nested block. Outside nested
     blocks, Release Please starts a new change only at a blank line
     followed by a header of one of the standard types without `!`, and
     reads everything else as body or footers. A `type!:` line there can
     then become a change of its own, mark the change before it as
     breaking, or disappear into its body, depending on what follows it.
   - Write the four marker words nowhere else in the description, not even
     in backticks: Release Please takes the override from the first opening
     marker it finds.

   Before you merge, count the markers: the description
   (`gh pr view <number> --json body --jq .body`) holds the opening and the
   closing override marker once each, and one nested block fewer than the
   changes you listed.
5. **Merge the PR**: squash, and keep the commit title GitHub fills in (see
   [Squash merges](#squash-merges-the-pr-title-is-the-commit)). Leave
   *Delete branch* alone; `dev` stays.
6. **Merge `main` back into `dev` right away.** After step 1, the squash
   commit has exactly the files of the PR's head commit, which `dev` already
   contains, so record it on `dev` without changing a file. This holds even
   if more PRs have landed on `dev` since. With a clean working tree, run
   (with the number of the PR you merged):

   ```sh
   pr=<number of the dev → main PR>
   squash=$(gh pr view "$pr" --json mergeCommit --jq '.mergeCommit.oid // empty')
   head=$(gh pr view "$pr" --json headRefOid --jq '.headRefOid // empty')
   git fetch origin && git switch dev && git pull --ff-only origin dev &&
   if [ -n "$squash" ] && [ -n "$head" ] && git diff --quiet "$squash" "$head" &&
     git merge-base --is-ancestor "$head" HEAD; then
     git merge -s ours --no-ff "$squash" -m "chore: merge main into dev" &&
       git merge --no-edit origin/main && git push origin dev
   else
     echo "stop: the squash commit does not have the files of the PR head, or dev does not contain it"
   fi
   ```

   The second merge brings in whatever `main` got after the squash commit,
   usually nothing. `-s ours` keeps the files of `dev` and drops whatever
   the merged commit changed, so use it only as this block does: for the
   squash commit, after `git diff` has shown that it has the files of the PR
   head. If the block stops, `dev` lacked something from `main` when the PR
   was merged (step 1 was skipped): merge `main` into `dev` normally as in
   step 1, and in each conflict keep the changes made on `dev` after the PR.
   Without this merge, the next PR into `main` is compared against the old
   merge base, and every later change on `dev` to a line that the squash
   commit changed as well conflicts.
7. **Check the release PR.** Release Please updates it with a changelog
   built from the override. If a change is missing or in the wrong section,
   correct the override in the merged PR's description and re-run the
   `release-pr` job of the `release-please` workflow run of the merge
   commit; it reads the description again:

   ```bash
   gh run rerun --job "$(gh run view <run id> --json jobs --jq '.jobs[] | select(.name == "release-pr") | .databaseId')"
   ```

   Re-run only that job, and only while no other run of
   `release-please.yml` is queued or in progress (see *Re-running a run*
   in [How a release happens](#how-a-release-happens)). A re-run of the
   whole run also runs the job `release-please` again, which would tag,
   from this old run, a release PR merged since then.

After you merge a release PR, merge `main` into `dev` as in step 1, with a
normal merge: the release commit changes the versions and `CHANGELOG.md`,
and `dev` needs those changes. Never use `-s ours` for it.

## Dependency updates and pinned actions

### Lockfile

`package-lock.json` is committed. It pins every package of the install
(root, lint plugin and demo, transitive dependencies included) with its
integrity hash, so the same commit installs the same tree on every machine and
on every day. `npm audit` and GitHub's dependency graph read it too.

- **Install with `npm ci`**, locally as well. It installs exactly the
  lockfile, never changes it, and fails if it does not match `package.json`.
  `validate.yml`, `pages.yml` and the dev container install the same way, and
  the two workflows keep npm's download cache (setup-node's `cache: npm`,
  keyed on the lockfile). The `pack` and publish jobs of
  `release-please.yml` install nothing: none of their steps needs
  `node_modules`, so no install script of the dependency tree runs where the
  release is packed or where registry credentials exist.
- **Change dependencies with npm, on the Node version in `.nvmrc`** (Node 24
  with npm 11, as in CI): `npm install <package>@<range>` (`--save-dev` for a
  root dev dependency, `-w demo` for the demo) or `npm update <package>` for
  a newer release inside the range. Commit `package.json` and
  `package-lock.json` together, in the same PR. Never edit the lockfile by
  hand. npm 10 (bundled with Node 22) rewrites a lockfile written by npm 11
  (it drops the `libc` fields), so do not commit a lockfile it changed; on
  Node 22, run npm 11 through `npx npm@11 install …` instead.
- **A conflict in `package-lock.json`** (after a merge or rebase): take the
  lockfile of the branch you merge or rebase onto
  (`git checkout origin/dev -- package-lock.json`), run `npm install` so it
  adds your own `package.json` changes, and commit the result.
- **New releases arrive through pull requests.** Dependabot updates the
  lockfile for new releases of the direct dependencies (see
  [Dependabot](#dependabot)), and its security updates do so for vulnerable
  transitive ones. Other transitive dependencies stay as locked until a
  `build(deps): …` PR refreshes them with `npm update`.
- **The lockfile carries the release version** in three fields: `version`,
  `packages[""].version` and the lint plugin's workspace entry. npm writes
  them from the `package.json` files; Release Please updates them in the
  release PR, and `npm run versions` checks them (see
  [How a release happens](#how-a-release-happens)). After a change to the
  workspaces, such as renaming the lint plugin's folder, run `npm install`
  and commit the lockfile with it.
- Consumers are not affected: npm never publishes `package-lock.json`, and a
  package's own lockfile plays no part when it is installed as a dependency.
  What they get is decided by the `peerDependencies` ranges alone.

### Dependabot

[`.github/dependabot.yml`](.github/dependabot.yml) makes Dependabot open a
weekly round of version updates, against `dev` like every other fix or feature
PR:

- **npm**: one entry for the root `package.json` and both workspaces (lint
  plugin and demo). The bpmn-io packages (`bpmn-js`,
  `bpmn-js-properties-panel`, `@bpmn-io/*`, `diagram-js`, `bpmn-moddle`,
  `bpmnlint`) come as one grouped PR, since they must fit together and root
  and demo must resolve one copy of each. Every other package (today only
  Vite, in the demo) gets a PR of its own. A range changes only when a new
  version falls outside it (`versioning-strategy: increase-if-necessary`), so
  in practice for a new major. For a release inside a range, the PR changes
  only `package-lock.json` (see [Lockfile](#lockfile)); nothing newer is
  installed until such a PR is merged.
- **GitHub Actions**: one grouped PR for all actions. It updates each pinned
  SHA together with its version comment (see [Pinned actions](#pinned-actions)).

The commit messages are Conventional Commits: `build(deps): …` and
`build(deps-dev): …` for npm, `ci(deps): …` for actions. Neither type starts a
release, which fits: the package has no runtime dependencies, so no update
changes what consumers install.

CI runs the full gate on every Dependabot PR; review it like any other. When
an update raises the major of a peer (`bpmn-js`, `diagram-js`, the properties
panels) or of `bpmnlint`, follow the peer-bump steps under
[Development setup](#development-setup): root and `demo/package.json` ranges
must still match, and the peer table in the README must be updated. Decide the
`peerDependencies` ranges of the package and of the lint plugin yourself: they
are a promise to consumers.

Dependabot **security** updates are a repository setting (see
[Repository security settings](README.md#repository-security-settings)), not
part of `dependabot.yml`. They ignore `target-branch` and open against the
default branch, `main`: change such a PR's base branch to `dev` before you
merge it. They skip the `commit-message` settings too, so make sure the PR
title, which becomes the squash commit, is a Conventional Commit of a
no-release type such as `build(deps): …` (the `pr-title` check fails
otherwise; edit the title to fix it). A repository without a `dev` branch
must create one or delete both `target-branch` lines from `dependabot.yml`;
otherwise Dependabot reports an error and opens no version updates.

### npm audit in CI

After the gate, each `gate (Node …)` job of `validate.yml` runs
`npm audit --audit-level=high`, so a failing audit also fails the `validate`
check. It fails on any known vulnerability rated high or critical in the
installed tree: root, lint plugin and demo, dev dependencies included. It also
runs when the gate failed, so one run reports both. It is not part of
`npm run validate`, because its result depends on the advisory database on the
day of the run, not on your change: a new advisory can turn a PR red that
touched no dependency. Since `validate.yml` is also the `verify` job of
`release-please.yml`, a failing audit holds back tagging and publishing too.

When it fails, run `npm audit` locally (after `npm ci`; it reads the committed
`package-lock.json`, so it sees the tree CI audited) to see the advisory and
the fixed version. Then merge the Dependabot security update if one is open.
Otherwise, in a `build(deps): …` PR: if the fixed version is inside the range,
`npm update <package>` moves the lockfile to it (this works for a transitive
dependency too); if not, raise the range. For a vulnerable transitive
dependency whose parent does not allow the fixed release, an `overrides` entry
in the root `package.json` can force it. If no
fixed version exists yet, open an issue before you lower `--audit-level` in
`validate.yml`.

### Pinned actions

Every action in `.github/workflows/` is referenced by a full commit SHA, with
the release it belongs to in a comment:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

A tag such as `@v7` can be moved to other code at any time, and the next run
would execute that code with the job's token (the `release-please` job can
write to the repository). Dependabot updates the SHA and the comment together.
`npm run test:tools` (part of `npm run validate`) fails on a `uses:` that is
not pinned to a full SHA, has no version comment, or pins one action to two
different SHAs or versions. Local references such as
`uses: ./.github/workflows/validate.yml` need no pin.

To add an action or change one by hand, look up the commit of the full release
tag (`v7.0.1`, not the major tag `v7`) and pin that:

```sh
gh api repos/actions/checkout/git/ref/tags/v7.0.1 --jq '.object.type + " " + .object.sha'
# If the type is "tag" (an annotated tag), resolve it to its commit:
gh api repos/actions/checkout/git/tags/<sha from above> --jq '.object.sha'
```

Update every reference of the action in the same change, and give the job only
the permissions the action needs (see
[Continuous integration](README.md#continuous-integration)).

### Node.js versions

[`.nvmrc`](.nvmrc) holds the Node.js major the repository runs on, today `24`
(`nvm use` reads it as well). `pages.yml` and the `pack` and publish jobs in
`release-please.yml` set Node up from it (`node-version-file: .nvmrc`). Two
places cannot read the file and name the major themselves: the dev container
image (`javascript-node:24` in `.devcontainer/devcontainer.json`) and the gate
matrix in `validate.yml`.

`validate.yml` runs the gate once per supported major, in the jobs
`gate (Node 22)` and `gate (Node 24)`: the major of the `engines` floor and
the one in `.nvmrc`. setup-node installs the newest release of each. Its
`validate` job passes only if every gate job passed, and it is the check to
require in a ruleset (this repository's ruleset on `main` requires it). Keep
that name on this aggregating job only, and give any other job another name.
The job runs with `if: always()`: a skipped job reports success, so a skipped
`validate` would satisfy the required check.

`npm run test:tools` (`tools/test/node-versions.test.mjs`) fails when these
places drift apart: a setup-node step that does not read `.nvmrc` (outside
the matrix), a matrix without the `.nvmrc` major or the `engines` floor's
major, or a dev container image of another major.

`engines.node` is `>=22.12` (Vite 8 needs 22.12 or later), and `.npmrc` makes
it binding. Node 22 reaches end-of-life on 2027-04-30, Node 24 on 2028-04-30.
The plan:

1. Until 2027-04-30, the floor stays `>=22.12`, and the matrix tests 22 and
   24.
2. Then one PR drops `'22'` from the matrix and raises `engines.node` to
   `>=24`, and updates the Node version stated in `.npmrc`, `README.md`, this
   file and `AGENTS.md`. The published package then declares Node 22
   unsupported: npm warns consumers on Node 22 (`EBADENGINE`), and an install
   with `engine-strict` refuses the package (this repository's `.npmrc` is not
   published, so it does not decide that for them). That is a breaking
   change: mark it with `!` in the PR title (e.g.
   `feat!: require Node.js 24`) and describe it in a `BREAKING CHANGE:`
   footer. Below `1.0.0` it releases a minor version, from
   `1.0.0` on a major (see
   [Commit messages](#commit-messages--conventional-commits)).
3. To run on a newer major (Node 26 is Active LTS since 2026-10-28), change
   `.nvmrc`, the dev container image and the matrix together. That is no
   breaking change as long as the `engines` floor stays.

## Commit messages — Conventional Commits

Releases and version bumps are automated by
[Release Please](https://github.com/googleapis/release-please), which reads
[Conventional Commits](https://www.conventionalcommits.org/). Your commit
**type** determines the next [SemVer](https://semver.org/) version.

```
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

| Commit | Example | Below `1.0.0` | From `1.0.0` on |
|--------|---------|---------------|-----------------|
| `fix:`, `perf:` | `fix: serialise empty notes` | PATCH (`0.1.0` → `0.1.1`) | PATCH (`1.2.3` → `1.2.4`) |
| `feat:` | `feat: add severity attribute` | MINOR (`0.1.0` → `0.2.0`) | MINOR (`1.2.3` → `1.3.0`) |
| `!` after any type, or a `BREAKING CHANGE:` footer | `feat!: rename prefix` | MINOR (`0.1.0` → `0.2.0`) | MAJOR (`1.2.3` → `2.0.0`) |
| `docs:` `chore:` `refactor:` `test:` `ci:` `build:` `style:` (any other type) | `docs: clarify scope boundary` | no release | no release |

A release collects every commit since the previous one, and the largest effect
wins: one `feat:` among several `fix:` commits makes a MINOR release. Commits
of a no-release type never open a release PR on their own and are left out of
`CHANGELOG.md`; they ship with the next release that a `fix:`, `perf:`,
`feat:` or breaking commit starts.

`release-please-config.json` sets this up:

- `bump-minor-pre-major: true`: below `1.0.0`, a breaking change bumps the
  **minor** instead of the major.
- `bump-patch-for-minor-pre-major: false`: below `1.0.0`, a feature bumps the
  **minor**, as it does after `1.0.0`.
- `changelog-sections`: only `feat`, `fix` and `perf` are visible sections.
  `docs`, `refactor` and `chore` are listed with `"hidden": true`, and types
  not listed are hidden too. Release Please opens no release PR while the
  changelog would be empty, so hidden commits alone release nothing. A commit
  of a hidden type still counts if it is breaking or has a `Release-As:`
  footer.

Both bump flags only apply below `1.0.0`, so nothing in the config needs to
change when you cut `1.0.0`. Do that, or force any other version, with a
`Release-As:` footer:

```
chore: release 1.0.0

Release-As: 1.0.0
```

PRs are squash-merged (see
[Squash merges](#squash-merges-the-pr-title-is-the-commit)), so such a footer
has to end up at the end of the squash commit's message. Either open a PR that
contains just this one commit, titled like the commit (`chore: release 1.0.0`):
the squash commit then takes the commit's body, footer included. Or add the
footer as the last line of the commit message in the merge dialog. A
`Release-As:` footer anywhere else in the squash body is ignored. A
`BREAKING CHANGE:` footer, by contrast, counts anywhere in the squash body;
still mark a breaking change with `!` in the PR title, so the checked title
says so.

## How a release happens

1. Conventional Commits reach `main` through merged PRs, each as one squash
   commit titled with its PR title (see
   [Squash merges](#squash-merges-the-pr-title-is-the-commit)). The changes
   merged into `dev` come through one PR from `dev` whose description lists
   them in a commit override (see
   [Bringing `dev` into `main`](#bringing-dev-into-main)).
2. On every push to `main`, `release-please.yml` first runs its `verify` job:
   it calls `validate.yml`, so the pushed commit must pass the full
   `npm run validate` gate (check `verify / validate`). Release Please runs
   only after that.
3. Release Please opens (and keeps updating) a **release PR** that writes
   `CHANGELOG.md` and sets the new version in every file it owns:
   - `.release-please-manifest.json`, `version` in the root `package.json`,
     and `version` and `packages[""].version` in `package-lock.json`, through
     the `node` release type;
   - the `extra-files` in `release-please-config.json`:
     `version` in `extension/lint/bpmnlint-plugin-myext/package.json`,
     the lint plugin's workspace entry in `package-lock.json`
     (`packages["extension/lint/bpmnlint-plugin-myext"].version`),
     `version` in the moddle descriptor `extension/model/myExtension.json`,
     and the line marked `x-release-please-version` in
     `extension/model/myExtension.xsd`.

   Release Please writes each of these JSON files back as a whole, through
   `JSON.stringify` with the file's own indent, so a file in another layout
   (an array or object kept on one line) would come back reformatted.
   `npm run test:tools` fails while one of them is not in that layout, so
   the release PR changes only their versions.
4. When you merge that release PR, the gate runs again on the merge commit;
   only if it passes does Release Please tag the commit and create a GitHub
   Release. Then merge `main` into `dev` with a normal merge (see the end of
   [Bringing `dev` into `main`](#bringing-dev-into-main)).

   Release Please runs in two jobs: `release-please` tags a merged release PR
   and creates its GitHub Release, then `release-pr` opens or updates the
   next release PR. Publishing (step 5) waits only for `release-please`. If
   `release-pr` fails, for example on a transient GitHub API error, the run
   is red, but the release still goes to the registries. Let the next push
   to `main` update the release PR, or re-run the failed job (see
   *Re-running a run* below). If Release Please fails inside
   `release-please` after it created the release, that job hands the
   release on itself when it can prove the release is the commit's, and
   fails otherwise (see
   [A release that was not published](#a-release-that-was-not-published)).
5. If publishing is turned on (the repository variables `NPM_PUBLISH` and
   `GITHUB_PACKAGES_PUBLISH`, see
   [Publishing to npm and GitHub Packages](#publishing-to-npm-and-github-packages)),
   the same workflow then publishes the release. The gate of step 4 has
   already run `npm run publish:check`, so a run in which it fails tags
   nothing (for a release PR whose merge commit failed, see below). The
   `pack` job runs that check again and packs each package once; `attest`
   signs the tarballs; `publish-npm` and `publish-github-packages` publish
   those tarballs, with the version of the release and its dist-tag. Each
   runs only when a release was created (`release_created`) and its registry
   is on. Each skips a version that is already in its registry, so if a
   publish job fails after one package went out (for example because the
   plugin has no trusted publisher yet), fix the cause and re-run the failed
   job (see *Re-running a run* below): it publishes only what is missing.
   With `stage`, approve what the run
   staged first (see
   [How a release is published](#how-a-release-is-published)).
   With publishing off, the release exists on GitHub only, and the
   `publish-disabled` job says so in a notice.

If `verify` fails, that run tags and publishes nothing. If the failure was
transient, re-run the failed jobs of that run (see *Re-running a run* below):
the gate checks the same commit again, and Release Please tags and publishes
it.

Otherwise fix the problem in a normal PR, but know what happens to a release
that is still pending. Release Please always tags a release PR's own merge
commit. So if the merge commit of a release PR failed the gate, the next run
that passes tags that failing merge commit and creates the GitHub Release
there, while `pack` packs the newer commit that `verify` checked. The same
happens when a newer push replaces the queued run of a release PR's merge
commit. The packages then do not match their tag, and the `pack` job
reports this as a warning. Nothing that failed the gate reaches a registry.

**Re-running a run.** A re-run of `release-please.yml`, of one job or of
all failed ones, waits in the workflow's concurrency group like a new run
and can replace a run that is queued there; if that was the run of a
release PR's merge commit, a later run tags that release PR as described
above. A re-run also keeps the commit of its run, so a re-run of the job
`release-please` would tag, from that older commit, a release PR merged
since. And a run in progress reaches Release Please before a re-run that
waits for it. So re-run only while no other run of `release-please.yml` is
queued or in progress, and re-run the job `release-please` of a run only
while no release PR merged after that run's commit is still to be tagged
(`autorelease: pending`): the re-run would tag it while `pack` packs the
older commit, and that version would then reach no registry.

> Publishing runs inside `release-please.yml`, not on a tag trigger: a tag
> pushed by `GITHUB_TOKEN` does not start a second workflow, so a tag-triggered
> publish would never fire.

Never hand-edit any of these versions or `CHANGELOG.md`; let Release Please
own them (the one exception, a file an updater missed, is described below).
`npm run xsd:gen` copies the descriptor's `version` into the XSD, so
regenerating the XSD keeps its line in step. If you add a file that carries the
release version, list it under `extra-files` and in the list above;
`tools/check-versions.mjs` reads the files it compares from `extra-files`, and
it fails until a new registered descriptor, its XSD or a new published lint
plugin is listed there.

Two checks in the gate make sure the files agree
([ADR-0001](docs/adr/0001-versioning-and-release-please.md)).
`npm run versions` compares every place in the list above with
`.release-please-manifest.json` and fails on any difference. The drift guard
`npm run xsd:gen:check` only ties the XSD to the descriptor, so it does not
see a missed descriptor or lint-plugin updater.
Release Please only logs an `extra-files` path it cannot find, so
`npm run versions` fails on such a path on the PR that renames or moves the
file (see *Renaming the placeholder* in `README.md`), and on a registered
descriptor, its XSD or the published lint plugin (its `package.json` and its
`package-lock.json` entry) that `extra-files` does not list. An updater that
still misses a file is caught by the version comparison, at the latest on the
release PR's merge commit, where `verify` then fails and nothing is tagged or
published. In that case, fix the `extra-files` entry and, in the same PR, set
the file it missed to the manifest's version: for the XSD, run
`npm run xsd:gen` once the descriptor is right; for `package-lock.json`, run
`npm install` on the `.nvmrc` Node once the `package.json` files are right,
which copies their versions into the lockfile (never edit it by hand, see
[Lockfile](#lockfile)).
This is the only time a maintainer changes one of these
versions by hand, and only to the version Release Please already chose. The
pending release is then tagged at the release PR's merge commit, where the
files still differ, and `pack` packs the fixed commit (see above).

### Publishing to npm and GitHub Packages

A release can go to two registries, each turned on by a repository variable
(*Settings → Secrets and variables → Actions → Variables*):

| Variable | Value | The release |
|----------|-------|-------------|
| `NPM_PUBLISH` | `true` | is published to npmjs.com |
| | `stage` | is staged on npmjs.com and becomes public when a maintainer approves it there with 2FA ([staged publishing](https://docs.npmjs.com/staged-publishing)) |
| | `false` or unset | does not go to npmjs.com |
| `GITHUB_PACKAGES_PUBLISH` | `true` | is published to GitHub Packages (`https://npm.pkg.github.com`) |
| | `false` or unset | does not go to GitHub Packages |

Any other value fails the gate, so a typo cannot turn a registry off without
a word. Publishing is **off** until you set one: this template sets neither,
and a repository created from it starts without them, so neither publishes
the placeholder names (`bpmn-js-my-extension`, `bpmnlint-plugin-myext`); their
releases exist on GitHub only, and the `publish-disabled` job says so.

npmjs.com is the registry for everyone: anyone installs from it without a
token. GitHub Packages is useful next to it, for example for an
organization that installs everything from there, but every consumer needs a
token for it, also for a public package (see
[Installing from GitHub Packages](#installing-from-github-packages)).

#### What is checked, and when

`npm run publish:check` decides whether the release can reach the registries
that are on and where each package goes. The gate (`validate.yml`) runs it
whenever one of the variables is set, so on every PR and in the `verify` job
of `release-please.yml`, before Release Please tags anything. It fails on

- an unknown value of either variable, compared as it is (`" true"` is an
  error, as the jobs' `if:` would not read it as `true`);
- a template placeholder or a packaging convention
  (`npm run conventions -- --publish`): `<year>`/`<your name>` in a
  `LICENSE`, a `my-extension`/`myext` package name, the descriptor's `prefix`
  `myext` or `name` `MyExtension`, an `example.com` URI;
- a version that is not SemVer, has build metadata (`+build.1`, which npm
  drops), or is a prerelease whose first identifier is not a word of letters
  and hyphens that npm can take as a dist-tag (`1.0.0-rc.1` is fine;
  `1.0.0-1`, `1.0.0-rc1`, `1.0.0-x.1` and `1.0.0-latest.1` are not);
- packages of one release with different versions, and names with capital
  letters;
- a package marked `"private": true`, which neither registry accepts;
- a `repository.url` that does not name the repository the release runs in,
  exactly (`git+https://github.com/<owner>/<repo>.git`, case-sensitive):
  npm provenance rejects any other (E422), and GitHub Packages links the
  package to the repository by it;
- npmjs.com on in a private repository (npm provenance needs a public one);
- GitHub Packages on and a main package outside the owner's scope, or a
  lint plugin that would then reach no registry (see
  [Package names and the scope](#package-names-and-the-scope));
- a lifecycle script npm would run when packing or publishing (`prepare`,
  `prepack`, `postpack`, `prepublish`, `prepublishOnly`, `publish`,
  `postpublish`): the release packs with `--ignore-scripts` and runs no
  script where it publishes, so a build there would be skipped. Commit what
  it builds instead; a git-hook installer such as husky belongs in a script
  you run yourself;
- any `publishConfig` but `"access": "public"`: npm applies each of its keys
  that the command line does not set, so a `registry` would send the package
  past the registry the publish job chose, a `tag` would apply to a stable
  version and `provenance` would fail on GitHub Packages;
- a repository on another host than github.com (GitHub Enterprise Server or
  GHE.com): GitHub Packages at `npm.pkg.github.com`, npm provenance and
  trusted publishing need github.com.

Run it before you set a variable, with the values you mean to set and the
visibility of the repository (without `--private`, it does not check that):

```sh
npm run publish:check -- --npm stage --github-packages true --repository <owner>/<repo> --private false
```

It cannot see what only the registries know: whether a trusted publisher is
set up, whether the scope exists on npmjs.com, or whether the organization
lets the workflow create a package on GitHub. Those show in the publish jobs,
after the tag; the setup below covers each of them.

#### How a release is published

After Release Please has created the release, four jobs of
`release-please.yml` take over. No job both runs code of the repository and
can publish:

1. `pack` (`contents: read` only) runs the publish check with `--pack`
   again on the commit the gate checked. It writes one tarball per package
   (`npm pack --ignore-scripts`) and `publish-plan.json`, which says where
   each package goes, with which dist-tag and with the sha512 of each
   tarball, and uploads them as the artifact `packages`. The sha256 of the
   plan becomes the job's output `plan-sha256`.
2. `attest` checks the tarballs against the plan, then signs a build
   provenance attestation of each (skipped in a private repository: GitHub
   offers that only with GitHub Enterprise Cloud). Anyone can check a
   tarball from either registry against it:
   `gh attestation verify <file>.tgz --repo <owner>/<repo>`.
3. `publish-npm` publishes or stages the tarballs on npmjs.com, with npm
   provenance (`--provenance --access public`), in the environment `npm`.
   Before it publishes anything, it checks that the registry answers and
   that a package that is not on npm yet has the `NPM_TOKEN` for its first
   publish. A package whose latest version names another repository gets a
   warning, not an error: after a rename or transfer of this repository
   that is expected, and npm itself refuses a name that belongs to someone
   else (E403).
4. `publish-github-packages` publishes the tarballs of the packages in the
   owner's scope to GitHub Packages, with the job's `GITHUB_TOKEN`
   (`packages: write`), in the environment `github-packages`.

Both publish jobs wait for `attest`, so in a public repository every tarball
they publish has its attestation; in a private one (GitHub Packages only)
there is none. They check out nothing but `.nvmrc`, install nothing (except a
newer npm, see below) and run no script of the repository; they hand npm the
files of `pack`, so both registries get the same bytes. `attest` and each
publish job first check `publish-plan.json` against `plan-sha256` and each
tarball against the plan, so they sign and publish only what `pack` wrote,
and fail on a plan they cannot use rather than publish nothing. Each skips
a version that is already in its registry, and a package that fails does
not stop the other, so after a failure *Re-run failed jobs* publishes only
what is missing (GitHub allows that for 30 days, as long as the artifact is
kept; see *Re-running a run* in
[How a release happens](#how-a-release-happens)). With `stage`, approve
what a run staged before you re-run it: a staged version is not on npm
yet, and npm refuses to stage the same version twice, so the re-run would
fail for it. A rejected version stays used up
(below): release the fix as the next version. Never choose *Re-run all
jobs*: Release Please creates no second release for the same release PR,
and every publish job is then skipped.

**Dist-tags.** A stable version is published with the dist-tag `latest`, a
prerelease with the first word of its prerelease: `1.0.0-rc.1` gets `rc`,
`2.0.0-beta.3` gets `beta`. For a stable version the jobs pass no `--tag`, so
npm gives it `latest` itself and refuses to move `latest` to a version lower
than the one it names. A prerelease never takes `latest`, so a plain
`npm install` keeps the last stable version; install a prerelease by its tag
or exact version (`npm install --save-exact <name>@rc`). Release Please
proposes a prerelease only when you ask for one (a `Release-As:` footer, see
its documentation); npm refuses to publish a prerelease without a tag.

**A published version is never replaced.** Neither registry takes a version
twice, and on npmjs.com a staged version counts too, also after a rejection.
A mistake in a released
package gets the next version, never a new publish of the same one; do not
publish by hand either: a package published from a computer has no
provenance, and `latest` may then point at it.

#### A release that was not published

Release Please creates the tag and the GitHub Release of a merged release
PR in one call. After that it comments on the PR and swaps its label
`autorelease: pending` for `autorelease: tagged`, and only then does it
report the release to the workflow. If one of those later calls fails, the
action fails without reporting the release, and no re-run reports it
either: Release Please then finds the tag taken (*Duplicate release tag*)
or no release PR left to tag.

So the `release-please` job has a step of its own on each side of Release
Please. Before it, *Note the release PR still to be tagged* reads which
release PR merged as the run's commit still carries `autorelease: pending`.
After a failure of Release Please, *Recover a release created before
Release Please failed* accepts a release only when all of this holds: it
belongs to that release PR, which this attempt's Release Please therefore
met (once the labels are swapped, a re-run hands nothing on again); exactly
one GitHub Release that is not a draft was made for the run's commit, the
one `verify` checked; and its tag points at that commit and ends in the
version of `.release-please-manifest.json` there. It then hands that
release to `pack` and the publish jobs as Release Please would have, swaps
the labels itself, and the job ends green with the warning *Release
recovered*; the PR may lack Release Please's release comment (the step
posts none). In every other case the job fails with *Release Please
failed*, and nothing is packed or published. Both steps read with the
job's `GITHUB_TOKEN`, never `RELEASE_PLEASE_TOKEN` (which may be what
failed), and write nothing but the two labels. They rely on Release
Please's default labels and tags, on releases that are not drafts and on
the single package `.` of `release-please-config.json`;
`npm run test:tools` fails when the config changes any of them.

If the job failed, the error of that step says what happened. Re-run only
as *Re-running a run* in [How a release happens](#how-a-release-happens)
says: while no other run of `release-please.yml` is queued or in progress,
and no release PR merged since is still to be tagged. A run that reaches Release
Please first would take a release PR that you labelled
`autorelease: pending` for the re-run: it fails on *Duplicate release tag*
and swaps the labels, and the re-run then ends green without the release.
So put a label back only right before the re-run, and afterwards check that
the job shows *Release recovered* and that `pack` ran (with publishing off:
that `publish-disabled` reported the release). If not, put the label back
and re-run again; a run that ended green offers no *Re-run failed jobs*, so
re-run the job `release-please` itself, which re-runs the jobs after it:

```bash
gh run rerun --job "$(gh run view <run id> --json jobs --jq '.jobs[] | select(.name == "release-please") | .databaseId')"
```

- *Could not …*: GitHub did not answer, three times, or did not list the
  pull request of the commit yet. If the run created a GitHub Release, put
  the label `autorelease: pending` back on the merged release PR and remove
  `autorelease: tagged` if it is there, then choose *Re-run failed jobs*:
  Release Please finds the tag taken and fails again, and the step hands
  the release on. If the run created no GitHub Release, just re-run the
  failed jobs.
- *Nothing to recover: 0 GitHub Releases were made for …*: Release Please
  failed before it created the release, and the release PR is still to be
  tagged. Fix the cause (a token without the scopes, for example) unless it
  was transient, then re-run the failed jobs.
- *Nothing to recover: no release PR merged as … was still to be tagged
  when this attempt began*: this attempt had nothing of its commit to tag.
  On a re-run of a release that was handed on already, nothing is missing.
  On any other push, Release Please failed before it tagged anything: fix
  the cause and re-run the failed jobs (`release-pr` was skipped as well).
  If it failed on *Duplicate release tag* for a release PR that you had
  labelled `autorelease: pending` for a re-run, this run took the label:
  nothing here needs fixing, but put the label back for that re-run. If the
  run created a GitHub Release anyway, it belongs to a release PR merged
  before the run's commit (see
  [How a release happens](#how-a-release-happens): its packages would not
  match the tag), and the step never hands such a release on. Make sure
  that release PR has `autorelease: tagged` and not `autorelease: pending`,
  or the next run fails once on *Duplicate release tag*; leave that version
  off the registries and release the next one.
- *Nothing to recover: … is not the merge commit of the release PR …*:
  GitHub listed the commit's pull requests differently before and after
  Release Please ran. Put the labels back and re-run as for *Could not …*.
- *Nothing to recover: 2 GitHub Releases were made for …* (or more): one of
  them was not made by Release Please. Delete that extra GitHub Release
  (never the one Release Please made, nor its tag), then put the labels back
  and re-run as for *Could not …*; or leave that version off the registries
  and release the next one.
- Any other *Nothing to recover* (a tag of another version, a tag on
  another commit, a manifest that cannot be read): a re-run reads the same
  release, tag and manifest and refuses again. Make sure the release PR has
  `autorelease: tagged` and not `autorelease: pending`, leave that version
  off the registries and release the next one.

Never delete the tag or Release Please's GitHub Release to start over, and
never publish such a release by hand (see *A published version is never
replaced*). A failure of `release-pr` is none of these cases: it holds no
release back.

#### Package names and the scope

GitHub Packages takes only scoped packages, in the scope of the repository
owner in lowercase: `@<owner>/<name>` for the user or organization
`<owner>`. To publish one name to both registries, give the main package that
scope, `@<owner>/bpmn-js-<name>` (in step 1 of
[Renaming the placeholder](README.md#renaming-the-placeholder)), and make sure
the scope is yours on npmjs.com too: an npm organization (or user) of that
name, which your npm account belongs to. A scoped package is private on
npmjs.com by default; `publish-npm` passes `--access public`.

A name changed after a package is on npmjs.com is a new package there: it
needs the `NPM_TOKEN` for its first publish and then a trusted publisher of
its own (steps 4 and 6 of [Setting up npmjs.com](#setting-up-npmjscom)).
Any rename also changes the workspace, so run `npm install` on the `.nvmrc`
Node and commit the `package-lock.json` it rewrites, as in step 3 of
[Renaming the placeholder](README.md#renaming-the-placeholder); `npm ci`
fails until then.

For the lint plugin there are two ways. Decide before its first release:
renaming a published package, or the rule ids its users configure, breaks
them (`feat!:`).

- **Unscoped**, `bpmnlint-plugin-<key>` (the template's default): its rule ids
  stay `<key>/<rule>` and its config `plugin:<key>/recommended`. GitHub
  Packages refuses it, so it goes to npmjs.com only; with only GitHub Packages
  on, `npm run publish:check` fails, because it would reach no registry.
- **Scoped**, `@<owner>/bpmnlint-plugin-<key>`: it goes to both registries.
  bpmnlint then reports its rules as `@<owner>/<key>/<rule>`, consumers
  extend `plugin:@<owner>/<key>/recommended`, and its negative fixtures sit in
  `examples/invalid/@<owner>/<key>/<rule>/`. Change `.bpmnlintrc`, move the
  fixtures with `git mv`, update the plugin's `README.md` and run
  `npm install` (see above) together with its name; the tools and tests read
  the key from the plugin's name.

#### Setting up npmjs.com

Do these steps once per repository, in this order:

1. **Point the package metadata at your repository.** In the root
   `package.json`, set `repository.url`
   (`git+https://github.com/<owner>/<repo>.git`), `homepage` and `bugs`; in
   the plugin's `package.json`, set `repository.url` and keep its
   `directory`. The repository must be **public**.
2. **Prepare the account.** Turn on 2FA for your npm account. For a scoped
   name, create the npm organization of the scope (or check that your
   account belongs to it).
3. **Create the environment `npm`** (*Settings → Environments → New
   environment*, needs admin access): under *Deployment branches and tags*
   choose *Selected branches and tags* and add `main`. If the environment is
   missing, GitHub creates it with the first run, without the branch rule.
   Optionally add *Required reviewers*: GitHub then waits for an approval
   before the job starts. While it waits, the run holds the workflow's
   concurrency group (`release-please`): the run of a later push to `main`
   waits, and a still newer one replaces it (see the comment at the top of
   `release-please.yml`). The same holds for reviewers on `github-packages`,
   and with both the waits add up. With `stage`, the approval on npmjs.com is
   a review already.
4. **Add a token for the first publish.** npm can only add a trusted
   publisher to a package that is already on npm, so the first publish of
   each package uses a token. On npmjs.com, create a granular access token
   with read and write access that may publish new packages, with a short
   expiry. With `true`, if your account requires 2FA for publishing, allow
   the token to bypass it; with `stage` it needs no bypass, since npm lets
   it stage and the approval needs 2FA anyway. Save it as the secret
   `NPM_TOKEN` **of the environment `npm`** (*Settings → Environments → npm
   → Environment secrets*), not as a repository secret: only the job in that
   environment, on `main`, can then read it, not a workflow on any other
   branch. Skip this step if both packages are on npm already and list this
   workflow as their trusted publisher (step 6). Without the token,
   `publish-npm` stops before publishing anything if a package is not on
   npm yet.
5. **Turn npmjs.com on:** set `NPM_PUBLISH` to `true` or `stage`, then merge
   the next release PR. With `stage`, approve the staged versions (step 7).
   For a package that is not on npm yet, staging also publishes a public,
   empty placeholder version `0.0.0-stage`, and `latest` may point at it
   until a stable version is approved.
6. **After the first publish, switch to trusted publishing, right before the
   next release.** A new trusted publisher that has not published within 2
   days expires and has to be deleted and added again (npm cannot edit one),
   so do this step only when the next release PR is ready to merge. Open the
   *Settings* of **each** package on npmjs.com and add a trusted publisher:
   *GitHub Actions*, your user or organization, the repository name, the
   workflow file `release-please.yml` and the environment `npm`. Every field
   is case-sensitive, and npm does not check them when you save. Under the
   allowed actions, allow what `NPM_PUBLISH` does: `npm publish` for `true`,
   `npm stage publish` for `stage` (npm preselects only the latter in a
   trusted publisher created since September 2026; leave `npm publish` off
   with `stage`, so nothing can skip the approval). Then delete the
   `NPM_TOKEN` secret, revoke the token, and under
   *Publishing access* choose *Require two-factor authentication and disallow
   tokens*. Now merge the release PR. Without the token it can only publish
   through OIDC, so a mistake in a trusted publisher shows in this release:
   fix it on npmjs.com and re-run the failed `publish-npm` job, which skips
   what went out (with `stage`, approve what it staged first; see
   *Re-running a run* in [How a release happens](#how-a-release-happens)).
   With the token kept, npm would fall back to it silently, and the unused
   trusted publisher would expire.
7. **With `stage`: approve each version.** After a release, the summary of
   the `publish-npm` job lists what npm staged. You need publish access to
   the package and 2FA; no workflow can approve. Check that the version is
   the one of the release PR, the tag is `latest` (or the prerelease's tag),
   and the files are the ones `pack` packed (their `integrity` is in
   `publish-plan.json` of the artifact `packages`). Then approve or reject:
   in the browser under *Staged Packages* in the avatar menu of npmjs.com, or
   on the command line:

   ```sh
   npm login --registry https://registry.npmjs.org
   npm stage list <package> --registry https://registry.npmjs.org
   npm stage view <stage-id> --registry https://registry.npmjs.org
   npm stage approve <stage-id> --registry https://registry.npmjs.org
   npm stage reject <stage-id> --registry https://registry.npmjs.org
   ```

   `npm stage download <stage-id>` saves the tarball, to try it in another
   project first. After a rejection, the fix gets the next version.

The environment is part of the trusted publisher: no job without it can
publish, not even `attest`, which also gets an OIDC token. Trusted publishing
needs npm 11.5.1 or later and staged publishing 11.15.0; `publish-npm`
upgrades npm within major version 11 if the one bundled with the `.nvmrc`
Node is older. npm matches the workflow file name: if you rename
`release-please.yml`, replace the trusted publisher of each package, again
right before a release.

#### Setting up GitHub Packages

1. **Scope the main package** (and the lint plugin, if it should go there
   too), see [Package names and the scope](#package-names-and-the-scope), and
   point `repository.url` at your repository (step 1 above): GitHub Packages
   links the new package to the repository it names.
2. **Check the organization's package settings.** An organization can limit
   which packages its members create (organization *Settings → Packages*).
   Allow the visibility the package should have.
3. **Create the environment `github-packages`**, like `npm` above: a
   deployment rule for `main`, no secret. GitHub creates it with the first
   run if it is missing. Add *Required reviewers* if a person should look at
   each release before it goes to GitHub Packages; with `NPM_PUBLISH` set to
   `stage` that is the only review GitHub Packages gets, because it does not
   wait for the approval on npmjs.com (`npm run publish:check` says so).
4. **Turn GitHub Packages on:** set `GITHUB_PACKAGES_PUBLISH` to `true`. The
   next release publishes with the job's `GITHUB_TOKEN`; no secret is needed.
5. **After the first publish, open the package** (*Packages* on the page of
   the organization or user):
   - It must be linked to this repository. If it is not, or if the package
     was created another way (for example by hand), add the repository under
     *Package settings → Manage Actions access* with the role *Write*;
     otherwise `GITHUB_TOKEN` cannot publish to it.
   - Decide its visibility. A new package can start private, even in a public
     repository; then only accounts with read access can install it. Change it
     under *Package settings → Danger Zone → Change visibility*. A public
     package can never become private again.

#### Installing from GitHub Packages

A consumer always needs a token for GitHub Packages, also for a public
package: a personal access token (classic) with the scope `read:packages`.
These lines in the consumer's `.npmrc` send every package of the scope there
and take the token from an environment variable; never commit the token
itself:

```ini
@<owner>:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_PACKAGES_TOKEN}
```

`<owner>` is the owner in lowercase, as in the package name (`@acme-org` for
`Acme-Org`): npm matches the scope case-sensitively and would send a line
with capitals nowhere. The first line moves the whole scope: every
`@<owner>/…` package then comes from GitHub Packages, an unscoped lint plugin
still from npmjs.com. A GitHub
Actions workflow can use its own `GITHUB_TOKEN` (`packages: read`) instead,
once the package grants its repository read access under *Package settings →
Manage Actions access*.

To stop publishing, set a variable to `false` or delete it.

### CI on release PRs (optional `RELEASE_PLEASE_TOKEN`)

By default Release Please opens the release PR with `GITHUB_TOKEN`. Events
made with `GITHUB_TOKEN` start no workflow, so `validate.yml` never runs on the
release PR and its `validate` check never reports. This repository's ruleset
on `main` requires that check, so it blocks the merge; until a token is set, an
admin merges the release PR through the ruleset's admin bypass. The release
itself is still gated: `verify` runs on the merge commit before anything is
tagged or published.

To get the `validate` check on release PRs, give Release Please its own token
(the release PR then gets the `pr-title` check as well; its title,
`chore(main): release …` from `pull-request-title-pattern` in
`release-please-config.json`, passes it):

- **Fine-grained personal access token:** limit it to this repository, give it
  an expiry, and grant only *Contents*, *Pull requests* and *Issues* (labels)
  read and write. Save it as the repository secret `RELEASE_PLEASE_TOKEN`. The
  workflow uses it instead of `GITHUB_TOKEN` as soon as it exists. The job's
  `permissions:` block does not limit a PAT, so the token's own scopes are the
  limit.
- **GitHub App** (no personal token, short-lived): install an app with the same
  permissions on the repository and store its private key as a secret. In the
  `release-please` and `release-pr` jobs, add a step before Release Please
  that mints an installation token (for example with
  `actions/create-github-app-token`, pinned like every action), and pass
  that step's output as `token`. In `release-please`, `npm run test:tools`
  accepts such a step anywhere before Release Please, and nowhere after it.
  Both jobs must use the same token: a release created with it starts the
  workflows that listen for releases or tags, which one made with
  `GITHUB_TOKEN` would not.

Only the `release-please` and `release-pr` jobs receive this token; `verify`,
`pack`, `attest` and the publish jobs never see it.
