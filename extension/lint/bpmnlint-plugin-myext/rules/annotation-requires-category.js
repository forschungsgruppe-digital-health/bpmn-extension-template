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

/**
 * Is `node` of the given type, or of a subtype of it? A type without a prefix
 * means a `bpmn:` type.
 *
 * The same check as `is` from bpmnlint-utils, inlined on purpose: the plugin
 * is published as a package of its own and declares no dependencies.
 * bpmnlint-utils would resolve only where npm happens to hoist bpmnlint's copy
 * next to the plugin; under pnpm, Yarn PnP or npm's linked install strategy
 * the rule would fail to load. Rules may `require` only Node built-ins and
 * files of this plugin (`npm run package:smoke` loads them in a linked install).
 */
function is(node, type) {
  if (type.indexOf(':') === -1) {
    type = 'bpmn:' + type;
  }

  return typeof node.$instanceOf === 'function'
    ? node.$instanceOf(type)
    : node.$type === type;
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

/**
 * Return the id to report `node` under and the path from that element to
 * `node`: `node` itself if it has an id, else its closest ancestor with one.
 * If no ancestor has an id either, the topmost element's type stands in, so
 * the reported identifier is never blank.
 */
function locate(node) {
  const path = [];
  let element = node;

  while (!element.id) {
    const parent = element.$parent;
    const step = parent && pathInParent(parent, element);

    if (!step) {
      break;
    }

    path.unshift.apply(path, step);
    element = parent;
  }

  return { id: element.id || element.$type, path };
}

// The containment property (and index, for a list) under which `parent` holds
// `child`. References are skipped: they point at elements held elsewhere.
function pathInParent(parent, child) {
  const properties = parent.$descriptor ? parent.$descriptor.properties : [];

  for (const property of properties) {
    if (property.isReference) {
      continue;
    }

    const value = parent[property.name];

    if (value === child) {
      return [ property.name ];
    }

    if (Array.isArray(value)) {
      const idx = value.indexOf(child);

      if (idx !== -1) {
        return [ property.name, idx ];
      }
    }
  }

  return null;
}
