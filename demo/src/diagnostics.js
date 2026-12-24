// Findings of bpm-plus-diagnostics: markers in the diagram, messages in the
// properties panel, and a list below the diagram. They come from the lint rules
// of .bpmnlintrc and from the import. The extension does not need this package.
import { Linter } from 'bpmnlint';
import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';
import { config, resolver } from 'virtual:bpmnlint-config';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

export const diagnosticsModules = [
  BpmnlintSourceModule,
  CanvasModule,
  FindingsListModule,
  ImportModule,
  PanelAdapterModule
];

// A new linter for each run: some rules of bpmnlint, such as
// no-duplicate-sequence-flows, remember what they saw in the last one.
const linter = {
  lint: (definitions) => new Linter({ config, resolver }).lint(definitions)
};

// The option `bpmPlusDiagnostics` of the modeler.
export const diagnosticsConfig = {
  bpmnlint: { linter },
  findingsList: { collapsible: true }
};

export function mountFindingsList(modeler, container) {
  // The list has a fixed height (style.css), or that of its header.
  const applyHeight = ({ collapsed }) => {
    container.classList.toggle('findings--collapsed', collapsed);
  };
  const list = modeler.get('bpmPlusDiagnosticsFindingsList').mount(container, { onToggle: applyHeight });
  applyHeight({ collapsed: list.isCollapsed() });
  container.hidden = false;
  modeler.get('canvas').resized();
}
