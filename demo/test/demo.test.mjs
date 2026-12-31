// `npm run test:demo`: open the built demo (demo/dist/, from `npm run demo:build`)
// in a browser and use it as a visitor does. The build proves only that the files
// can be bundled; a page that throws at the start still builds.
//
// The browser is the one of the panel test (vitest.config.js): the installed
// Google Chrome, or with TEST_BROWSER_CHANNEL=chromium the Chromium of Playwright.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

const DEMO = fileURLToPath(new URL('..', import.meta.url));

// The group of the annotation is in this module, which demo/src/main.js imports. A
// repository without a properties panel has deleted it.
const hasPanel = existsSync(new URL('../../extension/src/properties-panel.js', import.meta.url));

// The list of findings needs bpm-plus-diagnostics, an optional dependency of the
// demo (demo/vite.config.js).
function hasDiagnostics() {
  try {
    createRequire(import.meta.url).resolve('@forschungsgruppe-digital-health/bpm-plus-diagnostics');
    return true;
  } catch {
    return false;
  }
}

let server;
let browser;

before(async () => {
  assert.ok(existsSync(new URL('../dist/index.html', import.meta.url)),
    'demo/dist/ is missing: run `npm run demo:build` first');
  server = await preview({ root: DEMO, logLevel: 'silent' });
  browser = await chromium.launch({ channel: process.env.TEST_BROWSER_CHANNEL || 'chrome' });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

// Open the demo and wait for the import. `change` rewrites the bundled script on
// its way to the page: the example diagram is a string in it.
async function open(t, change) {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(30_000);
  const errors = [];
  const threw = new Promise((resolve) => {
    page.on('pageerror', (error) => {
      errors.push(error.message);
      resolve();
    });
  });

  let changed = !change;
  if (change) {
    await page.route('**/*.js', async (route) => {
      const response = await route.fetch();
      const script = await response.text();
      const body = change(script);
      changed ||= body !== script;
      await route.fulfill({ response, body });
    });
  }

  await page.goto(server.resolvedUrls.local[0]);
  // Wait for the import, or for the first error on the page.
  // After a timeout, the status that the caller compares still says "Loading".
  const imported = page.locator('#status:not([data-kind="pending"])').waitFor().catch(() => {});
  await Promise.race([imported, threw]);
  assert.deepEqual(errors, [], 'the page threw');
  assert.ok(changed, 'the example in the bundled script was not changed');
  return page;
}

const status = (page) => page.locator('#status').textContent();

test('the built demo opens the example', async (t) => {
  const page = await open(t);
  assert.equal(await status(page), 'Imported, no warnings');
});

test('the properties panel shows the annotation of the example', {
  skip: !hasPanel && 'there is no extension/src/properties-panel.js'
}, async (t) => {
  const page = await open(t);
  await page.locator('[data-element-id="Task_1"]').first().click();
  await page.locator('[data-group-id="group-myext-annotation"] .bio-properties-panel-group-header').click();
  assert.equal(await page.locator('[data-entry-id="myext-category"] input').inputValue(), 'quality');
});

test('a misspelled element shows the warning of the import', async (t) => {
  const page = await open(t, (script) => script
    .replace('<myext:annotation category', '<myext:annotaton category')
    .replace('</myext:annotation>', '</myext:annotaton>'));
  assert.match(await status(page), /^Imported with 1 warning\(s\): .*myext:annotaton/);
});

test('a failed export shows its message', async (t) => {
  const page = await open(t, (script) => script
    .replace('xmlns:myext="http://example.com/schema/my-extension/1.0"',
      'xmlns:myext="http://example.com/schema/my-extension/2.0"'));
  await page.locator('#download').click();
  await page.locator('#status[data-kind="error"]').waitFor();
  assert.match(await status(page), /^Export failed: /);
});

test('a finding of a lint rule appears in the list below the diagram', {
  skip: !hasDiagnostics() && 'bpm-plus-diagnostics is not installed'
}, async (t) => {
  const page = await open(t, (script) => script
    .replace('<myext:annotation category="quality"', '<myext:annotation'));
  const findings = page.locator('#findings');
  await findings.getByText('1 finding', { exact: true }).waitFor();
  assert.match(await findings.textContent(), /category/);
});
