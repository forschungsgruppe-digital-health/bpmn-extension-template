#!/usr/bin/env node
//
// Negative lint test: assert that bpmnlint REJECTS the deliberately broken
// diagrams under examples/invalid/, and rejects them for the right reason.
//
// `npm run lint:invalid` exits non-zero for any problem, including a crash
// (an unloadable plugin, rule or moddle extension) and a fixture that does not
// even parse. Simply inverting that exit code would report those as "the rules
// fire". This wrapper runs the same bpmnlint CLI with the repo's .bpmnlintrc
// on each fixture on its own and passes only if, for every fixture:
//   - bpmnlint exits 1 and writes nothing to stderr (no crash),
//   - no report is a "Parse error" or an "Import warning" (negative fixtures
//     must be well-formed and only *semantically* broken), and
//   - at least one error comes from a rule of a plugin that .bpmnlintrc
//     configures (or, if it configures no plugin, from any rule).
//
// Linting each fixture on its own matters once there is more than one: in a
// single run over all of them, a rule that stops firing on its fixture would
// be hidden by the errors the other fixtures still produce. It does not check
// *which* plugin rule fires on which fixture.
//
// The fixtures are found with the discovery rule all checks share
// (tools/lib/diagrams.mjs); none at all fails.
//
// Requires a prior `npm install`.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { DiagramsError, findDiagrams } from './lib/diagrams.mjs';

const INVALID_DIR = 'examples/invalid';

function fail(message, details = '') {
  console.error(`FAIL negative lint: ${message}`);
  if (details) details.split('\n').forEach((l) => console.error(`     ${l}`));
  process.exit(1);
}

// Rule-name prefixes of the plugins .bpmnlintrc enables, e.g. "myext" for
// "plugin:myext/recommended" or a rule key "myext/annotation-requires-category".
function pluginPrefixes(config) {
  const prefixes = new Set();
  for (const entry of [].concat(config.extends || [])) {
    const m = /^plugin:(.+)\/[^/]+$/.exec(entry);
    if (m) prefixes.add(m[1]);
  }
  for (const rule of Object.keys(config.rules || {})) {
    const i = rule.lastIndexOf('/');
    if (i > 0 && rule.slice(0, i) !== 'bpmnlint') prefixes.add(rule.slice(0, i));
  }
  return [...prefixes];
}

let fixtures = [];
try {
  fixtures = findDiagrams(INVALID_DIR);
} catch (err) {
  if (!(err instanceof DiagramsError)) throw err;
  fail(err.message);
}
if (!fixtures.length) {
  fail(`no negative fixture (*.bpmn) under ${INVALID_DIR}/; add one per lint rule.`);
}

let bin;
try {
  bin = createRequire(import.meta.url).resolve('bpmnlint/bin/bpmnlint.js');
} catch {
  fail("bpmnlint is not installed. Run 'npm install' first.");
}

const config = JSON.parse(readFileSync('.bpmnlintrc', 'utf8'));
const prefixes = pluginPrefixes(config);

// Report rows look like "  <element id>  error  <message>  <rule name>"; the
// id may be empty and the rule name is the last column. Parse errors and
// import warnings (the only rows without a rule name) are rejected first.
// The lookahead stops an id-less "warning"/"info"/"rule-error" row whose
// message starts with the word "error" from being counted as an error.
const ROW = /^\s+(?:(?!(?:warning|info|rule-error)\s)\S+\s+)?error\s+.*\S\s+(\S+)\s*$/;

// Lint one fixture and return the rule names of its errors; fail unless it is
// rejected for the right reason.
function lintFixture(file) {
  // --no-warnings keeps Node runtime warnings out of stderr, where they would
  // be mistaken for a crash.
  const res = spawnSync(process.execPath, ['--no-warnings', bin, file], {
    encoding: 'utf8',
  });
  const stdout = stripVTControlCharacters(res.stdout || '');
  const stderr = stripVTControlCharacters(res.stderr || '').trim();

  if (stdout.trim()) console.log(stdout.trimEnd());

  if (res.error) fail(`could not run bpmnlint on ${file}: ${res.error.message}`);
  if (res.status !== 0 && (res.status !== 1 || stderr)) {
    fail(
      `bpmnlint crashed on ${file} (exit ${res.status ?? res.signal}); a crash does not prove that a rule fires.`,
      stderr
    );
  }

  const lines = stdout.split('\n');

  // A rule that throws is reported as "rule-error" and does not fail the run.
  const crashed = lines.filter((l) => /^\s+(?:\S+\s+)?rule-error\s/.test(l));
  if (crashed.length) {
    fail(`a lint rule threw an exception on ${file}.`, crashed.map((l) => l.trim()).join('\n'));
  }

  if (res.status === 0) {
    fail(
      `bpmnlint accepted ${file}: no rule reported an error ` +
        `(a rule is not firing, is switched off, or is set to "warn").`
    );
  }

  const broken = lines.filter((l) => /\b(Parse error|Import warning): /.test(l));
  if (broken.length) {
    fail(
      `negative fixture ${file} is structurally broken; it must parse cleanly and violate a lint rule only.`,
      broken.map((l) => l.trim()).join('\n')
    );
  }

  const fired = lines.map((l) => ROW.exec(l)?.[1]).filter(Boolean);
  if (!fired.length) {
    fail(`bpmnlint exited 1 on ${file} but reported no rule error; cannot tell which rule fired.`);
  }

  const own = fired.filter((rule) => prefixes.some((p) => rule.startsWith(`${p}/`)));
  if (prefixes.length && !own.length) {
    fail(
      `no rule of the configured plugin(s) ${prefixes.join(', ')} fired on ${file}; ` +
        `only ${[...new Set(fired)].join(', ')} did.`
    );
  }

  return fired;
}

const fired = fixtures.flatMap(lintFixture);

const counts = Object.entries(
  fired.reduce((acc, rule) => ({ ...acc, [rule]: (acc[rule] || 0) + 1 }), {})
)
  .map(([rule, n]) => `${rule} (${n})`)
  .join(', ');
console.log(
  `OK   negative lint: ${fixtures.length} fixture(s) under examples/invalid/, each rejected on its own, by ${counts}`
);
