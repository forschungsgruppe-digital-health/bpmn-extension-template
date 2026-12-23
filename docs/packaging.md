# Packages and packaging rules

What a release contains, which rules `npm run conventions` enforces on both
packages, and which bpmn.io versions they support. Which commit releases which
version, and how a release is made and published, is in
[`CONTRIBUTING.md`](../CONTRIBUTING.md#how-a-release-happens).

## One version for everything

One release bumps **all** of the extension's artifacts to the same version — via
`extra-files` in `release-please-config.json` it updates the lint-plugin
`package.json`, the moddle descriptor's `version`, and the generated XSD,
alongside the root `package.json` (and the release version in
`package-lock.json`). `npm run versions`, part of the gate the release waits
for, fails if any of them differs from
`.release-please-manifest.json`, so an updater that Release Please skipped
blocks the release instead of shipping mixed versions. It also fails on every
PR whose `extra-files` names a file that does not exist or leaves out the
registered descriptor, its XSD or the lint plugin, e.g. after a rename. The namespace `uri`
(`…/1.0`) is **not** bumped: it is the *data-format contract* version, changed
by hand only when you intentionally break the format. See
[ADR-0001](adr/0001-versioning-and-release-please.md). If you do change it,
change `NAMESPACE_URI` in the lint plugin's `lib/namespace.js` with it. Diagrams
still written in the old namespace are then not recognised by the new
descriptor, and `myext/no-unrecognized-extension-elements` reports them.

## Two packages

With publishing turned on, the release publishes **two** packages with that
version: the main package (`bpmn-js-my-extension`) and the lint plugin
(`bpmnlint-plugin-myext`, from its workspace). The plugin has to be a package
of its own: bpmnlint loads `plugin:myext/...` only from an installed package
named `bpmnlint-plugin-myext`. The main package ships the rule files too, but
a `.bpmnlintrc` cannot reference them there. Both go to npmjs.com
(`NPM_PUBLISH`); GitHub Packages (`GITHUB_PACKAGES_PUBLISH`) takes only
packages in the scope of the repository owner, `@<owner>/bpmn-js-<name>`, so
an unscoped lint plugin goes to npmjs.com only. A stable version gets the
dist-tag `latest`, a prerelease the first word of its prerelease
(`1.0.0-rc.1` gets `rc`), never `latest`. See
[Publishing to npm and GitHub Packages](../CONTRIBUTING.md#publishing-to-npm-and-github-packages).

## Naming and packaging rules

Follow bpmn.io naming conventions so the ecosystem can discover your package.
`npm run conventions` enforces them on both packages (the main package and
every lint plugin under `extension/lint/`), from their `package.json` and the
file list `npm pack --dry-run` reports, i.e. what `npm publish` would upload:

- bpmn-js modules: name starts with **`bpmn-js-`**.
- lint plugins: name starts with **`bpmnlint-plugin-`**.
- The lint plugin (`extension/lint/bpmnlint-plugin-myext/package.json`)
  declares **no `dependencies`**, only a `bpmnlint` peer
  (`^11.5.0 || ^12.0.0`; 11.5 is the first release that honours
  `moddleExtensions`). Its rules may `require` only Node built-ins and the
  plugin's own files (`lib/`, `rules/`), so small helpers such as `is()` from
  `bpmnlint-utils` are inlined: a package that only bpmnlint depends on is
  found only where npm hoists it next to the plugin, not under pnpm, Yarn PnP
  or npm's linked install strategy. `files` ships `index.js`, `lib/` and
  `rules/` (add any new top-level folder of the plugin there), `repository`
  names this repo (npm provenance checks the URL) and the plugin's
  `directory`, and `LICENSE` is a copy of the root one. Give it no `exports`
  map: bpmnlint loads each rule by its deep path
  (`bpmnlint-plugin-myext/rules/<name>`). `npm run conventions` checks the
  name, `license` and the tarball's LICENSE, `repository.url`, that there is no
  `exports` map, that `bpmnlint` is a peer and not a dependency, that `main` is
  in the tarball, and that every package a shipped file `require`s is declared
  and every relative `require` is in the tarball. It accepts a declared
  `dependencies` entry (that works under every package manager); keeping
  none is this template's choice. `npm run package:smoke` installs the packed
  plugin and lints with it.
- Declare `bpmn-js` / `diagram-js` as **`peerDependencies`**, never hard deps.
  `diagram-js` stays a peer even though the sample `extension/src/` does not
  import it; [`docs/concepts.md`](concepts.md#peer-dependencies) explains
  why. `npm run conventions` requires both as non-optional peers of a
  `bpmn-js-` package and rejects any of `bpmn-js`, `diagram-js` and the two
  properties-panel packages in `dependencies` or `optionalDependencies`.
- Put code that imports the properties panel behind its own entry point (here
  `bpmn-js-my-extension/properties-panel`, see
  [Using the extension](usage.md#import-paths)) and declare
  `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` as **optional**
  peers. The main entry must not import them: npm does not install optional
  peers, so a consumer's bundler fails on the first such import.
  `npm run conventions` fails if a shipped script imports one of them that
  `peerDependencies` does not list (as an optional or a required peer), and
  on any other imported package that is neither a dependency nor a peer.
  `npm run package:smoke` bundles the main entry without them.
- Declare every public import path in the `exports` map of `package.json`.
  `npm run conventions` fails if the package has neither `exports` nor `main`,
  if `exports` has no `.` entry (once `exports` is set, `main` does not
  count), or if a target is not in the tarball; `npm run package:smoke` also
  resolves every entry from a consumer.
- Ship **ES modules** (`"type": "module"`), set a `license` and keep a
  `LICENSE` file in each package directory.
- Set `repository.url` to the repository the release runs in, plus `homepage`
  and `bugs`. npm provenance rejects a publish without a matching
  `repository.url` (E422), and GitHub Packages links the package to the
  repository it names; `npm run conventions` fails if it is missing in
  either package, and `npm run publish:check` compares it with the
  repository.
- Replace the template's placeholders before you publish.
  `npm run publish:check` (in the gate once publishing is on, and in the
  release workflow) runs `npm run conventions -- --publish`, which also fails on `<year>` or
  `<your name>` in a `LICENSE`, a package name, descriptor `prefix` or
  descriptor `name` that is still the template's (see
  [Renaming the placeholder](using-the-template.md#renaming-the-placeholder)),
  and an `example.com` (or other reserved example domain) URI in the descriptor,
  `homepage`, `bugs` or `repository`. It fails as well while something else
  still describes the template: its `description` or `repository`, its author or
  copyright holder (outside the template's own organization, and unless your own
  copyright line stands next to it), a link to one of its pages in `homepage`,
  `bugs`, `README.md`, `SECURITY.md` or the plugin's `README.md`, its `README.md`, or a `{{…}}` or `template:` note left in `README.md` or
  `CITATION.cff` (see [Your README](using-the-template.md#your-readme)).
  `npm run validate` runs without the flag, since the template itself is made of
  all this; in a repository created from it, it prints what is left as a note.

## Supported bpmn.io versions

Each peer is also a root `devDependency`, with the same range
`demo/package.json` uses where the demo lists it. npm then installs one copy that both
`extension/src/` and `demo/` resolve. If the two ranges diverge, npm can nest a
second copy under `demo/node_modules/`, and the demo runs a different version
than the one the extension code resolves. Change both files together when you
bump a peer, and keep this table in step with `package.json`:

| Peer | Declared (`peerDependencies`) | Tested (root `devDependencies`, `demo/`) |
|------|-------------------------------|------------------------------------------|
| `bpmn-js` | `>=17` | `^18.0.0` |
| `diagram-js` | `>=14` | `^15.1.0`, the line bpmn-js 18 depends on (`demo/` gets it through bpmn-js) |
| `@bpmn-io/properties-panel` | `>=3.2` | `^3.24.1` |
| `bpmn-js-properties-panel` | `>=5` | `^5.30.0` |

"Tested" means: `package-lock.json` pins a release from that range (Dependabot
moves it to newer ones), `npm ci` installs it, and `npm run demo:build` and
`npm run package:smoke` bundle `extension/src/` against it. No check builds or
runs the extension against the lower floors of the declared ranges. The `@bpmn-io/properties-panel` floor is the lowest version
any `bpmn-js-properties-panel` 5.x accepts (5.0.0 peer-requires `>= 3.2`).
