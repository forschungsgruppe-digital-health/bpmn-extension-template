// End-to-end tests for issue #34: no gate passes having checked nothing.
//
// Each case copies the parts of the repository the checks read (tools/,
// extension/model/, examples/, .bpmnlintrc) into a scratch directory, with
// node_modules linked, breaks it the way the issue describes, and runs the
// real CLIs there:
//   - examples/ missing or without diagrams, or examples/valid/ empty: lint,
//     the XSD core check, the round-trip and xsd:ext fail instead of passing;
//   - one discovery rule: examples/valid/sub dir/UPPER.BPMN is linted,
//     round-tripped and validated, by every check;
//   - a positive fixture without extension data, one that binds myext to
//     another URI, and one with data in another format version all fail;
//   - a second descriptor (extension/model/other.json, prefix oth) fails the
//     round-trip, the drift guard and xsd:ext until .bpmnlintrc registers it;
//     registered, its data is checked, and it must be used by a positive
//     fixture.
//
// Requires bash, xmllint and a prior `npm install`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDescriptors } from '../lib/config.mjs';
import { ownLintPlugin } from '../lib/lint-plugins.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const VALID = join('examples', 'valid', 'minimal-valid.bpmn');
const validFixture = readFileSync(join(repoRoot, VALID), 'utf8');
const invalidFixture = readFileSync(join(repoRoot, 'examples', 'invalid', ownLintPlugin().key, 'annotation-requires-category', 'missing-category.bpmn'), 'utf8');

const OTHER_URI = 'http://example.com/schema/other/1.0';
const otherDescriptor = {
  name: 'Other',
  uri: OTHER_URI,
  prefix: 'oth',
  xml: { tagAlias: 'lowerCase' },
  types: [{ name: 'Flag', superClass: ['Element'], properties: [{ name: 'level', type: 'Integer', isAttr: true }] }]
};

// `xml` with `from` replaced by `to`; fails if `from` is not in it.
const edit = (xml, from, to) => {
  assert.ok(xml.includes(from), `the fixture no longer contains ${from}`);
  return xml.split(from).join(to);
};
const MYEXT_NS = 'xmlns:myext="http://example.com/schema/my-extension/1.0"';
const ANNOTATION = /<myext:annotation[\s\S]*<\/myext:annotation>/;
// The valid fixture with an <oth:flag> next to its annotation.
const withFlag = (flag) =>
  edit(validFixture, MYEXT_NS, `${MYEXT_NS}\n                  xmlns:oth="${OTHER_URI}"`).replace(
    '</myext:annotation>',
    `</myext:annotation>\n        ${flag}`
  );

let scratch;
let count = 0;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'no-vacuous-pass-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// A fresh copy of what the checks read; node_modules is a link to the repo's.
function copy() {
  const dir = join(scratch, `repo-${++count}`);
  mkdirSync(dir);
  for (const path of ['tools', join('extension', 'model'), 'examples', '.bpmnlintrc', 'package.json']) {
    cpSync(join(repoRoot, path), join(dir, path), { recursive: true });
  }
  symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  return dir;
}

const write = (dir, path, content) => {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
};

