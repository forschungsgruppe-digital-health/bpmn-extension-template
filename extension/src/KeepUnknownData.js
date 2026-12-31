import { is } from 'bpmn-js/lib/util/ModelUtil';

/**
 * Keeps data without a type when an element is copied and pasted or changes
 * its type, for example from a task to a user task.
 *
 * Data without a type is an attribute or an element that no descriptor in
 * `moddleExtensions` describes: data of another extension, or of a newer
 * version of this one. bpmn-js loads and saves it, but leaves it out when it
 * copies an element, and a change of type is a copy too. The data would be
 * gone after the next save, without a message.
 *
 * In a viewer nothing copies, so this module does nothing there.
 */
export default function KeepUnknownData(eventBus, moddle) {

  // Attributes without a type are in `$attrs`, which bpmn-js never reads when
  // it copies. This runs for every copied element, nested ones included, and
  // before the listeners of bpmn-js (1000), which may end the event.
  //
  // After a change of type, the new type may declare a name that had no type
  // before, such as `messageRef` on a receive task. That attribute is left
  // out: its text is not a value of the declared property, and a text in a
  // reference makes the diagram impossible to save.
  eventBus.on('moddleCopy.canCopyProperties', 1500, ({ sourceElement, targetElement }) => {
    for (const [ name, value ] of Object.entries(sourceElement.$attrs || {})) {
      if (!moddle.getPropertyDescriptor(targetElement, name)) {
        targetElement.set(name, value);
      }
    }
  });

  // Elements without a type are skipped by bpmn-js. This runs after other
  // extensions (1000 by default), which may copy their own data another way.
  eventBus.on('moddleCopy.canCopyProperty', 100, ({ parent, property }) => {
    if (is(parent, 'bpmn:ExtensionElements') && property?.$descriptor?.isGeneric) {
      return copyGeneric(moddle, property, parent);
    }
  });
}

KeepUnknownData.$inject = [ 'eventBus', 'moddle' ];

/** Copies an element without a type with its attributes, text and children. */
function copyGeneric(moddle, element, parent) {
  const { $type, $children, ...attributes } = element;

  const copy = moddle.createAny($type, element.$descriptor.ns.uri, attributes);
  copy.$parent = parent;

  if ($children) {
    copy.$children = $children.map((child) => copyGeneric(moddle, child, copy));
  }

  return copy;
}
