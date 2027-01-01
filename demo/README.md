# Demo modeler

A small [bpmn-js](https://bpmn.io) application to try the extension by hand. It is
not published as a package, and it does not decide whether the extension is
correct: `npm run validate` does.

## Run it

From the root of the repository:

```bash
npm ci
npm run demo
```

1. Open <http://localhost:5173> and select the task.
2. Edit the group *Annotation (myext)* in the properties panel.
3. Press **Download .bpmn** and look at your data in the XML.

A dev container or Codespace starts the demo by itself. If the page stays empty
after `npm ci` has finished, read `/tmp/vite-demo.log` in the container.

The demo uses the files in `extension/`, so you see a change after a reload. If you
change a lint rule, start the demo again. The demo takes the descriptors and the
rules from `.bpmnlintrc`: if you rename or add one, change nothing here. To try
another diagram, change the path of `diagramXML` in
`demo/src/main.js`.

## The sample panel

Enter a category first: this creates the annotation. *Reviewed* stays disabled
until then, and an empty category is not saved, because the lint rule rejects an
annotation without one. To remove the annotation with its notes, press
**Remove annotation**.

A good first exercise: [add the property `owner`](../extension/README.md#add-a-property),
then [show it in the panel](../extension/README.md#editor-modules).

## Findings

The list below the diagram shows what the rules in `.bpmnlintrc` report, your own
rules included, and the warnings of the import. It updates while you edit: clear the
name of the task to see a first finding. Click a finding to go to its element. If
your own rule reported it, the click also opens the field.

The list and the markers come from
[bpm-plus-diagnostics](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics).
It is a release candidate, and only the demo uses it: your extension does not depend
on it.

To do without it, run
`npm uninstall @forschungsgruppe-digital-health/bpm-plus-diagnostics -w demo`.
The demo then runs without findings.

The findings do not replace `npm run validate`, which also checks the schemas.

## Import and export status

The toolbar shows how the last import or download went. Point at the text to see
the full message with line and column. The browser console has it too.
**Load example** loads the diagram again, without your changes.

| Message | Meaning |
|---------|---------|
| `Imported, no warnings` | bpmn-js could read the file. Your data can still be [without a type](../docs/concepts.md#data-without-a-type), for example if the namespace URI is wrong. |
| `Imported with 1 warning(s): unparsable content <myext:…> detected` | bpmn-js **dropped** this element and everything in it. It is missing in the panel and in the next download. |
| `Import failed: …` | bpmn-js could not read the diagram. |
| `Export failed: no namespace uri given for prefix <ns0>` | Nothing was downloaded. Usually the diagram uses the prefix `myext` with another URI than the descriptor. Correct the URI in the diagram. |

## Before you publish it

You can put the demo on GitHub Pages:
[how to turn it on](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#6-publish-the-demo).

- **A published demo is public.** Use only invented diagrams here, never real
  data.
- **The bpmn.io watermark must stay visible**, here and in every application that
  shows a diagram. The [bpmn.io license](https://bpmn.io/license/) requires it.

If you change the version of bpmn-js or of the properties panel, change it in both
`demo/package.json` and the root `package.json`
([Supported bpmn.io versions](../docs/packaging.md#supported-bpmnio-versions)).
