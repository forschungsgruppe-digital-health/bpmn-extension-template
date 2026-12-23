// Tests for tools/validate-xsd-ext.mjs (issue #31).
//
// BPMN20.xsd admits extension data through lax wildcards, so xmllint skips an
// element or attribute in the extension namespace that the extension XSD does
// not declare. xsd:ext must fail on those names, must prove with its
// self-checks that xmllint applies the extension XSD at all (for an
// extends-only descriptor too, and loudly say so when it cannot), must print
// xmllint's own message when a self-check fails, must work when a path
// contains a space, and must remove its temporary directory on every exit.
//
// Requires xmllint and a prior `npm install`. Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDescriptors } from '../lib/config.mjs';
import { ownLintPlugin } from '../lib/lint-plugins.mjs';
import { generateXsd } from '../moddle-to-xsd.mjs';
import { declaredGlobals, namespaceDeclarations, scanXml, undeclaredNames, validateXsdExt } from '../validate-xsd-ext.mjs';

const BPMN_NS = 'http://www.omg.org/spec/BPMN/20100524/MODEL';
const XSD_NS = 'http://www.w3.org/2001/XMLSchema';
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(repoRoot, 'tools', 'validate-xsd-ext.mjs');
const bpmnXsd = fileURLToPath(import.meta.resolve('bpmn-moddle/resources/bpmn/xsd/BPMN20.xsd'));
// This repository's descriptor, wherever .bpmnlintrc registers it.
const { descriptor } = loadDescriptors().find((e) => e.own);
const { uri } = descriptor;
const declared = declaredGlobals(generateXsd(descriptor).xsd);
const validFixture = readFileSync(join(repoRoot, 'examples', 'valid', 'minimal-valid.bpmn'), 'utf8');

// The valid fixture with `from` replaced by `to` (every occurrence).
const edit = (from, to) => {
  assert.ok(validFixture.includes(from), `the valid fixture no longer contains ${from}`);
  return validFixture.split(from).join(to);
};

