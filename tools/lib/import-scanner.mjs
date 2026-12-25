// Which modules a script imports, and which file of a package a relative import loads.
//
// The source is read without its comments and the text of its strings, not parsed. An
// import whose name is built at run time is not seen.
//
// Used by tools/check-package-conventions.mjs: every import of a published script must
// be declared, or be a file of the package.
import { posix } from 'node:path';

const REGEX_AFTER_WORD = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else',
  'yield', 'await'
]);

/**
 * Blank out everything that is not code: comments, the text of strings and
 * template literals, and regular expression literals. Quotes, `${...}`
 * expressions and line breaks stay, so the result has the source's length and
 * lines. An import pattern then matches only real code (not an example in a
 * comment or a string that contains "import ... from"), and the specifier is
 * read from the source at the same offsets. A lexer, not a parser: where it
 * cannot tell a regular expression from a division, it guesses, and a wrong
 * guess affects at most the rest of that line.
 * @param {string} src
 * @returns {string}
 */
export function maskSource(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const copyTo = (end) => { out += src.slice(i, end); i = end; };
  const blankTo = (end) => { out += src.slice(i, end).replace(/[^\n]/g, ' '); i = end; };

  function quoted(quote) {
    copyTo(i + 1);
    let j = i;
    while (j < n && src[j] !== quote && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
    blankTo(Math.min(j, n));
    if (i < n) copyTo(i + 1);
  }

  function regex() {
    let j = i + 1;
    let inClass = false;
    while (j < n && src[j] !== '\n') {
      const c = src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      j++;
    }
    if (src[j] !== '/') return false;
    j++;
    while (j < n && /[a-z]/i.test(src[j])) j++;
    blankTo(j);
    return true;
  }

  function template() {
    copyTo(i + 1);
    while (i < n) {
      const c = src[i];
      if (c === '\\') blankTo(Math.min(i + 2, n));
      else if (c === '`') return copyTo(i + 1);
      else if (c === '$' && src[i + 1] === '{') {
        copyTo(i + 2);
        code(true);
        if (i < n) copyTo(i + 1);
      } else blankTo(i + 1);
    }
  }

  // `prev` is the last token: '' at the start, a word, or a punctuator. A '/'
  // after a value (a word that is not a keyword, ')', ']') is a division.
  function code(inTemplate) {
    let depth = 0;
    let prev = '';
    while (i < n) {
      const c = src[i];
      const d = src[i + 1];
      if (c === '/' && d === '/') {
        const end = src.indexOf('\n', i);
        blankTo(end === -1 ? n : end);
      } else if (c === '/' && d === '*') {
        const end = src.indexOf('*/', i + 2);
        blankTo(end === -1 ? n : end + 2);
      } else if (c === '"' || c === '\'') {
        quoted(c);
        prev = ')';
      } else if (c === '`') {
        template();
        prev = ')';
      } else if (c === '/' && (prev === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev) ||
        REGEX_AFTER_WORD.has(prev)) && regex()) {
        prev = ')';
      } else if (/[\w$]/.test(c)) {
        let j = i;
        while (j < n && /[\w$]/.test(src[j])) j++;
        prev = src.slice(i, j);
        copyTo(j);
      } else {
        if (inTemplate && c === '{') depth++;
        if (inTemplate && c === '}') {
          if (depth === 0) return;
          depth--;
        }
        if (!/\s/.test(c)) prev = c;
        copyTo(i + 1);
      }
    }
  }

  if (src.startsWith('#!')) {
    const end = src.indexOf('\n');
    blankTo(end === -1 ? n : end);
  }
  code(false);
  return out;
}

// Matched against the masked source, where a string's text is blank: group 2
// is the (blank) text of the specifier string, read back from the source.
const IMPORT_PATTERNS = [
  // import x from 'm'; import { a } from 'm'; import * as ns from 'm'; import 'm'
  /(?<![\w$.])import\s*(?:[\w$]+\s*,?\s*)?(?:\{[^}]*\}\s*|\*\s*as\s+[\w$]+\s*)?(?:from\s*)?(["'])([^"'\n]*)\1/dg,
  // export { a } from 'm'; export * from 'm'; export * as ns from 'm'
  /(?<![\w$.])export\s*(?:\*\s*(?:as\s+[\w$]+\s*)?|\{[^}]*\}\s*)from\s*(["'])([^"'\n]*)\1/dg,
  // import('m')
  /(?<![\w$.])import\s*\(\s*(["'])([^"'\n]*)\1/dg,
  // require('m')
  /(?<![\w$.])require\s*\(\s*(["'])([^"'\n]*)\1\s*\)/dg
];

/**
 * The module specifiers a script imports or requires, with their line.
 * @param {string} source
 * @returns {{ specifier: string, line: number }[]} sorted by line, from 1
 */
export function scanImports(source) {
  const masked = maskSource(source);
  const found = [];
  for (const pattern of IMPORT_PATTERNS) {
    for (const m of masked.matchAll(pattern)) {
      const [start, end] = m.indices[2];
      const specifier = source.slice(start, end);
      if (specifier) found.push({ specifier, line: masked.slice(0, start).split('\n').length });
    }
  }
  return found.sort((a, b) => a.line - b.line);
}

/**
 * The tarball file a relative specifier in `file` loads, or null. Tries the
 * path as written, then with an extension or as a directory index, as Node's
 * require and bundlers do.
 * @param {string} file
 * @param {string} specifier
 * @param {Set<string>} files the files of the tarball; like `file`, relative to
 *   the package, with "/" as the separator
 * @returns {string | null}
 */
export function resolveRelative(file, specifier, files) {
  const target = posix.normalize(posix.join(posix.dirname(file), specifier));
  if (target.startsWith('../')) return null;
  const candidates = [target, ...['.js', '.mjs', '.cjs', '.json'].map((ext) => target + ext),
    ...['index.js', 'index.mjs', 'index.cjs', 'index.json'].map((f) => posix.join(target, f))];
  return candidates.find((c) => files.has(c)) || null;
}
