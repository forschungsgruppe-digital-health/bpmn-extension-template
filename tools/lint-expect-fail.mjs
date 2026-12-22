#!/usr/bin/env node
//
// Negative lint test: every diagram under examples/invalid/ must be rejected
// by exactly the lint rule it was written for, and every rule of this
// repository's lint plugins must have such a diagram.
//
// WHICH RULE. A fixture's directory below examples/invalid/ is the id of the
// one rule that must reject it, as bpmnlint reports it (the last column of its
// output):
//
//   examples/invalid/myext/annotation-requires-category/missing-category.bpmn
//     -> myext/annotation-requires-category   (a rule of the myext plugin)
//   examples/invalid/end-event-required/no-end-event.bpmn
//     -> end-event-required                   (a bpmnlint core rule)
//
// A directory may hold several fixtures. A fixture directly in
// examples/invalid/, or in a directory that names no rule .bpmnlintrc enables
// as "error" (an unknown rule, one switched "off" or set to "warn"), fails.
//
// EACH FIXTURE is linted on its own, with the bpmnlint CLI and the repo's
// .bpmnlintrc (the same run as `npm run lint:invalid`, one file at a time). It
// passes only if
//   - bpmnlint exits 1 and writes nothing to stderr: a crash (a plugin, rule
//     or moddle extension that cannot be loaded, a rule that throws) is a
//     failure, not a rejection;
//   - no report is a "Parse error" or an "Import warning": a negative fixture
//     must be well-formed and broken only in the way its rule checks;
//   - every report (error, warning or info) comes from the expected rule, and
//     there is at least one. bpmnlint's problem count must equal the number of
//     reports attributed to a rule, so none goes unread.
// So a rule that stops firing fails its own fixture, even while other rules or
// other fixtures still produce errors; and a fixture cannot pass because some
// other rule happens to reject it.
//
// COVERAGE. Every rule that a lint plugin of this repository ships (an npm
// workspace named bpmnlint-plugin-<key>; see tools/lib/lint-plugins.mjs) must
// have at least one fixture, in examples/invalid/<key>/<rule>/.
//
// The fixtures are found with the discovery rule all checks share
// (tools/lib/diagrams.mjs); none at all fails. The round-trip, `xsd` and
// `xsd:ext` check every diagram under examples/, so they must pass on the
// negative fixtures too. Those checks are tested against broken diagrams in
// tools/test/, not here.
//
// Exit 0 = every fixture is rejected by exactly its rule and every plugin rule
// has a fixture; 1 = not (each failing fixture and rule is listed with the
// reason). Run from the repository root, as `npm run lint:invalid:expect-fail`
// does. Requires a prior `npm install`.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { posix } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { DiagramsError, findDiagrams } from './lib/diagrams.mjs';
import { lintPluginRules, lintPluginWorkspaces } from './lib/lint-plugins.mjs';

const INVALID_DIR = 'examples/invalid';
const LINT_CONFIG = '.bpmnlintrc';
const require = createRequire(import.meta.url);

// bpmnlint's summary line: "✖ 2 problems (1 error, 1 warning)".
const SUMMARY = /(\d+) problems? \((\d+) errors?, (\d+) warnings?\)/;

const indent = (text) => text.split('\n').map((l) => `       ${l}`).join('\n');

/** Stops the run before any fixture is linted. */
class Abort extends Error {
  constructor(message, details = '') {
    super(message);
    this.details = details;
  }
}

// ---- inputs --------------------------------------------------------------

function loadFixtures() {
  let fixtures;
  try {
    fixtures = findDiagrams(INVALID_DIR);
  } catch (err) {
    if (!(err instanceof DiagramsError)) throw err;
    throw new Abort(err.message);
  }
  if (!fixtures.length) {
    throw new Abort(`no negative fixture (*.bpmn) under ${INVALID_DIR}/; add one per lint rule, in ${INVALID_DIR}/<rule id>/.`);
  }
  return fixtures;
}

function loadBpmnlint() {
  try {
    return {
      bin: require.resolve('bpmnlint/bin/bpmnlint.js'),
      Linter: require('bpmnlint').Linter,
      NodeResolver: require('bpmnlint/lib/resolver/node-resolver')
    };
  } catch (err) {
    throw new Abort("bpmnlint is not installed. Run 'npm install' first.", err.message);
  }
}

