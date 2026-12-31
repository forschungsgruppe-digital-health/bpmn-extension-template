# ADR-0001: One SemVer across all extension artifacts, namespace URI excluded

- **Status:** accepted
- **Date:** 2026-06-27 (Consequences amended 2026-12-22: what is guaranteed, and by which check;
  2026-12-23: the version history of a repository created from the template;
  2026-12-24: changes of the data format under the same `uri`)
- **Deciders:** maintainers

## Context

Release Please owns the package version (root `package.json` and the manifest).
But the extension lives in several artifacts. They should all carry one version,
so that a user can tell which release a file came from:

- the published package (`package.json`),
- the lint plugin (`extension/lint/bpmnlint-plugin-myext/package.json`), which
  the same release publishes as a package of its own,
- the moddle descriptor (`extension/model/myExtension.json`),
- the generated XSD (`extension/model/myExtension.xsd`).

There is a trap. The namespace `uri` in the descriptor
(`http://example.com/schema/my-extension/1.0`) also contains a version, but that
is the version of the **data format**. If every release raised it, the XML
namespace would change and every existing diagram would break. So the release
version and the version of the data format are two different things.

## Decision

We keep **one SemVer** across the package, the lint plugin, the descriptor and
the XSD. Release Please applies it. We leave the namespace `uri` alone.

- The descriptor gets a field `version`: the release version, not the one of the
  namespace.
- `tools/moddle-to-xsd.mjs` writes this version into the generated XSD, on a line
  marked `x-release-please-version`. So the version of the XSD always comes from
  the descriptor, and `npm run xsd:gen:check` ties the two together.
- `extra-files` in `release-please-config.json` lists what a release updates
  besides the root `package.json`: the `package.json` of the lint plugin and the
  `version` of the descriptor (json updater), and the line in the XSD (generic
  updater). `package-lock.json` is committed, so the release updates it too: its
  two root versions through the `node` release type, the entry of the lint plugin
  through one more json updater.
- The namespace `uri` is changed **by hand only**, as a deliberate breaking
  change to the data format, with a new ADR.

## Consequences

- **A check enforces the one version; Release Please does not guarantee it.** If
  it cannot find a path in `extra-files`, it only logs this and leaves the file
  at the old version. So `npm run versions` compares all places
  ([Version check](../validation.md#version-check)), on every pull request and
  before a release is tagged or published. A difference stops the release.
- **Two gaps remain.** A new kind of file that carries the version must be added
  to `extra-files` by hand. And if the checks fail on a merged release pull
  request, the tag still goes on that commit later, while the packages come from
  the fixed one
  ([When a release run fails](../releasing.md#when-a-release-run-fails)).
- **Diagrams stay readable** across releases, because the namespace does not
  change. On purpose, no check compares the `uri` with the release version.
- **The format may still change under the same `uri`, and no check sees it.**
  [Changing the data format later](../concepts.md#changing-the-data-format-later)
  lists which changes are safe and which lose data or need a new `uri`.
- **A copy of the template inherits its version.** Release Please would continue
  from there, so `npm run version:reset`
  [starts a new history](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#start-your-own-version-history),
  once, before the first release.
- **The cost is small:** moddle ignores the `version` in the descriptor, and in
  the XSD it is a comment. The round-trip shows no difference.

## Alternatives considered

- **For the first version of a new repository: a `Release-As: 0.1.0` footer.**
  Rejected: the first release gets the right number, but its changelog links to a
  tag that does not exist and keeps the entries of the template.
- **A workflow that resets the version on the first push of a new repository.**
  Rejected: it would need `contents: write` in every copy for a step that runs
  once, and it could not tell when the rename is done.
- **An `xml` updater on a `version` attribute of the schema.** Rejected: how
  Release Please handles attributes and namespaces is less certain than its
  generic text updater, and a silent miss would leave the XSD at the old version.
  The marked comment, checked by `npm run xsd:gen:check` and `npm run versions`,
  is more robust.
- **Separate Release Please components with the plugin `linked-versions`.**
  Rejected: it brings several changelogs and tags, more than this template needs.
  One component with `extra-files` keeps one version, one changelog and one tag.
