const { is } = require('bpmnlint-utils');
const { locate } = require('../lib/locate');

/**
 * Every myext:Annotation must carry a non-empty "category" attribute. A missing
 * attribute, an empty one and a whitespace-only one are all rejected.
 *
 * This is the kind of semantic constraint the BPMN20.xsd cannot express,
 * because custom extension elements are parsed with processContents="lax".
 *
 * Each report carries the path to the offending attribute, e.g.
 * `[ 'extensionElements', 'values', 1, 'category' ]`, so several bad
 * annotations on one element stay distinguishable for tools that read report
 * paths (editor overlays, the Linter API). The bpmnlint 12 CLI does not print
 * report paths, so the message names the annotation's position as well.
 *
 * An element without an id (ids are optional, e.g. on bpmn:LaneSet) is
 * reported on its closest ancestor that has one, with the path leading from
 * that ancestor; the report's id column is never blank.
 *
 * Tests: ../test/rules/annotation-requires-category.test.mjs
 */
module.exports = function () {
  function check(node, reporter) {
    const extensionElements = node.extensionElements;

    if (!extensionElements || !extensionElements.values) {
      return;
    }

    extensionElements.values.forEach(function (value, idx) {
      if (!is(value, 'myext:Annotation') || !isBlank(value.category)) {
        return;
      }

      const { id, path } = locate(node);
      const position = path.concat([ 'extensionElements', 'values', idx ]);
      const problem = value.category === undefined || value.category === null
        ? 'is missing a "category" attribute'
        : 'has a blank "category" attribute';

      reporter.report(
        id,
        `myext:Annotation at ${ position.join('.') } ${ problem }`,
        position.concat('category')
      );
    });
  }

  return { check };
};

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}
