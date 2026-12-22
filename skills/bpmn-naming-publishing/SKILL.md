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
- Publishing runs inside `.github/workflows/release-please.yml` when the Release
  Please PR is merged — **not** on a tag push (a tag pushed by `GITHUB_TOKEN`
  starts no second workflow). It publishes the main package and then the lint
  plugin (`npm publish --workspace extension/lint/bpmnlint-plugin-myext`), both
  with the release version. An `NPM_TOKEN` repository secret with publish
  rights for both packages must be set.
- Both the tag and the publish wait for the `verify` job, which runs the full
  `npm run validate` gate (via `validate.yml`) on the commit pushed to `main`;
  `publish` packs exactly that commit. Keep `publish` listing `verify` in its
  `needs:`.

Report violations with the exact field to change.
Do not bump versions or publish unless asked.
