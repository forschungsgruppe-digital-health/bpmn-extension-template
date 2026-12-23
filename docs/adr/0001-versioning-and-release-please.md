# ADR-0001: One SemVer across all extension artifacts, namespace URI excluded

- **Status:** accepted
- **Date:** 2026-06-27 (Consequences amended 2026-12-22: what is guaranteed, and by which check)
- **Deciders:** maintainers

## Context

Release Please owns the package version (root `package.json` + the manifest).
The extension's data, however, lives in several artifacts that should agree on a
single version so a consumer can tell which release a file came from:

- the published package (`package.json`),
- the lint plugin (`extension/lint/bpmnlint-plugin-myext/package.json`),
  published by the same release as a package of its own,
- the moddle descriptor (`extension/model/myExtension.json`),
- the generated XSD (`extension/model/myExtension.xsd`).

There is a trap: the moddle descriptor's namespace `uri`
(`http://example.com/schema/my-extension/1.0`) embeds a version, but that is the
**data-format contract** version. Auto-bumping it on every release would change
the XML namespace and break every diagram already in the wild (AGENTS.md lists
changing the `uri` under "ask first"). So the release SemVer and the namespace
contract version are two different things and must not be conflated.

## Decision

We keep **one SemVer** across the package, the lint plugin, the descriptor, and
the XSD, applied automatically by Release Please — and we leave the namespace
`uri` alone.

- The descriptor gains a `version` field (package SemVer, not the namespace).
- `tools/moddle-to-xsd.mjs` stamps `descriptor.version` into the generated XSD on
  a line annotated with `x-release-please-version`, so the XSD version always
  derives from the descriptor (and the drift guard `xsd:gen:check` ties them
  together).
- `release-please-config.json` lists `extra-files` so one release bumps, in
  lockstep: the lint-plugin `package.json` (json updater), the descriptor's
  `version` (json updater), and the XSD line (generic updater) — alongside the
  root `package.json` it already owned. Since `package-lock.json` is
  committed, the release also sets the version it carries: its root
  `version` and `packages[""]` through the `node` release type, the lint
  plugin's workspace entry through one more json updater.
- The namespace `uri` is changed **by hand only**, as a deliberate breaking
  change to the data format (a new ADR when that happens).

## Consequences

- One version across the artifacts is a property that two checks enforce, not
  something Release Please guarantees by itself: it only logs an `extra-files`
  path it cannot find and carries on, so a misconfigured updater leaves that
  file at the old version without an error.
  - The version check `npm run versions` (`tools/check-versions.mjs`) reads the
    eight places that carry the release version — `.release-please-manifest.json`,
    `version` in the root and the lint-plugin `package.json`, the descriptor's
    `version`, the XSD line marked `x-release-please-version`, and the three
    version fields of `package-lock.json` (root, `packages[""]`, the lint
    plugin's workspace entry) — and fails unless all of them equal the
    manifest. It takes the extension files from `extra-files` itself, so it
    reads what Release Please updates, and fails on an `extra-files` path that
    does not exist and on a registered descriptor (`.bpmnlintrc`), its XSD or
    the published lint plugin (its `package.json` and its `package-lock.json`
    entry) that `extra-files` does not list: a stale entry after a rename
    fails on that PR, not only when the next release leaves the file behind.
    It only reads; it never repairs a value. This is the check that catches
    any missed updater, including a missed descriptor updater, which leaves
    the descriptor and the XSD in step with each other but behind the
    package, and a missed lint-plugin updater, after which the plugin would
    lag behind the package (`npm run publish:check`, which the gate runs
    once publishing is on, also refuses to publish packages of different
    versions).
  - The drift guard `npm run xsd:gen:check` ties only the XSD to the
    descriptor: the committed XSD, version line included, must equal what
    `tools/moddle-to-xsd.mjs` generates from the descriptor. It reads no other
    version, so on its own it does not catch a missed descriptor or
    lint-plugin updater.
- Both checks are part of `npm run validate`, so they run on every PR, on every
  push to `main` and `dev`, and in the release path: `release-please.yml` runs
  the full gate (`validate.yml`) on the commit pushed to `main` before Release
  Please may tag a release and before `npm publish`, and `pack` packs
  exactly the commit the gate checked. So a release run tags and publishes
  only when the commit it checked carries one version in all eight places, and
  npm never gets the package or the lint plugin from a commit whose files
  differ; a failing check stops that release run instead of reporting after
  it.
- What this does not guarantee: with the default `GITHUB_TOKEN`, the release
  PR itself gets no CI, so a missed updater shows up only when the gate runs on
  its merge commit on `main`, where it blocks the release until fixed (an
  optional `RELEASE_PLEASE_TOKEN` moves the failure onto the release PR; see
  `CONTRIBUTING.md`). The tag is not covered either: a release PR whose merge
  commit failed stays pending, and the next passing run tags that merge
  commit, whose files still differ, while `pack` packs the fixed commit
  the gate checked (`CONTRIBUTING.md`, *How a release happens*; the `pack`
  job warns about it). Only the manifest, `package.json`, the two root
  versions in `package-lock.json` and the `extra-files` entries are compared
  (in the template, the eight places above): a file other than a descriptor,
  its XSD or a lint plugin that starts carrying the release version must be
  added to `extra-files` by hand, or nothing checks it. The namespace `uri`
  and the private demo's `package.json` are not compared, by design.
- The namespace stays stable across ordinary releases — diagrams keep parsing.
- Cost: the descriptor carries a `version` field that moddle ignores, and the XSD
  carries a version comment. Both verified harmless (round-trip is clean).

## Alternatives considered

- **An `xml` updater on a schema `version` attribute** — rejected: release-please
  attribute/namespace handling is less certain than the generic text updater, and
  a silent miss would leave the XSD stale. The annotated comment, checked by the
  drift guard and the version check, is more robust.
- **Separate Release Please components with the `linked-versions` plugin** —
  rejected as heavier (multiple changelogs/tags) than this template needs; one
  component with `extra-files` keeps a single version, changelog, and tag.
