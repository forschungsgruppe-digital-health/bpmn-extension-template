---
name: bpmn-naming-publishing
description: Check npm packaging and naming conventions before publishing a bpmn.io extension. Use when preparing a release, editing package.json, or publishing to npm.
---

# Naming & publishing conventions

Run `npm run conventions` and `npm run versions`, then confirm:

- Package name starts with `bpmn-js-` (modules) or `bpmnlint-plugin-` (lint plugins); scoped names like `@org/bpmn-js-foo` are fine.
- `bpmn-js` / `diagram-js` are declared as `peerDependencies`, not `dependencies`.
- Every peer also has a root `devDependencies` entry. Where `demo/package.json`
  lists the same package, both ranges are identical. The peer table in
  `README.md` (*Versioning & publishing*) matches both files.
- `license` is set and `type` is `module` (ship ES modules).
- `repository.url` in the root `package.json` names the repository the
  release runs in (`git+https://github.com/<owner>/<repo>.git`; in a repo
  created from this template, your own), and `homepage` and `bugs` point
  there too. npm provenance rejects a publish (E422) without a matching URL.
  `npm run conventions` fails only if the URL is missing; whether it names the
  right repository is checked by the `publish` job, for both packages.
- `exports` in `package.json` lists every public import path (`.`,
  `./properties-panel`, `./moddle`, `./xsd`, `./package.json`), and
  `npm run package:smoke` passes. It installs the packed tarball as a consumer
  and fails on an entry that does not resolve, is missing from the tarball, or
  (for the main entry) imports an optional peer.
- `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` are optional
  peers, and only the `./properties-panel` entry point imports them.
- The lint plugin (`extension/lint/bpmnlint-plugin-myext/package.json`) is
  published as its own package. `npm run conventions` does not read it, so
  check by hand: the name starts with `bpmnlint-plugin-`, `license` is set,
  there are no `dependencies` (its rules `require` only Node built-ins and the
  plugin's own files), `bpmnlint` is a peer (`^11.5.0 || ^12.0.0`), `files`
  lists `index.js`, `lib` and `rules`, `repository` has the URL of the
  repository the release runs in (in a repo created from this template, your
  own; npm provenance rejects any other) and the plugin's `directory`, and
  there is no `exports` map. `npm run package:smoke`
  must pass: it installs the packed plugin and lints the examples with it.
- In a repo created from this template, `LICENSE` and its copy
  `extension/lint/bpmnlint-plugin-myext/LICENSE` name your own copyright
  holder and year, and the `author` field in `package.json` names your own
  holder. None of them may still say `Forschungsgruppe Digital Health` (the
  template's holder). Leave `skills/architecture-review/LICENSE` (the vendored
  skill's upstream notice) as is.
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
  releases the wrong bump.
- Publishing runs inside `.github/workflows/release-please.yml` when the Release
  Please PR is merged — **not** on a tag push (a tag pushed by `GITHUB_TOKEN`
  starts no second workflow). It publishes the main package and then the lint
  plugin (`npm publish --workspace extension/lint/bpmnlint-plugin-myext`), both
  with the release version.
- Publishing is opt-in: the `publish` job runs only if the repository variable
  `NPM_PUBLISH` is `true`. The template and fresh copies leave it unset, so
  they never publish the placeholder names. Recommend turning it on only once
  the package names, both `repository` fields and `LICENSE` no longer carry
  the template's values.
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

Report violations with the exact field to change.
Do not bump versions or publish unless asked.
