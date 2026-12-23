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

The demo uses the files in `extension/`, so you see a change after a reload. It
takes the descriptors from `.bpmnlintrc`: if you rename or add one, change nothing
here. To try another diagram, change the path of `diagramXML` in
`demo/src/main.js`.

## The sample panel

Enter a category first: this creates the annotation. *Reviewed* stays disabled
until then, and an empty category is not saved, because the lint rule rejects an
annotation without one.

The `note` of the example has no field yet. Adding one is a good first exercise.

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
[how to turn it on](../docs/using-the-template.md#6-publish-the-demo).

- **A published demo is public.** Use only invented diagrams here, never real
  data.
- **The bpmn.io watermark must stay visible**, here and in every application that
  shows a diagram. The [bpmn.io license](https://bpmn.io/license/) requires it.

If you change the version of bpmn-js or of the properties panel, change it in both
`demo/package.json` and the root `package.json`
([Supported bpmn.io versions](../docs/packaging.md#supported-bpmnio-versions)).
