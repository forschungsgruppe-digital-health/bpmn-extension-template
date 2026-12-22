import { defineConfig } from 'vite';

// For GitHub Pages (project site) the app is served from /<repo>/, so assets
// must be requested from that sub-path. The Pages workflow sets BASE_PATH;
// locally (dev / preview) it defaults to "/".
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  resolve: {
    // extension/src lives outside demo/ and resolves bare imports from the repo
    // root. If npm nests these packages under demo/node_modules instead of
    // hoisting them, the build would otherwise see two copies (or an empty
    // optional-peer stub). Dedupe forces a single copy for the whole bundle.
    dedupe: [
      'bpmn-js',
      'diagram-js',
      'bpmn-js-properties-panel',
      '@bpmn-io/properties-panel'
    ]
  }
});