// The rules the configuration enables, by the name bpmnlint reports, with
// their category ("error", "warn", "info" or "off"), as bpmnlint resolves them
// (extends chains included, later entries overriding earlier ones).
async function ruleCategories({ Linter, NodeResolver }) {
  let config;
  try {
    config = JSON.parse(readFileSync(LINT_CONFIG, 'utf8'));
  } catch (err) {
    throw new Abort(`cannot read ${LINT_CONFIG}: ${err.message}`);
  }
  const categories = new Map();
  try {
    const linter = new Linter({ config, resolver: new NodeResolver() });
    const rules = await linter.resolveConfiguredRules(config);
    for (const [name, value] of Object.entries(rules)) {
      categories.set(name, linter.parseRuleValue(value).category);
    }
  } catch (err) {
    throw new Abort(`bpmnlint cannot resolve the rules ${LINT_CONFIG} configures, so no fixture can prove anything.`, err.message);
  }
  return categories;
}

// This repository's lint plugins and the rules they ship; each rule needs a fixture.
function loadPlugins() {
  const root = process.cwd();
  try {
    return lintPluginWorkspaces({ root }).map((plugin) => ({ ...plugin, rules: lintPluginRules(plugin, { root }) }));
  } catch (err) {
    throw new Abort('cannot list the rules of the lint plugin workspaces.', err.message);
  }
}

// ---- one fixture ---------------------------------------------------------

/** The rule a fixture's directory names ('' for one directly in INVALID_DIR). */
function expectedRule(file) {
  const dir = posix.dirname(file.slice(INVALID_DIR.length + 1));
  return dir === '.' ? '' : dir;
}

/**
 * Lint `file` on its own and check that exactly `rule` rejects it.
 * @returns {{ problems: string[], reported: string[], output: string }}
 */
function checkFixture(file, rule, { bin, categories, example }) {
  const problems = [];

  // Why `rule` cannot reject the fixture at all. The fixture is linted anyway,
  // so the report shows what does reject it.
  const name = posix.basename(file);
  const category = categories.get(rule);
  if (!rule) {
    problems.push(
      `it is not in a rule directory. Move it to ${INVALID_DIR}/<rule id>/${name}, named after the one ` +
        `rule that must reject it (e.g. ${INVALID_DIR}/${example}/${name}).`
    );
  } else if (category === undefined) {
    problems.push(
      `its directory names no rule that ${LINT_CONFIG} configures: "${rule}". The path below ` +
        `${INVALID_DIR}/ must be a rule id as bpmnlint reports it (e.g. ${INVALID_DIR}/${example}/).`
    );
  } else if (category === 'off') {
    problems.push(`${rule} is switched off in ${LINT_CONFIG}, so it cannot reject the fixture.`);
  } else if (category !== 'error') {
    problems.push(`${rule} is set to "${category}" in ${LINT_CONFIG}; only a rule set to "error" rejects a diagram.`);
  }
  const usable = !problems.length;

  // --no-warnings keeps Node runtime warnings out of stderr, where they would
  // be mistaken for a crash.
  const res = spawnSync(process.execPath, ['--no-warnings', bin, file], { encoding: 'utf8' });
  const stdout = stripVTControlCharacters(res.stdout || '').trimEnd();
  const stderr = stripVTControlCharacters(res.stderr || '').trim();
  const output = [stdout.replace(/^\n+/, ''), stderr].filter(Boolean).join('\n');

  if (res.error) {
    problems.push(`could not run bpmnlint: ${res.error.message}`);
    return { problems, reported: [], output };
  }
  if (stderr || (res.status !== 0 && res.status !== 1)) {
    problems.push(
      `bpmnlint crashed (exit ${res.status ?? res.signal}${stderr ? ', output on stderr' : ''}); ` +
        'a crash does not show that a rule fires.'
    );
    return { problems, reported: [], output };
  }

  const lines = stdout.split('\n');
  if (lines.some((l) => /\b(?:Parse error|Import warning): /.test(l))) {
    problems.push(
      'it does not import cleanly (parse error or import warning). A negative fixture must be well-formed ' +
        'and break only the rule its directory names; it must pass the round-trip, xsd and xsd:ext too.'
    );
    return { problems, reported: [], output };
  }

  // A report row is "  <id>  <category>  <message>  <rule>"; the rule name is
  // the last column of its first line. Only rows that end in a configured
  // rule's name count, so the continuation line of a multi-line message does not.
  const reported = lines
    .filter((l) => /^\s+\S/.test(l))
    .map((l) => l.trim().split(/\s+/).pop())
    .filter((n) => categories.has(n));
  const summary = SUMMARY.exec(stdout);
  const total = summary ? Number(summary[1]) : 0;
  if (total !== reported.length) {
    problems.push(
      `cannot attribute every report to a rule: bpmnlint counts ${total} problem(s), but ` +
        `${reported.length} report row(s) name a configured rule.`
    );
  }

  const others = [...new Set(reported.filter((n) => n !== rule))];
  if (others.length && category !== undefined) {
    problems.push(
      `it is also reported by ${others.join(', ')}. A negative fixture must violate only the rule its ` +
        `directory names (${rule}); fix what else it breaks.`
    );
  } else if (others.length) {
    // not in a rule's directory: say where it would go
    problems.push(
      `bpmnlint reports it under ${others.join(', ')}. If it is meant for ` +
        `${others.length > 1 ? 'one of them' : 'that rule'}, it belongs in ` +
        `${others.map((n) => `${INVALID_DIR}/${n}/`).join(' or ')}, and must violate only that rule.`
    );
  }
  if (usable && !reported.includes(rule)) {
    problems.push(
      `${rule} reported nothing${res.status === 0 ? ', and bpmnlint accepted the fixture' : ''}: ` +
        'the rule does not fire on it (the rule is broken, or the fixture no longer violates it).'
    );
  }
  if (!problems.length && res.status !== 1) {
    problems.push(`bpmnlint exited ${res.status} although ${rule} reported an error.`);
  }
  return { problems, reported, output };
}

