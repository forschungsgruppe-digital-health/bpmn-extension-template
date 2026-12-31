# Concepts

For everyone who is new to [bpmn.io](https://bpmn.io): what an extension is, which
library does what, and what each check can and cannot see. You only need to know
BPMN a little.

## Why extensions exist

[BPMN 2.0](https://www.omg.org/spec/BPMN/2.0.2/) has a fixed vocabulary: tasks,
events, gateways and so on. A `bpmn:task` means the same in every tool, so you
can exchange diagrams.

Projects often need more, such as a review status or a cost estimate. The
standard has a place for it. Every BPMN element can have
`bpmn:extensionElements`, and inside you put XML of your own:

```xml
<bpmn:task id="Task_1" name="Reviewed task">
  <bpmn:extensionElements>
    <myext:annotation category="quality" reviewed="true">
      <myext:note author="example">Looks good.</myext:note>
    </myext:annotation>
  </bpmn:extensionElements>
</bpmn:task>
```

Your data has its own *namespace*: a URI that you own, and a short prefix for it,
here `myext`. Never put your data under `bpmn:`, and never let it contradict what
a BPMN element means. A tool that does not know your extension may ignore the
data and still read the rest of the diagram.

An *extension* is everything that defines, checks and edits this data.

**The official schema does not check your data.** BPMN comes with an XML schema
(XSD): a file that says which elements and attributes are allowed. For
`extensionElements` it says `processContents="lax"`, which tells a validator to
skip everything it has no schema for. So "XSD passed" never means "extension
valid". The OMG, which publishes BPMN, requires no schema for an extension and
offers no tool to test one. This template therefore brings its own checks.

## Which library does what

| Library | What it does | In this repository |
|---------|--------------|--------------------|
| [moddle](https://github.com/bpmn-io/moddle) | Describes data in a JSON file, the *descriptor*, and turns XML into JavaScript objects with it | works inside bpmn-moddle |
| [bpmn-moddle](https://github.com/bpmn-io/bpmn-moddle) | moddle with the BPMN data model. Reads a diagram, writes it back, and accepts your descriptor too | `extension/model/` |
| [bpmnlint](https://github.com/bpmn-io/bpmnlint) | Checks the objects against rules. A *plugin* adds rules of your own | `extension/lint/`, `.bpmnlintrc` |
| [diagram-js](https://github.com/bpmn-io/diagram-js) | Draws and edits diagrams of any kind, without knowing BPMN | works inside bpmn-js |
| [bpmn-js](https://github.com/bpmn-io/bpmn-js) | The BPMN viewer and modeler, built on diagram-js and bpmn-moddle | `extension/src/`, `demo/` |
| [properties-panel](https://github.com/bpmn-io/properties-panel), [bpmn-js-properties-panel](https://github.com/bpmn-io/bpmn-js-properties-panel) | The form next to the diagram, where people edit an element | `extension/src/properties-panel.js` |

In short: bpmn-moddle reads and writes, bpmn-js shows and edits, bpmnlint checks.
You teach each of them about your data. Only the descriptor is required.

## From the file to the editor

```mermaid
flowchart LR
  XML[".bpmn file"]
  OBJ["JavaScript objects"]
  UI["Viewer or modeler"]

  XML -->|"bpmn-moddle reads"| OBJ
  OBJ -->|"bpmn-moddle writes"| XML
  OBJ <-->|"bpmn-js"| UI
```

The schemas check the file, bpmnlint checks the objects. The round-trip checks
both arrows between them: it loads a diagram, saves it and loads it again.

### Data without a type

With your descriptor, `<myext:annotation>` becomes an object of the type
`myext:Annotation`. Without it, it becomes a *generic element*. The same happens
if a diagram uses another namespace URI, for example one that ends in `/2.0`.

A generic element is kept when a diagram is loaded and saved, and there is no
warning. But the properties panel cannot edit it, and lint rules for your types
skip it, so its errors stay hidden. The rule
`myext/no-unrecognized-extension-elements` is there to report it: never switch it
off.

"Kept" means loading and saving. When someone copies and pastes an element or
changes its type, bpmn-js leaves out generic elements and attributes without a
type, without a message. The core module of the extension copies them too, so
[add it to every modeler](usage.md#add-it-to-a-modeler). Two gaps stay: a paste
through the system clipboard, as `bpmn-js-native-copy-paste` does it between
browser tabs, still loses this data, and a change of type leaves out an
attribute whose name the new type declares itself.

If a diagram gives the prefix `myext` itself to another URI, it loads without a
warning too. With an element of yours in it, it then
[cannot be saved](../demo/README.md#import-and-export-status). If it has only
attributes of yours on BPMN elements, such as `myext:priority`, it can be saved, but
these attributes are lost without a message. No lint rule reports that.

### Wiring it into a modeler — `moddleExtensions` vs `additionalModules`

An application gives your extension to bpmn-js in two places:

- **`moddleExtensions`** takes the descriptor, so that bpmn-js understands your
  data. This is required. bpmnlint needs the same entry in `.bpmnlintrc`.
- **`additionalModules`** takes your editor modules. They change how people see
  and edit the data. This is optional: without them, the data is still loaded,
  saved and valid.

[Using the extension](usage.md#add-it-to-a-modeler) has the code, and the
[demo](../demo/README.md) uses both.

## What each check sees

| Check | Sees | Does not see |
|-------|------|--------------|
| `BPMN20.xsd`, the official schema (`npm run xsd`) | the BPMN elements | your data |
| Descriptor, through the round-trip (`npm run roundtrip`) | whether your data fits the descriptor and stays the same after loading and saving | whether something is missing |
| Extension schema (`npm run xsd:ext`) | the BPMN elements, and the names, structure and value types of your data | [some things](#the-generated-extension-xsd), such as a missing attribute |
| Lint plugin (`npm run lint:valid`) | what you write a rule for, such as "every annotation has a category" | everything without a rule |

An annotation without a category shows the difference: it passes the first three,
and only the lint rule reports it. How to run the checks, also on your own
diagrams, is under [Validation pipeline](validation.md).

### Values that change without a warning

moddle changes some values while it reads them, and says nothing:

- A `Boolean` is true only if the text is exactly `true`. `1`, `TRUE` and `maybe`
  all become `false`.
- An `Integer` or `Real` that is not a number becomes `NaN`. An `Integer` of
  `3.7` becomes `3`.
- If a child element may occur only once but occurs more often, only the last one
  is kept.

If someone then saves the diagram, the original value is lost.
`npm run roundtrip` fails on each of these in your data. An application does not
notice them.

### The generated extension XSD

`npm run xsd:gen` makes a schema for your data from the descriptor:
`extension/model/*.xsd`. BPMN does not ask for one, and no bpmn.io library reads
it. It is there for two reasons:

- Programs that only know XML schemas, for example in Java or .NET, can check your
  data. The package contains the file.
- It is stricter than moddle. It rejects `reviewed="maybe"`, which moddle reads as
  `false`, and a misspelled attribute, for which moddle only gives a warning.

It covers the structure only. It does **not** check

- whether an attribute that your rules require is there,
- the order of child elements, or how often one occurs that may occur only once,
- whether a `Real` is too large, such as `1e400`.

Outside this repository there is one more gap. A validator still skips an element
that the schema does not contain, such as `<myext:annotationn>` with a typo.
`npm run xsd:ext` reports it, a plain validator does not.

Never edit the XSD. Change the descriptor, run `npm run xsd:gen` and commit both.

## Changing the data format later

After the first release, two versions of your extension meet each other's files.
An older installation opens a diagram from a newer one, and the other way round.
Some changes then lose data or change what a stored file means. You cannot repair
that later, because the older versions are already in use.

Measured with the descriptor of this template and bpmn-moddle 10. First, an
**older installation** loads and saves a diagram from a newer version:

| The newer version added | Warning on load | After saving |
|-------------------------|-----------------|--------------|
| an attribute on `myext:annotation` | `unknown attribute` | kept |
| a child element in `myext:annotation` | `unparsable content` | gone |
| another `myext:` element directly in `extensionElements` | `unparsable content` | gone |
| an element in a new namespace of its own, directly in `extensionElements` | none | kept, with its children |
| the same element inside `myext:annotation` | `unparsable content` | gone |

`npm run roundtrip` and `npm run xsd:ext` of the older version pass only the
fourth and fail on the others. "Kept" is what loading and saving do; for copying,
see [Data without a type](#data-without-a-type).

Then a **newer installation** loads a diagram from an older version:

| The newer version | Effect |
|-------------------|--------|
| renamed the attribute `category` to `kind`, or removed it | Warning `unknown attribute`. `kind` is empty. The old `category` stays in the file, but nothing reads it. |
| renamed or removed a type | Warning `unparsable content`. The element is gone after saving. |
| changed the default of `reviewed` to `true` | No warning. Every annotation without the attribute now counts as reviewed. |

The last row also hits values that someone set on purpose. moddle does not write
a value that equals the default, so `reviewed="false"` is missing after saving
and a new default of `true` takes its place.

The rules that follow from this:

- **Safe for bpmn.io consumers:** add an optional attribute without a default.
  Older installations warn and keep it, on copying only with the
  [core module](#data-without-a-type). Consumers that validate with your older
  XSD must update it first.
- **Not safe:** add a child element to a type, add a type, rename or remove a
  type or property, or change a default. Older installations drop the element,
  or stored files change their meaning.
- **Need more structure later?** Put it in a new element with its own namespace,
  next to the existing one in `extensionElements`. Do not nest it. It needs a
  descriptor of its own to be more than [data without a type](#data-without-a-type).
- **Before the first release all of this is free.** Decide now which parts may
  need child elements.

If none of this fits, break the format on purpose: a new namespace `uri`
([ADR-0001](adr/0001-versioning-and-release-please.md)).

## Peer dependencies

An application already has bpmn-js, and your editor code must use that copy, not
bring a second one. So the package lists the bpmn.io libraries as
`peerDependencies`: the application installs them.

- **diagram-js is a peer although the sample does not import it.** Your own
  renderer or modeling rules will import it, and they must get the copy that
  bpmn-js uses.
- **The two properties-panel packages are optional peers.** npm does not install
  those by itself, so an application without a properties panel does not have
  them. Import them only behind `extension/src/properties-panel.js`. If the main
  entry, `index.js`, imported them, such an application could not be built.

[Supported bpmn.io versions](packaging.md#supported-bpmnio-versions) lists which
versions belong together, and how to raise one.

## Glossary

| Term | Meaning |
|------|---------|
| Descriptor type | One entry under `types` in the descriptor, such as `Annotation`: an element and its properties. [Descriptor conventions](../extension/README.md#descriptor-conventions) explains the settings. |
| DI (`bpmndi`, `dc`, `di`) | Diagram Interchange: the part of a file that stores positions and lines, not meaning. |
| Release version | `version` in the descriptor, the same as the version of the package. moddle ignores it. |
| Data-format version | The end of the namespace URI, `/1.0`. It changes only if you break the format on purpose. |

## Further reading

Examples from bpmn.io that match the parts of this template:

- [custom-meta-model](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-meta-model):
  a descriptor
- [bpmnlint-plugin-example](https://github.com/bpmn-io/bpmnlint-plugin-example):
  lint rules and their tests
- [properties-panel-extension](https://github.com/bpmn-io/bpmn-js-examples/tree/main/properties-panel-extension):
  a group in the properties panel, the model for the sample here
- [custom-elements](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-elements)
  and
  [custom-modeling-rules](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-modeling-rules):
  drawing and modeling rules

Next: [Using the template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md).
