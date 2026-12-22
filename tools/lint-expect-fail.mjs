#!/usr/bin/env node
//
// Negative lint test: assert that bpmnlint REJECTS the deliberately broken
// diagrams under examples/invalid/, and rejects them for the right reason.
//
// `npm run lint:invalid` exits non-zero for any problem, including a crash
// (an unloadable plugin, rule or moddle extension) and a fixture that does not
// even parse. Simply inverting that exit code would report those as "the rules
// fire". This wrapper runs the same bpmnlint CLI with the repo's .bpmnlintrc
// and passes only if:
//   - bpmnlint exits 1 and writes nothing to stderr (no crash),
//   - no report is a "Parse error" or an "Import warning" (negative fixtures
//     must be well-formed and only *semantically* broken), and
//   - at least one error comes from a rule of a plugin that .bpmnlintrc
//     configures (or, if it configures no plugin, from any rule).
//
// It checks the fixtures as a set, not which rule fires on which file.
//
// Requires Node >= 22 (uses fs.globSync) and a prior `npm install`.
import { readFileSync, globSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';

const INVALID_GLOB = 'examples/invalid/**/*.bpmn';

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

const fixtures = globSync(INVALID_GLOB);
if (!fixtures.length) {
  fail(`no negative fixtures match ${INVALID_GLOB}; add one per lint rule.`);
}

let bin;
try {
  bin = createRequire(import.meta.url).resolve('bpmnlint/bin/bpmnlint.js');
} catch {
  fail("bpmnlint is not installed. Run 'npm install' first.");
}

// --no-warnings keeps Node runtime warnings out of stderr, where they would be
// mistaken for a crash.
const res = spawnSync(process.execPath, ['--no-warnings', bin, INVALID_GLOB], {
  encoding: 'utf8',
});
const stdout = stripVTControlCharacters(res.stdout || '');
const stderr = stripVTControlCharacters(res.stderr || '').trim();

if (stdout.trim()) console.log(stdout.trimEnd());

if (res.error) fail(`could not run bpmnlint: ${res.error.message}`);
if (res.status !== 0 && (res.status !== 1 || stderr)) {
  fail(
    `bpmnlint crashed (exit ${res.status ?? res.signal}); a crash does not prove that a rule fires.`,
    stderr
  );
}

const lines = stdout.split('\n');

// A rule that throws is reported as "rule-error" and does not fail the run.
const crashed = lines.filter((l) => /^\s+(?:\S+\s+)?rule-error\s/.test(l));
if (crashed.length) {
  fail('a lint rule threw an exception.', crashed.map((l) => l.trim()).join('\n'));
}

if (res.status === 0) {
  fail(
    `bpmnlint accepted ${INVALID_GLOB}: no rule reported an error ` +
      `(a rule is not firing, is switched off, or is set to "warn").`
  );
}

const broken = lines.filter((l) => /\b(Parse error|Import warning): /.test(l));
if (broken.length) {
  fail(
    'a negative fixture is structurally broken; it must parse cleanly and violate a lint rule only.',
    broken.map((l) => l.trim()).join('\n')
  );
}

// Report rows look like "  <element id>  error  <message>  <rule name>"; the
// id may be empty and the rule name is the last column. Parse errors and
// import warnings (the only rows without a rule name) were rejected above.
// The lookahead stops an id-less "warning"/"info"/"rule-error" row whose
// message starts with the word "error" from being counted as an error.
const ROW = /^\s+(?:(?!(?:warning|info|rule-error)\s)\S+\s+)?error\s+.*\S\s+(\S+)\s*$/;
const fired = lines.map((l) => ROW.exec(l)?.[1]).filter(Boolean);
if (!fired.length) {
  fail(`bpmnlint exited 1 but reported no rule error; cannot tell which rule fired.`);
}

const config = JSON.parse(readFileSync('.bpmnlintrc', 'utf8'));
const prefixes = pluginPrefixes(config);
const own = fired.filter((rule) => prefixes.some((p) => rule.startsWith(`${p}/`)));
if (prefixes.length && !own.length) {
  fail(
    `no rule of the configured plugin(s) ${prefixes.join(', ')} fired; ` +
      `only ${[...new Set(fired)].join(', ')} did.`
  );
}

const counts = Object.entries(
  fired.reduce((acc, rule) => ({ ...acc, [rule]: (acc[rule] || 0) + 1 }), {})
)
  .map(([rule, n]) => `${rule} (${n})`)
  .join(', ');
console.log(
  `OK   negative lint: ${fixtures.length} fixture(s) under examples/invalid/ rejected by ${counts}`
);