// ---- run -----------------------------------------------------------------

async function main() {
  const fixtures = loadFixtures();
  const { bin, ...api } = loadBpmnlint();
  const categories = await ruleCategories(api);
  const plugins = loadPlugins();
  const pluginRules = plugins.flatMap((p) => p.rules);
  const example =
    pluginRules[0] || [...categories].find(([, c]) => c === 'error')?.[0] || 'end-event-required';

  console.log(`negative lint: ${fixtures.length} fixture(s) under ${INVALID_DIR}/, each linted on its own`);

  let failed = 0;
  const fired = new Map();
  const named = new Set();
  for (const file of fixtures) {
    const rule = expectedRule(file);
    named.add(rule);
    const { problems, reported, output } = checkFixture(file, rule, { bin, categories, example });
    if (problems.length) {
      failed++;
      console.log(`FAIL ${file}`);
      for (const problem of problems) console.log(`     - ${problem}`);
      if (output) console.log(`     bpmnlint output:\n${indent(output)}`);
      continue;
    }
    fired.set(rule, (fired.get(rule) || 0) + 1);
    console.log(`OK   ${file}: rejected by ${rule} only (${reported.length} report(s))`);
  }

  // A rule whose fixtures fail is reported above; here only rules without one.
  const uncovered = pluginRules.filter((rule) => !named.has(rule));
  for (const rule of uncovered) {
    const plugin = plugins.find((p) => p.rules.includes(rule));
    console.log(
      `FAIL ${rule} (lint plugin ${plugin.manifest.name}, ${plugin.dir}/) has no negative fixture: ` +
        `add one in ${INVALID_DIR}/${rule}/ that it rejects and no other rule does.`
    );
  }

  if (failed || uncovered.length) {
    const parts = [];
    if (failed) parts.push(`${failed} of ${fixtures.length} fixture(s) not rejected by exactly the rule their directory names`);
    if (uncovered.length) parts.push(`${uncovered.length} plugin rule(s) without a fixture`);
    console.error(`FAIL negative lint: ${parts.join('; ')}.`);
    process.exitCode = 1;
    return;
  }

  const counts = [...fired].map(([rule, n]) => `${rule} (${n})`).join(', ');
  const coverage = plugins.length
    ? `; every rule of ${plugins.map((p) => p.manifest.name).join(', ')} has one`
    : '; no bpmnlint-plugin-* workspace, so no plugin rule needs one';
  console.log(
    `OK   negative lint: ${fixtures.length} fixture(s), each rejected by exactly the rule its directory names: ` +
      `${counts}${coverage}`
  );
}

try {
  await main();
} catch (err) {
  if (!(err instanceof Abort)) throw err;
  console.error(`FAIL negative lint: ${err.message}`);
  if (err.details) console.error(indent(err.details));
  process.exitCode = 1;
}
