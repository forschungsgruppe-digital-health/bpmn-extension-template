import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { moddleExtensions } from './tools/lib/vite-moddle-extensions.mjs';

// `npm run test:panel`: the tests in extension/test/ and demo/test/ run in a real
// browser, because bpmn-js and the properties panel need a real DOM with SVG.
//
// The browser is the installed Google Chrome, so nothing is downloaded.
// TEST_BROWSER_CHANNEL=chromium takes the Chromium of Playwright instead
// (`npx playwright install chromium`), as the dev container does.
export default defineConfig({
  // `virtual:moddle-extensions`, the descriptors of .bpmnlintrc, as in the demo.
  plugins: [moddleExtensions()],
  resolve: {
    alias: {
      // demo/src/main.js without the findings: demo/src/diagnostics.js needs
      // `virtual:bpmnlint-config`, which only demo/vite.config.js provides.
      'virtual:diagnostics': fileURLToPath(
        new URL('./demo/src/no-diagnostics.js', import.meta.url)
      )
    }
  },
  test: {
    include: ['extension/test/**/*.test.js', 'demo/test/**/*.test.js'],
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright({
        launchOptions: { channel: process.env.TEST_BROWSER_CHANNEL || 'chrome' }
      }),
      instances: [{ browser: 'chromium' }]
    }
  }
});
