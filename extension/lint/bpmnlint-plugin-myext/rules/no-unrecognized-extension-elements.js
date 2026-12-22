const { PREFIX, NAMESPACE_URI, NAMESPACE_BASE } = require('../lib/namespace');
const { locate, pathInParent } = require('../lib/locate');

/**
 * Report myext data that bpmn-moddle did not recognise as myext types.
 *
 * bpmn-moddle reads an element it has no descriptor type for as a generic
 * element (`$descriptor.isGeneric`). The data is kept and written back on save,
 * but nothing typed sees it: `is(element, 'myext:Annotation')` is false, so the
 * other rules of this plugin skip it and the properties panel cannot bind it.
 * Two situations produce generic myext data, and without this rule both lint
 * clean:
 *
 *   - the descriptor is not registered: `.bpmnlintrc` has no `moddleExtensions`
 *     entry for it (bpmnlint before 11.5 ignores that key altogether);
 *   - the diagram binds the data to a namespace URI the descriptor does not
 *     declare, e.g. another data-format version (`.../my-extension/2.0`).
 *
 * The rule reports every generic element that uses the myext prefix or a
 * namespace URI under NAMESPACE_BASE (see ../lib/namespace.js). Generic
 * elements in any other namespace are left alone. It checks the elements
 * bpmnlint visits, i.e. those directly under `bpmn:extensionElements` (or a DI
 * `di:extension`); myext data nested inside a foreign generic element, and
 * extension attributes on BPMN elements (`myext:foo="..."`), are not checked.
 *
 * Each report goes to the closest ancestor with an id, never to the generic
 * element's own `id` attribute, which is not a BPMN id. Its path leads to the
 * element, e.g. `[ 'extensionElements', 'values', 0 ]`.
 *
 * Tests: ../test/rules/no-unrecognized-extension-elements.test.mjs
 */
module.exports = function () {
  function check(node, reporter) {
    const parent = node.$parent;

    if (!node.$descriptor.isGeneric || !parent) {
      return;
    }

    const namespace = namespaceOf(node);

    if (!namespace || !isMyextNamespace(namespace)) {
      return;
    }

    const { id, path } = locate(parent);
    const position = path.concat(pathInParent(parent, node) || []);
    const name = `${ namespace.prefix }:${ node.$descriptor.ns.localName }`;
    const problem = namespace.uri === NAMESPACE_URI
      ? `the ${ PREFIX } moddle descriptor is not registered (moddleExtensions)`
      : `namespace "${ namespace.uri }" is not the ${ PREFIX } namespace "${ NAMESPACE_URI }"`;

    reporter.report(
      id,
      `${ name } at ${ position.join('.') } is not recognised: ${ problem }`,
      position
    );
  }

  return { check };
};

function isMyextNamespace({ prefix, uri }) {
  return prefix === PREFIX || uri === NAMESPACE_URI || uri.startsWith(NAMESPACE_BASE);
}

/**
 * The prefix and namespace URI of a generic element, or null if unknown.
 *
 * Usually the URI is on the element's descriptor. There is one exception: when
 * the diagram binds a prefix that bpmn-moddle has registered (such as myext,
 * once the descriptor is registered) to a different URI, the XML parser renames
 * the prefix to `ns0`, `ns1`, ... and records no URI. Then the data was written
 * with the myext prefix if the nearest `xmlns:myext` declaration in scope binds
 * a URI other than NAMESPACE_URI, and that declaration names the URI. The
 * renamed element does not say which prefix it was written with, so if the
 * same scope also rebinds another registered prefix (e.g. `bpmndi`), that
 * prefix's generic elements are taken for myext data as well.
 */
function namespaceOf(node) {
  const ns = node.$descriptor.ns || {};

  if (typeof ns.uri === 'string') {
    return { prefix: ns.prefix, uri: ns.uri };
  }

  const declared = declaredNamespace(node, PREFIX);

  if (declared !== undefined && declared !== NAMESPACE_URI) {
    return { prefix: PREFIX, uri: declared };
  }

  return null;
}

// The URI that the nearest `xmlns:<prefix>` declaration on `node` or one of its
// ancestors binds. A typed element keeps the declaration in `$attrs`, a generic
// element as a property of its own.
function declaredNamespace(node, prefix) {
  const key = `xmlns:${ prefix }`;

  for (let element = node; element; element = element.$parent) {
    const attrs = element.$descriptor && element.$descriptor.isGeneric ? element : element.$attrs;

    if (attrs && typeof attrs[key] === 'string') {
      return attrs[key];
    }
  }

  return undefined;
}
