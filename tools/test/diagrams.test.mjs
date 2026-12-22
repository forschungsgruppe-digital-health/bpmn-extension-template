// Tests for tools/lib/diagrams.mjs, the diagram discovery rule every check
// shares (issue #34).
//
// Each check used to glob on its own, and the globs disagreed: Node's
// fs.globSync ignores case on macOS and Windows, bpmnlint's glob and `find`
// do not, so examples/valid/sub dir/UPPER.BPMN was round-tripped but neither
// linted nor validated against the XSD. One rule, any letter case, at any
// depth; a missing directory and a path that bpmnlint would read as a glob
// pattern are errors, never an empty or different list.
//
// Run: npm run test:tools
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DiagramsError, findDiagrams } from '../lib/diagrams.mjs';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(repoRoot, 'tools', 'lib', 'diagrams.mjs');

let scratch;
before(() => {
  scratch = mkdtempSync(join(tmpdir(), 'diagrams-'));
});
after(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

// A directory under the scratch directory holding the given (empty) files.
function tree(name, files) {
  const dir = join(scratch, name);
  mkdirSync(dir, { recursive: true });
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), '');
  }
  return dir;
}

// Symlinks can need extra privileges (e.g. Windows without developer mode).
function trySymlink(t, target, path) {
  try {
    symlinkSync(target, path);
    return true;
  } catch (err) {
    if (err.code !== 'EPERM' && err.code !== 'EACCES') throw err;
    t.skip(`cannot create symlinks here (${err.code})`);
    return false;
  }
}

describe('findDiagrams', () => {
  test('finds .bpmn in any letter case, at any depth, sorted, under the directory as given', () => {
    tree('mixed', ['b.bpmn', 'a.BPMN', 'sub dir/UPPER.BPMN', 'sub dir/deeper/c.Bpmn', 'notes.txt', 'x.bpmn.bak', 'xbpmn']);
    assert.deepEqual(findDiagrams('mixed', { cwd: scratch }), [
      'mixed/a.BPMN',
      'mixed/b.bpmn',
      'mixed/sub dir/UPPER.BPMN',
      'mixed/sub dir/deeper/c.Bpmn'
    ]);
  });

  test('takes an absolute directory and a trailing slash', () => {
    const dir = tree('absolute', ['a.bpmn']);
    assert.deepEqual(findDiagrams(dir), [`${dir.split('\\').join('/')}/a.bpmn`]);
    assert.deepEqual(findDiagrams('absolute/', { cwd: scratch }), ['absolute/a.bpmn']);
  });

  test('skips hidden files and directories, and descends into a directory named *.bpmn', () => {
    tree('hidden', ['.#lock.bpmn', '.hidden/a.bpmn', 'dir.bpmn/b.bpmn']);
    assert.deepEqual(findDiagrams('hidden', { cwd: scratch }), ['hidden/dir.bpmn/b.bpmn']);
  });

  test('an empty directory yields an empty list', () => {
    tree('empty', []);
    assert.deepEqual(findDiagrams('empty', { cwd: scratch }), []);
  });

  test('a missing directory or a file is an error, not an empty list', () => {
    tree('file', ['a.bpmn']);
    assert.throws(() => findDiagrams('does-not-exist', { cwd: scratch }), (err) => {
      assert.ok(err instanceof DiagramsError);
      assert.match(err.message, /does-not-exist\/ does not exist/);
      return true;
    });
    assert.throws(() => findDiagrams('file/a.bpmn', { cwd: scratch }), /is not a directory/);
  });

  test('rejects a path with glob syntax, which bpmnlint would not read as that file', () => {
    for (const name of ['a[1].bpmn', 'a{1}.bpmn', 'a*.bpmn', 'a+(b).bpmn', 'a(b|c).bpmn', '!a.bpmn']) {
      const dir = tree(`glob-${Buffer.from(name).toString('hex')}`, [name]);
      assert.throws(() => findDiagrams(dir), (err) => {
        assert.ok(err instanceof DiagramsError, name);
        assert.ok(err.message.includes(name), `${name}: ${err.message}`);
        return true;
      });
    }
  });

  test('allows parentheses, spaces and question marks that are not glob syntax', () => {
    tree('literal', ['a (1).bpmn', 'what?.bpmn']);
    assert.deepEqual(findDiagrams('literal', { cwd: scratch }), ['literal/a (1).bpmn', 'literal/what?.bpmn']);
  });

  test('follows a symlink to a file, not one to a directory; a dangling one is an error', (t) => {
    const dir = tree('links', ['real/a.bpmn']);
    if (!trySymlink(t, join(dir, 'real', 'a.bpmn'), join(dir, 'file-link.bpmn'))) return;
    trySymlink(t, join(dir, 'real'), join(dir, 'dir-link'));
    assert.deepEqual(findDiagrams(dir), [`${dir.split('\\').join('/')}/file-link.bpmn`, `${dir.split('\\').join('/')}/real/a.bpmn`]);

    trySymlink(t, join(dir, 'missing.bpmn'), join(dir, 'dangling.bpmn'));
    assert.throws(() => findDiagrams(dir), /dangling\.bpmn is a symlink that cannot be followed/);
  });
});

describe('CLI', () => {
  const run = (args) => spawnSync(process.execPath, [cli, ...args], { cwd: scratch, encoding: 'utf8' });

  test('--print0 prints every diagram, NUL-terminated', () => {
    tree('cli', ['sub dir/UPPER.BPMN', 'a.bpmn']);
    const r = run(['--print0', 'cli']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'cli/a.bpmn\0cli/sub dir/UPPER.BPMN\0');
  });

  test('exits 0 with no output for an empty directory', () => {
    tree('cli-empty', []);
    const r = run(['--print0', 'cli-empty']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '');
  });

  test('exits 1 for a missing directory, 2 without --print0', () => {
    const missing = run(['--print0', 'cli-missing']);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /cli-missing\/ does not exist/);
    assert.equal(run(['cli']).status, 2);
  });
});
