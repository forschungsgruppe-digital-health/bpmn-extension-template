import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import {
  TextFieldEntry,
  isTextFieldEntryEdited,
  CheckboxEntry,
  isCheckboxEntryEdited
} from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { useCallback } from '@bpmn-io/properties-panel/preact/hooks';
import { useService } from 'bpmn-js-properties-panel';

const LOW_PRIORITY = 500;
const ANNOTATION_TYPE = 'myext:Annotation';

// Registered by bpmn-js-properties-panel. It runs a list of commands as ONE
// command-stack entry, so a panel edit that has to create several moddle
// elements is still a single undo step.
const MULTI_COMMAND = 'properties-panel.multi-command-executor';

/**
 * Adds an "Annotation (myext)" group to the properties panel for every flow
 * node, letting you author the <myext:annotation> data interactively — the
 * same data the moddle descriptor defines and the bpmnlint rule checks.
 *
 * Two rules keep the panel from producing diagrams the lint plugin rejects or
 * that take several undos to revert:
 *
 * - Every edit collects its changes as `element.updateModdleProperties`
 *   commands and executes them together via `MULTI_COMMAND`. Missing
 *   `extensionElements` / `<myext:annotation>` are created as plain moddle
 *   objects and attached by those commands, so one edit is one undo step.
 * - Only the "Category" field creates the annotation, and only with a
 *   non-blank value (mirroring `myext/annotation-requires-category`).
 *   "Reviewed" stays disabled until the annotation has a category. An empty
 *   category is refused, so a button removes the annotation.
 *
 * This mirrors the canonical bpmn-io properties-panel-extension pattern:
 * https://github.com/bpmn-io/bpmn-js-examples/tree/main/properties-panel-extension
 */
export default function MyExtPropertiesProvider(propertiesPanel) {
  this.getGroups = function (element) {
    return function (groups) {
      if (is(element, 'bpmn:FlowNode')) {
        groups.push(createAnnotationGroup(element));
      }
      return groups;
    };
  };

  // Asked by bpmn-js-properties-panel from 5.63.0 on, with the path that a lint
  // rule reports. An editor uses the answer to open the field of a finding.
  this.getEntryId = getEntryId;

  propertiesPanel.registerProvider(LOW_PRIORITY, this);
}

MyExtPropertiesProvider.$inject = ['propertiesPanel'];

function createAnnotationGroup(element) {
  const entries = [
    { id: 'myext-category', element, component: CategoryEntry, isEdited: isTextFieldEntryEdited },
    { id: 'myext-reviewed', element, component: ReviewedEntry, isEdited: isCheckboxEntryEdited }
  ];

  if (getAnnotation(element)) {
    entries.push({ id: 'myext-remove', element, component: RemoveEntry });
  }

  return { id: 'myext-annotation', label: 'Annotation (myext)', entries };
}

/**
 * The entry that edits the property at `path`, such as
 * `['extensionElements', 'values', 0, 'category']`, or null. The group shows the
 * first annotation of an element, so only its properties have an entry: the one
 * with the id `myext-<name of the property>`.
 */
function getEntryId(element, path) {
  const owner = path.slice(0, -1).reduce((value, key) => value?.[key], getBusinessObject(element));

  if (!is(element, 'bpmn:FlowNode') || !owner || owner !== getAnnotation(element)) {
    return null;
  }

  const entryId = `myext-${path.at(-1)}`;
  return createAnnotationGroup(element).entries.some(({ id }) => id === entryId) ? entryId : null;
}

function CategoryEntry(props) {
  const { element, id } = props;
  const commandStack = useService('commandStack');
  const bpmnFactory = useService('bpmnFactory');
  const translate = useService('translate');
  const debounce = useService('debounceInput');

  const getValue = () => {
    const annotation = getAnnotation(element);
    return annotation ? annotation.get('category') || '' : '';
  };

  // Mirrors myext/annotation-requires-category: an existing annotation needs a
  // non-blank category. An empty field on an element without an annotation is
  // fine — there is simply no annotation. Memoised so the entry does not
  // re-validate (and drop the message) on every render.
  const validate = useCallback((value) => {
    if (isBlank(value) && (value || getAnnotation(element))) {
      return translate('Category must not be empty.');
    }
    return null;
  }, [element, translate]);

  const setValue = (value, error) => {
    // The panel still calls setValue for invalid input; never write it.
    if (error || isBlank(value)) {
      return;
    }

    const annotation = getAnnotation(element);

    if (annotation) {
      commandStack.execute(MULTI_COMMAND, [
        updateModdleProperties(element, annotation, { category: value })
      ]);
      return;
    }

    // Create the annotation with its category in the same undo step.
    commandStack.execute(
      MULTI_COMMAND,
      addAnnotationCommands(element, bpmnFactory, { category: value })
    );
  };

  return TextFieldEntry({
    element,
    id,
    label: translate('Category'),
    getValue,
    setValue,
    validate,
    debounce
  });
}

