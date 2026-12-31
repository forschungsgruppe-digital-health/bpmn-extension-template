<!-- template: This is the README of your own repository, and the npm page of
the main package. Copy it to the root, fill in every {{...}} and delete every
comment that starts with "template:". `npm run conventions -- --publish` lists
what is left. See docs/using-the-template.md#your-readme. -->

# {{TITLE}}

<!-- template: Keep this notice while it is true, and change it to what is true
for your code. Delete it when the code is reviewed and supported. -->

> [!WARNING]
> **Not for production use.** This extension is experimental. {{ORIGIN_NOTE}}
> Interfaces and behaviour can change at any time. There is no warranty and no
> support.

<!-- template: ORIGIN_NOTE says how the code came about and who reviewed it, for
example "AI agents generated the code, the tests and the documentation. No human
developer has reviewed them line by line." -->

[![validate](https://github.com/{{REPOSITORY}}/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/{{REPOSITORY}}/actions/workflows/validate.yml?query=branch%3Amain)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22%20%7C%2024-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

**{{SUMMARY}}**

<!-- template: SUMMARY is one sentence: what can a modeler express with this
extension that plain BPMN cannot? PURPOSE is two or three sentences: who needs
it, and what happens with the data. -->

{{PURPOSE}}

<!-- template: Delete the next paragraph if the demo is not on GitHub Pages. -->

**Live demo:** [{{DEMO_URL}}]({{DEMO_URL}}) is a bpmn-js modeler with this
extension. All data in it is synthetic.

> **Status: {{STATUS}}**

<!-- template: STATUS, for example "stable", "early development, the data format
may still change", or "research prototype; use it with synthetic data only, it
is not a medical device". -->

**Where to start:** [Concepts](docs/concepts.md) explains the idea. To add the
extension to an application, read [Install](#install). To change the extension,
read [Development](#development). [Documentation](#documentation) lists every
page.

---

## Install

<!-- template: Until the package is on npm, install it from GitHub:
npm install github:{{REPOSITORY}} bpmn-js @bpmn-io/properties-panel bpmn-js-properties-panel

While npm has only release candidates, write bpmn-js-my-extension@rc in the
command, and below it: "Keep the @rc until a stable version is out: without it,
npm installs an empty placeholder version." -->

```bash
npm install bpmn-js-my-extension bpmn-js @bpmn-io/properties-panel bpmn-js-properties-panel
```

```js
import Modeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import MyExtPropertiesPanelModule from 'bpmn-js-my-extension/properties-panel';
import myExtDescriptor from 'bpmn-js-my-extension/moddle';

const modeler = new Modeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  moddleExtensions: { myext: myExtDescriptor },
  additionalModules: [BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, MyExtPropertiesPanelModule]
});
```

[Using the extension](docs/usage.md) has the details: use without a properties
panel, GitHub Packages, and the lint plugin `bpmnlint-plugin-myext`.

---

## What it does

<!-- template: One row per type of your descriptor. -->

| Type | On | Meaning |
|------|----|---------|
| `myext:Annotation` | any BPMN element | {{TYPE_MEANING}} |

The data sits in the standard `bpmn:extensionElements`, in the namespace
`http://example.com/schema/my-extension/1.0`. Tools that do not know the
extension ignore this data, and may drop it when they save the diagram.

```xml
<bpmn:task id="Task_1" name="Reviewed task">
  <bpmn:extensionElements>
    <myext:annotation category="quality" reviewed="true">
      <myext:note author="example">Looks good.</myext:note>
    </myext:annotation>
  </bpmn:extensionElements>
</bpmn:task>
```

## Package

- ES modules without a build step.
- Node.js 22 (22.12 or later) or 24 for development and tooling.
- No runtime dependencies. bpmn-js and the properties panel are peers.
- Published through the release workflow only. The tarball holds
  `extension/model/` and `extension/src/`; the lint plugin is a package of its own.

### Exports

<!-- template: Keep this table in step with "exports" in package.json. -->

| Export | Content |
|---|---|
| `.` | The bpmn-js modules of the extension. It needs no properties panel. |
| `./properties-panel` | The group of the extension in the properties panel |
| `./moddle` | The moddle descriptor, for `moddleExtensions` |
| `./xsd` | The XML schema of the extension data |

The lint rules are a package of their own, `bpmnlint-plugin-myext`. See
[Linting diagrams with the plugin](docs/usage.md#linting-diagrams-with-the-plugin).

### Peer dependencies

<!-- template: Keep this table in step with "peerDependencies" in package.json. -->

| Peer | Range | Required |
|---|---|---|
| `bpmn-js` | `>=17` | yes |
| `diagram-js` | `>=14` | yes |
| `@bpmn-io/properties-panel` | `>=3.2` | only for `./properties-panel` |
| `bpmn-js-properties-panel` | `>=5` | only for `./properties-panel` |

[Supported bpmn.io versions](docs/packaging.md#supported-bpmnio-versions) says
which versions the checks run against.

---

## Documentation

<!-- template: Add a row for each page you write. -->

| Page | Content |
|---|---|
| [Concepts](docs/concepts.md) | What a BPMN extension is and which library does what |
| [Using the extension](docs/usage.md) | Every import path, the modeler setup and the lint plugin |
| [Validation pipeline](docs/validation.md) | What each check proves, and how to check your own diagrams |
| [Package rules](docs/packaging.md) | Naming, package contents and the supported bpmn.io versions |
| [Continuous integration](docs/continuous-integration.md) | The workflows and their rules |
| [Releasing](docs/releasing.md) | How a release is made |
| [Publishing](docs/publishing.md) | npmjs.com and GitHub Packages |
| [Decision records](docs/adr/) | The architecture decisions |
| `CHANGELOG.md` | The changes per version. Release Please writes it with the first release. |
| [Contributing](CONTRIBUTING.md) | The workflow for a change |

---

## Repository layout

```
.
├── AGENTS.md                  # context for coding agents; CLAUDE.md imports it
├── CONTRIBUTING.md            # the workflow for a change
├── SECURITY.md                # supported versions, how to report a vulnerability
├── CHANGELOG.md               # written by Release Please
├── package.json               # exports, peers, scripts
├── .bpmnlintrc                # the active descriptors and lint rules
├── extension/
│   ├── model/                 # the moddle descriptor and its generated XSD
│   ├── lint/                  # the lint plugin, a package of its own
│   └── src/                   # the bpmn-js modules
├── examples/
│   ├── valid/                 # diagrams that must pass every check
│   └── invalid/               # diagrams that each break exactly one rule
├── demo/                      # the demo modeler (private, not published)
├── docs/                      # the pages in the table above
├── tools/                     # the checks behind the npm commands
├── skills/                    # agent skills, linked from .claude/skills/ and .agents/skills/
├── .devcontainer/             # reproducible dev environment / Codespaces
└── .github/workflows/         # checks, release, publishing, demo deploy, template comparison
```

---

## Development

```bash
npm ci             # Node.js 22 or 24. Installs the committed lockfile.
npm run validate   # every check, as in CI
npm run demo       # the demo modeler at http://localhost:5173
```

| Command | What it proves |
|---|---|
| `npm run validate` | Everything below. This is the quality gate. |
| `npm run lint:valid` | The diagrams in `examples/valid/` pass the lint rules. |
| `npm run lint:invalid:expect-fail` | Each diagram in `examples/invalid/` is rejected by exactly its rule. |
| `npm run roundtrip` | Extension data survives reading and writing a diagram. |
| `npm run xsd`, `npm run xsd:ext` | The diagrams fit the BPMN schema and the schema of the extension. |
| `npm run xsd:gen:check` | The committed XSD matches the descriptor. |
| `npm run conventions`, `npm run versions` | Both packages follow the packaging rules and carry one version. |
| `npm run test:lint`, `npm run test:tools` | The tests of the lint rules and of the tools pass. |
| `npm run src:syntax`, `npm run demo:build`, `npm run package:smoke` | The editor modules parse, the demo builds, and the packed package works for a consumer. |
| `npm run test:panel` | The properties panel works in a real modeler, in Google Chrome. |

The tools are the source of truth: their exit code decides pass or fail.
[Validation pipeline](docs/validation.md) explains each check.

## Continuous integration

- **`validate.yml`** runs `npm run validate` and `npm audit` on Node.js 22 and 24,
  for every pull request and every push to `main` or `dev`.
- **`release-please.yml`** keeps a release pull request on `main`. After its
  merge it runs the gate, tags the release and publishes to the registries that
  are turned on.
- **`pages.yml`** deploys the demo to GitHub Pages.
- **`template-status.yml`** compares the repository with the template once a
  week and keeps one issue about new changes.

See [Continuous integration](docs/continuous-integration.md).

## Versioning

Versions follow [SemVer](https://semver.org/). Release Please derives them from
[Conventional Commits](https://www.conventionalcommits.org/). Nobody edits a
version by hand.

| Commit | Release effect |
|--------|----------------|
| `fix:` | PATCH |
| `feat:` | MINOR |
| `feat!:` / `BREAKING CHANGE:` | MAJOR (MINOR before `1.0.0`) |

See [Releasing](docs/releasing.md) and
[ADR-0001](docs/adr/0001-versioning-and-release-please.md).

## Agent skills

`AGENTS.md` is the single source of project context. `CLAUDE.md` imports it.
[`skills/`](skills/README.md) holds the procedures for coding agents. Claude Code
finds them in `.claude/skills/`, Codex in `.agents/skills/`.

## Security

[`SECURITY.md`](SECURITY.md) says which versions get a fix and how to report a
vulnerability in private.

<!-- template: Research block, for work that is publicly funded or meant to be
cited; copy docs/templates/CITATION.cff to the root with it. Otherwise delete
everything down to "end of the research block". Use the exact wording of your
funder; the German note is the usual one for federal funding. FUNDER_DE is the
funder in the genitive, for example "des Bundesministeriums für ...".
An extension from the project MiHUB takes the section "Funding" from the README of
https://github.com/forschungsgruppe-digital-health/bpmn-extension-template instead. -->

## Funding

This work is part of [{{PROJECT}}]({{PROJECT_URL}}), funded by {{FUNDER}} under
grant number **{{GRANT_NUMBER}}** ({{FUNDING_PERIOD}}). The responsibility for
the content of this publication lies with the authors.

**Förderhinweis:** Das diesem Repository zugrunde liegende Vorhaben wurde mit
Mitteln {{FUNDER_DE}} unter dem Förderkennzeichen {{GRANT_NUMBER}} gefördert. Die
Verantwortung für den Inhalt dieser Veröffentlichung liegt bei den Autor:innen.

## Citation

If you use this software, please cite it with the metadata in
[CITATION.cff](CITATION.cff).

<!-- template: end of the research block. -->

## Contact and license

Maintained by {{MAINTAINER}}. Questions and bugs go to the
[issues](https://github.com/{{REPOSITORY}}/issues).

MIT. See [`LICENSE`](LICENSE). The demo and every application built on bpmn-js
also fall under the [bpmn.io license](https://bpmn.io/license/): its watermark
must stay visible. Created from the
[BPMN Extension Template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
