#!/usr/bin/env node
//
// The one rule that decides which files are example diagrams. Every gate gets
// its file list from here: bpmnlint (tools/lint.mjs, tools/lint-expect-fail.mjs),
// the round-trip, the XSD core check (tools/validate-xsd.sh, through the CLI
// below), xsd:ext and the package smoke test. So they all check the same files.
// Before, each one globbed on its own: Node's fs.globSync matches without
// regard to case on macOS and Windows, bpmnlint's glob and `find -name` do not,
// so examples/valid/UPPER.BPMN was round-tripped but never linted.
//
// The rule: a diagram is a file under the given directory, at any depth, whose
// name ends in ".bpmn" in any letter case (a.bpmn, B.BPMN, c.Bpmn). Entries
// whose name starts with "." (hidden files and directories, editor lock files
// such as ".#a.bpmn") are skipped. Symlinked directories are not followed (as
// with `find` without -L); a symlink to a file counts as that file.
//
// A path with glob syntax ([ ] { } * \, an extglob such as "+(", an
// alternation group "(a|b)", a leading "!") is an error, not a diagram:
// bpmnlint reads every path it is given as a glob pattern, so it would lint
// some other file, or none, instead of that one. This is stricter than
// bpmnlint's own test, never looser.
//
// CLI (used by tools/validate-xsd.sh):
//   node tools/lib/diagrams.mjs --print0 <dir>...
// prints the diagrams under each <dir>, each followed by a NUL byte, and exits
// 1 with a message if a <dir> cannot be read or holds a path with glob syntax.
// It exits 0 on an empty result: whether that is an error is the caller's call.
import { readdirSync, realpathSync, statSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A file name that the discovery rule takes for a diagram. */
export const DIAGRAM_NAME = /\.bpmn$/i;

// See the header. tiny-glob (bpmnlint's glob) and its globalyzer read these as
// pattern syntax; a lone "?" or "(" is not, and is allowed.
const GLOB_SYNTAX = /[*[\]{}\\]|[@?!+]\(|\([^)]*\||(?:^|\/)!/;

/** Thrown when a directory cannot be searched or a diagram's path is unusable. */
export class DiagramsError extends Error {}

const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The diagrams under `dir` (see the rule at the top of this file), sorted, as
 * paths that start with `dir` as given and use "/" as the separator:
 * findDiagrams('examples') -> ['examples/invalid/a.bpmn', 'examples/valid/b.BPMN'].
 * @param {string} dir the directory to search, relative to `cwd` or absolute
 * @param {{ cwd?: string }} [options]
 * @returns {string[]}
 * @throws {DiagramsError} if `dir` is missing, not a directory, or cannot be
 *   read, or a diagram's path contains glob syntax
 */
export function findDiagrams(dir, { cwd = process.cwd() } = {}) {
  const start = resolve(cwd, dir);
  let stat;
  try {
    stat = statSync(start);
  } catch (err) {
    throw new DiagramsError(
      err.code === 'ENOENT' ? `${dir}/ does not exist.` : `cannot read ${dir}/: ${err.message}`
    );
  }
  if (!stat.isDirectory()) throw new DiagramsError(`${dir} is not a directory.`);

  const found = [];
  const walk = (abs, rel) => {
    let entries;
    try {
      entries = readdirSync(abs, { withFileTypes: true });
    } catch (err) {
      throw new DiagramsError(`cannot read ${posix.join(dir, rel)}/: ${err.message}`);
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const entryRel = rel ? `${rel}/${entry.name}` : entry.name;
      const entryAbs = join(abs, entry.name);
      if (entry.isDirectory()) {
        walk(entryAbs, entryRel);
      } else if (DIAGRAM_NAME.test(entry.name)) {
        if (entry.isFile()) {
          found.push(entryRel);
        } else if (entry.isSymbolicLink()) {
          // a symlink to a file is that file; one that leads nowhere is an error,
          // not a diagram to skip
          let target;
          try {
            target = statSync(realpathSync(entryAbs));
          } catch (err) {
            throw new DiagramsError(`${posix.join(dir, entryRel)} is a symlink that cannot be followed: ${err.message}`);
          }
          if (target.isFile()) found.push(entryRel);
        }
      }
    }
  };
  walk(start, '');

  const base = dir.split('\\').join('/');
  const paths = found.sort(byCodeUnit).map((rel) => posix.join(base, rel));
  const unusable = paths.filter((p) => GLOB_SYNTAX.test(p));
  if (unusable.length) {
    throw new DiagramsError(
      'these diagram paths contain glob syntax ([ ] { } * \\, "+(", "(a|b)" or a leading "!"), ' +
        'which bpmnlint reads as a pattern instead of the file; rename them:\n' +
        unusable.map((p) => `  ${p}`).join('\n')
    );
  }
  return paths;
}

// ---- CLI ---------------------------------------------------------------
// Run only when this file is the entry point, not when a tool imports it.
// Compare real paths, so a symlinked invocation path still counts.
const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
})();

if (isMain) {
  const [flag, ...dirs] = process.argv.slice(2);
  if (flag !== '--print0' || !dirs.length) {
    console.error('usage: node tools/lib/diagrams.mjs --print0 <dir>...');
    process.exit(2);
  }
  try {
    const paths = dirs.flatMap((dir) => findDiagrams(dir));
    process.stdout.write(paths.map((p) => `${p}\0`).join(''));
  } catch (err) {
    if (!(err instanceof DiagramsError)) throw err;
    console.error(err.message);
    process.exit(1);
  }
}
