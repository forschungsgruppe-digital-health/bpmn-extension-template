# Packages and packaging rules

For the author who edits a `package.json` or moves to a new bpmn.io version.

A release has two packages with the same version:

- the **main package** `bpmn-js-my-extension`, from the root `package.json`;
- the **lint plugin** `bpmnlint-plugin-myext`, from
  `extension/lint/bpmnlint-plugin-myext/`. It is separate, because bpmnlint loads
  `plugin:myext/…` only from an installed package with that name.

Never edit `version`: Release Please writes it, in
[all files that carry it](validation.md#version-check). Where the packages go is
under [Publishing](publishing.md).

## Naming and packaging rules

`npm run conventions` reads both packages as npm would upload them, and
`npm run package:smoke` installs and uses them like an application. Both are part
of `npm run validate`.
[`npm run publish:check`](publishing.md#2-run-the-publish-check) finds what would
stop a release.

**Both packages**

| Rule | Why | Checked by |
|------|-----|------------|
| The name starts with `bpmn-js-` or, for the lint plugin, `bpmnlint-plugin-`. A [scope](publishing.md#1-choose-the-names) may stand in front; in the scope of the repository's owner, the main package may have any name. | People find extensions by this name, and bpmnlint finds the plugin only by it. | `conventions` |
| `license` is set, and each package directory has a `LICENSE`. The one of the plugin is a copy of the root file. | npm does not take the root file into the plugin. | `conventions`, `package:smoke` |
| `repository.url` names the repository that makes the release. `homepage` and `bugs` point there too. In the plugin, `repository.directory` names its directory. | npm rejects a release from another repository. GitHub Packages links the package by it. | `publish:check`, only for `repository.url` |
| Nothing is left of the template: names, texts, `example.com`. | Your users would see it. | `publish:check`, or alone: `npm run conventions -- --publish` |

**Main package**

| Rule | Why | Checked by |
|------|-----|------------|
| `"type": "module"` | The scripts are ES modules. | `conventions` |
| `bpmn-js` and `diagram-js` are required `peerDependencies`, never `dependencies`. | The extension must use the copy of the application, [even if you do not import `diagram-js`](concepts.md#peer-dependencies). | `conventions`, if the name starts with `bpmn-js-` or `bpmn-js` is a peer. A package with another name and without that peer is not checked. |
| `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` are optional peers. Only `./properties-panel` imports them, never the main entry. | An application without a properties panel does not have them, and its build would fail. | `conventions`, `package:smoke`. Neither notices if `peerDependenciesMeta` no longer marks them as optional. |
| Every other package you import is declared too. | npm installs only what is declared. | `conventions` |
| Every public import path is in `exports`, the main entry as `"."`. | An application can import nothing else. To remove or rename a path is a breaking change. | `conventions`, `package:smoke` |

**Lint plugin**

| Rule | Why | Checked by |
|------|-----|------------|
| `bpmnlint` is a peer, and there are no `dependencies`. A rule loads only Node built-ins and files of the plugin, so copy small helpers into it. | A package that only bpmnlint declares is missing under pnpm or Yarn PnP. | `conventions`, but it accepts a declared dependency |
| `files` lists `index.js`, `lib` and `rules`. Add each new folder. | npm leaves out other folders. | `conventions`, `package:smoke` |
| No `exports`. | bpmnlint loads each rule by its file path. | `conventions` |

## Supported bpmn.io versions

| Peer | Promised to applications (`peerDependencies`) | Tested here (`devDependencies`) |
|------|-----------------------------------------------|---------------------------------|
| `bpmn-js` | `>=17` | `^18.0.0` |
| `diagram-js` | `>=14` | `^15.1.0` |
| `@bpmn-io/properties-panel` | `>=3.2` | `^3.24.1` |
| `bpmn-js-properties-panel` | `>=5` | `^5.30.0` |
| `bpmnlint`, for the lint plugin | `^11.5.0 \|\| ^12.0.0` | `^12.2.0` |

bpmn-js 17 belongs to diagram-js 14, bpmn-js 18 to diagram-js 15.
`@bpmn-io/properties-panel` 3.2 is the oldest version that
`bpmn-js-properties-panel` 5 accepts. bpmnlint before 11.5 ignores
`moddleExtensions` in `.bpmnlintrc`, so it does not read the descriptor.

`package-lock.json` holds the exact versions that are tested. Only
`npm run package:smoke -- --lowest` uses the lowest versions that are promised:
it bundles the packed package and lints the examples with them, and CI runs it
on Node 24. It does not open an editor with them.

**To raise a peer:**

1. Change its range in `devDependencies` of the root `package.json`. If
   `demo/package.json` lists the peer, write the same range there. Otherwise the
   demo can use another version than your code. Raise `bpmn-js` and `diagram-js`
   together, in the pairs above: otherwise npm installs two copies of
   `diagram-js`, and no check fails.
2. Run `npm install`, and commit the lockfile
   ([Dependencies](../CONTRIBUTING.md#dependencies)).
3. Run `npm run demo:build`, `npm run test:panel` and `npm run package:smoke`.
   Only the properties panel is tested in an editor, so try the extension with
   `npm run demo` too.
4. Decide by hand about `peerDependencies`. The range is a promise to
   applications, and `>=` includes every later major version. A higher minimum is
   a breaking change.
5. Correct the table above.
