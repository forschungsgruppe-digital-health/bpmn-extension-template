---
name: bpmn-naming-publishing
description: Check npm packaging and naming conventions before publishing a bpmn.io extension. Use when preparing a release, editing package.json, or publishing to npm.
---

# Naming & publishing conventions

Run `npm run conventions` and `npm run versions`, then confirm the points
below. `npm run conventions` checks both packages (the root `package.json` and
every lint plugin under `extension/lint/`) against their manifest and the files
`npm pack --dry-run` lists. Before a release, or before turning publishing
on, also run `npm run conventions -- --publish`: the `publish` job runs it and
stops on any template placeholder left. It fails on the template itself by
design.

- Package name starts with `bpmn-js-` (modules) or `bpmnlint-plugin-` (lint plugins); scoped names like `@org/bpmn-js-foo` are fine.
- `bpmn-js` / `diagram-js` are declared as (non-optional) `peerDependencies`,
  not `dependencies`. `npm run conventions` enforces this and also rejects
  `bpmn-js`, `diagram-js` and both properties-panel packages in
  `dependencies` or `optionalDependencies`.
- Every peer also has a root `devDependencies` entry. Where `demo/package.json`
  lists the same package, both ranges are identical. The peer table in
  `README.md` (*Versioning & publishing*) matches both files.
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
  whether it names the right repository is checked by the `publish` job, for
  both packages.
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
  (*Renaming the placeholder* in `README.md` lists every place):
  `git grep -n -I -i -E 'my-?ext' -- . ':!tools/check-package-conventions.mjs' ':!tools/test/check-package-conventions.test.mjs'`
  and `git ls-files | grep -i -E 'my-?ext'` print nothing. After a rename,
  `npm run versions` must pass (every `extra-files` path exists and the list
  covers the descriptor, its XSD and the plugin) and `npm run test:tools` too
  (`PLUGIN_DIR` in the publish job is the plugin's workspace).
- In a repo created from this template, `LICENSE` and its copy
  `extension/lint/bpmnlint-plugin-myext/LICENSE` name your own copyright
  holder and year, and the `author` field in `package.json` names your own
  holder. None of them may still say `Forschungsgruppe Digital Health` (the
  template's holder); `npm run conventions -- --publish` catches `<year>` and
  `<your name>` but not the template's holder, so check that by hand. Leave
  `skills/architecture-review/LICENSE` (the vendored skill's upstream notice)
  as is.
- In a repo created from this template, `SECURITY.md` sends reporters to your
  own repository's private vulnerability reporting (or another private
  contact), not to `forschungsgruppe-digital-health/bpmn-extension-template`,
  and the repo's security settings are on (`README.md`, *Repository security
  settings*).
- The repository allows only squash merges, with the PR title as the squash
  commit title (`README.md`, *Merge settings*; check with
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
  starts no second workflow). It publishes the main package and then the lint
  plugin (`npm publish --workspace extension/lint/bpmnlint-plugin-myext`), both
  with the release version.
- Publishing is opt-in: the `publish` job runs only if the repository variable
  `NPM_PUBLISH` is `true`. The template and fresh copies leave it unset, so
  they never publish the placeholder names. Recommend turning it on only once
  the package names, both `repository` fields and `LICENSE` no longer carry
  the template's values and `npm run conventions -- --publish` passes. That
  check also rejects the descriptor's placeholder `prefix` (`myext`), `name`
  (`MyExtension`) and an `example.com` namespace `uri`.
- Authentication is npm trusted publishing (OIDC): the job upgrades npm to
  11.5.1 or later if needed and keeps `id-token: write`, and each package on
  npmjs.com lists `release-please.yml` of this repository as its trusted
  publisher. A package that is not on npm yet cannot have a trusted
  publisher, so its first publish needs the `NPM_TOKEN` repository secret (a
  granular token with a short expiry); after that, the secret should be
  deleted and tokens disallowed on the package. Add the trusted publishers
  and delete the secret only right before the next release: a new trusted
  publisher that has not published within 2 days expires, and with the
  secret still set npm falls back to it without using the trusted publisher.
  The steps are in `CONTRIBUTING.md`, *Publishing to npm*. Before it
  publishes anything, the job checks that the repository is public (npm
  provenance accepts no private one), both `repository.url` values and,
  without `NPM_TOKEN`, that both packages are already on npm.
- Both the tag and the publish wait for the `verify` job, which runs the full
  `npm run validate` gate (via `validate.yml`) on the commit pushed to `main`;
  `publish` packs exactly that commit. Keep `publish` listing `verify` in its
  `needs:`.
- The `publish` job installs no dependencies and restores no npm cache
  (`package-manager-cache: false`): none of its steps needs `node_modules`,
  and no install script should run in the job that can get npm credentials.
  Keep it so. Neither package has a `prepare`, `prepack` or
  `prepublishOnly` script, so `npm publish` packs the files as committed; a
  package that gains one may need packages there, and then they come from
  `npm ci --ignore-scripts`.

Report violations with the exact field to change.
Do not bump versions or publish unless asked.
