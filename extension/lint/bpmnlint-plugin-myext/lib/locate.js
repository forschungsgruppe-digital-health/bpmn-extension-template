// Report locations shared by the plugin's rules.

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

/**
 * The containment property (and index, for a list) under which `parent` holds
 * `child`, e.g. `[ 'values', 1 ]`, or null if it holds it nowhere. References
 * are skipped: they point at elements held elsewhere.
 */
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

module.exports = { locate, pathInParent };
