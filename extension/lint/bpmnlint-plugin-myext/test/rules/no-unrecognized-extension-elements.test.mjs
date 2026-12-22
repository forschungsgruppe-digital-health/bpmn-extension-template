// Rule tests for myext/no-unrecognized-extension-elements, using bpmnlint's own
// RuleTester (`bpmnlint/lib/testers/rule-tester`, bpmnlint 12) under node:test,
// like annotation-requires-category.test.mjs.
//
// Each case says whether the diagram is parsed with the moddle descriptor
// registered (as .bpmnlintrc does) or without it (a config that lacks
// `moddleExtensions`). Every diagram must import without warnings, so a case
// cannot pass or fail because bpmn-moddle dropped the data.
//
// Run: npm run test:lint
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadDescriptors } from '../../../../../tools/lib/config.mjs';

const require = createRequire(import.meta.url);
const { verify } = require('bpmnlint/lib/testers/rule-tester');
const { createModdle } = require('bpmnlint/lib/testers/helper');
const rule = require('../../rules/no-unrecognized-extension-elements.js');
const { PREFIX, NAMESPACE_URI, NAMESPACE_BASE } = require('../../lib/namespace.js');

// The descriptor .bpmnlintrc registers under PREFIX (the list bpmnlint and
// every check read, tools/lib/config.mjs), wherever it sits; if none is, the
// first of this repository, so the PREFIX test below names the mismatch.
const own = loadDescriptors().filter((e) => e.own);
const { descriptor, path: descriptorPath } = own.find((e) => e.key === PREFIX) ?? own[0];

Object.assign(globalThis, { describe, it, beforeEach });

const OTHER_VERSION = `${NAMESPACE_BASE}2.0`;
const NOT_REGISTERED = `the ${PREFIX} moddle descriptor is not registered (moddleExtensions)`;
const otherNamespace = (uri) => `namespace "${uri}" is not the ${PREFIX} namespace "${NAMESPACE_URI}"`;

