# Agent skills

The `skills/` directory holds one `SKILL.md` per skill in the vendor-neutral
[Agent Skills](https://agentskills.io) format. It is the canonical copy. Each
skill wraps the deterministic checks in `tools/`:

- **bpmn-conformance** — run the diagram checks on the `.bpmn` files you name (anywhere, not only `examples/`), or the full gate before a commit or PR, and report per stage with the files each stage checked.
- **moddle-extension-review** — review a model descriptor for structure and namespace hygiene.
- **bpmn-naming-publishing** — check packaging/naming before release.
- **architecture-review** — multi-axis code & architecture review (correctness, readability, architecture, security, performance), vendored from [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) (MIT). Its header records the upstream base revision, the local adaptations (including how its "Tests pass" / "Build succeeds" items map to `npm run validate` and `npm run demo:build`) and how to re-sync it on purpose.

No agent loads a top-level `skills/` directory on its own. The repo therefore
exposes every skill where agents look for project skills, as a relative
symlink to the canonical copy: `.claude/skills/<name>` and
`.agents/skills/<name>` both point to `../../skills/<name>`.

| Agent | Project context | Skills |
| --- | --- | --- |
| Claude Code | `CLAUDE.md`, which imports `AGENTS.md` | Loads `.claude/skills/` and follows the links. Uses a skill when its `description` matches the task; run one directly with `/<name>`, e.g. `/bpmn-conformance`. |
| Codex | `AGENTS.md` | Scans `.agents/skills/` and follows the links. Uses a skill when its `description` matches the task. |
| Other agents (e.g. Cursor) | usually `AGENTS.md` | Depends on the agent. Some also scan `.agents/skills/` or `.claude/skills/`, but symlink support differs between agents and versions, so check that the skills show up. If they do not, the *Skills* section of `AGENTS.md` still names the `SKILL.md` to follow for each task. |

Edit skills only under `skills/`; the links carry no content of their own. To
add a skill, create `skills/<name>/SKILL.md` with `name: <name>` in its
frontmatter, link it for both agents, and commit the links:

```sh
ln -s ../../skills/<name> .claude/skills/<name>
ln -s ../../skills/<name> .agents/skills/<name>
```

`npm run test:tools` (part of `npm run validate`) checks this layout
(`tools/test/skill-links.test.mjs`): it fails if a skill has no link in either
directory, if a link is a copy, stale (e.g. after a rename) or points
elsewhere, or if a frontmatter `name` differs from its directory name.

Git stores the links as symlinks (mode `120000`). Clones on Linux, macOS, in
WSL or in Codespaces get real links. A native Windows clone gets them only with
`core.symlinks=true`, which needs Developer Mode or an elevated shell
(`git clone -c core.symlinks=true …`); otherwise Git writes each link as a small
text file holding the target path, and no agent finds the skills. The link
check then only compares those paths and reports the entries as skipped.

`AGENTS.md` is the single source of project context: Codex and Cursor read it
directly and `CLAUDE.md` imports it for Claude Code, so you maintain guidance
once. Its *Skills* section names the skill to follow for each task (validating
diagrams, changing `extension/model/`, editing `package.json` or releasing,
reviewing code before merge).
