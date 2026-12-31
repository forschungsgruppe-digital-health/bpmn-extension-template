# Contributing

Set up, change something, open a pull request into `dev`. The checks tell you
what is wrong and how to fix it.

- Making a release: [Releasing](docs/releasing.md)
- Turning on npmjs.com or GitHub Packages: [Publishing](docs/publishing.md)
- A vulnerability or a leaked secret: never write about it in public, follow
  [`SECURITY.md`](SECURITY.md)

## Set up

Without write access, fork the repository first. In the fork dialog, untick
*Copy the `main` branch only*: you need `dev`.

Use the dev container, or install the [prerequisites](#prerequisites). Then:

```bash
npm ci
npm run validate
```

`npm run validate` runs every check, as in CI, and stops at the first failure.
`npm run demo` starts the modeler at <http://localhost:5173>.

[Validation pipeline](docs/validation.md) lists each check, and how to run one
alone or on a diagram of your own.

### Prerequisites

The [dev container](.devcontainer/devcontainer.json), locally or in Codespaces,
has all of this. Otherwise you need:

- **Node.js 22 (from 22.12) or 24.** Node 24 is best: the repository itself uses
  it (`nvm use` reads `.nvmrc`). `npm ci` stops on any other version, because no
  check runs on it.
- **xmllint**, for the XSD checks. It is part of macOS. On Debian and Ubuntu:
  `sudo apt-get install libxml2-utils`.
- **bash.** On Windows use WSL, or Git Bash with an `xmllint` on the `PATH`.
- **Google Chrome**, for the [panel test](docs/validation.md#panel-test), or the
  Chromium of Playwright.

The demo needs only Node.js. `npm run validate` also needs the npm registry.

## Change something

| You change | Also do |
|------------|---------|
| the descriptor, `extension/model/*.json` | `npm run xsd:gen`, and commit the XSD. Ask before you change `uri` or `prefix`: diagrams that exist would no longer be recognized ([conventions](extension/README.md#descriptor-conventions)). |
| a lint rule | a test and an invalid example ([lint rules](extension/README.md#lint-rules)) |
| `extension/src/` | keep imports of the properties panel out of `index.js` ([editor modules](extension/README.md#editor-modules)), and adapt the [panel test](docs/validation.md#panel-test) |
| `exports` or a package name | read the [packaging rules](docs/packaging.md#naming-and-packaging-rules); removing an entry is a breaking change |
| a dependency | [Dependencies](#dependencies) |
| a workflow | [Rules for workflows](docs/continuous-integration.md#rules-for-workflows) |
| something others will question later | a decision record in `docs/adr/` ([template](docs/adr/TEMPLATE.md)) |

Never edit a release version or `CHANGELOG.md`: Release Please writes them. Only
[When a release run fails](docs/releasing.md#when-a-release-run-fails) names
repairs by hand.

## Pull requests

1. Branch from `dev`, and open the pull request against `dev`.
2. Run `npm run validate` before you push.
3. Give the pull request a title of the form
   `<type>[(scope)][!]: <description>`, for example
   `fix(lint): reject blank categories`.

The pull request becomes one commit with this title, and the title decides which
version is released:

| Type | Below `1.0.0` | From `1.0.0` on |
|------|---------------|-----------------|
| `fix`, `perf` | patch | patch |
| `feat` | minor | minor |
| any type with `!`, for a breaking change | minor | major |
| `docs`, `chore`, `refactor`, `test`, `ci`, `build`, `style`, `revert` | no release | no release |

The check `pr-title` tests the form, not whether the type is right. If it fails,
edit the title, and the check runs again. It rejects the title `Revert "…"` that
GitHub suggests: write `revert: …`.

Write the commits on your branch as you like, with one exception: a paragraph
that starts with `BREAKING CHANGE:` makes the whole pull request breaking.

If you merge: keep the title GitHub fills in, and never merge while `pr-title`
has failed or has not run.

## Dependencies

Change them with `npm install <package>@<range>` or `npm update <package>`, on
the Node version in `.nvmrc`, and commit `package.json` and `package-lock.json`
together. Add `--save-dev` for a new tool and `-w demo` for the demo. Without
them, npm adds a runtime dependency to the main package. npm 10, which comes with
Node 22, rewrites the lockfile: use `npx npm@11 install` there.

A new runtime dependency needs an issue first: an extension brings its libraries
as `peerDependencies`. To raise one of those, see
[Supported bpmn.io versions](docs/packaging.md#supported-bpmnio-versions).

### Lockfile

Never edit `package-lock.json` by hand. In a merge conflict, take the one of the
target branch (in a fork, `upstream/dev`), let npm add your changes, and commit the
result:

```bash
git checkout origin/dev -- package-lock.json
npm install
```

If CI fails on `npm audit`, your change may not be the cause:
[npm audit](docs/continuous-integration.md#npm-audit) says what to do.
