# BPMN Extension Template

[![CI](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/actions/workflows/validate.yml?query=branch%3Amain)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A GitHub template repository for building, validating and publishing your own
**custom BPMN 2.0 / [bpmn.io](https://bpmn.io) extension**. It comes with a
working example, a demo modeler, and checks that run on every change.

**[Try the demo](https://forschungsgruppe-digital-health.github.io/bpmn-extension-template/)**:
a bpmn-js modeler with the example extension.

| I want to … | Go to |
|-------------|-------|
| know what a BPMN extension is and which library does what | [Concepts](docs/concepts.md) |
| **build my own extension from this template** | [Using the template](docs/using-the-template.md) |
| write the data model, lint rules or editor modules | [`extension/`](extension/README.md) |
| know what is checked, or check my own diagrams | [Validation pipeline](docs/validation.md) |
| add a finished extension to a bpmn-js application | [Using the extension](docs/usage.md) |
| contribute | [Contributing](CONTRIBUTING.md) |
| make a release | [Releasing](docs/releasing.md) |
| publish to npmjs.com or GitHub Packages | [Publishing](docs/publishing.md) |
| take over later changes of the template | [Getting later template changes](docs/template-updates.md) |

## What an extension consists of

Only the first part is required; add the others as you need them. The checks of
this repository also expect the lint plugin and the examples. The properties
panel of the sample can go:
[Leave out the properties panel](docs/using-the-template.md#leave-out-the-properties-panel).

| Part | Required? | Location | What it does |
|------|-----------|----------|--------------|
| **Moddle descriptor** | Yes | `extension/model/*.json` | Declares the data your extension stores in the BPMN XML: a namespace, a prefix and typed properties. |
| **Lint plugin** | Recommended | `extension/lint/bpmnlint-plugin-myext/` | [bpmnlint](https://github.com/bpmn-io/bpmnlint) rules for the *semantics* of that data, which no schema can express. |
| **bpmn-js modules** | Optional | `extension/src/` | Editor behaviour: renderer, palette entries, modeling rules, properties-panel groups. The sample is a properties-panel group. |
| **Examples** | Recommended | `examples/` | Diagrams that use the extension, as test fixtures. |

Your data sits under the standard `bpmn:extensionElements` of any element, in
**your own namespace**, never in `bpmn:`:

```xml
<bpmn:task id="Task_1" name="Reviewed task">
  <bpmn:extensionElements>
    <myext:annotation category="quality" reviewed="true">
      <myext:note author="example">Looks good.</myext:note>
    </myext:annotation>
  </bpmn:extensionElements>
</bpmn:task>
```

The official BPMN schema never looks at this data. So "XSD passed" does not mean
"extension valid": other checks read your data ([Concepts](docs/concepts.md)).

## Try it locally

You need Node.js 22 (from 22.12) or 24; the checks also need `xmllint`, `bash`
and Google Chrome ([details](CONTRIBUTING.md#prerequisites)).

```bash
npm ci
npm run validate
npm run demo
```

`npm run validate` runs every check, as in CI, and `npm run demo` starts the demo
modeler at <http://localhost:5173>.

## What is in the repository

| Path | Content |
|------|---------|
| [`extension/`](extension/README.md) | The extension: your code goes here |
| [`examples/`](docs/validation.md#fixtures) | Valid diagrams, and invalid ones that each break one rule |
| [`demo/`](demo/README.md) | The demo modeler, not published as a package |
| [`docs/`](docs/) | The pages above, [package rules](docs/packaging.md) and [decision records](docs/adr/) |
| `tools/` | The checks and the scripts behind the npm commands |
| [`.github/`](docs/continuous-integration.md) | Workflows for checks, releases and publishing |
| [`skills/`](skills/README.md), [`AGENTS.md`](AGENTS.md) | Instructions for coding agents such as Claude Code and Codex |
| `.bpmnlintrc`, `release-please-config.json` | Which descriptors and rules are active; which files carry the version |

## Funding

This template is part of the joint project **MiHUB – Medical Informatics Hub** in the
German Medical Informatics Initiative (MII). It is funded by the German Federal
Ministry of Research, Technology and Space (Bundesministerium für Forschung,
Technologie und Raumfahrt, BMFTR) under grant number **01ZZ2506A**
(01/2026 – 12/2029). The responsibility for the content of this publication lies
with the authors.

**Förderhinweis:** Dieses Artefakt ist im Rahmen des Verbundprojekts **MiHUB –
Medical Informatics Hub** als Teil der **Medizininformatik-Initiative (MII)**
entstanden. Das diesem Repository zugrunde liegende Vorhaben wurde mit Mitteln des
Bundesministeriums für Forschung, Technologie und Raumfahrt (BMFTR) unter dem
Förderkennzeichen 01ZZ2506A gefördert. Die Verantwortung für den Inhalt dieser
Veröffentlichung liegt bei den Autor:innen.

<p>
  <img src="https://mihubx.de/wp-content/uploads/2025/06/BMFTR.png" width="260" alt="Gefördert durch: Bundesministerium für Forschung, Technologie und Raumfahrt">
  <img src="https://mihubx.de/wp-content/uploads/2026/01/FortschrittsHubs_rgb_mihub.png" width="200" alt="Digitale FortschrittsHubs Gesundheit – MiHUB">
</p>

- Project: <https://mihubx.de/mihub/>
- Funding record: [Förderkatalog des Bundes, FKZ 01ZZ2506A](https://foerderportal.bund.de/foekat/jsp/SucheAction.do?actionMode=view&fkz=01ZZ2506A)
- Funder: BMFTR ([ROR 04pz7b180](https://ror.org/04pz7b180))

## Maintainer, security and license

Maintained by the [Forschungsgruppe Digital Health](https://github.com/forschungsgruppe-digital-health).
Questions and bugs go to the
[issues](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues);
report vulnerabilities as described in [`SECURITY.md`](SECURITY.md).

MIT, Copyright (c) 2026 Forschungsgruppe Digital Health. See [`LICENSE`](LICENSE).
The demo and every application built on bpmn-js also fall under the
[bpmn.io license](https://bpmn.io/license/): its watermark must stay visible.
## Extensions made from this template

- [carepath4fhir](https://github.com/forschungsgruppe-digital-health/carepath4fhir)
- [sbb4fhir](https://github.com/forschungsgruppe-digital-health/sbb4fhir)
- [task4fhir](https://github.com/forschungsgruppe-digital-health/task4fhir)
- [process4fhir](https://github.com/forschungsgruppe-digital-health/process4fhir)
