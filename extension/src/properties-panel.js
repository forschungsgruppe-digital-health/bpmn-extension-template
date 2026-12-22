import MyExtModule from './index.js';
import MyExtPropertiesProvider from './MyExtPropertiesProvider.js';

/**
 * The OPTIONAL properties-panel module of this extension, published as its
 * own entry point:
 *
 *   import MyExtPropertiesPanelModule from 'bpmn-js-my-extension/properties-panel';
 *
 * It adds an "Annotation (myext)" group to the bpmn-js properties panel for
 * authoring the <myext:annotation> data. It imports the optional peers
 * `@bpmn-io/properties-panel` and `bpmn-js-properties-panel`, so an
 * application that uses this entry point installs both and also adds
 * `BpmnPropertiesPanelModule` (and usually `BpmnPropertiesProviderModule`)
 * from `bpmn-js-properties-panel` to `additionalModules`.
 *
 * It depends on the core module (`./index.js`), so adding this module alone is
 * enough; listing both is harmless.
 */
export default {
  __depends__: [MyExtModule],
  __init__: ['myExtPropertiesProvider'],
  myExtPropertiesProvider: ['type', MyExtPropertiesProvider]
};
