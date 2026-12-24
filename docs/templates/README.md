<!-- template: This is the README of your own repository, and the npm page of
the main package. Copy it to the root, fill in every {{...}} and delete every
comment that starts with "template:". `npm run conventions -- --publish` lists
what is left. See docs/using-the-template.md#your-readme. -->

# {{TITLE}}

[![CI](https://github.com/{{REPOSITORY}}/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/{{REPOSITORY}}/actions/workflows/validate.yml?query=branch%3Amain)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**{{SUMMARY}}**

<!-- template: SUMMARY is one sentence: what can a modeler express with this
extension that plain BPMN cannot? Below, two or three sentences: who needs it,
and what happens with the data. -->

{{PURPOSE}}

> **Status: {{STATUS}}**

<!-- template: STATUS, for example "stable", "experimental, the data format may
still change", or "research prototype; use it with synthetic data only, it is
not a medical device". Say it too if parts are AI-generated and unreviewed.
Delete the next line if the demo is not on GitHub Pages. -->

**[Try the demo]({{DEMO_URL}})**: a bpmn-js modeler with this extension.

| I want to … | Go to |
|-------------|-------|
| add the extension to my bpmn-js application | [Use it](#use-it) |
| lint diagrams with its rules | [Linting diagrams with the plugin](docs/usage.md#linting-diagrams-with-the-plugin) |
| understand how the extension works | [Concepts](docs/concepts.md) |
| change the extension | [Development](#development) |

## What it adds to BPMN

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

## Use it

<!-- template: Until the package is on npm, install it from GitHub:
npm install github:{{REPOSITORY}} bpmn-js @bpmn-io/properties-panel bpmn-js-properties-panel -->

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

[Using the extension](docs/usage.md) has the details: every import path, use
without a properties panel, GitHub Packages, and the lint plugin
`bpmnlint-plugin-myext`. [Supported bpmn.io versions](docs/packaging.md#supported-bpmnio-versions)
lists the peer dependencies.

## Development

```bash
npm ci
npm run validate
npm run demo
```

`npm run validate` runs every check, as in CI, and `npm run demo` starts a modeler
with the extension at <http://localhost:5173>.

[Contributing](CONTRIBUTING.md) describes the workflow,
[Validation pipeline](docs/validation.md) the checks and
[Releasing](docs/releasing.md) how a release is made. Report
vulnerabilities as described in [SECURITY.md](SECURITY.md).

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

<details>
<summary>Förderhinweis (deutsch)</summary>

Das diesem Repository zugrunde liegende Vorhaben wurde mit Mitteln
{{FUNDER_DE}} unter dem Förderkennzeichen {{GRANT_NUMBER}} gefördert. Die
Verantwortung für den Inhalt dieser Veröffentlichung liegt bei den Autor:innen.

</details>

## Citation

If you use this software, please cite it with the metadata in
[CITATION.cff](CITATION.cff).

<!-- template: end of the research block. -->

## Contact and license

Maintained by {{MAINTAINER}}. Questions and bugs go to the
[issues](https://github.com/{{REPOSITORY}}/issues).

[MIT](LICENSE). The demo and every application built on bpmn-js also fall under
the [bpmn.io license](https://bpmn.io/license/): its watermark must stay
visible. Created from the
[BPMN Extension Template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
