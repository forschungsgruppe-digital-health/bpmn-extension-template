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
const removeButton = () => find('[data-entry-id="myext-remove"] button');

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
  // Without an annotation there is nothing to remove.
  expect(container.querySelector('[data-entry-id="myext-remove"]')).toBeNull();

  await userEvent.fill(await category(), 'safety');

  await expect.poll(exportXML).toContain(NEW_ANNOTATION);
  await expect.poll(async () => (await reviewed()).disabled).toBe(false);
  await removeButton();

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

test('changes the category and keeps the rest, as one undo step', async () => {
  const original = await exportXML();
  expect(original).toContain(' reviewed="true"');
  await openGroup('Task_1');

  await userEvent.fill(await category(), 'safety');

  await expect.poll(exportXML).toBe(original.replace('category="quality"', 'category="safety"'));

  modeler.get('commandStack').undo();
  expect(await exportXML()).toBe(original);
});

test('refuses an empty category, with a message', async () => {
  const original = await exportXML();
  const entry = '[data-entry-id="myext-category"]';

  for (const blank of ['', '   ']) {
    // A fresh import, so that the message of the previous round is gone.
    await modeler.importXML(diagramXML);
    modeler.get('selection').select(modeler.get('elementRegistry').get('Task_1'));
    const group = await find('[data-group-id="group-myext-annotation"]');
    // The panel remembers that the group was opened in the previous round.
    if (!group.querySelector('.bio-properties-panel-group-entries.open')) {
      await openGroup('Task_1');
    }
    await expect.poll(async () => (await category()).value).toBe('quality');
    expect(container.querySelector(`${entry}.has-error`)).toBeNull();

    await userEvent.fill(await category(), blank);

    // The message appears when the panel hands the input to the provider.
    const error = await find(`${entry}.has-error .bio-properties-panel-error`);
    expect(error.textContent).toBe('Category must not be empty.');
    expect(await exportXML()).toBe(original);
  }
  expect(modeler.get('commandStack').canUndo()).toBe(false);
});

test('keeps the data of another extension next to a new annotation', async () => {
  const OTHER_DATA = '<other:data xmlns:other="http://example.com/schema/other/1.0" key="value" />';
  const { warnings } = await modeler.importXML(diagramXML.replace(
    '<bpmn:endEvent id="End_1" name="Done">',
    `<bpmn:endEvent id="End_1" name="Done"><bpmn:extensionElements>${OTHER_DATA}</bpmn:extensionElements>`
  ));
  expect(warnings).toEqual([]);
  const endEvent = async () => (await exportXML()).match(/<bpmn:endEvent id="End_1"[^]*?<\/bpmn:endEvent>/)[0];
  expect(await endEvent()).toContain(OTHER_DATA);
  await openGroup('End_1');

  await userEvent.fill(await category(), 'safety');

  await expect.poll(endEvent).toContain(NEW_ANNOTATION);
  expect(await endEvent()).toContain(OTHER_DATA);
});

test('removes an annotation with its notes, as one undo step', async () => {
  const original = await exportXML();
  expect(original).toContain('<myext:note');
  await openGroup('Task_1');
  // An empty category is refused. The message goes away with the annotation.
  await userEvent.fill(await category(), '');
  await find('[data-entry-id="myext-category"].has-error');

  await userEvent.click(await removeButton());

  await expect.poll(exportXML).not.toContain('extensionElements');
  await expect.poll(() => container.querySelector('[data-entry-id="myext-remove"]')).toBeNull();
  await expect.poll(() => container.querySelector('[data-entry-id="myext-category"].has-error')).toBeNull();

  modeler.get('commandStack').undo();
  expect(await exportXML()).toBe(original);
});

test('removes only the annotation and keeps the data of another extension', async () => {
  const OTHER_DATA = '<other:data xmlns:other="http://example.com/schema/other/1.0" key="value" />';
  const { warnings } = await modeler.importXML(
    diagramXML.replace('</myext:annotation>', `</myext:annotation>${OTHER_DATA}`)
  );
  expect(warnings).toEqual([]);
  const original = await exportXML();
  expect(original).toContain(OTHER_DATA);
  await openGroup('Task_1');

  await userEvent.click(await removeButton());

  await expect.poll(exportXML).not.toContain('myext:annotation');
  expect(await exportXML()).toContain(OTHER_DATA);

  modeler.get('commandStack').undo();
  expect(await exportXML()).toBe(original);
});

test('shows the group for other kinds of flow nodes', async () => {
  const group = '[data-group-id="group-myext-annotation"]';
  const selection = modeler.get('selection');
  const task = modeler.get('elementRegistry').get('Task_1');

  // A sequence flow is not a flow node. Without this, a missing group could not fail below.
  selection.select(modeler.get('elementRegistry').get('Flow_1'));
  await find('[data-group-id="group-general"]');
  expect(container.querySelector(group)).toBeNull();

  const gateway = modeler.get('modeling').createShape(
    { type: 'bpmn:ExclusiveGateway' }, { x: 300, y: 300 }, task.parent
  );
  const userTask = modeler.get('bpmnReplace').replaceElement(task, { type: 'bpmn:UserTask' });

  for (const element of [gateway, userTask]) {
    selection.select(modeler.get('elementRegistry').get('Flow_1'));
    await expect.poll(() => container.querySelector(group)).toBeNull();
    selection.select(element);
    await find(group);
  }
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
