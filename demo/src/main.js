import './style.css';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';

// The extension under test, wired the way a consumer wires the package:
//   - moddleExtensions: the descriptors (read/write the custom data)
//   - additionalModules: the optional properties-panel module, which pulls in
//     the extension's core module (extension/src/index.js) itself
// The demo imports the sources by relative path so edits reload instantly. A
// consumer imports the same files through the package's "exports" map:
//   '../../extension/src/properties-panel.js' -> '<package>/properties-panel'
//   the descriptor (see below)                -> '<package>/moddle'
// (docs/usage.md#import-paths; `npm run package:smoke` installs the packed
// package and bundles those imports).
//
// `virtual:moddle-extensions` (vite.config.js) is the { prefix: descriptor }
// map that .bpmnlintrc registers under "moddleExtensions", the single list
// bpmnlint and every check read, so no descriptor path or prefix is named here.
import myExtPropertiesPanelModule from '../../extension/src/properties-panel.js';
import moddleExtensions from 'virtual:moddle-extensions';
// src/diagnostics.js, or src/no-diagnostics.js without bpm-plus-diagnostics.
import { diagnosticsConfig, diagnosticsModules, mountFindingsList } from 'virtual:diagnostics';
import diagramXML from '../../examples/valid/minimal-valid.bpmn?raw';
import { showDiagram } from './show-diagram.js';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    myExtPropertiesPanelModule,
    ...diagnosticsModules
  ],
  bpmPlusDiagnostics: diagnosticsConfig,
  moddleExtensions
});

mountFindingsList(modeler, document.querySelector('#findings'));

// The canvas remembers its size. Tell it when the size changes, for example with
// the window. Otherwise a click on a finding scrolls to a place out of view.
const canvas = modeler.get('canvas');
new ResizeObserver(() => canvas.resized()).observe(canvas.getContainer());

// In a low window the palette scrolls (style.css). bpmn-js moves the diagram
// with the mouse wheel, also over the palette; with this class the wheel
// scrolls the tools instead.
canvas.getContainer().querySelector('.djs-palette').classList.add('djs-scrollable');

// Toolbar status (#status). Import warnings and import/export errors are shown
// there as well as logged to the console, so a diagram that lost extension data
// on import (e.g. `unparsable content <myext:annotaton> detected`) or an export
// that failed is visible without opening the dev tools.
const statusEl = document.querySelector('#status');

// Status of the last import. A successful download shows it again (clearing an
// earlier export error), so import warnings stay visible until the next import.
let importStatus = { kind: statusEl.dataset.kind, text: statusEl.textContent };

// bpmn-js types warnings as strings, but passes plain objects with a `message`
// (moddle's `{ message, error }`, the importer's `{ message, context }`);
// import and export errors are Error objects.
const messageOf = (problem) => (problem && problem.message) || String(problem);
// moddle messages put line/column details on further lines: the toolbar shows
// the first line, the tooltip the full text.
const firstLine = (text) => text.split('\n')[0].trim();

function showStatus({ kind, text, details = text }) {
  statusEl.dataset.kind = kind;
  statusEl.textContent = text;
  statusEl.title = details;
}

function errorStatus(action, err) {
  const message = messageOf(err);
  return { kind: 'error', text: `${action} failed: ${firstLine(message)}`, details: message };
}

async function openDiagram(xml) {
  try {
    const { warnings } = await modeler.importXML(xml);
    showDiagram(canvas);
    if (warnings.length) {
      console.warn(`imported diagram with ${warnings.length} warning(s)`, warnings);
      const messages = warnings.map(messageOf);
      importStatus = {
        kind: 'warning',
        text: `Imported with ${warnings.length} warning(s): ${firstLine(messages[0])}`,
        details: messages.join('\n\n')
      };
    } else {
      importStatus = { kind: 'ok', text: 'Imported, no warnings' };
    }
  } catch (err) {
    console.error('failed to import diagram', err);
    if (err.warnings?.length) {
      console.warn(`import failed after ${err.warnings.length} warning(s)`, err.warnings);
    }
    importStatus = errorStatus('Import', err);
  }
  showStatus(importStatus);
}

document.querySelector('#load-example').addEventListener('click', () => {
  openDiagram(diagramXML);
});

document.querySelector('#download').addEventListener('click', async () => {
  try {
    const { xml } = await modeler.saveXML({ format: true });
    const blob = new Blob([xml], { type: 'application/xml' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'diagram.bpmn';
    link.click();
    URL.revokeObjectURL(link.href);
    showStatus(importStatus);
  } catch (err) {
    console.error('failed to export diagram', err);
    showStatus(errorStatus('Export', err));
  }
});

openDiagram(diagramXML);