// A one-task diagram: `task` goes into the <bpmn:task> start tag, `ext` into
// its <bpmn:extensionElements>, `ns` into the root's namespace declarations.
const diagram = ({ task = '', ext = '', ns = ` xmlns:myext="${uri}"` } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="${BPMN_NS}"${ns} id="Definitions_1" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:task id="Task_1"${task}>
      <bpmn:extensionElements>
        ${ext}
      </bpmn:extensionElements>
    </bpmn:task>
  </bpmn:process>
</bpmn:definitions>
`;

const scan = (xml) => undeclaredNames(xml, uri, declared).map(({ kind, qname, line }) => `${kind} ${qname} @${line}`);

describe('undeclaredNames', () => {
  test('the valid fixture uses only declared names', () => {
    assert.deepEqual(scan(validFixture), []);
  });

  test('reports a misspelled element directly under extensionElements, but not its children', () => {
    const xml = edit('myext:annotation ', 'myext:annotationn ').replace('</myext:annotation>', '</myext:annotationn>');
    assert.deepEqual(scan(xml), ['element myext:annotationn @15']);
  });

  test('reports an undeclared attribute on a BPMN element', () => {
    assert.deepEqual(scan(diagram({ task: ' myext:prio="3"' })), ['attribute myext:prio @4']);
  });

  test('leaves the content of a declared element to xmllint', () => {
    // unprefixed attributes and children are checked against the content model
    assert.deepEqual(scan(diagram({ ext: '<myext:annotation bogus="1"><myext:bogus/></myext:annotation>' })), []);
  });

  test('reports an undeclared element nested in a foreign element', () => {
    const ext = '<foo:bar xmlns:foo="urn:foo"><myext:annotationn/></foo:bar>';
    assert.deepEqual(scan(diagram({ ext })), ['element myext:annotationn @6']);
  });

  test('resolves namespaces, not prefixes', () => {
    // another prefix for the extension namespace
    assert.deepEqual(scan(diagram({ ns: ` xmlns:x="${uri}"`, ext: '<x:annotationn/>' })), ['element x:annotationn @6']);
    // the default namespace, declared on the element itself
    assert.deepEqual(scan(diagram({ ext: `<annotationn xmlns="${uri}"/>` })), ['element annotationn @6']);
    // the myext prefix bound to another namespace
    assert.deepEqual(scan(diagram({ ns: ' xmlns:myext="urn:other"', ext: '<myext:annotationn/>' })), []);
    // a nested redeclaration ends with its element
    const ext = `<foo:bar xmlns:foo="urn:foo" xmlns:myext="urn:other"><myext:x/></foo:bar><myext:annotationn/>`;
    assert.deepEqual(scan(diagram({ ext })), ['element myext:annotationn @6']);
  });

  test('ignores markup in comments, CDATA sections and processing instructions', () => {
    const ext = '<!-- <myext:x/> --><![CDATA[ <myext:x/> ]]><?pi <myext:x/> ?>';
    assert.deepEqual(scan(diagram({ ext })), []);
  });

  test("reads attribute values that contain '>' or the other quote", () => {
    const ext = `<foo:bar xmlns:foo="urn:foo" a='x > "y"' b="it's"/><myext:annotationn/>`;
    assert.deepEqual(scan(diagram({ ext })), ['element myext:annotationn @6']);
  });

  test('throws on markup it cannot read', () => {
    assert.throws(() => scan('<a><b></a>'), /<\/a> does not close <b>/);
    assert.throws(() => scan('<a>'), /<a> is never closed/);
    assert.throws(() => scan('<a b="1"c="2"/>'), /line 1: cannot read/);
    assert.throws(() => scan('<p:a/>'), /namespace prefix "p" is not declared/);
  });
});

describe('declaredGlobals', () => {
  test('lists the top-level elements of the generated XSD', () => {
    const fx = JSON.parse(readFileSync(new URL('./fixtures/moddle-to-xsd/children.json', import.meta.url), 'utf8'));
    const { elements, attributes } = declaredGlobals(generateXsd(fx).xsd);
    assert.deepEqual([...elements], ['annotation', 'note', 'tag']);
    assert.equal(attributes.size, 0);
  });

  test('lists top-level attributes with their resolved types', () => {
    const fx = JSON.parse(readFileSync(new URL('./fixtures/moddle-to-xsd/extends.json', import.meta.url), 'utf8'));
    const { elements, attributes } = declaredGlobals(generateXsd(fx).xsd);
    assert.equal(elements.size, 0);
    assert.deepEqual(Object.fromEntries(attributes), {
      priority: { ns: XSD_NS, local: 'int' },
      urgent: { ns: fx.uri, local: 'moddleBoolean' }
    });
  });

  test('namespaceDeclarations lists every declaration with its line', () => {
    const xml = '<a xmlns="urn:a" xmlns:p="urn:p">\n  <b xmlns:q=""/>\n</a>';
    assert.deepEqual(namespaceDeclarations(xml), [
      { prefix: '', uri: 'urn:a', line: 1 },
      { prefix: 'p', uri: 'urn:p', line: 1 },
      { prefix: 'q', uri: null, line: 2 }
    ]);
  });

  test('scanXml reports elements with their parent and line', () => {
    const seen = [];
    scanXml('<a xmlns="urn:a">\n  <b x="1"/>\n</a>', (el) => seen.push([el.local, el.ns, el.parent?.local ?? null, el.line]));
    assert.deepEqual(seen, [['a', 'urn:a', null, 1], ['b', 'urn:a', 'a', 2]]);
  });
});

describe('validateXsdExt', () => {
  let scratch;
  before(() => {
    scratch = mkdtempSync(join(tmpdir(), 'validate-xsd-ext-test-'));
  });
  after(() => {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  let runs = 0;
  // Validate `diagrams` (name -> XML) and collect the output. Each run gets a
  // tmpRoot of its own, which must be empty again afterwards.
  function run({ diagrams = { 'diagram.bpmn': validFixture }, tmpName = 'tmp', ...options } = {}) {
    const base = join(scratch, `run-${++runs}`);
    const tmpRoot = join(base, tmpName);
    mkdirSync(tmpRoot, { recursive: true });
    const files = Object.entries(diagrams).map(([name, xml]) => {
      const file = join(base, name);
      writeFileSync(file, xml);
      return file;
    });
    const out = [];
    const code = validateXsdExt({ descriptor, files, tmpRoot, log: (m) => out.push(m), error: (m) => out.push(m), ...options });
    return { code, out: out.join('\n'), leftovers: readdirSync(tmpRoot) };
  }

  test('passes the valid fixture after both self-checks', () => {
    const r = run();
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /self-check OK: xmllint applies the myext extension XSD \(it rejects an undeclared attribute on <myext:[^>]+>\)/);
    assert.match(r.out, /self-check OK: myext elements and attributes the extension XSD does not declare are rejected/);
    assert.match(r.out, /^OK {3}.*diagram\.bpmn/m);
    assert.deepEqual(r.leftovers, []);
  });

  test('fails on an undeclared element and attribute, with file and line', () => {
    const xml = edit('myext:annotation ', 'myext:annotationn ')
      .replace('</myext:annotation>', '</myext:annotationn>')
      .replace('<bpmn:task id="Task_1"', '<bpmn:task id="Task_1" myext:prio="3"');
    const r = run({ diagrams: { 'typo.bpmn': xml } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL .*typo\.bpmn$/m);
    assert.match(r.out, /typo\.bpmn:15: element <myext:annotationn> is not declared by the myext extension XSD/);
    assert.match(r.out, /typo\.bpmn:13: attribute myext:prio on <bpmn:task> is not declared/);
    assert.deepEqual(r.leftovers, []);
  });

  test('fails when a diagram binds the myext prefix to another URI, which the XSD does not cover (issue #34)', () => {
    // xmllint alone passes it: the data is in a namespace nothing declares
    const MISBOUND_NS = 'xmlns:myext="http://example.com/schema/my-extension/1.1"';
    const xml = edit(`xmlns:myext="${uri}"`, MISBOUND_NS).replace(
      ' category="quality"',
      ''
    );
    const r = run({ diagrams: { 'other-version.bpmn': xml } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /^FAIL .*other-version\.bpmn$/m);
    assert.ok(r.out.includes(`other-version.bpmn: line 2: ${MISBOUND_NS} binds the registered prefix myext`), r.out);
    assert.deepEqual(r.leftovers, []);
  });

  test('accepts another prefix bound to another format version (the lint plugin rejects that data)', () => {
    const xml = readFileSync(join(repoRoot, 'examples', 'invalid', ownLintPlugin().key, 'no-unrecognized-extension-elements', 'other-namespace-version.bpmn'), 'utf8');
    const r = run({ diagrams: { 'v2.bpmn': xml } });
    assert.equal(r.code, 0, r.out);
  });

  test('still reports what xmllint rejects', () => {
    const r = run({ diagrams: { 'bad.bpmn': edit('reviewed="true"', 'reviewed="1"') } });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /attribute 'reviewed'.*The value '1' is not an element of the set/);
  });

  describe('an extends-only descriptor', () => {
    const extendsOnly = (properties) => ({
      name: 'ExtendsOnly',
      uri: 'http://example.com/schema/validate-xsd-ext/extends-only',
      prefix: 'eo',
      xml: { tagAlias: 'lowerCase' },
      types: [{ name: 'TaskExt', extends: ['bpmn:Task'], properties }]
    });
    const ns = (d) => ` xmlns:eo="${d.uri}"`;
    const typed = extendsOnly([
      { name: 'label', type: 'String', isAttr: true },
      { name: 'priority', type: 'Integer', isAttr: true }
    ]);

    test('self-checks with an invalid value of a typed attribute', () => {
      const r = run({ descriptor: typed, diagrams: { 'ok.bpmn': diagram({ ns: ns(typed), task: ' eo:priority="3" eo:label="x"' }) } });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /self-check OK: xmllint applies the eo extension XSD \(it rejects eo:priority="xsdext-canary-invalid" on <bpmn:task>\)/);
    });

    test('fails on an invalid value and on an undeclared attribute', () => {
      const r = run({
        descriptor: typed,
        diagrams: {
          'value.bpmn': diagram({ ns: ns(typed), task: ' eo:priority="high"' }),
          'name.bpmn': diagram({ ns: ns(typed), task: ' eo:prio="3"' })
        }
      });
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /'high' is not a valid value of the atomic type 'xs:int'/);
      assert.match(r.out, /name\.bpmn:4: attribute eo:prio on <bpmn:task> is not declared .*\(declared attributes: label, priority\)/);
    });

    test('with only string attributes, warns loudly that the self-check is skipped', () => {
      const strings = extendsOnly([{ name: 'label', type: 'String', isAttr: true }]);
      const r = run({ descriptor: strings, diagrams: { 'ok.bpmn': diagram({ ns: ns(strings), task: ' eo:label="x"' }) } });
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /^WARNING: self-check SKIPPED: the eo extension XSD declares no element and no attribute/m);
      assert.match(r.out, /self-check OK: eo elements and attributes the extension XSD does not declare are rejected/);
      assert.match(r.out, /\(self-check skipped, see the warning above\)\.$/m);
    });
  });

  test('fails the self-check, with the reason, when xmllint does not apply the extension XSD', () => {
    // The same XSD for another namespace: libxml2 imports it without a word,
    // and the lax wildcard then skips all myext data.
    const xsd = generateXsd(descriptor).xsd.split(uri).join('urn:other');
    const r = run({ xsd });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Self-check FAILED: xmllint accepted an undeclared attribute on <myext:[^>]+>, so it does not apply the myext extension XSD/);
    assert.doesNotMatch(r.out, /^OK /m);
    assert.deepEqual(r.leftovers, []);
  });

  test('prints xmllint\'s own message when the schema does not compile', () => {
    // a wildcard that competes with an element particle: not deterministic
    const generated = generateXsd(descriptor).xsd;
    const xsd = generated.replace(
      '<xsd:element ref="myext:note"/>',
      '<xsd:element ref="myext:note"/>\n      <xsd:any namespace="##any" processContents="lax"/>'
    );
    assert.notEqual(xsd, generated, 'the generated XSD no longer contains <xsd:element ref="myext:note"/>');
    const r = run({ xsd });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Self-check FAILED: the driver schema \(BPMN20\.xsd \+ the myext extension XSD\) does not compile\. xmllint says:/);
    assert.match(r.out, /The content model is not determinist/);
    assert.doesNotMatch(r.out, /lax wildcard skipped/);
    assert.deepEqual(r.leftovers, []);
  });

  test('fails the self-check, naming the cause, when an imported schema cannot be loaded', () => {
    // libxml2 only warns and skips the import; the driver still compiles
    const r = run({ bpmnXsd: join(scratch, 'no such dir', 'BPMN20.xsd') });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Self-check FAILED: xmllint could not load a schema the driver imports\. xmllint says:/);
    assert.match(r.out, /Failed to locate a schema at location '[^']*no%20such%20dir\/BPMN20\.xsd'/);
    assert.doesNotMatch(r.out, /self-check OK/);
    assert.deepEqual(r.leftovers, []);
  });

  test('fails the self-check when xmllint rejects the canary for another reason', () => {
    // An abstract probe element is rejected as abstract, not for the canary
    // attribute: that proves nothing about whether the XSD is applied.
    const [probe] = declared.elements;
    const generated = generateXsd(descriptor).xsd;
    const xsd = generated.replace(`<xsd:element name="${probe}" `, `<xsd:element name="${probe}" abstract="true" `);
    assert.notEqual(xsd, generated, `the generated XSD no longer contains <xsd:element name="${probe}" ...>`);
    const r = run({ xsd });
    assert.equal(r.code, 1, r.out);
    assert.match(
      r.out,
      new RegExp(`Self-check FAILED: xmllint rejected the canary diagram, but not for an undeclared attribute on <myext:${probe}>`)
    );
    assert.match(r.out, /The element declaration is abstract/);
    assert.doesNotMatch(r.out, /self-check OK/);
    assert.deepEqual(r.leftovers, []);
  });

  test('works when the schema paths contain a space', () => {
    // libxml2 drops an import whose schemaLocation is a raw path with a space
    const xsdDir = join(scratch, 'bpmn xsd');
    cpSync(dirname(bpmnXsd), xsdDir, { recursive: true });
    const r = run({ bpmnXsd: join(xsdDir, 'BPMN20.xsd'), tmpName: 'tmp with space' });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.leftovers, []);
  });

  test('the CLI validates the examples and leaves nothing in the temp directory', () => {
    const tmp = join(scratch, 'cli tmp');
    mkdirSync(tmp);
    const r = spawnSync(process.execPath, [cli], { cwd: repoRoot, encoding: 'utf8', env: { ...process.env, TMPDIR: tmp } });
    if (r.error) throw r.error;
    const out = `${r.stdout}${r.stderr}`;
    assert.equal(r.status, 0, out);
    assert.match(out, /self-check OK: xmllint applies the myext extension XSD/);
    assert.match(out, /self-check OK: myext elements and attributes the extension XSD does not declare are rejected/);
    assert.match(out, /^OK {3}examples\/valid\/minimal-valid\.bpmn/m);
    assert.deepEqual(readdirSync(tmp).filter((f) => f.startsWith('bpmn-xsd-ext-')), []);
  });
});