function exec(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

// The checks, as package.json runs them, in the copy `dir`.
const node = (dir, script, ...args) => exec(process.execPath, [join(dir, 'tools', script), ...args], dir);
const gate = {
  lintValid: (dir) => node(dir, 'lint.mjs', 'examples/valid'),
  lintInvalid: (dir) => node(dir, 'lint-expect-fail.mjs'),
  roundtrip: (dir) => node(dir, 'moddle-roundtrip.mjs'),
  // run from another directory: the script resolves its paths itself
  xsd: (dir) => exec('bash', [join(dir, 'tools', 'validate-xsd.sh')], scratch),
  xsdGen: (dir) => node(dir, 'moddle-to-xsd.mjs'),
  xsdGenCheck: (dir) => node(dir, 'moddle-to-xsd.mjs', '--check', '--strict'),
  xsdExt: (dir) => node(dir, 'validate-xsd-ext.mjs')
};

const passes = (r, what) => assert.equal(r.code, 0, `${what} should pass:\n${r.out}`);
function fails(r, what, pattern) {
  assert.equal(r.code, 1, `${what} should fail:\n${r.out}`);
  assert.match(r.out, pattern, what);
}

describe('the unchanged copy', () => {
  test('passes every check, so the failures below are caused by the change', () => {
    const dir = copy();
    for (const [name, run] of Object.entries(gate)) {
      if (name !== 'xsdGen') passes(run(dir), name);
    }
  });
});

describe('no diagrams', () => {
  test('examples/valid/ without a diagram fails the positive lint and the round-trip', () => {
    const dir = copy();
    rmSync(join(dir, 'examples', 'valid'), { recursive: true });
    mkdirSync(join(dir, 'examples', 'valid'));
    fails(gate.lintValid(dir), 'lint:valid', /no diagram \(\*\.bpmn\) under examples\/valid\//);
    fails(gate.roundtrip(dir), 'roundtrip', /no positive fixture \(a diagram under examples\/valid\/\) holds myext data/);
  });

  test('an examples/ tree without any diagram fails every check over it', () => {
    const dir = copy();
    rmSync(join(dir, 'examples'), { recursive: true });
    mkdirSync(join(dir, 'examples', 'valid'), { recursive: true });
    mkdirSync(join(dir, 'examples', 'invalid'));
    fails(gate.lintValid(dir), 'lint:valid', /no diagram/);
    fails(gate.lintInvalid(dir), 'lint:invalid:expect-fail', /no negative fixture/);
    fails(gate.roundtrip(dir), 'roundtrip', /No example diagrams found/);
    fails(gate.xsd(dir), 'xsd', /No example diagrams found under .*examples\//);
    fails(gate.xsdExt(dir), 'xsd:ext', /No example diagrams found/);
  });

  test('a missing examples/ fails every check over it', () => {
    const dir = copy();
    rmSync(join(dir, 'examples'), { recursive: true });
    fails(gate.lintValid(dir), 'lint:valid', /examples\/valid does not exist/);
    fails(gate.lintInvalid(dir), 'lint:invalid:expect-fail', /examples\/invalid\/ does not exist/);
    fails(gate.roundtrip(dir), 'roundtrip', /examples\/ does not exist/);
    fails(gate.xsd(dir), 'xsd', /examples\/ does not exist/);
    fails(gate.xsdExt(dir), 'xsd:ext', /examples\/ does not exist/);
  });
});

describe('one discovery rule', () => {
  test('examples/valid/sub dir/UPPER.BPMN is checked by every check', () => {
    const dir = copy();
    const moved = 'examples/valid/sub dir/UPPER.BPMN';
    mkdirSync(join(dir, 'examples', 'valid', 'sub dir'));
    renameSync(join(dir, VALID), join(dir, moved));
    const lint = gate.lintValid(dir);
    passes(lint, 'lint:valid');
    assert.ok(lint.out.includes(`  ${moved}`), lint.out);
    assert.ok(gate.roundtrip(dir).out.includes(`OK   ${moved}`));
    assert.ok(gate.xsd(dir).out.includes(`XSD core: ${moved}`));
    assert.ok(gate.xsdExt(dir).out.includes(`OK   ${moved}`));
  });

  test('a lint error in an upper-case .BPMN file fails the positive lint', () => {
    const dir = copy();
    write(dir, 'examples/valid/sub dir/BAD.BPMN', invalidFixture);
    fails(gate.lintValid(dir), 'lint:valid', /BAD\.BPMN[\s\S]*myext\/annotation-requires-category/);
  });
});

describe('positive fixtures must hold checkable extension data', () => {
  test('one without extension data fails the round-trip', () => {
    const dir = copy();
    write(dir, VALID, validFixture.replace(ANNOTATION, ''));
    fails(gate.roundtrip(dir), 'roundtrip', /fixture: no myext data that bpmn-moddle reads as a type of the descriptor/);
  });

  test('one that binds myext to another format version (issue example) fails the round-trip, xsd:ext and lint', () => {
    const dir = copy();
    const MISBOUND_NS = 'xmlns:myext="http://example.com/schema/my-extension/1.1"';
    const xml = edit(edit(validFixture, MYEXT_NS, MISBOUND_NS), ' category="quality"', '');
    write(dir, VALID, xml);
    const misbound = new RegExp(`${MISBOUND_NS.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} binds the registered prefix myext`);
    fails(gate.roundtrip(dir), 'roundtrip', misbound);
    fails(gate.xsdExt(dir), 'xsd:ext', misbound);
    fails(gate.lintValid(dir), 'lint:valid', /myext\/no-unrecognized-extension-elements/);
  });

  test('one with data in another format version under another prefix fails the round-trip', () => {
    const dir = copy();
    const xml = edit(validFixture, MYEXT_NS, `${MYEXT_NS}\n                  xmlns:myext2="http://example.com/schema/my-extension/2.0"`).replace(
      '</myext:annotation>',
      '</myext:annotation>\n        <myext2:annotation category="quality" />'
    );
    write(dir, VALID, xml);
    fails(gate.roundtrip(dir), 'roundtrip', /namespace: line \d+: xmlns:myext2=".*\/2\.0" is another format version of the myext namespace/);
  });
});

describe('a second descriptor (issue example: extension/model/other.json, prefix oth)', () => {
  const BROKEN_FLAG = '<oth:flag level="not-a-number" undeclared="x"><oth:junk /></oth:flag>';

  test('fails the round-trip, the drift guard and xsd:ext until .bpmnlintrc registers it', () => {
    const dir = copy();
    write(dir, 'extension/model/other.json', otherDescriptor);
    write(dir, 'examples/valid/other.bpmn', withFlag(BROKEN_FLAG));
    const unregistered = /extension\/model\/other\.json is not registered in \.bpmnlintrc: add "oth": "\.\/extension\/model\/other\.json"/;
    fails(gate.roundtrip(dir), 'roundtrip', unregistered);
    fails(gate.xsdGenCheck(dir), 'xsd:gen:check', unregistered);
    fails(gate.xsdExt(dir), 'xsd:ext', unregistered);
  });

  test('registered, its data is checked by the round-trip and xsd:ext', () => {
    const dir = copy();
    write(dir, 'extension/model/other.json', otherDescriptor);
    const rc = JSON.parse(readFileSync(join(dir, '.bpmnlintrc'), 'utf8'));
    rc.moddleExtensions.oth = './extension/model/other.json';
    write(dir, '.bpmnlintrc', rc);
    fails(gate.xsdGenCheck(dir), 'xsd:gen:check', /MISSING .*other\.xsd/);
    passes(gate.xsdGen(dir), 'xsd:gen');
    passes(gate.xsdGenCheck(dir), 'xsd:gen:check');
    // the generator writes both XSDs; the committed one of this repository's descriptor is unchanged
    const ownXsd = loadDescriptors().find((e) => e.own).path.replace(/\.json$/, '.xsd');
    assert.equal(readFileSync(join(dir, ownXsd), 'utf8'), readFileSync(join(repoRoot, ownXsd), 'utf8'));

    // no positive fixture uses oth yet
    fails(gate.roundtrip(dir), 'roundtrip', /FAIL extension\/model\/other\.json: no positive fixture .* holds oth data/);

    write(dir, 'examples/valid/other.bpmn', withFlag(BROKEN_FLAG));
    const rt = gate.roundtrip(dir);
    fails(rt, 'roundtrip', /FAIL examples\/valid\/other\.bpmn\n {5}- import: unknown attribute <undeclared>\n {5}- import: unparsable content <oth:junk>/);
    assert.doesNotMatch(rt.out, /no positive fixture/);
    const ext = gate.xsdExt(dir);
    fails(ext, 'xsd:ext', /--- extension\/model\/other\.json \(oth\)[\s\S]*FAIL examples\/valid\/other\.bpmn/);
    assert.match(ext.out, /undeclared/);
    assert.match(ext.out, /not-a-number/);

    write(dir, 'examples/valid/other.bpmn', withFlag('<oth:flag level="3" />'));
    passes(gate.roundtrip(dir), 'roundtrip');
    passes(gate.xsdExt(dir), 'xsd:ext');
  });
});
