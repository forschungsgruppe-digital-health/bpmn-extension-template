---
name: bpmn-naming-publishing
description: Check npm packaging and naming conventions before publishing a bpmn.io extension to npmjs.com or GitHub Packages. Use when preparing a release, editing package.json, or turning publishing on.
---

# Naming & publishing conventions

Run `npm run conventions` and `npm run versions`, then confirm the points
below. `npm run conventions` checks both packages (the root `package.json` and
every lint plugin under `extension/lint/`) against their manifest and the files
`npm pack --dry-run` lists. Before a release, or before turning publishing
on, also run `npm run publish:check` with the values the repository variables
have or will have:
`npm run publish:check -- --npm <true|stage> --github-packages <true|false> --repository <owner>/<repo> --private <true|false>`.
It runs `npm run conventions -- --publish` (any template placeholder left
stops it) and checks where each package goes; the gate runs it on every PR
once a variable is set, and the `pack` job of the release runs it again. It
fails on the template itself by design.

- Package name starts with `bpmn-js-` (modules) or `bpmnlint-plugin-` (lint plugins); scoped names like `@org/bpmn-js-foo` are fine.
  To publish to GitHub Packages, the main package must be in the scope of
  the repository owner in lowercase (`@<owner>/bpmn-js-<name>`), and the
  scope must exist on npmjs.com too if npmjs.com is on (an npm organization
  or user of that name). A lint plugin may stay unscoped and then goes to
  npmjs.com only; a scoped one (`@<owner>/bpmnlint-plugin-<key>`) changes its
  rule ids to `@<owner>/<key>/<rule>`, its config to
  `plugin:@<owner>/<key>/recommended` and its fixture directory to
  `examples/invalid/@<owner>/<key>/` (`CONTRIBUTING.md`, *Package names and
  the scope*). Decide before the first release: renaming a published
  package or its rule ids is breaking.
- `bpmn-js` / `diagram-js` are declared as (non-optional) `peerDependencies`,
  not `dependencies`. `npm run conventions` enforces this and also rejects
  `bpmn-js`, `diagram-js` and both properties-panel packages in
  `dependencies` or `optionalDependencies`.
- Every peer also has a root `devDependencies` entry. Where `demo/package.json`
  lists the same package, both ranges are identical. The peer table in
  `docs/packaging.md` (*Supported bpmn.io versions*) matches both files.
- A change to the dependencies of any `package.json` (root, lint plugin,
  demo) comes with the `package-lock.json` that `npm install` wrote for it,
  on the `.nvmrc` Node (`CONTRIBUTING.md`, *Lockfile*). CI installs with
  `npm ci`, which fails on a lockfile that does not match.
- `license` is set, each package directory has its `LICENSE` file, and `type`
  is `module` (ship ES modules).
- `repository.url` in the root `package.json` names the repository the
  release runs in (`git+https://github.com/<owner>/<repo>.git`; in a repo
  created from this template, your own), and `homepage` and `bugs` point
  there too. npm provenance rejects a publish (E422) without a matching URL.
  `npm run conventions` fails only if the URL is missing (in either package);
  whether it names the right repository is checked by
  `npm run publish:check`, for both packages. GitHub Packages links a new
  package to the repository this URL names.
- `exports` in `package.json` lists every public import path (`.`,
  `./properties-panel`, `./moddle`, `./xsd`, `./package.json`), and
  `npm run package:smoke` passes. `npm run conventions` fails if there is
  neither `exports` nor `main`, `exports` has no `.` entry, or a target is
  not in the tarball; the smoke test installs the packed tarball as a
  consumer and fails on an entry that does not resolve, is missing from the
  tarball, or (for the main entry) imports an optional peer.
- `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` are optional
  peers, and only the `./properties-panel` entry point imports them.
  `npm run conventions` fails if a shipped script imports a package that is
  not declared: one of the bpmn.io UI packages that is no peer (an optional
  or a required one), or any other package that is neither a dependency nor
  a peer. Whether the main entry stays free of the optional peers is
  `npm run package:smoke`'s check.