// The rule matches the namespace by the values in lib/namespace.js, not by the
// descriptor. If these fail, update lib/namespace.js to match the descriptor.
describe(`lib/namespace.js matches the registered descriptor ${descriptorPath}`, () => {
  it('PREFIX is the descriptor prefix', () => {
    assert.equal(PREFIX, descriptor.prefix);
  });

  it('NAMESPACE_URI is the descriptor uri', () => {
    assert.equal(NAMESPACE_URI, descriptor.uri);
  });

  it('NAMESPACE_BASE is a proper prefix of the uri that ends at a separator', () => {
    assert.ok(
      NAMESPACE_URI.startsWith(NAMESPACE_BASE) && NAMESPACE_URI.length > NAMESPACE_BASE.length,
      `"${NAMESPACE_BASE}" must be the start of "${NAMESPACE_URI}", without its format version`
    );
    assert.match(NAMESPACE_BASE, /[/:#]$/, 'end NAMESPACE_BASE at a separator so "…/my-extension-x/" does not match');
  });
});

function diagram(body, namespaces = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:other="http://example.com/schema/other"
                  ${namespaces}
                  id="Definitions_1"
                  targetNamespace="http://example.com/bpmn">
${body}
</bpmn:definitions>`;
}

function processWith(body, namespaces = `xmlns:${PREFIX}="${NAMESPACE_URI}"`) {
  return diagram(`<bpmn:process id="Process_1" isExecutable="false">${body}</bpmn:process>`, namespaces);
}

function taskWith(extensionElements, attrs = '') {
  return `<bpmn:task id="Task_1" ${attrs}><bpmn:extensionElements>${extensionElements}</bpmn:extensionElements></bpmn:task>`;
}

// The RuleTester takes the parsed diagram as a promise and awaits it inside the
// test case, so an assertion failing here fails that test case.
function moddle(xml, { registered }) {
  const parsed = createModdle(xml, registered ? { [PREFIX]: descriptor } : undefined).then((result) => {
    assert.deepEqual(
      result.warnings.map((warning) => warning.message),
      [],
      'test diagram must import without warnings'
    );
    return result;
  });

  // Handled by the test case that awaits it; avoid an early unhandled rejection.
  parsed.catch(() => {});

  return parsed;
}

const registered = (xml) => moddle(xml, { registered: true });
const unregistered = (xml) => moddle(xml, { registered: false });

function report(id, position, name, problem) {
  return {
    id,
    message: `${name} at ${position.join('.')} is not recognised: ${problem}`,
    path: position,
  };
}

const VALUES_0 = ['extensionElements', 'values', 0];

verify('no-unrecognized-extension-elements', rule, {
  valid: [
    {
      name: 'registered descriptor: typed annotation with a note',
      moddleElement: registered(
        processWith(taskWith('<myext:annotation category="risk"><myext:note>n</myext:note></myext:annotation>'))
      ),
    },
    {
      name: 'registered descriptor: PascalCase element name still parses typed',
      moddleElement: registered(processWith(taskWith('<myext:Annotation category="risk" />'))),
    },
    {
      name: 'element without extensionElements',
      moddleElement: unregistered(processWith('<bpmn:task id="Task_1" />')),
    },
    {
      name: 'foreign namespace, descriptor registered',
      moddleElement: registered(processWith(taskWith('<other:thing kind="x" />'))),
    },
    {
      name: 'foreign namespace, descriptor not registered',
      moddleElement: unregistered(processWith(taskWith('<other:thing kind="x" />'))),
    },
    {
      name: 'namespace that only shares the leading characters of the base',
      moddleElement: registered(
        processWith(
          taskWith('<near:thing />'),
          `xmlns:${PREFIX}="${NAMESPACE_URI}" xmlns:near="${NAMESPACE_BASE.replace(/\/$/, '-tools/')}1.0"`
        )
      ),
    },
    {
      name: 'a registered non-myext prefix bound to a foreign URI is not taken for myext',
      moddleElement: registered(
        processWith(taskWith('<bpmndi:thing xmlns:bpmndi="http://example.com/schema/other-di" />'))
      ),
    },
  ],

  invalid: [
    {
      name: 'descriptor not registered',
      moddleElement: unregistered(
        processWith(taskWith('<myext:annotation category="risk"><myext:note>n</myext:note></myext:annotation>'))
      ),
      report: report('Task_1', VALUES_0, 'myext:annotation', NOT_REGISTERED),
    },
    {
      name: 'descriptor not registered, the myext URI under another prefix',
      moddleElement: unregistered(
        processWith(taskWith('<ext:annotation category="risk" />'), `xmlns:ext="${NAMESPACE_URI}"`)
      ),
      report: report('Task_1', VALUES_0, 'ext:annotation', NOT_REGISTERED),
    },
    {
      name: 'descriptor not registered, the myext prefix bound to an unrelated URI',
      moddleElement: unregistered(
        processWith(taskWith('<myext:annotation category="risk" />'), `xmlns:${PREFIX}="urn:example:unrelated"`)
      ),
      report: report('Task_1', VALUES_0, 'myext:annotation', otherNamespace('urn:example:unrelated')),
    },
    {
      name: 'descriptor not registered, other format version under the myext prefix',
      moddleElement: unregistered(
        processWith(taskWith('<myext:annotation category="risk" />'), `xmlns:${PREFIX}="${OTHER_VERSION}"`)
      ),
      report: report('Task_1', VALUES_0, 'myext:annotation', otherNamespace(OTHER_VERSION)),
    },
    {
      name: 'other format version under the registered myext prefix (prefix renamed by the parser)',
      moddleElement: registered(
        processWith(taskWith('<myext:annotation category="risk" />'), `xmlns:${PREFIX}="${OTHER_VERSION}"`)
      ),
      report: report('Task_1', VALUES_0, 'myext:annotation', otherNamespace(OTHER_VERSION)),
    },
    {
      name: 'other format version under another prefix',
      moddleElement: registered(
        processWith(
          taskWith('<myext2:annotation category="risk"><myext2:note>n</myext2:note></myext2:annotation>'),
          `xmlns:${PREFIX}="${NAMESPACE_URI}" xmlns:myext2="${OTHER_VERSION}"`
        )
      ),
      report: report('Task_1', VALUES_0, 'myext2:annotation', otherNamespace(OTHER_VERSION)),
    },
    {
      name: 'other format version as the default namespace',
      moddleElement: registered(processWith(taskWith(`<annotation xmlns="${OTHER_VERSION}" category="risk" />`))),
      report: report('Task_1', VALUES_0, 'ns0:annotation', otherNamespace(OTHER_VERSION)),
    },
    {
      name: 'other format version declared on the element itself',
      moddleElement: registered(
        processWith(taskWith(`<myext:annotation xmlns:myext="${OTHER_VERSION}" category="risk" />`))
      ),
      report: report('Task_1', VALUES_0, 'myext:annotation', otherNamespace(OTHER_VERSION)),
    },
    {
      name: 'other format version declared on the enclosing BPMN element',
      moddleElement: registered(
        processWith(taskWith('<myext:annotation category="risk" />', `xmlns:myext="${OTHER_VERSION}"`))
      ),
      report: report('Task_1', VALUES_0, 'myext:annotation', otherNamespace(OTHER_VERSION)),
    },
    {
      name: 'one report per unrecognised element; typed and foreign ones are not reported',
      moddleElement: registered(
        processWith(
          taskWith(`
            <myext:annotation category="ok" />
            <myext2:annotation category="risk" />
            <other:thing />
            <myext2:note />`),
          `xmlns:${PREFIX}="${NAMESPACE_URI}" xmlns:myext2="${OTHER_VERSION}"`
        )
      ),
      report: [
        report('Task_1', ['extensionElements', 'values', 1], 'myext2:annotation', otherNamespace(OTHER_VERSION)),
        report('Task_1', ['extensionElements', 'values', 3], 'myext2:note', otherNamespace(OTHER_VERSION)),
      ],
    },
    {
      name: 'an id attribute on the unrecognised element is not used as the report id',
      moddleElement: unregistered(processWith(taskWith('<myext:annotation id="Annotation_1" category="risk" />'))),
      report: report('Task_1', VALUES_0, 'myext:annotation', NOT_REGISTERED),
    },
    {
      name: 'id-less parent (bpmn:LaneSet): reported on the closest ancestor with an id',
      moddleElement: unregistered(
        processWith(`
          <bpmn:laneSet>
            <bpmn:extensionElements><myext:annotation category="risk" /></bpmn:extensionElements>
          </bpmn:laneSet>`)
      ),
      report: report('Process_1', ['laneSets', 0, 'extensionElements', 'values', 0], 'myext:annotation', NOT_REGISTERED),
    },
    {
      name: 'unrecognised data in a DI extension (bpmndi:BPMNShape > di:extension)',
      moddleElement: unregistered(
        diagram(
          `<bpmn:process id="Process_1" isExecutable="false"><bpmn:task id="Task_1" /></bpmn:process>
          <bpmndi:BPMNDiagram id="Diagram_1">
            <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Process_1">
              <bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1">
                <di:extension><myext:annotation category="risk" /></di:extension>
                <dc:Bounds x="0" y="0" width="100" height="80" />
              </bpmndi:BPMNShape>
            </bpmndi:BPMNPlane>
          </bpmndi:BPMNDiagram>`,
          `xmlns:${PREFIX}="${NAMESPACE_URI}"`
        )
      ),
      report: report('Task_1_di', ['extension', 'values', 0], 'myext:annotation', NOT_REGISTERED),
    },
  ],
});
