// A wide diagram must not open with its start under the palette
// (demo/src/show-diagram.js). Run it with `npm run test:panel`.
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import { afterEach, beforeEach, expect, test } from 'vitest';
import diagramXML from '../../examples/valid/minimal-valid.bpmn?raw';
import { showDiagram } from '../src/show-diagram.js';

const TASKS = 6;

/** A start event, TASKS tasks in a row and an end event: 1036 pixels wide. */
function wideDiagram() {
  const nodes = [
    { id: 'Start', tag: 'startEvent', x: 0, y: 22, width: 36, height: 36 },
    ...Array.from({ length: TASKS }, (_, i) => ({
      id: `Task_${i + 1}`, tag: 'task', x: 90 + i * 150, y: 0, width: 100, height: 80
    })),
    { id: 'End', tag: 'endEvent', x: 90 + TASKS * 150, y: 22, width: 36, height: 36 }
  ];
  const flows = nodes.slice(1).map((target, i) => ({ id: `Flow_${i + 1}`, source: nodes[i], target }));
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
    xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
    xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
    xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
    id="Definitions_wide" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_wide" isExecutable="false">
    ${nodes.map(({ id, tag }) => `<bpmn:${tag} id="${id}" />`).join('')}
    ${flows.map(({ id, source, target }) =>
      `<bpmn:sequenceFlow id="${id}" sourceRef="${source.id}" targetRef="${target.id}" />`).join('')}
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_wide">
    <bpmndi:BPMNPlane id="Plane_wide" bpmnElement="Process_wide">
      ${nodes.map(({ id, x, y, width, height }) =>
        `<bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}">
          <dc:Bounds x="${x}" y="${y}" width="${width}" height="${height}" />
        </bpmndi:BPMNShape>`).join('')}
      ${flows.map(({ id, source, target }) =>
        `<bpmndi:BPMNEdge id="${id}_di" bpmnElement="${id}">
          <di:waypoint x="${source.x + source.width}" y="40" />
          <di:waypoint x="${target.x}" y="40" />
        </bpmndi:BPMNEdge>`).join('')}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;
}

let modeler, container;

beforeEach(() => {
  container = document.createElement('div');
  container.style.cssText = 'position: absolute; top: 0; left: 0; width: 600px; height: 500px';
  document.body.append(container);
  modeler = new BpmnModeler({ container });
});

afterEach(() => {
  modeler.destroy();
  container.remove();
});

async function open(xml) {
  const { warnings } = await modeler.importXML(xml);
  expect(warnings).toEqual([]);
  return modeler.get('canvas');
}

const rectOf = (id) =>
  modeler.get('elementRegistry').getGraphics(id).getBoundingClientRect();

test('a wide diagram is shown beside the palette, up to its end', async () => {
  const canvas = await open(wideDiagram());
  showDiagram(canvas);

  const palette = container.querySelector('.djs-palette').getBoundingClientRect();
  expect(palette.width).toBeGreaterThan(0);
  expect(rectOf('Start').left).toBeGreaterThan(palette.right);
  expect(rectOf('End').right).toBeLessThan(container.getBoundingClientRect().right);
});

test('a diagram that is clear of the palette keeps its position', async () => {
  const canvas = await open(diagramXML);
  canvas.zoom('fit-viewport');
  const { x, y, scale } = canvas.viewbox();
  showDiagram(canvas);

  expect(canvas.viewbox()).toMatchObject({ x, y, scale });
  const palette = container.querySelector('.djs-palette').getBoundingClientRect();
  expect(rectOf('Start_1').left).toBeGreaterThan(palette.right);
});
