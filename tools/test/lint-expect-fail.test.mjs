// End-to-end tests for issue #30: the negative lint (tools/lint-expect-fail.mjs)
// checks which rule rejects which fixture, not just that lint fails somewhere.
//
// Each case copies the parts of the repository the checks read (tools/,
// extension/, examples/, .bpmnlintrc, package.json) into a scratch directory,
// with node_modules linked, changes it, and runs the real CLIs there:
//   - the issue's example: a rule switched off while another fixture still
//     fails lint, so the raw `lint:invalid` keeps exiting 1, fails the rule's
//     own fixture;
//   - a rule set to "warn", a fixture in another rule's directory, a fixture
//     that a second rule rejects as well, one outside a rule directory or in
//     a directory that names no rule, a crash (an unloadable moddle
//     extension, a rule that throws), and a plugin rule without a fixture all
//     fail;
//   - a fixture for a bpmnlint core rule, in its own directory, passes;
//   - a negative fixture with a structural error fails the structural checks
//     too (the round-trip, xsd and xsd:ext check examples/invalid/ as well).
//
// bpmnlint loads the lint plugin through node_modules, i.e. from the
// repository, not from the copy; the copy's plugin directory only feeds the
// coverage check.
//
// Requires bash, xmllint and a prior `npm install`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ownLintPlugin } from '../lib/lint-plugins.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
// The plugin key as bpmnlint reports it ("myext", or "@scope/myext" for a scoped plugin).
const { key: PLUGIN_KEY, dir: PLUGIN_DIR, manifest: { name: PLUGIN_NAME } } = ownLintPlugin();
const CATEGORY_RULE = `${PLUGIN_KEY}/annotation-requires-category`;
const NAMESPACE_RULE = `${PLUGIN_KEY}/no-unrecognized-extension-elements`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const MISSING_CATEGORY = `examples/invalid/${CATEGORY_RULE}/missing-category.bpmn`;
const OTHER_VERSION = `examples/invalid/${NAMESPACE_RULE}/other-namespace-version.bpmn`;
const missingCategory = readFileSync(join(repoRoot, MISSING_CATEGORY), 'utf8');
const validFixture = readFileSync(join(repoRoot, 'examples', 'valid', 'minimal-valid.bpmn'), 'utf8');

// `xml` with `from` replaced by `to`; fails if `from` is not in it.
const edit = (xml, from, to) => {
  assert.ok(xml.includes(from), `the fixture no longer contains ${from}`);
  return xml.split(from).join(to);
};
// A diagram that only label-required (a bpmnlint core rule) rejects.
const withoutTaskName = (xml) => xml.replace(/(<bpmn:task id="Task_1") name="[^"]*"/, '$1');

let scratch;
let count = 0;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'lint-expect-fail-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// A fresh copy of what the checks read; node_modules is a link to the repo's.
function copy() {
  const dir = join(scratch, `repo-${++count}`);
  mkdirSync(dir);
  for (const path of ['tools', 'extension', 'examples', '.bpmnlintrc', 'package.json']) {
    cpSync(join(repoRoot, path), join(dir, path), { recursive: true });
  }
  symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  return dir;
}

const write = (dir, path, content) => {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
};
const lintConfig = (dir, change) => {
  const rc = JSON.parse(readFileSync(join(dir, '.bpmnlintrc'), 'utf8'));
  change(rc);
  write(dir, '.bpmnlintrc', rc);
};

