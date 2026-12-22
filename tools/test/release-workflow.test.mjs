// Guard for the lint plugin's directory in the publish job (issue #37).
//
// The publish job in release-please.yml names the lint plugin's workspace in
// its PLUGIN_DIR env, because a workflow cannot read the workspaces of
// package.json. After a rename of the plugin directory, a stale PLUGIN_DIR
// would surface only in a release run, after Release Please has tagged the
// release: the publish job then stops before publishing anything, and the
// release reaches npm only after a fix and a re-run. This test moves that
// failure to `npm run validate`: PLUGIN_DIR must be the directory of the one
// published (not private) lint-plugin workspace (tools/lib/lint-plugins.mjs).
//
// The workflow is read line by line, offline, without a YAML parser.
// See the rename checklist in README.md (Using the template).
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { ROOT } from '../lib/config.mjs';
import { lintPluginWorkspaces } from '../lib/lint-plugins.mjs';

const WORKFLOW = '.github/workflows/release-please.yml';

const unquote = (value) => value.replace(/^(['"])(.*)\1$/, '$2');

test(`PLUGIN_DIR in ${WORKFLOW} is the published lint-plugin workspace`, () => {
  const text = readFileSync(join(ROOT, WORKFLOW), 'utf8');
  const values = [...text.matchAll(/^\s*PLUGIN_DIR\s*:\s*(.*?)\s*(?:#.*)?$/gm)].map((m) => unquote(m[1]));
  assert.equal(values.length, 1, `${WORKFLOW} must set PLUGIN_DIR exactly once (found ${values.length})`);

  const published = lintPluginWorkspaces()
    .filter(({ manifest }) => !manifest.private)
    .map(({ dir }) => posix.normalize(dir));
  assert.equal(
    published.length,
    1,
    `the publish job publishes one lint plugin, but the workspaces of package.json hold ${published.length} ` +
      `published bpmnlint-plugin-* packages (${published.join(', ') || 'none'})`
  );
  assert.equal(
    posix.normalize(values[0]),
    published[0],
    `PLUGIN_DIR in ${WORKFLOW} is "${values[0]}", but the lint plugin's workspace is ${published[0]}. ` +
      'Set PLUGIN_DIR to it (after renaming the plugin directory, see the rename checklist in README.md).'
  );
});
