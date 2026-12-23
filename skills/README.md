# Agent skills

One directory per skill, each with a `SKILL.md` in the
[Agent Skills](https://agentskills.io) format:

| Skill | For |
|-------|-----|
| [bpmn-conformance](bpmn-conformance/SKILL.md) | check diagrams, or a change to the extension |
| [moddle-extension-review](moddle-extension-review/SKILL.md) | review a data model (descriptor) |
| [bpmn-naming-publishing](bpmn-naming-publishing/SKILL.md) | check names and packages before a release |
| [architecture-review](architecture-review/SKILL.md) | review code before merge |

Claude Code looks for skills in `.claude/skills/`, Codex in `.agents/skills/`.
Both directories hold only links to this one, so edit skills only here.

To add a skill, create `skills/<name>/SKILL.md` with `name: <name>` at its top, name
it in the *Skills* section of [`AGENTS.md`](../AGENTS.md), and commit both links:

```sh
ln -s ../../skills/<name> .claude/skills/<name>
ln -s ../../skills/<name> .agents/skills/<name>
```

`npm run test:tools` tells you if a link is missing or wrong.

**On Windows** without WSL, Git creates the links only if you clone with
`git clone -c core.symlinks=true …` in Developer Mode or as administrator. Without
them, no agent finds the skills.
