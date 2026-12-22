# Concepts — what a BPMN extension is and how the pieces fit together

A primer for anyone new to the [bpmn.io](https://bpmn.io) stack. If you already
know bpmn-js and bpmn-moddle, the root [`README.md`](../README.md) is enough —
start there. This page fills in the background the README assumes.

---

## 1. Why extensions exist

[BPMN 2.0](https://www.omg.org/spec/BPMN/2.0.2/) is an OMG standard with a fixed
vocabulary: tasks, events, gateways, sequence flows, lanes, and so on. That
vocabulary is deliberately closed — a `bpmn:task` means the same thing
everywhere, which is what makes diagrams portable between tools.

But real projects need to attach data the standard never anticipated: a review
status, a clinical code, a cost estimate, an SLA. BPMN 2.0 plans for exactly
this with an **extension mechanism**. Every BPMN element can carry a
`<bpmn:extensionElements>` container, and inside it you may place **any
well-formed XML in your own namespace**:

```xml
<bpmn:task id="Task_1" name="Reviewed task">
  <bpmn:extensionElements>
    <myext:annotation category="quality" reviewed="true">
      <myext:note author="example">Looks good.</myext:note>
    </myext:annotation>
  </bpmn:extensionElements>
</bpmn:task>
```

Two rules make this safe:

- **Your data lives in your own namespace** (`myext:`, bound to a URI you own) —
  never under `bpmn:`. A tool that doesn't know your extension simply ignores
  the foreign-namespace content and the rest of the diagram still works.
- **The standard XSD does not police your data.** The schema declares
  `extensionElements` with `processContents="lax"`, which tells an XML validator
  "validate this child only if you happen to have its schema; otherwise accept
  it." So a stock BPMN validator will *never* reject — or check — your custom
  content. Establishing that your data is correct is *your* job, and that is
  what this template automates.

A "BPMN extension" in the bpmn.io sense is therefore the bundle of artifacts
that **define, validate, and (optionally) edit** that namespaced data.

### What the OMG spec says about this

The OMG BPMN 2.0 specification builds this escape hatch in deliberately (its
*Extensibility* section, 8.2.3). Two consequences matter here.

**A formal extension model, but no required XSD.** The spec defines four
meta-model classes for describing extension data — `Extension`,
`ExtensionDefinition`, `ExtensionAttributeDefinition`, and
`ExtensionAttributeValue` — but that description is *not* an XML Schema, and the
spec does not require you to publish one. In the interchange schema the
container is declared to accept anything from a foreign namespace, **unchecked**:

```xml
<!-- BPMN 2.0 Semantic.xsd -->
<xsd:complexType name="tExtensionElements">
  <xsd:sequence>
    <xsd:any namespace="##other" processContents="lax"
             minOccurs="0" maxOccurs="unbounded"/>
  </xsd:sequence>
</xsd:complexType>
```

`tBaseElement` likewise permits `<xsd:anyAttribute namespace="##other"
processContents="lax"/>`. `##other` means "any namespace except BPMN's own";
`processContents="lax"` means "validate against a declaration **only if** the
processor has one for that element or attribute, otherwise accept without
error." So a standard BPMN validator neither needs nor checks a schema for your
extension — which is precisely **why no XSD is required** for a custom
extension.

**Conformance treats extensions as optional and non-binding.** A conformant
tool *may ignore* any extension — the `Extension` class's `mustUnderstand` flag
defaults to `false` — and an extension *must not contradict the semantics of any
BPMN element*; it may add data, never redefine the standard. The OMG publishes
the XSDs but **no normative conformance test suite or CLI** that validates
extension content: establishing that correctness is the extension author's job.
In this template that job is done by the **moddle round-trip** and the
**bpmnlint plugin**, exactly as Section 3 describes.

---

## 2. The bpmn.io toolchain — who does what

The bpmn.io project is a family of small, composable libraries. You rarely touch
all of them, but it helps to know the layers:

| Library | Layer | Role | Where it appears in this repo |
|---------|-------|------|-------------------------------|
| **[diagram-js](https://github.com/bpmn-io/diagram-js)** | foundation | Generic diagram rendering & interaction engine (shapes, canvas, events). BPMN-agnostic. | A `peerDependency`, although the sample `extension/src/` does not import it; [Peer dependencies](#peer-dependencies) explains why it stays. |
| **[bpmn-js](https://github.com/bpmn-io/bpmn-js)** | editor/viewer | The BPMN modeler/viewer built on diagram-js. Renders a `.bpmn` file as an editable diagram. | A `peerDependency`; your optional `extension/src/` modules plug into it via `additionalModules`. |
| **[moddle](https://github.com/bpmn-io/moddle)** | meta-model | A library for describing a data model in JSON and mapping it to/from objects. The generic engine. | Indirect — the engine underneath bpmn-moddle. |
| **[bpmn-moddle](https://github.com/bpmn-io/bpmn-moddle)** | meta-model (BPMN) | moddle pre-loaded with the BPMN 2.0 model. Reads BPMN XML into JS objects (`fromXML`) and writes them back (`toXML`). Accepts **extra descriptors** so it understands *your* namespace too. | `tools/moddle-roundtrip.mjs` registers the descriptors that `.bpmnlintrc` lists and round-trips every example, or the diagrams you name (`npm run roundtrip -- <file>`). |
| **[bpmnlint](https://github.com/bpmn-io/bpmnlint)** | linter | Rule engine that walks the parsed model and reports violations. Ships `recommended` rules; accepts custom **plugins** and **moddleExtensions** (the latter from bpmnlint 11.5). | `extension/lint/bpmnlint-plugin-myext/` (published as `bpmnlint-plugin-myext`) + `.bpmnlintrc`. |
| **[properties-panel](https://github.com/bpmn-io/properties-panel)** + **[bpmn-js-properties-panel](https://github.com/bpmn-io/bpmn-js-properties-panel)** | editor UI | The properties-panel framework (form entries) and its bpmn-js integration — where custom form controls for your data live. | **Optional** peer deps. Only the separate `bpmn-js-my-extension/properties-panel` entry point (`extension/src/properties-panel.js` with the sample `MyExtPropertiesProvider.js`) imports them, never the main entry; exercised in `demo/`. |

The key idea: **bpmn-moddle is the read/write layer, bpmn-js is the UI layer, and
bpmnlint is the rules layer.** Your extension teaches each of them about your
data — but only the read/write layer (the moddle descriptor) is mandatory.

### Peer dependencies

The package declares the bpmn.io UI libraries as `peerDependencies`, never as
`dependencies`. The consumer's application installs bpmn-js once, and the
extension's editor module has to plug into that copy instead of bringing its
own.

- **bpmn-js** — `extension/src/` imports from it (`bpmn-js/lib/util/ModelUtil`)
  and is loaded into a bpmn-js `Modeler` through `additionalModules`.
- **diagram-js** — the sample `extension/src/` does not import it, and it stays
  a peer on purpose. bpmn-js is built on diagram-js, and a bpmn-js module
  (`__init__`, `['type', Fn]`, `$inject`) is a diagram-js module. Editor code
  beyond the properties panel imports diagram-js directly: a custom renderer
  extends `diagram-js/lib/draw/BaseRenderer`, modeling rules extend
  `diagram-js/lib/features/rules/RuleProvider`, a command interceptor extends
  `diagram-js/lib/command/CommandInterceptor`. Those imports have to resolve to
  the diagram-js that bpmn-js runs on. Declaring the peer up front follows the
  bpmn.io convention (bpmn-js-properties-panel declares `diagram-js` as a peer
  too), which the naming rules in the
  [README](../README.md#versioning--publishing) and the `bpmn-naming-publishing`
  skill require (`npm run conventions` fails without the peer), and lets you
  add such imports without changing the package contract. Keep its floor in
  step with bpmn-js: bpmn-js 17 depends on diagram-js 14 and bpmn-js 18 on
  diagram-js 15, so `bpmn-js >=17` pairs with `diagram-js >=14`.
- **@bpmn-io/properties-panel** and **bpmn-js-properties-panel** — the sample
  `MyExtPropertiesProvider.js` imports both. They are **optional** peers
  (`peerDependenciesMeta`) because only the `./properties-panel` entry point
  (`extension/src/properties-panel.js`) loads that provider; an application
  without a properties panel uses the main entry and never installs them. That
  holds only while the main entry (`extension/src/index.js`) imports neither:
  npm does not install optional peers, and a bundler fails on the first import
  of a missing one. `npm run package:smoke` bundles the main entry from the
  packed package without them, and `npm run conventions` fails if a shipped
  script imports either package without a peer declaration. The
  `@bpmn-io/properties-panel` floor (`>=3.2`) is the lowest version that any
  bpmn-js-properties-panel 5.x accepts: 5.0.0 peer-requires `>= 3.2`. Later
  5.x releases require more, and npm checks their own peer range on install.

Every peer is also a root `devDependency` (the usual peer-plus-dev pattern),
with the same range `demo/package.json` uses where the demo lists it, so
`npm install` puts one copy in the root `node_modules/` that both
`extension/src/` and `demo/` resolve. Those ranges are the versions the repo
installs, builds the demo with and lets you try by hand; the lower floors of
the peer ranges are declared but not built or tested. The README lists both
under [Versioning & publishing](../README.md#versioning--publishing).

---

## 3. Two schemas, two scopes — XSD vs. the moddle descriptor

The single most common point of confusion is the relationship between the
**BPMN20.xsd** and your **moddle descriptor**. They are both "schemas," but they
cover *different parts of the file*:

- **`BPMN20.xsd`** is the official XML Schema for the BPMN **core** — `bpmn:`
  elements only. The template runs it via `xmllint` (`npm run xsd`) to prove
  your example diagrams are structurally valid BPMN. Because of
  `processContents="lax"`, it stops at the boundary of `extensionElements`.
- **The moddle descriptor** (`extension/model/myExtension.json`) is effectively
  *the schema for your extension data*. It declares your namespace, prefix, and
  the typed shape of each custom element (which attributes, which child
  elements, which are repeatable). bpmn-moddle uses it to parse and serialise
  your data; bpmnlint uses it to recognise your types.

So the two schemas are complementary, not competing:

> **XSD ⇒ "is the BPMN core well-formed?" · moddle descriptor ⇒ "is my custom
> data well-shaped?"** Neither one validates the other's territory. "XSD passed"
> never means "the extension is valid."

What about *semantic* constraints the moddle descriptor can't express — e.g.
"every annotation **must** have a category"? Shape is structural; "must" is a
rule. Those go in the **bpmnlint plugin**. That is the whole reason the plugin
exists.

### The generated extension XSD

The BPMN standard does not require an XSD for your extension (Section 1 explains
why — `lax`), and bpmn.io tooling never reads one. This template generates one
anyway and makes it part of the gate, because it pays off:

- **XSD-native consumers** that validate BPMN with XML-Schema tooling (Java/.NET/
  `lxml`/`xmllint`, an ESB, a document-validation gate) and don't run the
  bpmn.io/JS stack get a schema for your data, shipped in the package.
- **A stricter structural gate** than moddle's permissive parse: moddle
  silently reads `reviewed="maybe"` as `false` and only warns about typo'd
  attributes; an XSD rejects both.
- **A formal, language-agnostic contract** to publish alongside the descriptor.

The XSD is never written by hand: `npm run xsd:gen` **derives** it from the
moddle descriptor (`tools/moddle-to-xsd.mjs`), so the descriptor stays the
single source of truth. `npm run xsd:gen:check` fails when the committed XSD is
stale, when xmllint cannot compile it, and, through `--strict`, on any generator
warning: the generator covers a subset of the descriptor format (listed at the
top of the script) and warns about features it cannot express. Child elements
may appear in any order, as moddle reads them, so the XSD enforces neither the
descriptor order nor how often a single-valued child occurs. `npm run xsd:ext`
validates the examples against `BPMN20.xsd` **and** the generated XSD together,
using a small *driver schema* that imports both — the stock `BPMN20.xsd` is
never modified. Because BPMN20.xsd's wildcards are `lax`, the validator checks
an extension element or attribute only if it holds a declaration for that very
name. A misspelled `<myext:annotationn>`, or an undeclared `myext:prio` attribute on a
task, is skipped rather than rejected, even with the extension schema loaded.
So `xsd:ext` also fails on every element and attribute in the extension
namespace that the XSD does not declare. Self-checks prove that the gate is
engaged: the driver schema must compile, a canary with an error only the
extension XSD can find must be rejected (else the schema is not applied), and a
canary with an undeclared element and attribute must fail. A failing self-check
prints xmllint's own message. If the XSD declares nothing a canary can break
(e.g. only `extends` attributes of type `String`), nothing can prove that the
schema is applied: that check is skipped with a loud warning. Even then the
XSD covers **structure only** — the semantic rules stay in the lint plugin.

Both checks run in `npm run validate` and in CI, so regenerate and commit the
XSD whenever you change the descriptor.

---

## 4. How it all fits together at runtime

When a `.bpmn` file is loaded, edited, and saved, the data flows like this — and
each validation tool inspects a different stage:

```mermaid
flowchart LR
  XML[".bpmn file<br/>XML on disk"]
  OBJ["In-memory model<br/>JS objects"]
  UI["bpmn-js<br/>editor / viewer"]

  XML -->|"fromXML — your descriptor registered"| OBJ
  OBJ -->|"toXML"| XML
  OBJ <-->|"render / edit"| UI

  XSD["xmllint + BPMN20.xsd"] -. "checks core structure" .-> XML
  RT["round-trip tool"] -. "checks your data parses + serialises unchanged" .-> OBJ
  LINT["bpmnlint + your plugin"] -. "checks your data's semantics" .-> OBJ
```

- **bpmn-moddle** turns XML into objects and back. With your descriptor
  registered, your `myext:` data becomes typed objects (`myext:Annotation`).
  Without it, or when a diagram binds the data to a namespace URI the
  descriptor does not declare (e.g. another format version such as `…/2.0`),
  the data is **not** dropped: bpmn-moddle keeps it as untyped *generic*
  elements and writes it back on save. Nothing typed sees it, though: the
  properties panel cannot bind it, and lint rules that match your types skip
  it, so the diagram would lint clean although nothing checked its data. The
  plugin's `myext/no-unrecognized-extension-elements` rule closes that gap by
  reporting every generic element in your namespace. (One variant does not
  even save: a diagram that binds the `myext` prefix itself to another URI
  while the descriptor is registered imports without a warning, but
  bpmn-moddle 10.4's `toXML` then throws
  `no namespace uri given for prefix <ns0>`.) The **round-trip tool** registers
  the descriptor and asserts that the data survives the trip without a warning
  and that no value changes on the way: moddle converts attribute text to the
  descriptor's types without a warning (a `Boolean` is `true` only for exactly
  `"true"`, so `"1"` becomes `false`), and the tool fails on every such lossy
  conversion.
- **bpmn-js** (optional) lets a human render and edit those objects. Your
  `extension/src/` modules decide how your data is shown and changed.
- **bpmnlint** runs your rules over the parsed objects to enforce semantics.
- **xmllint + BPMN20.xsd** independently confirm the surrounding BPMN core is
  standard-conformant.

The deterministic tools — not any reading of the diagram — make the pass/fail
call. See [`README.md`](../README.md) for the exact commands and the CI wiring.

### Wiring it into a modeler — `moddleExtensions` vs `additionalModules`

A consumer plugs your extension into a bpmn-js `Modeler` (or `Viewer`) through
two separate slots, and the distinction *is* the mental model:

- **`moddleExtensions: { myext: <descriptor> }`** — the **data layer**. Registers
  your moddle descriptor so bpmn-moddle can read and write your `myext:` data.
  **Required**: without it, your custom data still loads and is written back
  on save, but only as untyped generic elements. The properties-panel group
  cannot bind them, so the data cannot be edited, and your lint rules do not
  match them. bpmnlint needs the same registration (`moddleExtensions` in
  `.bpmnlintrc`); without it, `myext/no-unrecognized-extension-elements`
  reports the untyped data, so the lint fails instead of passing silently.
- **`additionalModules: [ MyExtPropertiesPanelModule ]`** — the **UI layer**.
  Injects your optional `extension/src/` bpmn-js modules. **Optional**: they
  only change the editing experience; the data is valid and round-trips with
  or without them. The package publishes two:
  - the core module (`bpmn-js-my-extension`, `extension/src/index.js`) for
    behaviour that needs only bpmn-js and diagram-js: a custom renderer,
    palette entries, modeling rules, … (empty in the sample);
  - the properties-panel module (`bpmn-js-my-extension/properties-panel`,
    `extension/src/properties-panel.js`), the sample properties-panel group.
    It depends on the core module, so adding it alone is enough.

So the descriptor (`bpmn-js-my-extension/moddle`) goes in one slot (so the data
is *understood*) and an editor module in the other (so the data is
*editable*). The README's
[Consuming the extension](../README.md#consuming-the-extension) lists every
import path. The [`demo/`](../demo/) playground is a runnable instance of the
diagram above: it constructs a `Modeler` with **both** slots wired to the real
`extension/` artifacts, so you can watch your data flow from XML → objects →
editor and back. See [`demo/README.md`](../demo/README.md).

---

## 5. Glossary

| Term | Meaning |
|------|---------|
| **BPMN 2.0** | The OMG Business Process Model and Notation standard; the closed core vocabulary and the XML serialisation your diagrams use. |
| **bpmn.io** | The open-source project (by Camunda) providing bpmn-js, bpmn-moddle, bpmnlint, diagram-js, and friends. |
| **diagram-js** | The generic, BPMN-agnostic diagramming engine bpmn-js is built on. |
| **bpmn-js** | The BPMN modeler/viewer — the thing that draws and edits the diagram. |
| **moddle** | A library for defining a data model in JSON and binding it to objects. |
| **bpmn-moddle** | moddle loaded with the BPMN model; reads/writes BPMN XML (`fromXML` / `toXML`) and accepts your extension descriptor. |
| **moddle descriptor** | The JSON file (`extension/model/*.json`) that declares your namespace, prefix, and typed element shapes. The required core of an extension. |
| **descriptor type** | One entry in the descriptor's `types` array — a custom element (e.g. `Annotation`) with its `properties`. |
| **`superClass: ["Element"]`** | Marks a descriptor type as something that can live under `extensionElements`. |
| **`isAttr` / `isMany` / `isBody`** | Property flags: XML attribute / repeatable child element / element text content. |
| **`xml.tagAlias: "lowerCase"`** | Descriptor setting that writes each type as an XML element starting with a lowercase letter (type `Annotation` → `<myext:annotation>`). Without it, element names must equal the type names. |
| **descriptor `version`** | The package release version, kept in sync by Release Please and checked against the other release files by `npm run versions`. moddle ignores it, and it is not the data-format version in the namespace URI. |
| **bpmnlint** | The BPMN linter; runs `recommended` plus your plugin's rules over the parsed model. |
| **lint plugin** | A package (`bpmnlint-plugin-*`) of custom rules enforcing semantics the descriptor and XSD cannot express. |
| **generic element** | What bpmn-moddle makes of an element it has no descriptor type for, e.g. `myext:` data when the descriptor is not registered or the namespace URI differs: kept and written back, but untyped (`$descriptor.isGeneric`), so type checks such as `is(element, 'myext:Annotation')` miss it. `myext/no-unrecognized-extension-elements` reports it. |
| **`extensionElements`** | The standard BPMN container under any element that holds foreign-namespace custom data. |
| **namespace / prefix / URI** | Your data lives in its own XML namespace, identified by a stable URI you own and referenced via a short prefix (here `myext`). |
| **`processContents="lax"`** | The XSD setting on `extensionElements` that makes a validator skip (rather than reject) content it has no declaration for — why the XSD never checks your data. |
| **round-trip** | Parsing XML to objects and serialising back; proves your data is understood and lossless. |
| **XSD (BPMN20.xsd)** | The official XML Schema for the BPMN core; validates `bpmn:` structure only. |
| **DI / `bpmndi` / `dc` / `di`** | Diagram Interchange — the standard namespaces that store shape positions and waypoints (the visual layout), separate from the semantic model. |

---

## 6. Further reading

**Building a bpmn.io extension — the canonical examples:**

- [bpmn-js-examples](https://github.com/bpmn-io/bpmn-js-examples) — the official
  example collection. The ones that map directly onto this template:
  - [custom-meta-model](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-meta-model) — defining a moddle model extension (the descriptor side).
  - [properties-panel-extension](https://github.com/bpmn-io/bpmn-js-examples/tree/main/properties-panel-extension) — adding a custom properties-panel group (the pattern `extension/src/MyExtPropertiesProvider.js` follows).
  - [custom-elements](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-elements) and [custom-modeling-rules](https://github.com/bpmn-io/bpmn-js-examples/tree/main/custom-modeling-rules) — custom rendering and modeling rules for `extension/src/`.
- [bpmnlint-plugin-example](https://github.com/bpmn-io/bpmnlint-plugin-example) — how to define, test, and consume custom lint rules (scaffold one with `npm init bpmnlint-plugin`).

**The libraries (APIs & sources):**

- [bpmn-js](https://github.com/bpmn-io/bpmn-js) · [diagram-js](https://github.com/bpmn-io/diagram-js) · [bpmn-moddle](https://github.com/bpmn-io/bpmn-moddle) · [moddle](https://github.com/bpmn-io/moddle)
- [@bpmn-io/properties-panel](https://github.com/bpmn-io/properties-panel) · [bpmn-js-properties-panel](https://github.com/bpmn-io/bpmn-js-properties-panel) · [bpmnlint](https://github.com/bpmn-io/bpmnlint)

**The standard:**

- [BPMN 2.0.2 specification (OMG)](https://www.omg.org/spec/BPMN/2.0.2/) — the extensibility mechanism is §8.2.3 (see [Section 1](#1-why-extensions-exist)).

---

New to the workflow next? Go back to [`README.md`](../README.md) →
**Using the template**.
