# Using the extension in an application

For developers who add the finished extension to a bpmn-js application, or lint
diagrams with its rules.

## Import paths

| Import | Use it for |
|--------|------------|
| `bpmn-js-my-extension` | The core module, for `additionalModules`. Needs `bpmn-js` and `diagram-js`. |
| `bpmn-js-my-extension/properties-panel` | The properties-panel module, for `additionalModules`. Includes the core module. Also needs `@bpmn-io/properties-panel` and `bpmn-js-properties-panel`. |
| `bpmn-js-my-extension/moddle` | The descriptor, for `moddleExtensions`: a JSON file that defines the data of the extension. |
| `bpmn-js-my-extension/xsd` | The XML Schema of that data, for XML tools. Not a module: [resolve its path](#in-plain-nodejs). |
| `bpmn-js-my-extension/package.json` | The installed version. |

Any other path into the package fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`.

## Install

Install it next to bpmn-js. The package works with
[these versions](packaging.md#supported-bpmnio-versions).

```bash
npm install bpmn-js-my-extension bpmn-js
```

As long as npm has only release candidates, add `@rc` to the name, as in
`bpmn-js-my-extension@rc`, also for the
[lint plugin](#linting-diagrams-with-the-plugin). Without it, npm installs an
empty placeholder version.

Only for `bpmn-js-my-extension/properties-panel`:

```bash
npm install @bpmn-io/properties-panel bpmn-js-properties-panel
```

`diagram-js` comes with bpmn-js. npm never installs the two packages of the
properties panel by itself, because they are optional.

### From GitHub Packages

npmjs.com needs no token. GitHub Packages needs one, even for a public package:

1. Create a personal access token (classic) with the scope `read:packages`. Put
   it into the environment variable `GH_PACKAGES_TOKEN`, and never commit it.
2. Add these lines to the `.npmrc` of your application, with the owner in
   lowercase:

   ```ini
   @<owner>:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${GH_PACKAGES_TOKEN}
   ```

   The first line sends **every** package of this scope to GitHub Packages, also
   those you get from npmjs.com today.
3. Install and import the package with its scope, for example
   `@<owner>/bpmn-js-<name>/properties-panel`.

In GitHub Actions, use the `GITHUB_TOKEN` of the workflow instead, with
`packages: read`. The package must first allow your repository, under *Package
settings → Manage Actions access*.

## Add it to a modeler

This is a modeler with the properties panel. The demo shows
[which stylesheets to import](../demo/src/main.js).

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

- **Without the panel:** `import MyExtModule from 'bpmn-js-my-extension'`, and
  `additionalModules: [MyExtModule]`. Every modeler needs this core module:
  without it, data that no descriptor describes is lost when an element is
  copied or changes its type ([why](concepts.md#data-without-a-type)).
- **In a viewer:** `moddleExtensions` is enough.
- **With bpmn-moddle alone:** `new BpmnModdle({ myext: myExtModdle })`.

Never leave out `moddleExtensions`. The data would be kept when a diagram is
loaded and saved, but the panel could not show or edit it
([why](concepts.md#data-without-a-type)).

The [bpmn.io license](https://bpmn.io/license/) requires that the bpmn.io
watermark stays visible wherever your application shows a diagram.

### In plain Node.js

The two modules need a bundler such as Vite, webpack, Rollup or esbuild, because
Node.js cannot resolve the import paths of bpmn-js. The descriptor and the XSD
work without one:

```js
import myExtModdle from 'bpmn-js-my-extension/moddle' with { type: 'json' };
import { fileURLToPath } from 'node:url';

const xsdPath = fileURLToPath(import.meta.resolve('bpmn-js-my-extension/xsd'));
```

## Linting diagrams with the plugin

The rules for [bpmnlint](https://github.com/bpmn-io/bpmnlint) are a package of
their own. They need the descriptor from the main package, so install both:

```bash
npm install --save-dev bpmnlint bpmnlint-plugin-myext bpmn-js-my-extension
```

If your application already has `bpmn-js-my-extension`, leave it out of this
command: `--save-dev` would move it to `devDependencies`, and a production install
would miss it.

Create a `.bpmnlintrc` in your project:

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

Then run `npx bpmnlint "diagrams/**/*.bpmn"`.

- **Check the path yourself.** bpmnlint prints nothing and exits with 0 when a
  file does not exist or a pattern matches none. That looks like success.
- **Keep `moddleExtensions`.** Without it, bpmnlint does not know the data:
  `no-unrecognized-extension-elements` reports every `myext:` element, and
  `annotation-requires-category` checks nothing.
- **Use bpmnlint 11.5 or later.** 12.0.0 and 12.1.0 need Node.js 24.
- **A plugin with a scope,** `@<owner>/bpmnlint-plugin-<key>`, is configured as
  `plugin:@<owner>/<key>/recommended`. Its rules are then called
  `@<owner>/<key>/<rule>`.

The [page of the plugin](../extension/lint/bpmnlint-plugin-myext/README.md#rules)
lists its rules.
