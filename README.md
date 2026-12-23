# BPMN Extension Template

[![CI](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/actions/workflows/validate.yml?query=branch%3Amain)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A GitHub template repository for building, validating and publishing your own
**custom BPMN 2.0 / [bpmn.io](https://bpmn.io) extension**. It ships a working
example extension, positive and negative fixtures, deterministic checks, a demo
modeler, agent skills and CI, so conformance is enforced from the first commit.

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
| take over later changes of the template | [Getting later template changes](docs/using-the-template.md#getting-later-template-changes) |

## What an extension consists of

Only the first part is required; add the others as you need them.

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

Each check covers another part of the file. The official BPMN schema never looks
at your data, so "XSD passed" does not mean "extension valid":

```mermaid
flowchart TB
  subgraph AUTHOR["What you author — extension/"]
    M["Moddle descriptor<br/>model/*.json (required)"]
    L["bpmnlint plugin<br/>lint/ (recommended)"]
    S["bpmn-js modules<br/>src/ (optional)"]
  end

  subgraph FILE["A .bpmn diagram"]
    C["BPMN core elements<br/>bpmn: namespace"]
    E["Your data under extensionElements<br/>myext: namespace"]
  end

  M -->|"defines the shape of"| E
  L -->|"validates semantics of"| E
  S -->|"renders / edits"| E

  C -->|"checked by"| XSD["BPMN20.xsd<br/>(core only)"]
  E -.->|"NOT covered — processContents=lax"| XSD
  E -->|"checked by"| RT["moddle round-trip"]
```

## Try it locally

You need Node.js 22.12 or later, and `xmllint` and `bash` for the checks
([details](docs/using-the-template.md#prerequisites)). The dev container has all
of them.

```bash
npm ci
npm run demo
npm run validate
```

`npm run demo` serves the demo modeler at <http://localhost:5173>;
`npm run validate` runs every check, the same gate CI runs.

## What is in the repository

| Path | Content |
|------|---------|
| [`extension/`](extension/README.md) | The extension: this is where your code goes |
| [`examples/`](docs/validation.md#fixtures) | Valid diagrams, and invalid ones that each break exactly one rule |
| [`demo/`](demo/README.md) | The demo modeler, not published |
| `tools/` | The checks; their exit code decides |
| [`skills/`](skills/README.md) | Skills for coding agents (Claude Code, Codex and others); [`AGENTS.md`](AGENTS.md) holds their project rules |
| `.github/` | [CI, release and publishing workflows](docs/continuous-integration.md) |
| `docs/` | [Concepts](docs/concepts.md), [using the template](docs/using-the-template.md), [validation](docs/validation.md), [using the extension](docs/usage.md), [packages and packaging rules](docs/packaging.md), [continuous integration](docs/continuous-integration.md), [releasing](docs/releasing.md), [publishing](docs/publishing.md), [every file explained](docs/repository-layout.md), [decision records](docs/adr/) |

## Maintainer, security and license

Maintained by the [Forschungsgruppe Digital Health](https://github.com/forschungsgruppe-digital-health).
Questions and bugs go to the
[issues](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/issues);
report vulnerabilities as described in [`SECURITY.md`](SECURITY.md).

MIT, Copyright (c) 2026 Forschungsgruppe Digital Health. See [`LICENSE`](LICENSE).
The demo and every application built on bpmn-js also fall under the
[bpmn.io license](https://bpmn.io/license/): its watermark must stay visible.
