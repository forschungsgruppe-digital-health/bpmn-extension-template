# Continuous integration

What runs on GitHub, the rules for changing it, and what to do when a dependency,
an action or Node.js needs an update. The comments in each workflow file explain
its details.

| Workflow | Runs on | Does |
|----------|---------|------|
| `validate.yml` | every pull request, every push to `main` or `dev` | `npm run validate` and `npm audit` on Node 22 and 24, with the Google Chrome of the runner for the [demo test](validation.md#demo-test) and the [panel test](validation.md#panel-test), on Node 24 also the package test with the [lowest bpmn.io versions](packaging.md#supported-bpmnio-versions) (`npm run package:smoke -- --lowest`), and the [publish check](publishing.md#2-run-the-publish-check) once publishing is on. Its job `validate` passes only if all of it passed: this is the check to require in a ruleset. |
| `pr-title.yml` | every pull request | Checks the [form of the title](../CONTRIBUTING.md#pull-requests). |
| `release-please.yml` | every push to `main` | Runs the same checks, then updates the release pull request or, after its merge, makes the [release](releasing.md). |
| `pages.yml` | every push to `main`, or by hand | Publishes the demo, once [GitHub Pages is on](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#6-publish-the-demo). |
| `template-status.yml` | every Monday, or by hand; not in the template | Keeps one issue about [later template changes](template-updates.md). |

## How a release is published

`release-please.yml` keeps the code of the repository away from the right to
publish:

1. `verify` runs all checks on the commit.
2. `release-please` creates the tag and the GitHub Release. `release-pr` updates
   the next release pull request.
3. `pack` packs each package once. It cannot write anything, and it fails if the
   tag of the release does not fit the version it packs.
4. `attest` signs these files.
5. `publish-npm` and `publish-github-packages` check that they have the files of
   `pack`, and upload them. They run no code of the repository.

## Rules for workflows

- **Permissions:** `contents: read` at the top of each file. Give more only to the
  job that needs it, and say why in a comment.
- **Checkout:** always with `persist-credentials: false`.
- **Actions:** pinned to a full commit SHA, [see below](#pinned-actions).
- **Secrets:** `RELEASE_PLEASE_TOKEN` goes only to the jobs `release-please` and
  `release-pr`, `NPM_TOKEN` only to `publish-npm`, and none to `validate.yml`.
- **Names:** only `validate.yml` may have a job called `validate`. Keep its
  `if: always()`, because GitHub counts a skipped job as passed. Never start the
  name of a variable, secret or environment variable of your own with `GITHUB_`:
  GitHub reserves the prefix and refuses such a variable or secret.

## What a copy may change

A repository created from the template shares its release process, not every
file. `npm run template:update` leaves `validate.yml`, `pages.yml` and
`dependabot.yml` alone, and `npm run test:tools` and
[`npm run template:status`](template-updates.md)
report when `validate.yml` no longer does what a release relies on.

**Yours to change:**

- **The gate jobs** in `validate.yml`: how many there are, their names and their
  steps.
- **The package path:** the one package in `release-please-config.json` is `"."`
  or a workspace such as `"extension"`, below a private root. The paths in its
  `extra-files` then start there, and one with a leading `/` at the root. With
  a workspace, only a pull request into `main` that changes a file in it
  [leads to a release](releasing.md#a-release-without-a-change-in-the-package).
- **The tag:** `v1.2.3`, or `<component>-v1.2.3`.
- **`"prerelease": true`,** see [Release candidates](releasing.md#release-candidates).
- `pages.yml` and `dependabot.yml`.

**The same everywhere:**

- `release-please.yml`, `pr-title.yml` and the tools they run, as the template
  has them. No other workflow publishes a package.
- Exactly one package in `release-please-config.json`. A lint plugin is released
  with it, through `extra-files`.
- `validate.yml` runs on every pull request, on a push to `main` or `dev` and
  when `release-please.yml` calls it. Its job `validate` needs every other job
  and fails unless all of them succeeded; none of them has `continue-on-error`.
  One of them runs `npm audit --audit-level=high`, and one the publish check, in the
  step of the template: its `if:`, `env:` and `run:`.
- The [rules for workflows](#rules-for-workflows), the two variables and the two
  environments of [Publishing](publishing.md).

## Updates

### Dependabot

Every week Dependabot opens pull requests against `dev`. Review them like any
other. Three kinds need more:

- **A new major version of a bpmn.io package:** follow
  [Supported bpmn.io versions](packaging.md#supported-bpmnio-versions).
- **`vitest` and `@vitest/browser-playwright`** must have the same version, so
  they come in one pull request.
- **A security update** opens against `main`. Change its base branch to `dev`. If
  `pr-title` rejects its title, write `build(deps): …`.

### npm audit

CI fails on a known vulnerability rated high or critical. It can fail without any
change here, and it also stops a release. Run `npm audit` to see what it is, then
take the first of these that works:

1. Merge the open Dependabot pull request.
2. Run `npm update <package>`, or raise the range in `package.json`.
3. Add an `overrides` entry to the root `package.json`, if another package holds
   the old version.

If there is no fixed version, open an issue before you lower `--audit-level` in
`validate.yml`.

### Pinned actions

A tag like `v7` can be moved to other code, a commit SHA cannot. Write the
release in a comment behind it, and change every use of an action together:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

To look up the SHA of a release:

```bash
gh api repos/actions/checkout/git/ref/tags/v7.0.1 --jq '.object.type + " " + .object.sha'
```

If the type is `tag`, look up its commit:

```bash
gh api repos/actions/checkout/git/tags/<sha from above> --jq '.object.sha'
```

### Node.js versions

`package.json` has two limits:

- **`devEngines`** lists the versions to work on this repository with,
  `^22.12.0 || ^24.0.0`. npm stops on any other. CI tests exactly these, and
  `npm run test:tools` fails if the two lists differ.
- **`engines.node`** is the oldest version, `>=22.12`. It is published with the
  package, so it stays open: an application on a newer Node.js gets no warning.

`.nvmrc` holds the version this repository runs on (24). To work on a new version,
add it to `devEngines` and to the versions in `validate.yml`. To run the
repository on it, also change `.nvmrc`, the image in
`.devcontainer/devcontainer.json` and the condition `matrix.node == '24'` of
the step in `validate.yml` that runs on one version only. `npm run test:tools`
fails if one of them differs.

Support for Node 22 ends on 2027-04-30. Then remove it from `validate.yml` and
`devEngines`, set `engines.node` to `>=24` and correct the documentation, in one pull request with
the title `feat!: require Node.js 24`. It is a breaking change for users.
