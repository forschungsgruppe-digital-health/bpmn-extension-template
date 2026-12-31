/**
 * The core bpmn-js module of this extension and the package's main entry
 * point (`import MyExtModule from 'bpmn-js-my-extension'`). Inject it via
 * `additionalModules` into a bpmn-js `Modeler` or `Viewer`.
 *
 * This module may import only the REQUIRED peers, `bpmn-js` and `diagram-js`.
 * Code that needs the optional properties-panel peers belongs in
 * `./properties-panel.js`, a separate entry point
 * (`bpmn-js-my-extension/properties-panel`). Keeping it out of here lets an
 * application without the properties panel install and bundle this module.
 * `npm run package:smoke` bundles this entry with only the required peers
 * installed and fails if it pulls in an optional one.
 *
 * `KeepUnknownData` keeps data without a type when an element is copied or
 * changes its type. Leave it in: without it, bpmn-js drops that data without a
 * message. A custom renderer, palette entries, context-pad actions or modeling
 * rules go here in the same way, for example:
 *
 *   import MyExtRenderer from './MyExtRenderer.js';
 *
 *   export default {
 *     __init__: ['keepUnknownData', 'myExtRenderer'],
 *     keepUnknownData: ['type', KeepUnknownData],
 *     myExtRenderer: ['type', MyExtRenderer]
 *   };
 *
 * The extension data is valid with or without this module: the moddle
 * descriptor and the lint plugin define and enforce it. Editor modules only
 * change how the data is shown and edited.
 */
import KeepUnknownData from './KeepUnknownData.js';

export default {
  __init__: ['keepUnknownData'],
  keepUnknownData: ['type', KeepUnknownData]
};