- The lint plugin (`extension/lint/bpmnlint-plugin-myext/package.json`) is
  published as its own package. `npm run conventions` checks that the name
  starts with `bpmnlint-plugin-`, `license` is set and the tarball has a
  LICENSE, `repository.url` is set, there is no `exports` map, `bpmnlint` is
  a peer and not a dependency, `main` is in the tarball, every package a
  shipped file `require`s is declared and every relative `require` is in the
  tarball. Check by hand: there are no `dependencies` (the template's choice:
  its rules `require` only Node built-ins and the plugin's own files; the
  check would accept a declared one), the `bpmnlint` peer range is
  `^11.5.0 || ^12.0.0`, `files` lists `index.js`, `lib` and `rules`, and
  `repository` has the URL of the repository the release runs in (in a repo
  created from this template, your own; npm provenance rejects any other) and
  the plugin's `directory`. `npm run package:smoke` must pass: it installs
  the packed plugin and lints the examples with it.
- In a repo created from this template, no placeholder name is left
  (*Where the names are* in `docs/using-the-template.md` lists every place; that
  page itself keeps them):
  `git grep -n -I -i -E 'my-?ext' -- . ':!docs/using-the-template.md' ':!tools/check-package-conventions.mjs' ':!tools/test/check-package-conventions.test.mjs'`
  and `git ls-files | grep -i -E 'my-?ext'` print nothing. After a rename,
  `npm run versions` must pass (every `extra-files` path exists and the list
  covers the descriptor, its XSD and the plugin) and `npm run test:tools` too
  (its tests read the plugin's key from its name).
- In a repo created from this template that has not released yet,
  `npm run version:reset` has run once, after the rename
  (`docs/using-the-template.md`, *Start your own version history*).
  `npm run versions` fails while `CHANGELOG.md` holds only the template's
  releases, but without a `CHANGELOG.md` it only prints a note and exits 0, so
  read its output.
- In a repo created from this template, `LICENSE` and its copy
  `extension/lint/bpmnlint-plugin-myext/LICENSE` name your own copyright
  holder and year, and the `author` field in `package.json` names your own
  holder. `npm run conventions -- --publish` fails on `<year>`,
  `<your name>` and, outside the template's own organization, on its holder
  `Forschungsgruppe Digital Health`; inside it, check by hand that this is the
  right holder. Leave `skills/architecture-review/LICENSE` (the vendored
  skill's upstream notice) as is.
- In a repo created from this template, `README.md` is its own (from
  `docs/templates/README.md`), with no `{{…}}` and no `template:` note left,
  and so is `CITATION.cff`, if there is one. The same command checks this, the
  package `description`, and links to the template's pages. Check by hand what
  it cannot know: that the text, the funding note and the citation are true.
- In a repo created from this template, `SECURITY.md` sends reporters to your
  own repository's private vulnerability reporting (or another private
  contact), not to `forschungsgruppe-digital-health/bpmn-extension-template`,
  and the repo's security settings are on (`docs/using-the-template.md`,
  *Repository security settings*).
- The repository allows only squash merges, with the PR title as the squash
  commit title (`docs/using-the-template.md`, *Merge settings*; check with
  `gh api repos/<owner>/<repo> --jq '{allow_squash_merge, allow_merge_commit, allow_rebase_merge, squash_merge_commit_title}'`:
  `true`, `false`, `false`, `PR_TITLE`). Release Please reads those titles,
  and `.github/workflows/pr-title.yml` checks them. When preparing a release,
  check that the titles of the commits merged into `main` since the last
  release carry the types that fit them: a breaking change needs a `!`, or it
  releases the wrong bump. For a `dev` → `main` PR, Release Please reads the
  commit override in its description instead (`CONTRIBUTING.md`, *Bringing
  `dev` into `main`*): check that it lists every change since the previous
  one, with the type that fits, and that the release PR's changelog shows
  them.
- Publishing runs inside `.github/workflows/release-please.yml` when the Release
  Please PR is merged — **not** on a tag push (a tag pushed by `GITHUB_TOKEN`
  starts no second workflow). `pack` runs the publish check and packs both
  packages once (`npm pack --ignore-scripts`), `attest` signs the tarballs,
  `publish-npm` and `publish-github-packages` publish those tarballs, with
  the release version and its dist-tag (`latest` for a stable version, the
  first word of a prerelease otherwise, e.g. `rc`).
