# Contributing

Thanks for contributing. This project enforces conformance automatically, so
most rules are checked for you — keep the pipeline green and follow the commit
convention.

Found a vulnerability that is not public yet, or a leaked secret? Do not
describe it in a public issue or pull request; report it privately as described
in [`SECURITY.md`](SECURITY.md).

## Development setup

Prerequisites (the [dev container](.devcontainer/devcontainer.json) provides
all of them; details in the README under
[Prerequisites](README.md#prerequisites)):

- **Node.js >= 22.12** with npm. The `engines` field declares it and `.npmrc`
  sets `engine-strict=true`, so `npm install` fails with `EBADENGINE` on an
  older Node.
- **xmllint** for `npm run xsd` and `npm run xsd:ext` (both run by
  `npm run validate`): `libxml2-utils` on Debian/Ubuntu, preinstalled on macOS.
- **bash** for `npm run xsd` (`tools/validate-xsd.sh`): on Windows use Git Bash
  or WSL.

```bash
npm install        # Node 22.12+; sets up the workspaces (lint plugin + demo)
npm run validate   # full gate, the same one CI runs
npm run demo       # optional: interactive modeler playground at http://localhost:5173
```

`npm run validate` chains every check CI enforces, in this order: positive lint,
negative lint, round-trip, XSD core, extension-XSD drift guard, XSD core +
extension, conventions, the tool smoke tests, the lint rule tests, the
`extension/src/` syntax check, the demo build, and the package smoke test. It
stops at the first failure. Individual checks:

| Command | Purpose |
|---------|---------|
| `npm run lint:valid` | `examples/valid/` must pass lint |
| `npm run lint:invalid:expect-fail` | `examples/invalid/` must fail lint, with at least one error from the plugin's rules; a crash, parse error or import warning counts as a failure (negative test) |
| `npm run lint:invalid` | raw lint run over `examples/invalid/`; exits non-zero (for debugging the negative test) |
| `npm run roundtrip` | extension data round-trips through `bpmn-moddle` unchanged: no warning, no value moddle converts lossily on read, no difference after `toXML` and a second `fromXML` |
| `npm run xsd` | BPMN core validates against `BPMN20.xsd` |
| `npm run xsd:gen` | regenerate `extension/model/*.xsd` from the descriptor; commit the result |
| `npm run xsd:gen:check` | the committed extension XSD is up to date and compiles, and the generator raised no warning (drift guard, `--strict`) |
| `npm run xsd:ext` | examples validate against BPMN core + the extension XSD |
| `npm run conventions` | `package.json` follows bpmn.io naming rules |
| `npm run test:tools` | smoke tests for the checkers in `tools/` (`tools/test/**/*.test.mjs`, `node --test`) |
| `npm run test:lint` | RuleTester tests for the lint plugin's rules (`extension/lint/**/test/**/*.test.mjs`, `node --test`) |
| `npm run src:syntax` | every script under `extension/src/` parses (`node --check`), imported or not |
| `npm run demo:build` | the demo bundles `extension/src/` against the real bpmn-js / properties-panel stack, so broken imports and removed exports fail |
| `npm run package:smoke` | packs the package, installs the tarball into a scratch consumer with only the required peers, resolves every `exports` entry and bundles the main entry with Vite (then `./properties-panel` with the optional peers). Needs the npm registry or a warm npm cache |
| `npm run demo` | (optional) interactive modeler playground — not a pass/fail gate |

For every lint rule you add, add a positive fixture in `examples/valid/` **and**
a deliberately broken one in `examples/invalid/`, plus a RuleTester test in
`extension/lint/bpmnlint-plugin-myext/test/rules/<rule>.test.mjs`. The fixtures
prove the rule fires in a real diagram; the test pins down each valid and
invalid case and the exact report (`id`, `message`, `path`). Copy
`annotation-requires-category.test.mjs`: it runs bpmnlint's
`bpmnlint/lib/testers/rule-tester` under `node --test` and fails any case whose
diagram imports with warnings or whose `<myext:annotation>` elements do not
come out as typed `myext:Annotation`, so a case cannot pass because the
descriptor was not applied. Test files are not published
(`"!extension/**/test"` in `files`).

When you bump a peer (`bpmn-js`, `diagram-js`, `@bpmn-io/properties-panel`,
`bpmn-js-properties-panel`), change its range in the root `devDependencies` and,
where it is listed, in `demo/package.json` together, then update the peer table
under [Versioning & publishing](README.md#versioning--publishing). Matching
ranges keep a single installed copy for `extension/src/` and the demo. Run
`npm run demo:build` and `npm run package:smoke` afterwards: they are the steps
that bundle `extension/src/` against the bpmn-js stack.

Code in `extension/src/index.js` (the package's main entry) may import only the
required peers. Anything that needs the properties panel goes behind
`extension/src/properties-panel.js` (the `./properties-panel` entry point). A
new public import path needs an entry in the `exports` map of `package.json`;
removing or renaming one is a breaking change.

## Pull requests

- Branch from `main`; keep PRs focused.
- `npm run validate` must pass locally before opening the PR.
- CI (`.github/workflows/validate.yml`) runs the same `npm run validate` on the PR.
- Record non-obvious architectural decisions as an ADR under `docs/adr/`.

## Commit messages — Conventional Commits

Releases and version bumps are automated by
[Release Please](https://github.com/googleapis/release-please), which reads
[Conventional Commits](https://www.conventionalcommits.org/). Your commit
**type** determines the next [SemVer](https://semver.org/) version.

```
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

| Commit | Example | Release effect |
|--------|---------|----------------|
| `fix:` | `fix: serialise empty notes` | PATCH (`0.1.0` → `0.1.1`) |
| `feat:` | `feat: add severity attribute` | MINOR (`0.1.0` → `0.2.0`) |
| `feat!:` or `BREAKING CHANGE:` footer | `feat!: rename prefix` | MAJOR after 1.0; MINOR while pre-1.0 |
| `docs:` `chore:` `refactor:` `test:` `ci:` `build:` `style:` | `docs: clarify scope boundary` | no release |

While the package is below `1.0.0`, breaking changes bump the **minor** and
features bump the **patch** (configured via `bump-minor-pre-major` and
`bump-patch-for-minor-pre-major` in `release-please-config.json`). Remove those
flags once you cut `1.0.0`.

Force a specific version when needed with a `Release-As:` footer:

```
chore: release 1.0.0

Release-As: 1.0.0
```

## How a release happens

1. You merge Conventional Commits into `main`.
2. Release Please opens (and keeps updating) a **release PR** that bumps the
   version in `package.json` and `.release-please-manifest.json` and writes the
   `CHANGELOG.md`.
3. When you merge that release PR, Release Please tags the commit and creates a
   GitHub Release.
4. The same workflow then publishes to npm (gated on `release_created`).

> Publishing runs inside `release-please.yml`, not on a tag trigger: a tag
> pushed by `GITHUB_TOKEN` does not start a second workflow, so a tag-triggered
> publish would never fire. Add an `NPM_TOKEN` repository secret to enable the
> publish step.

Never hand-edit the version in `package.json` or the manifest — let Release
Please own it.
