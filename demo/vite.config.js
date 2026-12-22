import { defineConfig } from 'vite';

// On GitHub Pages the app is served from the site's base path: /<repo>/ for a
// project site, / for a <owner>.github.io repository or a custom domain, and
// assets must be requested from there. The Pages workflow sets BASE_PATH from
// actions/configure-pages; locally (dev / preview) it defaults to "/".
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