function exec(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
const node = (dir, script, ...args) => exec(process.execPath, [join(dir, 'tools', script), ...args], dir);
const negativeLint = (dir) => node(dir, 'lint-expect-fail.mjs');

const passes = (r, what) => assert.equal(r.code, 0, `${what} should pass:\n${r.out}`);
function fails(r, what, ...patterns) {
  assert.equal(r.code, 1, `${what} should fail:\n${r.out}`);
  for (const pattern of patterns) assert.match(r.out, pattern, `${what}:\n${r.out}`);
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ok = (file, rule) => new RegExp(`^OK {3}${escape(file)}: rejected by ${escape(rule)} only`, 'm');
// The FAIL block of `file`, up to the next fixture.
const failure = (out, file) => {
  const m = new RegExp(`^FAIL ${escape(file)}\\n[\\s\\S]*?(?=^(?:OK|FAIL) )`, 'm').exec(`${out}\nOK `);
  assert.ok(m, `no FAIL line for ${file}:\n${out}`);
  return m[0];
};

describe('the negative lint', () => {
  test('passes on the committed fixtures and names the rule of each', () => {
    const r = negativeLint(copy());
    passes(r, 'lint:invalid:expect-fail');
    assert.match(r.out, ok(MISSING_CATEGORY, CATEGORY_RULE));
    assert.match(r.out, ok(OTHER_VERSION, NAMESPACE_RULE));
    assert.match(r.out, new RegExp(`every rule of ${esc(PLUGIN_NAME)} has one`));
  });

  test('issue example: a switched-off rule fails its fixture while another fixture still fails lint', () => {
    const dir = copy();
    rmSync(join(dir, 'examples', 'invalid', CATEGORY_RULE), { recursive: true });
    write(dir, MISSING_CATEGORY, missingCategory);
    lintConfig(dir, (rc) => {
      rc.rules = { [CATEGORY_RULE]: 'off' };
    });
    const extra = 'examples/invalid/label-required/no-task-name.bpmn';
    write(dir, extra, withoutTaskName(validFixture));
    // the raw run over all fixtures still exits 1: it cannot tell
    assert.equal(node(dir, 'lint.mjs', 'examples/invalid').code, 1);
    const r = negativeLint(dir);
    fails(r, 'lint:invalid:expect-fail', /\b1 of \d+ fixture\(s\) not rejected by exactly the rule their directory names/);
    assert.match(failure(r.out, MISSING_CATEGORY), new RegExp(`${esc(CATEGORY_RULE)} is switched off in \\.bpmnlintrc`));
    assert.match(r.out, ok(extra, 'label-required'));
    assert.match(r.out, ok(OTHER_VERSION, NAMESPACE_RULE));
  });

  test('a rule set to "warn" fails its fixture', () => {
    const dir = copy();
    lintConfig(dir, (rc) => {
      rc.rules = { [NAMESPACE_RULE]: 'warn' };
    });
    const r = negativeLint(dir);
    fails(r, 'lint:invalid:expect-fail');
    assert.match(failure(r.out, OTHER_VERSION), /no-unrecognized-extension-elements is set to "warn" in \.bpmnlintrc/);
  });

  test('a fixture in the directory of a rule that does not fire on it fails, though lint rejects it', () => {
    const dir = copy();
    const misplaced = `examples/invalid/${NAMESPACE_RULE}/missing-category.bpmn`;
    write(dir, misplaced, missingCategory);
    const block = failure(negativeLint(dir).out, misplaced);
    assert.match(block, new RegExp(`also reported by ${esc(CATEGORY_RULE)}`));
    assert.match(block, new RegExp(`${esc(NAMESPACE_RULE)} reported nothing: the rule does not fire on it`));
  });

  test('a fixture that a second rule rejects as well fails', () => {
    const dir = copy();
    write(dir, MISSING_CATEGORY, withoutTaskName(missingCategory));
    const r = negativeLint(dir);
    fails(r, 'lint:invalid:expect-fail');
    assert.match(failure(r.out, MISSING_CATEGORY), new RegExp('also reported by label-required\\. A negative fixture must violate only ' +
      `the rule its directory names \\(${esc(CATEGORY_RULE)}\\)`));
  });

  test('a fixture outside a rule directory, or in one that names no rule, fails', () => {
    const dir = copy();
    write(dir, 'examples/invalid/top-level.bpmn', missingCategory);
    write(dir, `examples/invalid/${PLUGIN_KEY}/no-such-rule/x.bpmn`, missingCategory);
    const r = negativeLint(dir);
    fails(r, 'lint:invalid:expect-fail', /\b2 of \d+ fixture\(s\)/);
    const top = failure(r.out, 'examples/invalid/top-level.bpmn');
    assert.match(top, /it is not in a rule directory\. Move it to examples\/invalid\/<rule id>\/top-level\.bpmn/);
    assert.match(top, new RegExp(`belongs in examples/invalid/${esc(CATEGORY_RULE)}/`));
    assert.match(
      failure(r.out, `examples/invalid/${PLUGIN_KEY}/no-such-rule/x.bpmn`),
      new RegExp(`its directory names no rule that \\.bpmnlintrc configures: "${esc(PLUGIN_KEY)}/no-such-rule"`)
    );
  });

  test('a fixture for a bpmnlint core rule, in its own directory, passes', () => {
    const dir = copy();
    const core = 'examples/invalid/label-required/no-task-name.bpmn';
    write(dir, core, withoutTaskName(validFixture));
    const r = negativeLint(dir);
    passes(r, 'lint:invalid:expect-fail');
    assert.match(r.out, ok(core, 'label-required'));
  });

  test('a crash is not a rejection', () => {
    const dir = copy();
    lintConfig(dir, (rc) => {
      rc.moddleExtensions.myext = './extension/model/missing.json';
    });
    const r = negativeLint(dir);
    fails(r, 'lint:invalid:expect-fail', /\b(\d+) of \1 fixture\(s\)/);
    assert.match(failure(r.out, MISSING_CATEGORY), /bpmnlint crashed[\s\S]*Could not load moddle extension <myext>/);
  });

  test('a rule that throws on its own fixture is a crash, not a rejection', () => {
    // bpmnlint reports a rule that throws as a "rule-error" row under the
    // rule's name, counts it as a warning (exit 0) and logs the exception to
    // stderr. The plugin sits in a node_modules next to the copy: bpmnlint
    // resolves plugins from the working directory upwards, and the copy's own
    // node_modules is the repository's.
    const dir = copy();
    const plugin = join(dir, '..', 'node_modules', 'bpmnlint-plugin-throwing');
    write(plugin, 'package.json', { name: 'bpmnlint-plugin-throwing', version: '0.0.0', main: 'index.js' });
    write(plugin, 'index.js', 'module.exports = { configs: {} };\n');
    write(
      plugin,
      'rules/on-task.js',
      "module.exports = () => ({ check(node) { if (node.$type === 'bpmn:Task') throw new Error('rule exploded'); } });\n"
    );
    lintConfig(dir, (rc) => {
      rc.rules = { 'throwing/on-task': 'error' };
    });
    const own = 'examples/invalid/throwing/on-task/task.bpmn';
    write(dir, own, validFixture);
    const r = negativeLint(dir);
    fails(r, 'lint:invalid:expect-fail');
    assert.match(
      failure(r.out, own),
      /bpmnlint crashed \(exit 0, output on stderr\)[\s\S]*rule <throwing\/on-task> failed with error/
    );
    assert.doesNotMatch(r.out, ok(own, 'throwing/on-task'));
  });

  test('a configuration bpmnlint cannot resolve fails before any fixture', () => {
    const dir = copy();
    lintConfig(dir, (rc) => {
      rc.extends.push('plugin:no-such-plugin/recommended');
    });
    fails(negativeLint(dir), 'lint:invalid:expect-fail', /bpmnlint cannot resolve the rules \.bpmnlintrc configures/);
  });

  test('a rule of the lint plugin without a fixture fails', () => {
    const dir = copy();
    write(dir, `${PLUGIN_DIR}/rules/new-rule.js`, 'module.exports = () => ({ check() {} });\n');
    fails(
      negativeLint(dir),
      'lint:invalid:expect-fail',
      new RegExp(`FAIL ${esc(PLUGIN_KEY)}/new-rule \\(lint plugin ${esc(PLUGIN_NAME)}, ${esc(PLUGIN_DIR)}/\\) ` +
        `has no negative fixture: add one in examples/invalid/${esc(PLUGIN_KEY)}/new-rule/`),
      /1 plugin rule\(s\) without a fixture/
    );
  });
});

describe('negative fixtures must be structurally sound', () => {
  test('an undeclared extension attribute fails the negative lint, the round-trip and xsd:ext', () => {
    const dir = copy();
    write(dir, MISSING_CATEGORY, edit(missingCategory, 'reviewed="false"', 'reviewed="false" priority="high"'));
    fails(negativeLint(dir), 'lint:invalid:expect-fail', /does not import cleanly/, /Import warning: unknown attribute <priority>/);
    fails(node(dir, 'moddle-roundtrip.mjs'), 'roundtrip', /FAIL examples\/invalid\/.*missing-category\.bpmn\n {5}- import: unknown attribute <priority>/);
    fails(node(dir, 'validate-xsd-ext.mjs'), 'xsd:ext', /attribute 'priority': The attribute 'priority' is not allowed/);
  });

  test('a BPMN core error that bpmn-moddle reads silently fails the XSD core check', () => {
    const dir = copy();
    write(dir, MISSING_CATEGORY, edit(missingCategory, 'isExecutable="false"', 'isExecutable="nope"'));
    // bpmnlint and the round-trip do not see it ...
    passes(negativeLint(dir), 'lint:invalid:expect-fail');
    // ... but xsd does, and it runs over examples/invalid/ too
    fails(
      exec('bash', [join(dir, 'tools', 'validate-xsd.sh')], scratch),
      'xsd',
      /missing-category\.bpmn:\d+: .*attribute 'isExecutable': 'nope' is not a valid value/
    );
  });
});