function ReviewedEntry(props) {
  const { element, id } = props;
  const commandStack = useService('commandStack');
  const translate = useService('translate');

  const editable = hasCategory(getAnnotation(element));

  const getValue = () => {
    const annotation = getAnnotation(element);
    return annotation ? !!annotation.get('reviewed') : false;
  };

  const setValue = (value) => {
    const annotation = getAnnotation(element);

    // Never create an annotation from here: it would have no category.
    if (!hasCategory(annotation)) {
      return;
    }

    commandStack.execute(MULTI_COMMAND, [
      updateModdleProperties(element, annotation, { reviewed: !!value })
    ]);
  };

  return CheckboxEntry({
    element,
    id,
    label: translate('Reviewed'),
    description: editable ? undefined : translate('Set a category first.'),
    disabled: !editable,
    getValue,
    setValue
  });
}

function RemoveEntry(props) {
  const { element, id } = props;
  const commandStack = useService('commandStack');
  const translate = useService('translate');

  const remove = () => {
    commandStack.execute(MULTI_COMMAND, removeAnnotationCommands(element));
  };

  // The panel has no entry with a button, so this one is plain HTML.
  return h('div', { class: 'bio-properties-panel-entry', 'data-entry-id': id },
    h('button', { type: 'button', onClick: remove }, translate('Remove annotation'))
  );
}

// --- moddle helpers ------------------------------------------------------

function getAnnotation(element) {
  const extensionElements = getBusinessObject(element).get('extensionElements');
  if (!extensionElements) {
    return null;
  }
  return (extensionElements.get('values') || []).find((v) => is(v, ANNOTATION_TYPE)) || null;
}

function hasCategory(annotation) {
  return !!annotation && !isBlank(annotation.get('category'));
}

function isBlank(value) {
  return !(value || '').trim();
}

/**
 * Builds (but does not execute) the commands that attach a new
 * <myext:annotation> with `properties`, creating <bpmn:extensionElements>
 * first if the element has none. The new moddle objects are not part of the
 * diagram until the commands run, so undoing them leaves no empty
 * <bpmn:extensionElements/> or <myext:annotation/> behind.
 */
function addAnnotationCommands(element, bpmnFactory, properties) {
  const businessObject = getBusinessObject(element);
  const commands = [];

  let extensionElements = businessObject.get('extensionElements');
  if (!extensionElements) {
    extensionElements = createElement('bpmn:ExtensionElements', { values: [] }, businessObject, bpmnFactory);
    commands.push(updateModdleProperties(element, businessObject, { extensionElements }));
  }

  const annotation = createElement(ANNOTATION_TYPE, properties, extensionElements, bpmnFactory);
  commands.push(updateModdleProperties(element, extensionElements, {
    values: [...(extensionElements.get('values') || []), annotation]
  }));

  return commands;
}

/**
 * Builds (but does not execute) the commands that remove the annotation with
 * its notes. Data of other extensions stays. Without any, the empty
 * <bpmn:extensionElements> goes too.
 */
function removeAnnotationCommands(element) {
  const businessObject = getBusinessObject(element);
  const extensionElements = businessObject.get('extensionElements');
  const annotation = getAnnotation(element);
  const values = extensionElements.get('values').filter((value) => value !== annotation);

  return [
    values.length
      ? updateModdleProperties(element, extensionElements, { values })
      : updateModdleProperties(element, businessObject, { extensionElements: undefined })
  ];
}

function createElement(type, properties, parent, bpmnFactory) {
  const moddleElement = bpmnFactory.create(type, properties);
  moddleElement.$parent = parent;
  return moddleElement;
}

function updateModdleProperties(element, moddleElement, properties) {
  return {
    cmd: 'element.updateModdleProperties',
    context: { element, moddleElement, properties }
  };
}
