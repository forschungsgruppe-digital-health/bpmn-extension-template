// The properties panel of the sample, used the way a person uses it: a real
// bpmn-js modeler with the real panel in a browser, wired like demo/src/main.js.
//
// Never replace bpmn-js or the panel packages with mocks. A mock still passes
// when the real panel no longer shows your group.
//
// The test belongs to the sample. Rewrite it together with your data model and
// your provider. Run it with `npm run test:panel`.
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import moddleExtensions from 'virtual:moddle-extensions';
import diagramXML from '../../examples/valid/minimal-valid.bpmn?raw';
import myExtPropertiesPanelModule from '../src/properties-panel.js';

// In the diagram: Task_1 has an annotation, End_1 has none.
const NEW_ANNOTATION = '<myext:annotation category="safety" />';

let modeler, container;

beforeEach(async () => {
  container = document.createElement('div');
  container.innerHTML = '<div style="height: 300px"></div><div></div>';
  document.body.append(container);
  const [canvas, panel] = container.children;

  modeler = new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      myExtPropertiesPanelModule
    ],
    moddleExtensions
  });
  // A warning means that the modeler did not understand some of the data.
  const { warnings } = await modeler.importXML(diagramXML);
  expect(warnings).toEqual([]);
});

afterEach(() => {
  // Closes the context pad. If it is open, it fails after destroy().
  modeler.get('selection').select(null);
  modeler.destroy();
  container.remove();
});

const exportXML = async () => (await modeler.saveXML({ format: true })).xml;

/** Selects an element and opens the group of the extension in the panel. */
async function openGroup(elementId) {
  modeler.get('selection').select(modeler.get('elementRegistry').get(elementId));
  await userEvent.click(await find('[data-group-id="group-myext-annotation"] .bio-properties-panel-group-header'));
}

/** The panel renders with a delay, so wait for the element. */
async function find(selector) {
  await expect.poll(() => container.querySelector(selector), { message: `${selector} is not in the panel` }).not.toBeNull();
  return container.querySelector(selector);
}

const category = () => find('[data-entry-id="myext-category"] input');
const reviewed = () => find('[data-entry-id="myext-reviewed"] input');

test('shows the annotation of the selected element', async () => {
  await openGroup('Task_1');

  expect((await category()).value).toBe('quality');
  expect((await reviewed()).checked).toBe(true);
});

test('creates an annotation from a category, as one undo step', async () => {
  const original = await exportXML();
  expect(original).not.toContain(NEW_ANNOTATION);
  await openGroup('End_1');
  expect((await reviewed()).disabled).toBe(true);

  await userEvent.fill(await category(), 'safety');

  await expect.poll(exportXML).toContain(NEW_ANNOTATION);
  await expect.poll(async () => (await reviewed()).disabled).toBe(false);

  modeler.get('commandStack').undo();
  expect(await exportXML()).toBe(original);
});

test('changes one value of an annotation and keeps the others', async () => {
  const original = await exportXML();
  expect(original).toContain(' reviewed="true"');
  await openGroup('Task_1');

  await userEvent.click(await reviewed());

  // `false` is the default, so the attribute is left out.
  await expect.poll(exportXML).toBe(original.replace(' reviewed="true"', ''));
});

test('names the field of a finding, so that a click on it opens the field', async () => {
  // What a list of findings does with the report of myext/annotation-requires-category.
  const { warnings } = await modeler.importXML(diagramXML.replace(' category="quality"', ''));
  expect(warnings).toEqual([]);
  const task = modeler.get('elementRegistry').get('Task_1');
  modeler.get('selection').select(task);
  const group = await find('[data-group-id="group-myext-annotation"]');
  expect(group.querySelector('.bio-properties-panel-group-entries.open')).toBeNull();

  const path = ['extensionElements', 'values', 0, 'category'];
  const id = modeler.get('propertiesPanel').getEntryId(task, path);
  modeler.get('eventBus').fire('propertiesPanel.setErrors', { errors: { [id]: 'Category is missing' } });
  modeler.get('eventBus').fire('propertiesPanel.showEntry', { id });

  await find('[data-group-id="group-myext-annotation"] .bio-properties-panel-group-entries.open');
  await find('[data-group-id="group-myext-annotation"] .bio-properties-panel-dot--error');
  await find('[data-entry-id="myext-category"].has-error');
  await expect.poll(() => document.activeElement).toBe(await category());
});

test('names a field only for the annotation that the group shows', () => {
  const entryId = (elementId, ...path) => modeler.get('propertiesPanel')
    .getEntryId(modeler.get('elementRegistry').get(elementId), path);

  expect(entryId('Task_1', 'extensionElements', 'values', 0, 'reviewed')).toBe('myext-reviewed');
  // A note has no field, the group shows the first annotation only, and End_1 has none.
  expect(entryId('Task_1', 'extensionElements', 'values', 0, 'note')).toBeNull();
  expect(entryId('Task_1', 'extensionElements', 'values', 0, 'note', 0, 'category')).toBeNull();
  expect(entryId('Task_1', 'extensionElements', 'values', 1, 'category')).toBeNull();
  expect(entryId('Task_1', 'category')).toBeNull();
  expect(entryId('End_1', 'extensionElements', 'values', 0, 'category')).toBeNull();
});
