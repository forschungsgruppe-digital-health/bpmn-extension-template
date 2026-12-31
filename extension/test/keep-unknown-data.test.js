// Data without a type survives a copy: attributes and elements that no
// descriptor describes, from another extension or a newer version of this one.
// bpmn-js keeps them when it loads and saves, and `KeepUnknownData` of the core
// module keeps them when an element is pasted or changes its type.
//
// A real bpmn-js modeler in a browser, as in properties-panel.test.js. Keep this
// test when you rewrite the sample. Run it with `npm run test:panel`.
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import BpmnViewer from 'bpmn-js/lib/Viewer';
import { afterEach, beforeEach, expect, test } from 'vitest';
import moddleExtensions from 'virtual:moddle-extensions';
import myExtModule from '../src/index.js';

// What Task_1 holds without a type: an attribute and an element of another
// extension, and an attribute that a newer version of this extension added.
const FOREIGN_ATTRIBUTE = 'foo:prio="3"';
const NEWER_ATTRIBUTE = 'newer="yes"';
const FOREIGN_ELEMENT = `<foo:bar x="1">
          <foo:baz y="2">text</foo:baz>
        </foo:bar>`;

const diagramXML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:myext="http://example.com/schema/my-extension/1.0" xmlns:foo="http://foo.example/1" id="Definitions_1" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:task id="Task_1" name="Task" ${FOREIGN_ATTRIBUTE}>
      <bpmn:extensionElements>
        <myext:annotation category="quality" ${NEWER_ATTRIBUTE} />
        ${FOREIGN_ELEMENT}
      </bpmn:extensionElements>
    </bpmn:task>
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Process_1">
      <bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1">
        <dc:Bounds x="160" y="80" width="100" height="80" />
      </bpmndi:BPMNShape>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;

let modeler, container;

async function create(Diagram, xml = diagramXML, unknown = [ 'newer' ]) {
  modeler = new Diagram({ container, additionalModules: [myExtModule], moddleExtensions });
  // The attributes without a namespace are the one thing the modeler warns about.
  const { warnings } = await modeler.importXML(xml);
  expect(warnings.map(({ message }) => message)).toEqual(
    unknown.map((name) => expect.stringContaining(`unknown attribute <${name}>`))
  );
}

beforeEach(() => {
  container = document.createElement('div');
  container.style.height = '300px';
  document.body.append(container);
});

afterEach(() => {
  modeler.destroy();
  container.remove();
});

const exportXML = async () => (await modeler.saveXML({ format: true })).xml;
const task = () => modeler.get('elementRegistry').get('Task_1');

/** How often `text` occurs in the saved diagram. */
const count = (xml, text) => xml.split(text).length - 1;

/** Each piece of data without a type is `times` times in the saved diagram. */
function expectData(xml, times) {
  for (const data of [FOREIGN_ATTRIBUTE, NEWER_ATTRIBUTE, FOREIGN_ELEMENT]) {
    expect(count(xml, data), data).toBe(times);
  }
}

test('keeps data without a type when the diagram is loaded and saved', async () => {
  await create(BpmnModeler);

  expectData(await exportXML(), 1);
});

test('keeps data without a type when an element changes its type', async () => {
  await create(BpmnModeler);
  const original = await exportXML();

  modeler.get('bpmnReplace').replaceElement(task(), { type: 'bpmn:UserTask' });

  const changed = await exportXML();
  expect(changed).toContain('<bpmn:userTask id="Task_1"');
  expect(changed).toContain(`<myext:annotation category="quality" ${NEWER_ATTRIBUTE} />`);
  expectData(changed, 1);

  modeler.get('commandStack').undo();
  expect(await exportXML()).toBe(original);
});

test('leaves out an attribute that the new type declares', async () => {
  // `messageRef` has no type on a task and is a reference on a receive task.
  // Copied as text into the reference, it would make saving throw.
  const xml = diagramXML.replace(FOREIGN_ATTRIBUTE, `${FOREIGN_ATTRIBUTE} messageRef="Message_9"`);
  await create(BpmnModeler, xml, [ 'messageRef', 'newer' ]);
  expect(await exportXML()).toContain('messageRef="Message_9"');

  modeler.get('bpmnReplace').replaceElement(task(), { type: 'bpmn:ReceiveTask' });

  const changed = await exportXML();
  expect(changed).toContain('<bpmn:receiveTask id="Task_1"');
  expect(changed).not.toContain('messageRef');
  expectData(changed, 1);
});

test('keeps data without a type when an element is copied and pasted', async () => {
  await create(BpmnModeler);
  const original = await exportXML();

  modeler.get('copyPaste').copy(task());
  modeler.get('copyPaste').paste({ element: modeler.get('canvas').getRootElement(), point: { x: 500, y: 120 } });

  const pasted = await exportXML();
  expect(count(pasted, '<bpmn:task ')).toBe(2);
  expectData(pasted, 2);

  // The copy has data of its own: a change to it leaves the original as it was.
  const copy = modeler.get('elementRegistry').find((element) => element.type === 'bpmn:Task' && element !== task());
  const [, foreign] = copy.businessObject.extensionElements.values;
  expect(foreign.$parent).toBe(copy.businessObject.extensionElements);
  foreign.x = '2';
  foreign.$children[0].y = '3';
  const edited = await exportXML();
  expect(count(edited, FOREIGN_ELEMENT)).toBe(1);
  expect(edited).toContain('<foo:bar x="2">');
  expect(edited).toContain('<foo:baz y="3">text</foo:baz>');

  modeler.get('commandStack').undo();
  expect(await exportXML()).toBe(original);
});

test('loads in a viewer, which copies nothing', async () => {
  await create(BpmnViewer);

  expectData(await exportXML(), 1);
});
