// Rule tests for myext/annotation-requires-category, using bpmnlint's own
// RuleTester (`bpmnlint/lib/testers/rule-tester`, bpmnlint 12).
//
// The RuleTester registers mocha-style suites through the globals describe /
// it / beforeEach. node:test provides compatible functions, so they are
// installed as globals before verify() runs and no extra test runner is needed.
//
// Every diagram is parsed with the real moddle descriptor and must import
// without warnings, and every <myext:annotation> in it must come out as a typed
// myext:Annotation. Otherwise a valid case would pass only because the rule
// never saw the data (an unregistered descriptor or a mistyped namespace
// leaves the annotations as generic elements, which the rule does not match).
//
// Run: npm run test:lint
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadDescriptors } from '../../../../../tools/lib/config.mjs';

const require = createRequire(import.meta.url);
const { verify } = require('bpmnlint/lib/testers/rule-tester');
const { createModdle } = require('bpmnlint/lib/testers/helper');
const traverse = require('bpmnlint/lib/traverse');
const rule = require('../../rules/annotation-requires-category.js');
const { PREFIX } = require('../../lib/namespace.js');

// The descriptor .bpmnlintrc registers under the plugin's prefix (the list
// bpmnlint and every check read, tools/lib/config.mjs), wherever it sits.
const own = loadDescriptors().filter((e) => e.own);
const { descriptor } = own.find((e) => e.key === PREFIX) ?? own[0];

Object.assign(globalThis, { describe, it, beforeEach });

const MISSING = 'is missing a "category" attribute';
const BLANK = 'has a blank "category" attribute';

