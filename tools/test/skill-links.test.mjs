// Guard for the agent skill links (issue #40).
//
// skills/<name>/ is the only real copy of each skill. Claude Code discovers
// project skills in .claude/skills/<name>, Codex in .agents/skills/<name>; both
// entries are relative symlinks to ../../skills/<name>. A skill added or renamed
// without updating its links is silently not discovered, so this test fails
// when a skill lacks a link, a link is a copy, points elsewhere or is stale, or
// a skill's frontmatter `name` differs from its directory name.
//
// On a native Windows clone without core.symlinks=true, Git checks each link
// out as a plain file holding the target path. Those entries are skipped (with
// the target still compared), since agents cannot follow them anyway.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const LINK_DIRS = ['.claude/skills', '.agents/skills'];

const skills = readdirSync(join(root, 'skills'), { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

// Values of top-level `key: value` lines in the frontmatter, quotes stripped.
function frontmatter(text) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!block) return null;
  const fields = {};
  for (const m of block[1].matchAll(/^([A-Za-z][\w-]*):[ \t]*(.*?)[ \t]*$/gm)) {
    fields[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return fields;
}

test('skills/ holds at least one skill', () => {
  assert.ok(skills.length > 0, 'no directories under skills/');
});

for (const name of skills) {
  test(`skills/${name}/SKILL.md declares name "${name}" and a description`, () => {
    const file = join(root, 'skills', name, 'SKILL.md');
    assert.ok(existsSync(file), `missing skills/${name}/SKILL.md`);
    const fields = frontmatter(readFileSync(file, 'utf8'));
    assert.ok(fields, `skills/${name}/SKILL.md: frontmatter must open with --- on line 1`);
    assert.equal(fields.name, name, `skills/${name}/SKILL.md: frontmatter name must equal the directory name`);
    assert.ok(fields.description, `skills/${name}/SKILL.md: frontmatter needs a description`);
  });
}

for (const dir of LINK_DIRS) {
  test(`${dir}/ links each skill to ../../skills/<name> and nothing else`, async (t) => {
    const abs = join(root, dir);
    assert.ok(existsSync(abs), `missing ${dir}/ (see the Skills section of AGENTS.md)`);

    // Dot entries (e.g. .DS_Store) are not skills.
    const entries = readdirSync(abs).filter((e) => !e.startsWith('.'));
    const stale = entries.filter((e) => !skills.includes(e));
    assert.deepEqual(stale, [], `${dir}/ has entries without a skills/<name> (stale link after a rename, or a skill kept outside skills/)`);

    for (const name of skills) {
      await t.test(name, (st) => {
        const link = join(abs, name);
        const expected = `../../skills/${name}`;
        assert.ok(entries.includes(name), `missing ${dir}/${name}: run ln -s ${expected} ${dir}/${name}`);

        const info = lstatSync(link);
        if (process.platform === 'win32' && info.isFile()) {
          assert.equal(readFileSync(link, 'utf8').trim().replaceAll('\\', '/'), expected, `${dir}/${name} must point to ${expected}`);
          st.skip('checked out as a plain file (core.symlinks=false); agents cannot follow it');
          return;
        }
        assert.ok(info.isSymbolicLink(), `${dir}/${name} must be a symlink to ${expected}, not a copy`);
        assert.equal(readlinkSync(link).replaceAll('\\', '/'), expected, `${dir}/${name} must point to ${expected}`);
        assert.ok(statSync(join(link, 'SKILL.md')).isFile(), `${dir}/${name}/SKILL.md does not resolve`);
      });
    }
  });
}
