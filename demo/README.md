# Modeling playground (demo)

An interactive [bpmn-js](https://bpmn.io) modeler for **trying your extension by
hand** — open a diagram, select the task, edit the `Annotation (myext)` group in
the properties panel, and download the resulting XML to see your custom data.

This is a **private, non-published** workspace (it is not in the npm package's
`files`). It exists to demonstrate and manually test the extension; the
deterministic checks in the repo root (`npm run validate`) remain the source of
truth for pass/fail. One of them is this app's production build
(`npm run demo:build`): it bundles `extension/src/` from source against the
real bpmn-js stack, so a build failure here fails the gate.
`npm run package:smoke` bundles the packed package's entry points the way a
consumer does.

## What it wires up

It instantiates a bpmn-js `Modeler` with the **real** repo artifacts — no copies:

- `moddleExtensions: { myext: <descriptor> }` — every descriptor that
  `../.bpmnlintrc` registers under `moddleExtensions` (in the template
  `../extension/model/myExtension.json`), imported as the virtual module
  `virtual:moddle-extensions` that `vite.config.js` builds from that list with
  `tools/lib/config.mjs`. It is the same list bpmnlint and every check read, so
  a renamed, moved or added descriptor needs no change in `demo/`; a broken
  entry stops the dev server and the build with the problem it found.
- `additionalModules: [ …, myExtPropertiesPanelModule ]` — `../extension/src/properties-panel.js` (the sample properties-panel group; it pulls in the core module `../extension/src/index.js`)
- seed diagram — `../examples/valid/minimal-valid.bpmn` (imported via `?raw`)

So whatever you change in `extension/` is reflected here on the next reload.
The demo imports these files by relative path. An application imports the same
files through the package's entry points (`bpmn-js-my-extension/properties-panel`,
`bpmn-js-my-extension/moddle`; see "Consuming the extension" in the root
[`README.md`](../README.md#consuming-the-extension)), which
`npm run package:smoke` checks.

The two slots are the whole mental model: **`moddleExtensions` is the data layer**
(parse/serialise — required: without it your `myext:` data is still kept and
saved, but only as untyped generic elements, so the panel cannot bind them and
the lint rules do not match them) and **`additionalModules` is the UI layer**
(the editing controls — optional). See
[`../docs/concepts.md`](../docs/concepts.md).

> The sample panel edits `category` and `reviewed` only. The descriptor's `note`
> child is present in the seed XML as a richer example but has no panel entry yet
> — adding one is a good first exercise.
>
> Typing a category creates the `<myext:annotation>`; **Reviewed** stays disabled
> until that annotation has a non-blank category, and a blank category is flagged
> instead of saved.
> That way the panel never writes an annotation that
> `myext/annotation-requires-category` rejects. Every edit is a single undo step
> (Ctrl/Cmd+Z), including the one that creates `<bpmn:extensionElements>`.

## Import and export status

The toolbar shows how the last import went: `Imported, no warnings`, the
number of import warnings with the first one, or the error if the import
failed. A failed **Download** shows its error there too; a successful one
shows the import status again. Hover the status for the full text of every
warning (with line and column); the browser console logs the complete warning
list and the errors.

- A warning such as `unparsable content <myext:annotaton> detected` means
  bpmn-js dropped that element and everything inside it: it is missing from the
  properties panel and from the next Download.
- `Export failed: no namespace uri given for prefix <ns0>` typically means the
  diagram binds the `myext` prefix to a namespace URI other than the
  descriptor's `uri`; nothing is downloaded.
- No warning does not prove the data is typed: without the descriptor in
  `moddleExtensions`, `myext:` data is kept as untyped generic elements and the
  import reports nothing (see the two slots above).

The status is a hint for trying things by hand. `npm run validate` stays the
gate: `npm run roundtrip` fails on any import warning in `examples/`.

## Run it

From the repo root (deps are installed once via the workspace):

```bash
npm ci             # installs this demo too (it is an npm workspace)
npm run demo       # vite dev server → http://localhost:5173
```

Or from here: `npm run dev` / `npm run build` / `npm run preview`.

The demo's `bpmn-js`, `@bpmn-io/properties-panel` and `bpmn-js-properties-panel`
ranges are the same as the root `devDependencies`, so npm installs one copy that
both this app and `../extension/src/` resolve. Bump them in both files together
(see the peer table in the root [`README.md`](../README.md#versioning--publishing))
and commit the root `package-lock.json` that `npm install` updates with them
(the demo has no lockfile of its own; see
[Lockfile](../CONTRIBUTING.md#lockfile)).
`vite.config.js` also dedupes these packages as a safety net.

## Where it can run

- **Locally** — `npm run demo`.
- **Dev container / GitHub Codespaces** — `.devcontainer/` installs everything
  and auto-starts this server on a forwarded port (zero local setup). The preview
  opens on port 5173 once `npm ci` finishes; on a cold first boot it may be
  briefly unavailable while dependencies install.
  [`.devcontainer/start-demo.sh`](../.devcontainer/start-demo.sh) runs on every
  attach and skips the start if the port already answers. The server binds the
  container's loopback only (`--host 127.0.0.1 --strictPort`); port forwarding
  tunnels to loopback, so binding all interfaces (bare `--host` / `0.0.0.0`)
  is not needed. If the preview stays empty, check `/tmp/vite-demo.log` in the
  container.
- **GitHub Pages** — `.github/workflows/pages.yml` builds this app
  (`vite build`) and publishes it as a static site. Enable it under
  **Settings → Pages → Source: GitHub Actions**. Until then, pushes to `main`
  skip the deploy instead of failing (the workflow checks the repository's
  `has_pages` flag). After enabling it, deploy once by hand (**Actions →
  deploy-demo → Run workflow**) or push to `main`; re-running a skipped run
  does not help, as it still sees Pages as off. The base path comes from
  `actions/configure-pages` and is passed to `vite.config.js` as `BASE_PATH`:
  `/<repo>/` for a project site, `/` for a `<owner>.github.io` repository or
  a custom domain.

> Static hosting is enough because bpmn-js runs entirely in the browser. The
> published bundle is public, so keep only abstract/synthetic diagrams here —
> never real data.