function diagram(body, { definitionsId = 'Definitions_1' } = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:myext="${descriptor.uri}"
                  xmlns:other="http://example.com/schema/other"
                  ${definitionsId ? `id="${definitionsId}"` : ''}
                  targetNamespace="http://example.com/bpmn">
${body}
</bpmn:definitions>`;
}

function processWith(body, { processId = 'Process_1', ...options } = {}) {
  return diagram(
    `<bpmn:process ${processId ? `id="${processId}" ` : ''}isExecutable="false">${body}</bpmn:process>`,
    options
  );
}

function taskWith(extensionElements, id = 'Task_1') {
  return `<bpmn:task id="${id}"><bpmn:extensionElements>${extensionElements}</bpmn:extensionElements></bpmn:task>`;
}

function countAnnotations(root) {
  let count = 0;
  traverse(root, {
    enter(element) {
      if (element.$instanceOf('myext:Annotation')) count++;
    },
  });
  return count;
}

// The RuleTester takes the parsed diagram as a promise and awaits it inside the
// test case, so an assertion failing here fails that test case.
function moddle(xml) {
  const parsed = createModdle(xml, { myext: descriptor }).then((result) => {
    assert.deepEqual(
      result.warnings.map((warning) => warning.message),
      [],
      'test diagram must import without warnings'
    );
    assert.equal(
      countAnnotations(result.root),
      (xml.match(/<myext:annotation\b/g) || []).length,
      'every <myext:annotation> must parse as a typed myext:Annotation'
    );
    return result;
  });

  // Handled by the test case that awaits it; avoid an early unhandled rejection.
  parsed.catch(() => {});

  return parsed;
}

function report(id, position, problem) {
  return {
    id,
    message: `myext:Annotation at ${position.join('.')} ${problem}`,
    path: [...position, 'category'],
  };
}

verify('annotation-requires-category', rule, {
  valid: [
    {
      name: 'annotation with a category',
      moddleElement: moddle(processWith(taskWith('<myext:annotation category="risk" />'))),
    },
    {
      name: 'category with surrounding whitespace',
      moddleElement: moddle(processWith(taskWith('<myext:annotation category="  risk  " />'))),
    },
    {
      name: 'element without extensionElements',
      moddleElement: moddle(processWith('<bpmn:task id="Task_1" />')),
    },
    {
      name: 'empty extensionElements',
      moddleElement: moddle(processWith(taskWith(''))),
    },
    {
      name: 'foreign extension elements only',
      moddleElement: moddle(processWith(taskWith('<other:thing kind="" />'))),
    },
    {
      name: 'several annotations, all with a category',
      moddleElement: moddle(
        processWith(
          taskWith(`
            <myext:annotation category="risk" />
            <other:thing />
            <myext:annotation category="cost" reviewed="true">
              <myext:note author="example">Checked.</myext:note>
            </myext:annotation>`)
        )
      ),
    },
    {
      name: 'annotation with a category under an id-less parent (bpmn:LaneSet)',
      moddleElement: moddle(
        processWith(`
          <bpmn:laneSet>
            <bpmn:extensionElements><myext:annotation category="risk" /></bpmn:extensionElements>
          </bpmn:laneSet>`)
      ),
    },
  ],

  invalid: [
    {
      name: 'missing category',
      moddleElement: moddle(
        processWith(taskWith('<myext:annotation reviewed="true"><myext:note>n</myext:note></myext:annotation>'))
      ),
      report: report('Task_1', ['extensionElements', 'values', 0], MISSING),
    },
    {
      name: 'empty category',
      moddleElement: moddle(processWith(taskWith('<myext:annotation category="" />'))),
      report: report('Task_1', ['extensionElements', 'values', 0], BLANK),
    },
    {
      name: 'whitespace-only category (spaces)',
      moddleElement: moddle(processWith(taskWith('<myext:annotation category="   " />'))),
      report: report('Task_1', ['extensionElements', 'values', 0], BLANK),
    },
    {
      name: 'whitespace-only category (tab, newline, space)',
      moddleElement: moddle(processWith(taskWith('<myext:annotation category="&#9;&#10; " />'))),
      report: report('Task_1', ['extensionElements', 'values', 0], BLANK),
    },
    {
      name: 'several annotations on one element: one report per bad annotation',
      moddleElement: moddle(
        processWith(
          taskWith(`
            <myext:annotation />
            <myext:annotation category="" />
            <myext:annotation category="   " />
            <myext:annotation category="ok" />`)
        )
      ),
      report: [
        report('Task_1', ['extensionElements', 'values', 0], MISSING),
        report('Task_1', ['extensionElements', 'values', 1], BLANK),
        report('Task_1', ['extensionElements', 'values', 2], BLANK),
      ],
    },
    {
      name: 'position counts foreign extension elements too',
      moddleElement: moddle(processWith(taskWith('<other:thing /><myext:annotation />'))),
      report: report('Task_1', ['extensionElements', 'values', 1], MISSING),
    },
    {
      name: 'bad annotations on several elements',
      moddleElement: moddle(
        processWith(
          taskWith('<myext:annotation />', 'Task_1') + taskWith('<myext:annotation category=" " />', 'Task_2')
        )
      ),
      report: [
        report('Task_1', ['extensionElements', 'values', 0], MISSING),
        report('Task_2', ['extensionElements', 'values', 0], BLANK),
      ],
    },
    {
      name: 'id-less parent (bpmn:LaneSet): reported on the closest ancestor with an id',
      moddleElement: moddle(
        processWith(`
          <bpmn:laneSet>
            <bpmn:extensionElements><myext:annotation /></bpmn:extensionElements>
          </bpmn:laneSet>`)
      ),
      report: report('Process_1', ['laneSets', 0, 'extensionElements', 'values', 0], MISSING),
    },
    {
      name: 'id-less parent in a single-valued property (bpmn:Lane#childLaneSet)',
      moddleElement: moddle(
        processWith(`
          <bpmn:laneSet id="LaneSet_1">
            <bpmn:lane id="Lane_1">
              <bpmn:childLaneSet>
                <bpmn:extensionElements><myext:annotation category="" /></bpmn:extensionElements>
              </bpmn:childLaneSet>
            </bpmn:lane>
          </bpmn:laneSet>`)
      ),
      report: report('Lane_1', ['childLaneSet', 'extensionElements', 'values', 0], BLANK),
    },
    {
      name: 'no id on any ancestor: the root type stands in for the id',
      moddleElement: moddle(
        processWith(
          `<bpmn:laneSet>
            <bpmn:extensionElements><myext:annotation /></bpmn:extensionElements>
          </bpmn:laneSet>`,
          { processId: null, definitionsId: null }
        )
      ),
      report: report(
        'bpmn:Definitions',
        ['rootElements', 0, 'laneSets', 0, 'extensionElements', 'values', 0],
        MISSING
      ),
    },
  ],
});