- Publishing is opt-in, per registry: `NPM_PUBLISH` (`true`, or `stage` for
  npm's staged publishing, approved with 2FA on npmjs.com) and
  `GITHUB_PACKAGES_PUBLISH` (`true`); unset or `false` is off, any other
  value fails the gate. The template and fresh copies set neither, so they
  never publish the placeholder names. Recommend turning one on only once
  the package names, both `repository` fields and `LICENSE` no longer carry
  the template's values and `npm run publish:check` passes with that value.
  It also rejects a descriptor that still has the template's `prefix` or `name`
  or an `example.com` namespace `uri`, a version without a
  usable dist-tag (build metadata, a prerelease like `1.0.0-1`), npmjs.com
  in a private repository and a `prepack`/`prepublishOnly`-style script
  (the release packs with `--ignore-scripts`). Never set either variable or
  any secret yourself without an explicit request.
- npmjs.com: authentication is npm trusted publishing (OIDC). `publish-npm`
  runs in the environment `npm`, upgrades npm (11.5.1, or 11.15.0 to stage)
  if needed and keeps `id-token: write`; each package on npmjs.com lists
  `release-please.yml` of this repository with the environment `npm` as its
  trusted publisher, allowing `npm publish` (for `true`) or `npm stage
  publish` (for `stage`). A package that is not on npm yet cannot have a
  trusted publisher, so its first publish needs the `NPM_TOKEN` secret of the
  environment `npm`, not a repository secret (a granular token with a short
  expiry); after that, the secret should be
  deleted and tokens disallowed on the package. Add the trusted publishers
  and delete the secret only right before the next release: a new trusted
  publisher that has not published within 2 days expires, and with the
  secret still set npm falls back to it without using the trusted publisher.
  Without `NPM_TOKEN`, the job stops before publishing if a package is not
  on npm yet. A name whose latest version on npm names another repository
  only gets a warning (expected after a rename or transfer of the
  repository; npm itself refuses someone else's name). A name changed after
  its first publish is a new package on npm: it needs `NPM_TOKEN` and a
  trusted publisher again.
- GitHub Packages: `publish-github-packages` publishes with the job's
  `GITHUB_TOKEN` (`packages: write`), in the environment `github-packages`;
  no secret. With `stage`, GitHub Packages does not wait for the approval on
  npmjs.com; required reviewers on that environment are its only review. A
  new package may start
  private; its visibility is set on the package page, and a public package
  can never become private again. Consumers always need a token with
  `read:packages` and an `.npmrc` that sends the scope there.
- The steps for both registries are in `CONTRIBUTING.md`, *Publishing to npm
  and GitHub Packages*.
- Both the tag and the publish wait for the `verify` job, which runs the full
  `npm run validate` gate (via `validate.yml`), plus `npm run publish:check`
  once a publish variable is set, on the commit pushed to `main`; `pack`
  packs exactly that commit. Keep `verify` and `release-please` in the
  `needs:` of `pack`, never `release-pr` (which opens the next release PR
  after `release-please` tagged: a failure there must not hold a release
  back), `pack` in those of `attest` and the publish jobs, and
  `attest` in those of the publish jobs (in a public repository every
  published tarball has its attestation; a private one has none). `attest`
  and the publish jobs check the plan against the `plan-sha256` output of
  `pack` and each tarball against the plan, so they sign and publish only
  what `pack` wrote.
- In `release-please`, only the Release Please step has `continue-on-error`,
  and only the step after it, `recover`, decides what its failure means: it
  hands on a release only when it is the one GitHub Release of this commit,
  with the manifest's version, of the release PR that the step `pending`
  noted before Release Please ran as still `autorelease: pending`, and
  fails the job otherwise. Never give `pack`, `attest` or
  `publish-disabled` a status function such as `!cancelled()` to reach a
  release past a failed job: `attest` would be skipped while the publish
  jobs publish. If `release-please-config.json` gets labels of its own,
  another tag format (`include-v-in-tag`, `tag-separator`), drafts or a
  second package, change `pending` and `recover` with it
  (`npm run test:tools` fails until then).
- No job that can publish (`id-token: write` or `packages: write`) checks out
  more than `.nvmrc`, installs dependencies or runs a script of the
  repository; they publish only the tarballs of `pack`. `pack` itself
  installs nothing and restores no npm cache (`package-manager-cache: false`).
  Keep it so; `npm run test:tools` fails otherwise
  (`tools/test/release-workflow.test.mjs`). Neither package has a build
  step: the tarballs hold the files as committed (`npm pack
  --ignore-scripts`), and `npm run publish:check` fails on a `prepare`,
  `prepack` or `prepublishOnly`-style script and on any `publishConfig` but
  `"access": "public"` (`tools/lib/publish.mjs`, tested in
  `tools/test/check-publish.test.mjs`). A package that needs a build commits
  its output; changing that means changing the `pack` job, the publish check
  and their tests together, and asking first.

Report violations with the exact field to change.
Do not bump versions or publish unless asked.
