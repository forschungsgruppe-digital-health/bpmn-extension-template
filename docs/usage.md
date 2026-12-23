# Using the extension in an application

For developers who add the finished extension to a bpmn-js application, or lint
diagrams with its rules.

## Import paths

An application installs the package and imports it only through the paths in
the `exports` map of `package.json`:

| Import | File | Use it for |
|--------|------|------------|
| `bpmn-js-my-extension` | `extension/src/index.js` | The core bpmn-js module, for `additionalModules`. Needs only the required peers `bpmn-js` and `diagram-js`. |
| `bpmn-js-my-extension/properties-panel` | `extension/src/properties-panel.js` | The properties-panel module, for `additionalModules`. Includes the core module. Needs the optional peers `@bpmn-io/properties-panel` and `bpmn-js-properties-panel`. |
| `bpmn-js-my-extension/moddle` | `extension/model/myExtension.json` | The moddle descriptor, for `moddleExtensions` (bpmn-js) or the `BpmnModdle` constructor. |
| `bpmn-js-my-extension/xsd` | `extension/model/myExtension.xsd` | The generated extension XSD, for XML-Schema tooling. It is not a JS module; resolve its path instead of importing it. |
| `bpmn-js-my-extension/package.json` | `package.json` | Package metadata, e.g. the installed version. |

## Install

Install it next to bpmn-js. npm (7+) installs a missing required peer itself,
and `diagram-js` comes with bpmn-js anyway. The optional peers are installed
only if you add them:

```bash
npm install bpmn-js-my-extension bpmn-js
# only for bpmn-js-my-extension/properties-panel:
npm install @bpmn-io/properties-panel bpmn-js-properties-panel
```

From npmjs.com it installs without a token. A package published to GitHub
Packages (always scoped, `@<owner>/bpmn-js-<name>`) needs two lines in the
consumer's `.npmrc` and a personal access token (classic) with
`read:packages`, also when the package is public:

```ini
@<owner>:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_PACKAGES_TOKEN}
```

Write `<owner>` in lowercase, as in the package name: npm matches the scope
case-sensitively. The import paths stay the same, with the scoped name in front
(`@<owner>/bpmn-js-<name>/properties-panel`).

The first line sends **every** package of that scope to GitHub Packages, not
only this one. Never commit the token itself. A GitHub Actions workflow can use
its own `GITHUB_TOKEN` with `packages: read` instead, once the package allows its
repository under *Package settings → Manage Actions access*.

## Add it to a modeler

A modeler with the properties-panel group:

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import MyExtPropertiesPanelModule from 'bpmn-js-my-extension/properties-panel';
import myExtModdle from 'bpmn-js-my-extension/moddle';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    MyExtPropertiesPanelModule
  ],
  moddleExtensions: { myext: myExtModdle }
});
```

Without a properties panel, use the core module instead:
`additionalModules: [MyExtModule]` with
`import MyExtModule from 'bpmn-js-my-extension'`. A viewer needs only the
descriptor in `moddleExtensions`, and bpmn-moddle on its own takes it as
`new BpmnModdle({ myext: myExtModdle })`. The descriptor is what types the
`myext:` data: without it the data is still kept and saved, but only as untyped
generic elements that the properties-panel group cannot bind (see
[`docs/concepts.md`](concepts.md#wiring-it-into-a-modeler--moddleextensions-vs-additionalmodules)).

bpmn-js comes under the [bpmn.io license](https://bpmn.io/license/): the
bpmn.io watermark must stay visible in every application that shows a diagram.

The editor modules are meant for a bundler (Vite, webpack, Rollup, esbuild),
like bpmn-js itself: they import extensionless bpmn-js paths such as
`bpmn-js/lib/util/ModelUtil`, which Node's ES module loader does not resolve.
The descriptor and the XSD also work in plain Node:

```js
import myExtModdle from 'bpmn-js-my-extension/moddle' with { type: 'json' };
import { fileURLToPath } from 'node:url';

const xsdPath = fileURLToPath(import.meta.resolve('bpmn-js-my-extension/xsd'));
```

Any other path, e.g. `bpmn-js-my-extension/extension/src/index.js`, fails with
`ERR_PACKAGE_PATH_NOT_EXPORTED`. That leaves the files free to move: when you
rename or move a file behind an entry point, update its `exports` target. A
new entry point is a `feat:`; removing or renaming one breaks consumers
(`feat!:`). `npm run package:smoke` installs the packed package and fails on an
entry that does not resolve or is missing from the tarball.

## Linting diagrams with the plugin

The lint rules come as a package of their own, `bpmnlint-plugin-myext`,
released with the same version as the main package. bpmnlint resolves
`plugin:myext/...` only from an installed package of that name, not from a
path inside `bpmn-js-my-extension`. The rules also need the descriptor, which
the main package exports as `bpmn-js-my-extension/moddle`:

```bash
npm install --save-dev bpmnlint bpmnlint-plugin-myext bpmn-js-my-extension
```

`.bpmnlintrc` in the consuming project:

```json
{
  "extends": [
    "bpmnlint:recommended",
    "plugin:myext/recommended"
  ],
  "moddleExtensions": {
    "myext": "bpmn-js-my-extension/moddle"
  }
}
```

Then run `npx bpmnlint "diagrams/**/*.bpmn"`, or `npx bpmnlint diagrams/order.bpmn`
for a single file.

- A scoped plugin, `@<owner>/bpmnlint-plugin-<key>`, is configured with its
  scope: `plugin:@<owner>/<key>/recommended`, and bpmnlint reports its rules
  as `@<owner>/<key>/<rule>`. Packages from GitHub Packages need the scope's
  registry and a token in `.npmrc` (see [above](#install)).
- bpmnlint lints nothing and exits 0 when a path or glob matches no file, and
  prints nothing for a file without problems, so a misspelled path or an empty
  directory passes silently. Make sure the paths name the files you mean.
- The key under `moddleExtensions` is the descriptor's `prefix`. bpmnlint
  loads each value with Node's `require` from the directory it runs in, so a
  package specifier resolves through the `exports` map. Without the entry,
  bpmnlint does not know the `myext:` types: `annotation-requires-category`
  then checks nothing, and `no-unrecognized-extension-elements` reports every
  `myext:` element as not recognised, so the lint fails instead of passing
  silently.
- bpmnlint honours `moddleExtensions` from **11.5** on; the plugin's peer range
  is `^11.5.0 || ^12.0.0`. bpmnlint 12.0.0 and 12.1.0 need Node 24.
- `bpmn-js-my-extension` is needed here only for the descriptor. npm (7+) also
  installs its required peers `bpmn-js` and `diagram-js`.

The plugin's own [`README.md`](../extension/lint/bpmnlint-plugin-myext/README.md),
its page on npm, repeats this setup and lists the rules; keep it in step when
you add a rule. This repo's own `.bpmnlintrc` is the same, except that it
points `moddleExtensions` at the descriptor file in the checkout.
`npm run package:smoke` installs both packed packages into a scratch project,
writes this configuration and checks that bpmnlint reports exactly what it
reports in the repo.
