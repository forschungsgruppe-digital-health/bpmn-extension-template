# BPMN Extension Template

A GitHub template repository for building, validating, and publishing your own
**custom BPMN 2.0 / [bpmn.io](https://bpmn.io) extension**. It ships a working
example extension, positive and negative validation fixtures, deterministic
check tools, agent skills, and CI workflows so that conformance is enforced
automatically from the first commit.

> Use this repo as a GitHub template (green **Use this template** button), then
> rename the placeholder extension (prefix `myext`, name `MyExtension`,
> descriptor `myExtension.json`) to your own: see
> [Renaming the placeholder](#renaming-the-placeholder).
>
> **New to bpmn.io?** Read [`docs/concepts.md`](docs/concepts.md) first — it
> explains what a BPMN extension *is*, what each library (bpmn-js, bpmn-moddle,
> bpmnlint, diagram-js) does, and how the XSD and the moddle descriptor divide
> the work. The rest of this README assumes those terms.

**Where to start:** [`docs/concepts.md`](docs/concepts.md) (what a BPMN extension
*is* & how the libraries fit) → [Using the template](#using-the-template) (how to
build one) → [Modeling playground](#modeling-playground-demo) (see it run) →
[`extension/`](extension/) (where your code goes).

---

## Anatomy of a BPMN extension

A bpmn.io extension is made of a few independent parts. Only the first is
strictly required; the rest are added as your use case needs them.

| Part | Required? | Location | What it does |
|------|-----------|----------|--------------|
| **Moddle model descriptor** | Yes | `extension/model/*.json` | Declares the data your extension stores in the BPMN XML (a namespace, prefix, and typed properties). This is what makes your custom data readable and writable. |
| **Lint plugin** | Recommended | `extension/lint/bpmnlint-plugin-myext/` | Custom [bpmnlint](https://github.com/bpmn-io/bpmnlint) rules that enforce the *semantics* of your data — constraints the XSD cannot express. |
| **bpmn-js modules** | Optional | `extension/src/` | Editor/viewer behaviour: custom renderer, palette entries, context-pad actions, modeling rules, properties-panel groups. Injected via `additionalModules`. Published as two entry points: the core module and a separate properties-panel module (see [Consuming the extension](#consuming-the-extension)). Ships a sample properties-panel provider you can run in the [demo](#modeling-playground-demo). |
| **Examples** | Recommended | `examples/` | Abstract diagrams that exercise the extension, used as test fixtures. |

### How the pieces fit together

Your three authored parts each teach a different layer of the toolchain about
your data, and the validation tools each cover a different slice of the file.
The crux: the **moddle descriptor** defines the *shape* of your data, the
**lint plugin** enforces its *semantics*, and the **BPMN20.xsd never touches it
at all** (it validates the `bpmn:` core only). For the per-library background
behind this picture, see [`docs/concepts.md`](docs/concepts.md).

```mermaid
flowchart TB
  subgraph AUTHOR["What you author — extension/"]
    M["Moddle descriptor<br/>model/*.json (required)"]
    L["bpmnlint plugin<br/>lint/ (recommended)"]
    S["bpmn-js modules<br/>src/ (optional)"]
  end

  subgraph FILE["A .bpmn diagram"]
    C["BPMN core elements<br/>bpmn: namespace"]
    E["Your data under extensionElements<br/>myext: namespace"]
  end

  M -->|"defines the shape of"| E
  L -->|"validates semantics of"| E
  S -->|"renders / edits"| E

  C -->|"checked by"| XSD["BPMN20.xsd<br/>(core only)"]
  E -.->|"NOT covered — processContents=lax"| XSD
  E -->|"checked by"| RT["moddle round-trip"]
```

### How the data lives in the XML

Custom data is attached under the standard `bpmn:extensionElements` of any
element, in **your own namespace** — never the `bpmn:` namespace. The example
descriptor defines an `Annotation` element with a `category` attribute and
nested `note` children:

```xml
<bpmn:task id="Task_1" name="Reviewed task">
  <bpmn:extensionElements>
    <myext:annotation category="quality" reviewed="true">
      <myext:note author="example">Looks good.</myext:note>
    </myext:annotation>
  </bpmn:extensionElements>
</bpmn:task>
```

The matching moddle descriptor is
[`extension/model/myExtension.json`](extension/model/myExtension.json). That
file is the source of truth; this is a copy of it:

```json
{
  "name": "MyExtension",
  "uri": "http://example.com/schema/my-extension/1.0",
  "prefix": "myext",
  "version": "0.1.0",
  "xml": {
    "tagAlias": "lowerCase"
  },
  "types": [
    {
      "name": "Annotation",
      "superClass": [
        "Element"
      ],
      "properties": [
        {
          "name": "category",
          "type": "String",
          "isAttr": true
        },
        {
          "name": "reviewed",
          "type": "Boolean",
          "isAttr": true,
          "default": false
        },
        {
          "name": "note",
          "type": "Note",
          "isMany": true
        }
      ]
    },
    {
      "name": "Note",
      "superClass": [
        "Element"
      ],
      "properties": [
        {
          "name": "author",
          "type": "String",
          "isAttr": true
        },
        {
          "name": "text",
          "type": "String",
          "isBody": true
        }
      ]
    }
  ]
}
```

Release Please rewrites `version` on every release, so the value shown here can
be older than the one in the file.

Key descriptor conventions:

- `"xml": { "tagAlias": "lowerCase" }` gives every type an XML element name
  that starts with a lowercase letter: type `Annotation` is written as
  `<myext:annotation>`, type `Note` as `<myext:note>`. Without it, element names
  must spell the type name exactly (`<myext:Annotation>`). bpmn-moddle then
  warns about the lowercase XML above
  (`unparsable content <myext:annotation> detected … unknown type`) and drops
  that data on import. Attribute names are the property names and are not
  affected. The generated extension XSD (`npm run xsd:gen`) uses the same
  element names.
- `version` is the package release version (SemVer). Release Please updates it
  through `extra-files` in `release-please-config.json`, together with the root
  `package.json`, and `npm run versions` fails if they differ. Do not edit it by
  hand. It is not the data-format version: that is the `/1.0` at the end of the
  `uri`, which you change only when you break the format on purpose (see
  [ADR-0001](docs/adr/0001-versioning-and-release-please.md)).
- Types that hang off `extensionElements` use `"superClass": ["Element"]`.
- XML attributes use `"isAttr": true`, repeatable children use
  `"isMany": true`, and element text uses `"isBody": true`.
- A type with `"extends": ["bpmn:Task"]` adds attributes to an existing BPMN
  element instead of defining a new one: bpmn-moddle writes them prefixed on
  that element (`<bpmn:task myext:priority="3">`). Give such a type only
  `"isAttr": true` properties (anything else is written outside
  `extensionElements`, which `BPMN20.xsd` rejects) and keep
  `"xml": { "tagAlias": "lowerCase" }`, or bpmn-moddle writes `<bpmn:Task>`.
  A few elements (e.g. `bpmn:Documentation`, `dc:Bounds`) accept no foreign
  attributes in `BPMN20.xsd`, so do not extend those.
- `npm run xsd:gen` covers a subset of the descriptor format, listed at the top
  of [`tools/moddle-to-xsd.mjs`](tools/moddle-to-xsd.mjs), and warns about
  anything else. The drift guard `npm run xsd:gen:check` runs it with
  `--strict`, so CI fails on any such warning and on a schema that does not
  compile, instead of shipping an XSD that does not match what bpmn-moddle
  writes.

---

## Repository layout

```
.
├── AGENTS.md                  # canonical agent context (read by 30+ tools)
├── CLAUDE.md                  # imports AGENTS.md
├── CONTRIBUTING.md            # dev workflow + Conventional Commits + releases
├── LICENSE                    # MIT
├── SECURITY.md                # how to report vulnerabilities, supported versions
├── .bpmnlintrc                # lint config: recommended + your plugin + moddle ext
├── .npmrc                     # engine-strict=true: npm install refuses Node < 22.12
├── .nvmrc                     # Node.js major for the dev container, Pages build, release pack/publish (24)
├── package.json               # entry points (exports), validation scripts, conventions
├── package-lock.json          # committed lockfile: npm ci installs exactly this tree (CI, dev container)
├── release-please-config.json # SemVer release automation (release-please-action v5)
├── .release-please-manifest.json
├── docs/
│   ├── concepts.md            # primer: what an extension is + how the libs fit
│   └── adr/                   # architecture decision records (TEMPLATE.md)
├── extension/                 # >>> YOUR extension goes here <<<
│   ├── model/
│   │   ├── myExtension.json    # moddle descriptor (rename me, registered in .bpmnlintrc) — source of truth
│   │   └── myExtension.xsd     # generated from the descriptor (npm run xsd:gen)
│   ├── lint/
│   │   └── bpmnlint-plugin-myext/  # published as its own package (same version)
│   │       ├── package.json
│   │       ├── README.md       # the plugin's npm page: install + consumer .bpmnlintrc
│   │       ├── LICENSE         # copy of the root LICENSE (npm ships only this one)
│   │       ├── index.js
│   │       ├── lib/            # namespace constants + report locations shared by the rules
│   │       ├── rules/          # annotation-requires-category, no-unrecognized-extension-elements
│   │       └── test/rules/     # RuleTester tests (npm run test:lint), not published
│   └── src/                    # optional bpmn-js modules
│       ├── index.js            # core module, the package's main entry (".")
│       ├── properties-panel.js # properties-panel module ("./properties-panel")
│       └── MyExtPropertiesProvider.js  # sample properties-panel group
├── demo/                       # interactive modeler playground (private, not published)
│   ├── index.html
│   ├── vite.config.js          # base path from $BASE_PATH (Pages); descriptors from .bpmnlintrc
│   └── src/main.js             # Modeler wired to the descriptor + src module
├── examples/
│   ├── valid/                  # positive fixtures — must pass lint
│   └── invalid/<rule id>/      # negative fixtures — each rejected by exactly that rule
├── tools/
│   ├── lib/                    # shared by the checks: descriptors from .bpmnlintrc, diagram discovery, lint plugin rules, publish plan, npm runner
│   ├── lint.mjs                # bpmnlint over the diagrams of the paths given (lint:valid, lint:invalid)
│   ├── validate-xsd.sh         # BPMN-core XSD validation (xmllint)
│   ├── moddle-roundtrip.mjs    # fromXML -> toXML -> fromXML; fails on lossy reads or changes
│   ├── moddle-to-xsd.mjs       # generate extension XSD from the descriptor
│   ├── validate-xsd-ext.mjs    # validate examples (or the paths given) vs BPMN core + extension XSD
│   ├── lint-expect-fail.mjs    # negative lint: each fixture fails at exactly the rule its directory names
│   ├── check-package-conventions.mjs # bpmn.io packaging rules, both packages (--publish: no placeholders)
│   ├── check-versions.mjs      # one release version in every file that carries it; extra-files exist and are complete
│   ├── check-src-syntax.mjs    # node --check over every script in extension/src/
│   ├── package-smoke.mjs       # pack + install + import + bundle the package as a consumer
│   ├── check-publish.mjs       # publish:check — where a release goes, and --pack for the release
│   └── test/                   # tests + fixtures for the tools (npm run test:tools)
├── skills/                     # agent skills (vendor-neutral, canonical copy)
│   ├── bpmn-conformance/
│   ├── moddle-extension-review/
│   ├── bpmn-naming-publishing/
│   └── architecture-review/
├── .claude/skills/             # symlinks to skills/* — loaded by Claude Code
├── .agents/skills/             # symlinks to skills/* — loaded by Codex
├── .devcontainer/             # reproducible dev env / Codespaces (modeler preinstalled)
└── .github/
    ├── dependabot.yml          # weekly npm + Actions update PRs against dev
    └── workflows/              # every action pinned to a commit SHA
        ├── validate.yml        # `npm run validate` + `npm audit` on Node 22 + 24, push / PR (and for releases)
        ├── pr-title.yml        # the PR title (= squash commit) is a Conventional Commit
        ├── pages.yml           # builds demo/ → GitHub Pages
        └── release-please.yml  # full gate → SemVer release PR + publish to npm / GitHub Packages (opt-in)
```

---

## Using the template

### Prerequisites

The [dev container](.devcontainer/devcontainer.json) (locally or in Codespaces)
sets all of this up for you. For a local checkout you need:

- **Node.js >= 22.12** (with npm). `package.json` declares it in `engines`, and
  the tracked `.npmrc` sets `engine-strict=true`, so `npm ci` (and
  `npm install`) stops with `EBADENGINE` on an older Node instead of
  installing and failing later.
  Node 24, the version in [`.nvmrc`](.nvmrc) (`nvm use` reads it), is the one
  the dev container, the Pages build and the release's pack and publish jobs run on; CI runs the
  gate on Node 22 and 24. Node 22 reaches end-of-life on 2027-04-30, and the
  floor then moves to 24 (see
  [Node.js versions](CONTRIBUTING.md#nodejs-versions)).
- **xmllint**, for `npm run xsd` and `npm run xsd:ext` (both part of
  `npm run validate`). Debian/Ubuntu: `sudo apt-get install libxml2-utils`.
  macOS: preinstalled as `/usr/bin/xmllint`. Check with `xmllint --version`.
- **bash**, because `npm run xsd` runs `tools/validate-xsd.sh`. Preinstalled on
  macOS and Linux. On Windows, work in Git Bash (bash only; you still need an
  `xmllint` on `PATH`) or in WSL (install Node and `libxml2-utils` there).

The demo (`npm run demo`) needs only Node; xmllint and bash are for the checks.
`npm run validate` also installs the packed package into a scratch directory
(`npm run package:smoke`), so it needs the npm registry or a warm npm cache;
after `npm ci`, the cache holds every package it installs.

### Steps

1. **Create your repo** from this template and clone it. Create a `dev`
   branch as well (`git push origin main:dev`): pull requests and Dependabot's
   version updates target it (see
   [Dependency updates](CONTRIBUTING.md#dependency-updates-and-pinned-actions)).
2. **Install dependencies:** `npm ci` (Node 22.12+, see
   [Prerequisites](#prerequisites)). It installs exactly the committed
   `package-lock.json`, the tree CI checks; to change a dependency, see
   [Lockfile](CONTRIBUTING.md#lockfile). It also installs the bpmn-js UI stack
   (root `devDependencies`, the same ranges the `demo/` workspace uses) and
   Vite — that is expected, not bloat (the published package ships only
   `extension/`, and consumers never install its `devDependencies` or use its
   lockfile).
3. **Rename the placeholder** (prefix `myext`, name `MyExtension`, descriptor
   `myExtension.json`, package `bpmn-js-my-extension`, namespace
   `http://example.com/schema/my-extension/1.0`) to your own, everywhere, with
   the [rename checklist](#renaming-the-placeholder) below. It also lists
   what to make your own besides the names: `repository.url`, `homepage` and
   `bugs` in the root `package.json` and the plugin's `repository.url` (npm
   provenance rejects a URL other than the repository the release runs in),
   the link at the end of the plugin's `README.md`, and the copyright holder
   in `LICENSE`. To publish to GitHub Packages as well, give the package the
   scope of the repository owner, in lowercase (`@<owner>/bpmn-js-<name>`),
   in the same step; GitHub Packages takes no other name.
4. **Model your data** in `extension/model/<your>.json` and register it in
   `.bpmnlintrc` under `moddleExtensions`, keyed by its `prefix`
   (`"myext": "./extension/model/myExtension.json"`). That entry is the single
   list of descriptors: bpmnlint loads them from it, and so do the round-trip,
   the XSD generator and its drift guard, `xsd:ext`, the version check and the
   demo, which name no descriptor path themselves; they fail on a descriptor
   in `extension/model/` that is not listed there. Then regenerate the
   extension XSD with `npm run xsd:gen` and commit `extension/model/<your>.xsd`
   alongside it (the drift guard in `npm run validate` fails on a stale XSD),
   and list both under `extra-files` in `release-please-config.json`
   (`npm run versions` fails until they are).
5. **Write rules** in the lint plugin for any constraint the XSD cannot check
   (requiring only Node built-ins and the plugin's own files, see
   [Versioning & publishing](#versioning--publishing)), each with a RuleTester
   test in
   `extension/lint/bpmnlint-plugin-myext/test/rules/<rule>.test.mjs` (see the
   one for `annotation-requires-category`; `npm run test:lint` runs them).
   The rules see your types only because `.bpmnlintrc` registers the descriptor
   under `moddleExtensions`, and bpmnlint honours that key only from **11.5**
   on. Without the registration, bpmn-moddle keeps your data as untyped generic
   elements, which type-based rules such as `annotation-requires-category` do
   not match. The plugin's `no-unrecognized-extension-elements` rule (in
   `recommended`) reports such data, and data in a namespace URI the descriptor
   does not declare (e.g. `…/2.0`), so the lint fails instead of passing
   silently. Keep it enabled. The template requires `bpmnlint` `^12.2.0` (a
   range, not a pin); 12.0.0 and 12.1.0 need Node 24 and are excluded by that
   range.
6. **Add fixtures:** a positive diagram in `examples/valid/` and a deliberately
   broken one in `examples/invalid/<rule id>/` for every rule you add (e.g.
   `examples/invalid/myext/annotation-requires-category/missing-category.bpmn`).
   The broken one may violate only that rule; the negative lint fails if
   another rule rejects it too, and if a rule of your plugin has no such
   diagram. Every positive diagram must hold data of your types, and every
   descriptor must appear in at least one of them; see [Fixtures](#fixtures)
   for what the checks require of them.
7. **Run the full check:** `npm run validate` — the same gate CI runs.
8. *(Optional)* add bpmn-js modules under `extension/src/` for editor behaviour.
   `npm run validate` syntax-checks every script there and bundles the module
   through the demo build, which only reaches what `extension/src/index.js`
   imports. Wire new modules into `index.js` so the build covers them.
9. **Turn on the security settings** and adapt `SECURITY.md`, see
   [Repository security settings](#repository-security-settings). Best do it
   right after step 1, so push protection is on before you push anything.
10. **Set the merge settings:** squash merges only, with the PR title as the
    commit title, see [Merge settings](#merge-settings). Release Please reads
    those titles, and `pr-title.yml` checks them.
11. *(Optional)* **Publish the demo** on GitHub Pages: set **Settings → Pages →
    Source: GitHub Actions**, then run **Actions → deploy-demo → Run workflow**
    once. Until Pages is on, `pages.yml` skips the deploy on every push to
    `main` instead of failing (see
    [Continuous integration](#continuous-integration)).
12. *(Optional)* **Publish to npmjs.com and GitHub Packages.** Publishing is
    off until you set the repository variable `NPM_PUBLISH` (`true`, or
    `stage` for an approval of each version with 2FA on npmjs.com) or
    `GITHUB_PACKAGES_PUBLISH` (`true`); until then releases exist on GitHub
    only, so a fresh copy never publishes the placeholder names. Once one is
    set, the gate runs `npm run publish:check` on every PR and before every
    tag, and fails on an unknown value of a variable, a placeholder, a
    `repository.url` of another repository, a private repository with
    npmjs.com on, a missing owner scope with GitHub Packages on, a lint
    plugin that would reach no registry, a version without a usable
    dist-tag, mixed versions, capital letters in a name, a package marked
    `"private": true`, a `prepare`/`prepack`-style script, a `publishConfig`
    (but `"access": "public"`) and a host other than github.com
    ([the full list](CONTRIBUTING.md#what-is-checked-and-when)). Run
    it with the values you mean to set before you set them:
    `npm run publish:check -- --npm stage --github-packages true --repository <owner>/<repo> --private false`.
    npmjs.com needs a public repository, the environment `npm` (with the
    token as its secret), a token for
    the first publish of each package and then a trusted publisher on
    npmjs.com (npm trusted publishing, OIDC); GitHub Packages needs the owner
    scope, the environment `github-packages` and, after the first publish, a
    decision on the package's visibility. Follow
    [Publishing to npm and GitHub Packages](CONTRIBUTING.md#publishing-to-npm-and-github-packages)
    step by step.

### Renaming the placeholder

The sample extension goes by these placeholders. Pick your own value for each
first; the examples below use the prefix `acme`.

| Placeholder | What it names | Example |
|-------------|---------------|---------|
| `http://example.com/schema/my-extension/` | the namespace `uri` without its format version (`1.0`): in the descriptor, `lib/namespace.js`, every diagram's `xmlns:myext` and the tests | `https://schemas.acme.org/acme/`, a URI you own |
| `bpmn-js-my-extension` | the main package's `name` and its entry points (`bpmn-js-my-extension/moddle`, `…/properties-panel`); the demo workspace is `bpmn-js-my-extension-demo` | `bpmn-js-acme` |
| `my-extension` | the name elsewhere, e.g. `…/my-extension/1.1` in comments | `acme` |
| `myExtension` | the descriptor and XSD files, `extension/model/myExtension.json` and `.xsd` | `acme` |
| `MyExtension` | the descriptor's `name` and the package descriptions | `Acme` |
| `MyExt`, `myExt`, `Myext`, `MYEXT` | JavaScript identifiers: `MyExtPropertiesProvider` (file and function), the service `myExtPropertiesProvider`, `MyExtModule`, `myExtPropertiesPanelModule`, test helpers | `Acme`, `acme`, `Acme`, `ACME` |
| `myext` | the prefix: the descriptor's `prefix`, the lint plugin's key (`bpmnlint-plugin-myext`, `plugin:myext/recommended`, rule ids `myext/<rule>`), the `.bpmnlintrc` keys, the XML (`xmlns:myext`, `<myext:annotation>`), the type string `myext:Annotation`, the provider's ids (`myext-annotation`, …) | `acme` |

To publish to GitHub Packages, the main package needs the scope of the
repository owner, in lowercase (`@acme-org` for the owner `Acme-Org`): replace
`bpmn-js-my-extension` with `@<owner>/bpmn-js-acme` instead, e.g.
`s{bpmn-js-my-extension}{\@acme-org/bpmn-js-acme}g` in the command of step 1
(escape the `@` for Perl). That also names the private demo workspace
`@acme-org/bpmn-js-acme-demo`, which is harmless. The lint plugin may keep its
unscoped name and then goes to npmjs.com only, or take the scope as well; that
changes its rule ids to `@<owner>/<prefix>/<rule>`, its config to
`plugin:@<owner>/<prefix>/recommended` and its fixture directory to
`examples/invalid/@<owner>/<prefix>/` (see
[Package names and the scope](CONTRIBUTING.md#package-names-and-the-scope)).

1. **Replace the text** in every tracked file, case-sensitively and in the
   order of the table (longest first), except in
   `tools/check-package-conventions.mjs` and
   `tools/test/check-package-conventions.test.mjs`: they detect the
   template's placeholders for `npm run conventions -- --publish` and must
   keep them. This rewrites this README too, so keep the template's copy at
   hand. With Perl (macOS, Linux, Git Bash):

   ```sh
   git grep -lz -I -i -E 'my-?ext' -- . \
       ':!tools/check-package-conventions.mjs' \
       ':!tools/test/check-package-conventions.test.mjs' |
     xargs -0 perl -pi -e '
       s{http://example\.com/schema/my-extension/}{https://schemas.acme.org/acme/}g;
       s/bpmn-js-my-extension/bpmn-js-acme/g; s/my-extension/acme/g;
       s/myExtension/acme/g; s/MyExtension/Acme/g;
       s/MyExt/Acme/g; s/myExt/acme/g; s/Myext/Acme/g; s/MYEXT/ACME/g;
       s/myext/acme/g'
   ```

2. **Rename the files and directories** that carry a placeholder
   (`git ls-files | grep -i -E 'my-?ext'` lists them), with the same values
   as in step 1. The negative fixtures sit in
   `examples/invalid/<prefix>/<rule>/`, the id of the rule they must fail at.

   ```sh
   git mv extension/model/myExtension.json extension/model/acme.json
   git mv extension/model/myExtension.xsd extension/model/acme.xsd
   git mv extension/lint/bpmnlint-plugin-myext extension/lint/bpmnlint-plugin-acme
   git mv extension/src/MyExtPropertiesProvider.js extension/src/AcmePropertiesProvider.js
   git mv examples/invalid/myext examples/invalid/acme
   ```

3. **Reinstall, regenerate, check:** `npm install` on the Node version in
   `.nvmrc` (on Node 22: `npx npm@11 install`, see
   [Lockfile](CONTRIBUTING.md#lockfile)), because the plugin's workspace
   moved; commit the `package-lock.json` it rewrites, or `npm ci` fails in CI.
   Then `npm run xsd:gen` (the XSD is generated from the renamed descriptor)
   and `npm run validate`. Nothing may be left: the `git grep`
   of step 1 without `-z` and the `git ls-files` of step 2 print nothing (both
   patterns are written so that step 1 does not rewrite them), and
   `npm run conventions -- --publish`, which `npm run publish:check` runs in
   the gate and the release workflow, fails on a placeholder left in what you
   publish (e.g. an `example.com` URI).

Where the names are, for reviewing the diff or renaming by hand:

- `package.json`: `name`, `description`, the plugin's directory in
  `workspaces`, and the `exports` targets of `./moddle` and `./xsd` (the
  descriptor and its XSD).
- `demo/package.json`: `name` and `description`.
- `.bpmnlintrc`: the plugin key in `plugin:myext/recommended`, and the
  `moddleExtensions` entry, keyed by the descriptor's `prefix`, with the
  descriptor's path. The checks and the demo take the descriptor from this
  entry alone: the round-trip, `xsd:gen` and its drift guard, `xsd:ext`, the
  version check, the tests and the demo (`virtual:moddle-extensions` in
  `demo/vite.config.js`) read it through `tools/lib/config.mjs`. No npm
  script, tool or demo file names the descriptor's path.
- `release-please-config.json`: the `extra-files` (the plugin's
  `package.json`, the plugin's workspace entry in `package-lock.json`, whose
  `jsonpath` names the plugin's directory, the descriptor, the XSD). Release
  Please only logs an `extra-files` path it cannot find and stops bumping that
  file, so `npm run versions` fails on a path that does not exist, and on a
  registered descriptor, its XSD or a published lint plugin (`package.json`
  and lockfile entry) that is not listed.
- `package-lock.json`: the package names and the plugin's directory; step 1
  rewrites them and the `npm install` of step 3 writes the rest.
- `.github/workflows/release-please.yml` names no package and no directory:
  its `pack` job takes the packages from `package.json` and its workspaces
  (`tools/check-publish.mjs`).
- The descriptor: `name`, `prefix` and `uri`; then regenerate the XSD
  (`npm run xsd:gen`).
- The lint plugin, `extension/lint/bpmnlint-plugin-myext/`: `name`,
  `description` and `repository.directory` in its `package.json`; its
  `README.md` (package names, the consumer `.bpmnlintrc`); `lib/namespace.js`
  (`PREFIX`, `NAMESPACE_URI`, and `NAMESPACE_BASE`: the `uri` without its
  format version; `npm run test:lint` fails until they match the descriptor
  `.bpmnlintrc` registers under `PREFIX`); the type string `myext:Annotation`
  in `rules/annotation-requires-category.js`; the tests in `test/rules/`.
- `extension/src/`: `MyExtPropertiesProvider.js` (file and function), the
  service id `myExtPropertiesProvider` in `properties-panel.js` (in
  `__init__` and as its key), `ANNOTATION_TYPE = 'myext:Annotation'`, the
  group id and label (`myext-annotation`, `Annotation (myext)`) and the entry
  ids (`myext-category`, `myext-reviewed`) of the sample provider, and the
  module names in comments (`MyExtModule`, `MyExtPropertiesPanelModule`).
- `demo/`: `index.html` (title, toolbar label, hint), the
  `myExtPropertiesPanelModule` import in `src/main.js`, `README.md`.
- `examples/`: `xmlns:myext` with the namespace URI and the `<myext:…>`
  elements in every diagram, and the directory `examples/invalid/myext/`.
- `tools/test/`: the diagrams and descriptors the tests build from the
  sample (its prefix, URI and types). Elsewhere in `tools/` only comments and
  examples in messages name the sample; the two placeholder detectors stay
  as they are (step 1).
- The docs: this `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `SECURITY.md`,
  `docs/`, `skills/` and `extension/README.md`.

Besides the names, make these your own: `repository.url`, `homepage` and
`bugs` in the root `package.json` and `repository.url` in the plugin's (npm
provenance rejects a URL other than the repository the release runs in), the
repository link at the end of the plugin's `README.md`, the copyright holder
in `LICENSE` and in its copy in the plugin directory, and `SECURITY.md` (see
[Repository security settings](#repository-security-settings)). Choose the
namespace `uri` with care: once diagrams use it, changing it is a breaking
change of the data format
([ADR-0001](docs/adr/0001-versioning-and-release-please.md)).

### Repository security settings

GitHub security features are repository settings. A repo created from this
template does not inherit them; it starts with its owner's defaults, which
often leave them off. Enable them in the new repo under **Settings**, section
*Security* (the page is called *Advanced Security*, formerly *Code security*):

- **Dependency graph**: Dependabot needs it. Check that it is on even in a
  public repo; an owner's settings can turn it off.
- **Dependabot alerts**: warns about vulnerable dependencies.
- **Dependabot security updates**: opens pull requests that fix those
  dependencies.
- **Secret scanning** and **push protection**: push protection rejects pushes
  that contain a detected secret, such as an npm access token.
- **Private vulnerability reporting**: the private channel `SECURITY.md` sends
  reporters to.
- *(Optional)* **Code scanning → CodeQL default setup** (JavaScript/TypeScript,
  GitHub Actions). This template repo does not enable it.
- *(Optional)* under **Settings → Actions → General**: require actions to be
  pinned to a full-length commit SHA, so GitHub refuses to run a workflow with
  an unpinned action, and allow only actions created by GitHub plus
  `googleapis/release-please-action` and `amannn/action-semantic-pull-request`
  (the `pr-title` check). The workflows here already pin every
  action, and `npm run test:tools` checks it on every PR (see
  [Continuous integration](#continuous-integration)). The SHA requirement
  applies to the workflow files of every branch, so turn it on only once the
  pinned workflows are on every branch that runs them (e.g. `main` and `dev`).

With an admin token you can do the same with the GitHub CLI:

```sh
R=<owner>/<repo>
gh api -X PUT repos/$R/vulnerability-alerts             # Dependabot alerts + dependency graph
gh api -X PUT repos/$R/automated-security-fixes         # Dependabot security updates
gh api -X PUT repos/$R/private-vulnerability-reporting  # private vulnerability reporting
gh api -X PATCH repos/$R --input - <<'EOF'
{"security_and_analysis": {"secret_scanning": {"status": "enabled"},
                           "secret_scanning_push_protection": {"status": "enabled"}}}
EOF
gh api -X PATCH repos/$R/code-scanning/default-setup -f state=configured  # optional: CodeQL
# optional: pinned actions only, from GitHub plus the two third-party actions
gh api -X PUT repos/$R/actions/permissions -F enabled=true -f allowed_actions=selected -F sha_pinning_required=true
gh api -X PUT repos/$R/actions/permissions/selected-actions -F github_owned_allowed=true \
  -F verified_allowed=false -f 'patterns_allowed[]=googleapis/release-please-action@*' \
  -f 'patterns_allowed[]=amannn/action-semantic-pull-request@*'
```

These features are free for public repositories. Private vulnerability
reporting exists only for public repositories, and private repositories need
GitHub Secret Protection / Code Security for secret scanning and CodeQL.

Then adapt [`SECURITY.md`](SECURITY.md): point the reporting link at your own
repository (or at another private contact if your repo is private), and set
the supported versions and response times you can actually commit to.

### Merge settings

Release Please reads the commits on `main`. With squash merges, each commit
there is titled with its PR title, and the `pr-title` workflow checks that the
title is a Conventional Commit (see
[Squash merges](CONTRIBUTING.md#squash-merges-the-pr-title-is-the-commit) in
`CONTRIBUTING.md`). A repo created from this template does not inherit merge
settings either, so set them under **Settings → General → Pull Requests**:

- Allow only **squash merging**; turn off merge commits and rebase merging.
  Their commits land on `main` with subjects nobody checked.
- Under squash merging, set the default commit message to **Pull request
  title and commit details**. With GitHub's *Default message*, a PR with a
  single commit is squashed under that commit's subject instead of the
  checked PR title.

With the GitHub CLI (same `R` as above):

```sh
gh api -X PATCH repos/$R -F allow_squash_merge=true -F allow_merge_commit=false \
  -F allow_rebase_merge=false -f squash_merge_commit_title=PR_TITLE \
  -f squash_merge_commit_message=COMMIT_MESSAGES
```

If a ruleset protects `main`, allow only *Squash* in its pull request rule as
well. To have GitHub block the merge of a PR whose title fails the check, add
`pr-title` (GitHub Actions) to the ruleset's required status checks; the
workflow also runs on every push to the PR, so the check exists for its
latest commit.

---

## Modeling playground (demo)

`demo/` is an interactive bpmn-js modeler for trying the extension **by hand**:
open a diagram, select the task, edit the `Annotation (myext)` group in the
properties panel, and download the XML to see your custom data. It wires the
**real** descriptor (`moddleExtensions` — the *data* layer; every descriptor
`.bpmnlintrc` registers, the list the checks read) and the sample
properties-panel module `extension/src/properties-panel.js`, which includes the
core module `extension/src/index.js` (`additionalModules` — the *UI* layer), so
it exercises your actual artifacts, not copies. See [`docs/concepts.md`](docs/concepts.md) for
what each slot does. A status in the toolbar shows import warnings (count and
first message) and import or export errors, so dropped extension data is
visible without the browser console (see [`demo/README.md`](demo/README.md#import-and-export-status)).

```bash
npm ci          # installs the demo too (it is a workspace)
npm run demo    # vite dev server → http://localhost:5173
```

Three surfaces, one `demo/` build:

| Surface | How | Good for |
|---------|-----|----------|
| **Local** | `npm run demo` | day-to-day authoring |
| **Dev container / Codespaces** | open in a container — `.devcontainer/` installs deps and auto-starts the modeler on a forwarded port | zero-setup contribution / live walkthrough |
| **GitHub Pages** | `.github/workflows/pages.yml` builds `demo/` and publishes a static site; enable **Settings → Pages → Source: GitHub Actions** (until then, pushes skip the deploy; see [Continuous integration](#continuous-integration)) | a permanent public "try it" link |

The playground is a **private, non-published** workspace (excluded from the npm
package). Trying it by hand is **not** a pass/fail gate — the deterministic
checks remain the source of truth. Its production build, however, is part of
the gate: `npm run validate` runs `npm run demo:build`, because bundling the
demo compiles `extension/src/` from source against the real bpmn-js stack, with
the properties panel. `npm run package:smoke` then bundles the packed package's
entry points the way a consumer does.
Its bundle is public when deployed, so keep only abstract/synthetic diagrams in
`examples/`.

---

## Validation pipeline

| Stage | Command | What it proves |
|-------|---------|----------------|
| Lint (positive) | `npm run lint:valid` | Valid diagrams satisfy `bpmnlint:recommended` + your rules. Fails if `examples/valid/` is missing or holds no diagram. |
| Lint (negative) | `npm run lint:invalid:expect-fail` | Each rule fires in a real diagram: every broken diagram under `examples/invalid/<rule id>/`, linted on its own, is rejected by exactly the rule its directory names, with an error, and by no other rule. Fails if that rule reports nothing (it is broken, switched off or set to `warn`), if any other rule reports anything, if bpmnlint or a rule crashes, if a fixture reports a parse error or import warning, if a fixture is not in a directory named after a configured rule, and if a rule of your lint plugin has no fixture. (`npm run lint:invalid` is the raw lint run over all of them at once, which exits non-zero.) |
| Round-trip | `npm run roundtrip` | Every example goes through `bpmn-moddle` (`fromXML`, `toXML`, `fromXML` again) with your descriptors registered, without warnings and without loss: no extension value is changed while reading (a `Boolean` other than `true`/`false`, which moddle reads as `false`; an `Integer` or `Real` that becomes `NaN` or another number; a repeated single-valued child element, of which moddle keeps only the last), and the re-imported model equals the first one. Also fails on a diagram that binds a registered prefix to another URI, and on a [positive fixture](#fixtures) without data of your types or with data in another format version of your namespace; and unless every descriptor appears in some positive fixture. |
| XSD core | `npm run xsd` | The standard BPMN structure validates against the official `BPMN20.xsd`. Fails if `examples/` is missing or holds no diagram. |
| XSD drift guard | `npm run xsd:gen:check` | For every registered descriptor, the committed `extension/model/<name>.xsd` matches what `npm run xsd:gen` generates from it, the schema compiles (xmllint), and the generator raised no warning (`--strict`). |
| XSD extension | `npm run xsd:ext` | Example diagrams validate against `BPMN20.xsd` **and** the extension XSD generated from each registered descriptor: the **structure** of your custom data. Also fails on any element or attribute in your namespace that the XSD does not declare (e.g. a misspelled `<myext:annotationn>`), which xmllint alone accepts, and on a diagram that binds your prefix to another URI (e.g. `…/1.1`), whose data the XSD would not cover. |
| Conventions | `npm run conventions` | Both published packages follow the bpmn.io naming and packaging rules in [Versioning & publishing](#versioning--publishing), read from their `package.json` and the file list of `npm pack --dry-run`: names, `license` and a LICENSE file, `repository.url` (npm provenance requires it), the bpmn.io UI stack as peers only, an entry point (`exports` with a `.` entry, or `main`) whose targets are in the tarball, and a declaration for every package a shipped script imports. `npm run publish:check` (in the gate once publishing is on, and in the release's `pack` job) adds `--publish`, which also rejects the template's placeholders. |
| Version check | `npm run versions` | Every file that carries the release version carries the one in `.release-please-manifest.json`: `version` in the root `package.json`, the two root versions in `package-lock.json`, and every `extra-files` entry of `release-please-config.json` (the lint-plugin `package.json` and its workspace entry in `package-lock.json`, the descriptor's `version`, the XSD line marked `x-release-please-version`). Catches an updater that Release Please skipped, which the drift guard misses when the descriptor and XSD were both left behind. Also fails on an `extra-files` path that does not exist (Release Please only logs it and stops bumping that file, e.g. after a rename), on a registered descriptor, its XSD or the published lint plugin (`package.json` and lockfile entry) that `extra-files` does not list, and on an entry it cannot read the way Release Please does (no `type`, a glob, another updater, a path Release Please rejects). Read-only. |
| Tool smoke tests | `npm run test:tools` | The checkers themselves behave, e.g. the XSD generator CLI runs (and its `--check` reports a verdict) via relative, absolute and symlinked paths, the XSD it generates for the fixtures in `tools/test/fixtures/` compiles, accepts what bpmn-moddle writes (`extends` attributes, references, children in any order) and rejects values bpmn-moddle would change (`1`/`0` for a `Boolean`), the round-trip fails on lossy or changed extension data, `xsd:ext` rejects undeclared extension names, works with paths that contain a space, and fails its self-checks, with xmllint's message, when the schemas do not compile or cannot be loaded or the extension XSD is not applied, the version check fails on each mismatched or missing version and on a stale or incomplete `extra-files` list while a complete rename passes, and the conventions check fails on each rule it enforces (both packages) and, with `--publish`, on the template's placeholders, and the publish check reads the publish variables strictly, gives each version its dist-tag, sends each package to the registries that take it and, with `--pack`, writes the tarballs and the plan the publish jobs read. In a scratch copy of the repository, every check finds the same diagrams (`examples/valid/sub dir/UPPER.BPMN` included) and fails instead of passing on no diagrams, on an unregistered second descriptor and on positive fixtures without checkable extension data (see [Fixtures](#fixtures)). There, too, the negative lint fails on a rule switched off or set to `warn` (even while another fixture still fails lint), on a fixture that a second rule rejects as well or that is not in its rule's directory, on a crash, and on a plugin rule without a fixture; and a negative fixture with a structural error fails the round-trip, `xsd` or `xsd:ext`. Given paths (see [Checking your own diagrams](#checking-your-own-diagrams)), the lint, the round-trip, `xsd` and `xsd:ext` check exactly the diagrams named, list each one, and fail on a path that does not exist, a directory without a diagram or a path with glob syntax. Five repository guards run here too: the agent skill links, every action under `.github/` must be pinned to a full commit SHA with its version in a comment, the Node.js versions must agree (`.nvmrc`, the `validate.yml` matrix, the `engines` floor, the dev container image), the publish jobs of `release-please.yml` must keep their layout (no job that can publish runs repository code or installs dependencies, each publishes only the tarballs of the `pack` job and waits for `attest`, the npmjs.com job runs in the environment `npm`, the gate runs `npm run publish:check` once a publish variable is set) and behave as documented, run with a stand-in for npm (a stable version gets no `--tag`, a prerelease its tag, a published version is skipped, a failing package fails the job without stopping the other, a broken plan or a plan or tarball `pack` did not write stops it before anything is signed or published), and the JSON files Release Please rewrites (`package.json`, `package-lock.json`, the manifest and the `json` extra-files) must already be in the layout it writes, so a release PR changes only their versions. |
| Lint rule tests | `npm run test:lint` | Each plugin rule reports exactly what it should, case by case, via bpmnlint's RuleTester: e.g. a missing, empty or whitespace-only `category` is rejected, every bad annotation gets its own report with a path, and an id-less parent is reported on its closest ancestor with an id; myext data that bpmn-moddle leaves untyped (descriptor not registered, another namespace URI) is reported. The tests also fail if `lib/namespace.js` no longer matches the `prefix` and `uri` of the descriptor `.bpmnlintrc` registers. |
| Editor module syntax | `npm run src:syntax` | Every `.js`/`.mjs`/`.cjs` file under `extension/src/` parses (`node --check`), including files nothing imports yet; they ship in the package too. Syntax only: imports are not resolved. |
| Editor module build | `npm run demo:build` | `extension/src/` bundles with the demo against the real `bpmn-js` and properties-panel packages: every import resolves and every named import exists. Catches a broken editor module, e.g. an export dropped by a bpmn-js or properties-panel upgrade, before it is published. It does not run the module, so a removed service method or a runtime error still passes. |
| Package smoke test | `npm run package:smoke` | The **published** package works for a consumer: `npm pack`, then install the tarball into a scratch project outside the repo with only the required peers, resolve every `exports` entry from there, import `./moddle` as JSON in Node, and bundle the main entry with Vite. Fails if the main entry imports an optional peer. Then installs the optional peers and bundles `./properties-panel`. Last, packs the lint plugin, installs it with the main package and bpmnlint into a second consumer (npm's linked install strategy, so a rule that requires an undeclared package fails to load) and lints the examples there with the [consumer `.bpmnlintrc`](#linting-diagrams-with-the-plugin): the reports must equal the repo's own lint run. Needs the npm registry or a warm npm cache (after `npm ci`, the cache has every package it needs). Bundling only: it does not run the editor modules. |

`npm run validate` runs every stage above in this order and stops at the first
failure. CI runs the same script, on Node 22 and 24, so a green local
`validate` predicts a green gate in CI on your Node version; CI then also
audits the dependencies (`npm audit`, see
[Continuous integration](#continuous-integration)). Run a single stage on its
own to narrow down a failure.

> **Important scope boundary.** The XSD core step (`npm run xsd`) validates the
> **BPMN core only**. Elements under `<extensionElements>` are parsed with
> `processContents="lax"`, so a stock validator does **not** check your custom
> data, and there is no official, freely runnable OMG conformance CLI. Your
> extension's correctness is established by the **round-trip** and the **lint
> plugin** — never read "XSD core passed" as "extension valid".
>
> **Extension XSD.** To validate the custom data at XSD level as well,
> `npm run xsd:gen` derives an XSD from the moddle descriptor
> (`extension/model/<name>.xsd`, committed and shipped for XSD-native consumers)
> and `npm run xsd:ext` validates the examples against `BPMN20.xsd` + that XSD
> in one pass (via a driver schema; `BPMN20.xsd` is never patched). Both the
> drift guard and `xsd:ext` are part of `npm run validate`. The XSD is
> **generated from the descriptor** — the single source of truth. `lax` skips
> whatever the validator holds no declaration for, so `xsd:ext` also fails on
> every element or attribute in your namespace that the XSD does not declare.
> Built-in self-checks fail loudly, with xmllint's own message, if the schemas
> do not compile, if the `lax` wildcard skips your schema, or if an undeclared
> name gets through. If the XSD declares nothing a canary can break (e.g. only
> `extends` attributes of type `String`), `xsd:ext` warns loudly that it cannot
> prove xmllint applies your schema.
> Its `Boolean` and `Real` types are narrower than the XSD built-ins: a
> `Boolean` is `true` or `false` (`xsd:boolean` would also admit `1` and `0`,
> which moddle reads as `false`), and a `Real` excludes `INF`/`-INF` (read as
> `NaN`). An out-of-range `Real` such as `1e400`, which moddle reads as
> `Infinity`, still passes the XSD; the round-trip rejects it.
> It still only covers **structure**; required attributes and cross-element
> rules stay in the lint plugin. See [`docs/concepts.md`](docs/concepts.md).

The tools are the source of truth: the pass/fail decision is deterministic and
made by `bpmnlint`, `bpmn-moddle`, and `xmllint` — not by a language model. The
agent skills only orchestrate and explain them, which keeps the workflow
reliable and independent of any particular agent or model.

### Checking your own diagrams

`npm run validate` and the plain stage scripts check the fixtures under
`examples/` only: a diagram anywhere else is never read, so their green result
says nothing about it. The four stages that check diagrams also run on the
files you name, from the repository root:

```bash
node tools/lint.mjs diagrams/order.bpmn          # bpmnlint with this repo's .bpmnlintrc
npm run roundtrip -- diagrams/order.bpmn         # bpmn-moddle round-trip
npm run xsd -- diagrams/order.bpmn               # BPMN core XSD
npm run xsd:ext -- diagrams/order.bpmn           # BPMN core + extension XSD
```

- Each takes one or more paths. A file is checked whatever its name; a
  directory stands for every diagram under it, found by the same rule as in
  `examples/` (see [Fixtures](#fixtures)). Each check names every file it
  checked in its output.
- Each exits 1, without checking anything, if a path does not exist, a
  directory holds no diagram, or a path contains glob syntax. Use
  `tools/lint.mjs` rather than `npx bpmnlint diagrams/order.bpmn` to decide:
  bpmnlint lints nothing and exits 0 on a path that matches no file, so a
  misspelled path passes.
- With paths, the round-trip applies the fixture rules only to files under
  `examples/valid/`: any other file needs no extension data. The check that
  every descriptor is used by a positive fixture runs only without arguments.
- The checks use this repository's `.bpmnlintrc` and descriptors. Data in a
  namespace it does not register (e.g. `camunda:`) is not validated: the lint
  and both XSD stages do not check it, and the round-trip only checks that it
  survives a load and save unchanged.

The `bpmn-conformance` [agent skill](#agent-skills) runs these four stages on
the diagrams you name and reports the files each one checked.

### Fixtures

A check that finds nothing to check fails instead of passing, so a moved,
emptied or renamed fixture set, or a new descriptor, cannot turn the gate
green by accident:

- **Which diagrams.** Every check finds the diagrams with one rule
  ([`tools/lib/diagrams.mjs`](tools/lib/diagrams.mjs)): every file under
  `examples/` (positive ones in `examples/valid/`, negative ones in
  `examples/invalid/`), at any depth, whose name ends in `.bpmn` in any letter
  case, except hidden files and directories. An empty or missing
  `examples/valid/` fails the positive lint and the round-trip, an empty or
  missing `examples/invalid/` the negative lint, and an `examples/` without any
  diagram every check over it. A file name with glob syntax (`[ ]`, `{ }`,
  `*`, `\`) fails too: bpmnlint would read it as a pattern instead of the file.
- **Which descriptors.** The descriptors are the entries of
  `"moddleExtensions"` in `.bpmnlintrc`
  ([`tools/lib/config.mjs`](tools/lib/config.mjs)). Each entry's key must be
  the descriptor's `prefix`, and every `extension/model/*.json` must be
  listed, or the round-trip, `xsd:gen`, `xsd:gen:check` and `xsd:ext` fail.
- **Positive fixtures** (`examples/valid/`) must hold data that bpmn-moddle
  reads as a type of one of your descriptors (an element such as
  `<myext:annotation>`, or an attribute of an `extends` type), and each
  descriptor must appear in at least one of them. They must not bind a
  registered prefix to another URI, and must not use another format version
  of your namespace (`…/my-extension/2.0`) under any prefix: bpmn-moddle reads
  such data as untyped generic elements, which no check would see. Data in
  another format version belongs in a negative fixture, as
  `examples/invalid/myext/no-unrecognized-extension-elements/other-namespace-version.bpmn`
  shows.
- **Negative fixtures** (`examples/invalid/`) sit in a directory named after
  the one rule that must reject them, as bpmnlint reports it:
  `examples/invalid/<rule id>/<name>.bpmn`, e.g.
  `examples/invalid/myext/annotation-requires-category/missing-category.bpmn`
  for a plugin rule or `examples/invalid/end-event-required/<name>.bpmn` for
  a bpmnlint core rule. The negative lint
  ([`tools/lint-expect-fail.mjs`](tools/lint-expect-fail.mjs)) lints each one
  on its own and fails unless that rule, set to `error` in `.bpmnlintrc`, is
  the only one that reports anything. So a rule that stops firing fails its
  own fixture, even while the other fixtures still fail lint. Every rule your
  lint plugin ships (each `rules/<rule>.js` of a `bpmnlint-plugin-*`
  workspace) needs at least one. A negative fixture must
  be broken **only** in the way its rule checks: it must parse without an
  import warning (the negative lint fails otherwise) and pass the round-trip,
  `xsd` and `xsd:ext`, which check every diagram under `examples/`,
  `examples/invalid/` included. The one exception is data in another format
  version of your namespace, which the round-trip accepts outside
  `examples/valid/`. The structural checks are tested against broken
  diagrams in `tools/test/` (`npm run test:tools`), not with fixtures here.

---

## Continuous integration

- **`validate.yml`** runs on every push to `main` or `dev` and every pull
  request (a newer push to the same PR cancels the outdated run). Its
  `gate (Node 22)` and `gate (Node 24)` jobs each install the locked
  dependencies (`npm ci`, with npm's download cache) and `xmllint`, then run
  `npm run validate` — the positive lint, the negative lint (each
  fixture rejected by exactly its rule), the round-trip, the XSD core check,
  the extension-XSD drift guard (`xsd:gen:check`) and dual conformance
  (`xsd:ext`), the conventions check, the version check (`versions`), the tool
  smoke tests (`test:tools`), the lint rule tests (`test:lint`), the
  `extension/src/` syntax check (`src:syntax`), the demo build (`demo:build`),
  and the package smoke test (`package:smoke`). After the gate they run
  `npm audit --audit-level=high`, which fails on any high or critical advisory
  in the installed tree; it is kept out of `npm run validate` because its
  result depends on the advisory database, not on the change (see
  [npm audit in CI](CONTRIBUTING.md#npm-audit-in-ci)). Once `NPM_PUBLISH` or
  `GITHUB_PACKAGES_PUBLISH` is set, they also run `npm run publish:check`
  (see the next bullet). The `validate` job
  passes only if both gate jobs passed; it is the status check to require
  (this repository's ruleset on `main` does), not the per-version jobs (see
  [Node.js versions](CONTRIBUTING.md#nodejs-versions)).
- **`pr-title.yml`** runs on every pull request when it is opened, reopened
  or edited and on every push to it. Its `pr-title` job fails unless the PR
  title is a Conventional Commit with one of the types `feat`, `fix`, `perf`,
  `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore` or `revert`
  ([`amannn/action-semantic-pull-request`](https://github.com/amannn/action-semantic-pull-request),
  pinned to a commit SHA). PRs are squash-merged with the PR title as the
  commit title, so this is the message Release Please reads; see
  [Squash merges](CONTRIBUTING.md#squash-merges-the-pr-title-is-the-commit).
  It checks only the format, not whether the type fits the change.
- **`pages.yml`** builds the `demo/` playground (`vite build`) and deploys it to
  GitHub Pages on every push to `main`. Enable it once under
  **Settings → Pages → Source: GitHub Actions**; it is independent of the
  validation and release workflows. Until Pages is enabled, a push skips
  both jobs instead of failing, so a repository generated from this template
  does not start with a failed run (the guard is the `has_pages` flag of the
  pushed repository). After enabling Pages, deploy once by hand (**Actions →
  deploy-demo → Run workflow**) or push to `main`. Re-running a skipped run
  does not help: a re-run reuses the original event, which still says Pages
  was off. A manual run is never skipped, so where Pages is still off it
  fails with a message saying so. The build takes the site's base path from
  `actions/configure-pages` (`/<repo>/` for a project site, `/` for a
  `<owner>.github.io` repository or a custom domain) and passes it to Vite as
  `BASE_PATH`.
- **`release-please.yml`** runs on every push to `main`. Its `verify` job calls
  `validate.yml` as a reusable workflow (`workflow_call`), so the pushed
  commit must pass the full `npm run validate` gate first. Only then does
  Release Please maintain a release PR from your Conventional Commits and, once
  that PR is merged, tag the release, in two jobs: `release-please` tags and
  creates the GitHub Release, `release-pr` then opens or updates the next
  release PR. Publishing waits only for the first, so a failure while opening
  the release PR cannot keep a created release from the registries. If one
  of Release Please's last calls fails after it created the release, the
  first job hands that release on itself once it has proved that it is the
  one GitHub Release of the commit the gate checked, of the release PR
  merged there and still to be tagged when the attempt began, with the
  manifest's version; otherwise the job fails and the release stays on
  GitHub only (*A release that was not published* in `CONTRIBUTING.md`).
  Publishing is opt-in, per registry
  (repository variables `NPM_PUBLISH` and `GITHUB_PACKAGES_PUBLISH`); without
  them the `publish-disabled` job only reports that the release was not
  published. With them, the gate also runs `npm run publish:check`, so a run
  in which the check fails tags nothing (what only a registry knows, such as
  a missing trusted publisher, still shows after the tag), and four jobs
  publish
  the commit the gate checked: `pack` runs the check again and packs each
  package once (the main package and the lint plugin), `attest` signs a
  build provenance attestation of the tarballs, `publish-npm` publishes or
  stages them on npmjs.com with npm provenance (npm trusted publishing, OIDC,
  in the environment `npm`, after a first publish of each package with an
  `NPM_TOKEN` secret of that environment), and `publish-github-packages`
  publishes the scoped ones to GitHub Packages with the job's `GITHUB_TOKEN`,
  in the environment `github-packages`. Both wait for `attest`, check the
  plan and each tarball against what `pack` reported, and fail on a plan
  they cannot use. The publish jobs check out
  only `.nvmrc`, install no dependencies, use no npm cache and run no script
  of the repository: they hand npm the tarballs of `pack`, so no install
  script of the dependency tree runs where registry credentials exist, and
  both registries get the same bytes. A run whose gate fails tags and
  publishes nothing; for what then happens to a pending release, see
  [How a release happens](CONTRIBUTING.md#how-a-release-happens). See
  [Publishing to npm and GitHub Packages](CONTRIBUTING.md#publishing-to-npm-and-github-packages).
- **Release PRs and CI:** with the default `GITHUB_TOKEN`, Release Please's PR
  starts no workflow, so it never gets the `validate` check. Where `main`
  requires that check (as this repository's ruleset does), an admin merges the
  release PR through the ruleset's bypass. To get CI on release PRs, add a
  fine-grained PAT as the `RELEASE_PLEASE_TOKEN` secret, or use a GitHub App
  token. See [CI on release PRs](CONTRIBUTING.md#ci-on-release-prs-optional-release_please_token).

Token scopes follow least privilege, so repos generated from this template stay
locked down even when their default workflow permissions are read/write. Every
workflow sets `permissions: contents: read` at the top, and only the jobs that
need other scopes declare them: `pr-title` in `pr-title.yml`
(`pull-requests: read` only, to read the PR's current title; it checks out
nothing), `build` in `pages.yml` (`pages: read`, so
`actions/configure-pages` can read the site's URL), `deploy` in `pages.yml`
(`pages: write`, `id-token: write`), `release-please` and `release-pr`
(`contents: write`, `pull-requests: write`), `attest` (`id-token: write`,
`attestations: write`, to sign the attestation), `publish-npm`
(`id-token: write`, for trusted publishing and provenance, in the
environment `npm`) and `publish-github-packages` (`packages: write`, in the
environment `github-packages`); `pack` keeps `contents: read`. The `validate` job in `validate.yml` drops even
`contents: read` (`permissions: {}`): it only reads its gate jobs' result.
Every `actions/checkout` step sets `persist-credentials: false`, since no job
pushes with git. Keep both rules when you add jobs or steps. Secrets stay
where they are used: the `verify` call passes none to `validate.yml`, the
optional `RELEASE_PLEASE_TOKEN` reaches only the `release-please` and
`release-pr` jobs, and the
optional `NPM_TOKEN`, a secret of the environment `npm`, only the two steps
of `publish-npm` that use it.

Every action is pinned to a full commit SHA, with its release in a comment
(`actions/checkout@<sha> # v7.0.1`): a tag can be moved to other code, which
the next run would execute with the job's token. `npm run test:tools` fails on
a `uses:` that is not pinned this way. Dependabot
([`.github/dependabot.yml`](.github/dependabot.yml)) opens weekly update PRs
against `dev` for the actions (one grouped PR that updates SHA and comment
together) and for the npm dependencies (the bpmn-io packages grouped). See
[Dependency updates and pinned actions](CONTRIBUTING.md#dependency-updates-and-pinned-actions).

---

## Versioning & publishing

Versioning follows [SemVer](https://semver.org/) and is automated by
[Release Please](https://github.com/googleapis/release-please) (manifest config
in `release-please-config.json` + `.release-please-manifest.json`). You do not
bump versions by hand — your **commit types** drive the next version:

| Commit | Below `1.0.0` | From `1.0.0` on |
|--------|---------------|-----------------|
| `fix:`, `perf:` | PATCH | PATCH |
| `feat:` | MINOR | MINOR |
| `feat!:` / `BREAKING CHANGE:` | MINOR | MAJOR |
| `docs:`, `chore:`, `refactor:`, `test:`, `ci:`, `build:`, `style:` | no release | no release |

Below `1.0.0` a breaking change bumps only the minor (`bump-minor-pre-major`
in `release-please-config.json`). `docs:` and the other no-release types are
hidden from the changelog, so on their own they open no release PR (details
under *Commit messages* in [`CONTRIBUTING.md`](CONTRIBUTING.md)). PRs are
squash-merged with the PR title as the commit title, so the type that counts
is the one in the **PR title**; `pr-title.yml` checks its format (see
[Merge settings](#merge-settings)).

The flow: merge Conventional Commits into `dev` → bring `dev` into `main`
with one PR whose description lists the changes (see
[Bringing `dev` into `main`](CONTRIBUTING.md#bringing-dev-into-main)) →
Release Please opens a release PR
(bumping `package.json` + manifest, writing `CHANGELOG.md`) → merge it → the
full gate passes on the merge commit → the release is tagged, and published
to npmjs.com and/or GitHub Packages if you
[turned publishing on](CONTRIBUTING.md#publishing-to-npm-and-github-packages). After
each merge into `main`, merge `main` back into `dev` (same section).
See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the commit convention and the
rationale behind in-workflow publishing.

One release bumps **all** of the extension's artifacts to the same version — via
`extra-files` in `release-please-config.json` it updates the lint-plugin
`package.json`, the moddle descriptor's `version`, and the generated XSD,
alongside the root `package.json` (and the release version in
`package-lock.json`). `npm run versions`, part of the gate the release waits
for, fails if any of them differs from
`.release-please-manifest.json`, so an updater that Release Please skipped
blocks the release instead of shipping mixed versions. It also fails on every
PR whose `extra-files` names a file that does not exist or leaves out the
registered descriptor, its XSD or the lint plugin, e.g. after a rename. The namespace `uri`
(`…/1.0`) is **not** bumped: it is the *data-format contract* version, changed
by hand only when you intentionally break the format. See
[ADR-0001](docs/adr/0001-versioning-and-release-please.md). If you do change it,
change `NAMESPACE_URI` in the lint plugin's `lib/namespace.js` with it. Diagrams
still written in the old namespace are then not recognised by the new
descriptor, and `myext/no-unrecognized-extension-elements` reports them.

With publishing turned on, the release publishes **two** packages with that
version: the main package (`bpmn-js-my-extension`) and the lint plugin
(`bpmnlint-plugin-myext`, from its workspace). The plugin has to be a package
of its own: bpmnlint loads `plugin:myext/...` only from an installed package
named `bpmnlint-plugin-myext`. The main package ships the rule files too, but
a `.bpmnlintrc` cannot reference them there. Both go to npmjs.com
(`NPM_PUBLISH`); GitHub Packages (`GITHUB_PACKAGES_PUBLISH`) takes only
packages in the scope of the repository owner, `@<owner>/bpmn-js-<name>`, so
an unscoped lint plugin goes to npmjs.com only. A stable version gets the
dist-tag `latest`, a prerelease the first word of its prerelease
(`1.0.0-rc.1` gets `rc`), never `latest`. See
[Publishing to npm and GitHub Packages](CONTRIBUTING.md#publishing-to-npm-and-github-packages).

Follow bpmn.io naming conventions so the ecosystem can discover your package.
`npm run conventions` enforces them on both packages (the main package and
every lint plugin under `extension/lint/`), from their `package.json` and the
file list `npm pack --dry-run` reports, i.e. what `npm publish` would upload:

- bpmn-js modules: name starts with **`bpmn-js-`**.
- lint plugins: name starts with **`bpmnlint-plugin-`**.
- The lint plugin (`extension/lint/bpmnlint-plugin-myext/package.json`)
  declares **no `dependencies`**, only a `bpmnlint` peer
  (`^11.5.0 || ^12.0.0`; 11.5 is the first release that honours
  `moddleExtensions`). Its rules may `require` only Node built-ins and the
  plugin's own files (`lib/`, `rules/`), so small helpers such as `is()` from
  `bpmnlint-utils` are inlined: a package that only bpmnlint depends on is
  found only where npm hoists it next to the plugin, not under pnpm, Yarn PnP
  or npm's linked install strategy. `files` ships `index.js`, `lib/` and
  `rules/` (add any new top-level folder of the plugin there), `repository`
  names this repo (npm provenance checks the URL) and the plugin's
  `directory`, and `LICENSE` is a copy of the root one. Give it no `exports`
  map: bpmnlint loads each rule by its deep path
  (`bpmnlint-plugin-myext/rules/<name>`). `npm run conventions` checks the
  name, `license` and the tarball's LICENSE, `repository.url`, that there is no
  `exports` map, that `bpmnlint` is a peer and not a dependency, that `main` is
  in the tarball, and that every package a shipped file `require`s is declared
  and every relative `require` is in the tarball. It accepts a declared
  `dependencies` entry (that works under every package manager); keeping
  none is this template's choice. `npm run package:smoke` installs the packed
  plugin and lints with it.
- Declare `bpmn-js` / `diagram-js` as **`peerDependencies`**, never hard deps.
  `diagram-js` stays a peer even though the sample `extension/src/` does not
  import it; [`docs/concepts.md`](docs/concepts.md#peer-dependencies) explains
  why. `npm run conventions` requires both as non-optional peers of a
  `bpmn-js-` package and rejects any of `bpmn-js`, `diagram-js` and the two
  properties-panel packages in `dependencies` or `optionalDependencies`.
- Put code that imports the properties panel behind its own entry point (here
  `bpmn-js-my-extension/properties-panel`, see
  [Consuming the extension](#consuming-the-extension)) and declare
  `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` as **optional**
  peers. The main entry must not import them: npm does not install optional
  peers, so a consumer's bundler fails on the first such import.
  `npm run conventions` fails if a shipped script imports one of them that
  `peerDependencies` does not list (as an optional or a required peer), and
  on any other imported package that is neither a dependency nor a peer.
  `npm run package:smoke` bundles the main entry without them.
- Declare every public import path in the `exports` map of `package.json`.
  `npm run conventions` fails if the package has neither `exports` nor `main`,
  if `exports` has no `.` entry (once `exports` is set, `main` does not
  count), or if a target is not in the tarball; `npm run package:smoke` also
  resolves every entry from a consumer.
- Ship **ES modules** (`"type": "module"`), set a `license` and keep a
  `LICENSE` file in each package directory.
- Set `repository.url` to the repository the release runs in, plus `homepage`
  and `bugs`. npm provenance rejects a publish without a matching
  `repository.url` (E422), and GitHub Packages links the package to the
  repository it names; `npm run conventions` fails if it is missing in
  either package, and `npm run publish:check` compares it with the
  repository.
- Replace the template's placeholders before you publish.
  `npm run publish:check` (in the gate once publishing is on, and in the
  release workflow) runs `npm run conventions -- --publish`, which also fails on `<year>` or
  `<your name>` in a `LICENSE`, a package name with `my-extension` or `myext`,
  the descriptor's `prefix` `myext` or `name` `MyExtension`, and an
  `example.com` (or other reserved example domain) URI in the descriptor,
  `homepage`, `bugs` or `repository`. `npm run validate` runs without the flag,
  since the template itself is made of these placeholders.

Each peer is also a root `devDependency`, with the same range
`demo/package.json` uses where the demo lists it. npm then installs one copy that both
`extension/src/` and `demo/` resolve. If the two ranges diverge, npm can nest a
second copy under `demo/node_modules/`, and the demo runs a different version
than the one the extension code resolves. Change both files together when you
bump a peer, and keep this table in step with `package.json`:

| Peer | Declared (`peerDependencies`) | Tested (root `devDependencies`, `demo/`) |
|------|-------------------------------|------------------------------------------|
| `bpmn-js` | `>=17` | `^18.0.0` |
| `diagram-js` | `>=14` | `^15.1.0`, the line bpmn-js 18 depends on (`demo/` gets it through bpmn-js) |
| `@bpmn-io/properties-panel` | `>=3.2` | `^3.24.1` |
| `bpmn-js-properties-panel` | `>=5` | `^5.30.0` |

"Tested" means: `package-lock.json` pins a release from that range (Dependabot
moves it to newer ones), `npm ci` installs it, and `npm run demo:build` and
`npm run package:smoke` bundle `extension/src/` against it. No check builds or
runs the extension against the lower floors of the declared ranges. The `@bpmn-io/properties-panel` floor is the lowest version
any `bpmn-js-properties-panel` 5.x accepts (5.0.0 peer-requires `>= 3.2`).

---

## Consuming the extension

An application installs the package and imports it only through the paths in
the `exports` map of `package.json`:

| Import | File | Use it for |
|--------|------|------------|
| `bpmn-js-my-extension` | `extension/src/index.js` | The core bpmn-js module, for `additionalModules`. Needs only the required peers `bpmn-js` and `diagram-js`. |
| `bpmn-js-my-extension/properties-panel` | `extension/src/properties-panel.js` | The properties-panel module, for `additionalModules`. Includes the core module. Needs the optional peers `@bpmn-io/properties-panel` and `bpmn-js-properties-panel`. |
| `bpmn-js-my-extension/moddle` | `extension/model/myExtension.json` | The moddle descriptor, for `moddleExtensions` (bpmn-js) or the `BpmnModdle` constructor. |
| `bpmn-js-my-extension/xsd` | `extension/model/myExtension.xsd` | The generated extension XSD, for XML-Schema tooling. It is not a JS module; resolve its path instead of importing it. |
| `bpmn-js-my-extension/package.json` | `package.json` | Package metadata, e.g. the installed version. |

Install it next to bpmn-js. npm (7+) installs a missing required peer itself,
and `diagram-js` comes with bpmn-js anyway. The optional peers are installed
only if you add them:

```bash
npm install bpmn-js-my-extension bpmn-js
# only for bpmn-js-my-extension/properties-panel:
npm install @bpmn-io/properties-panel bpmn-js-properties-panel
```

From npmjs.com it installs without a token. A package published to GitHub
Packages (always scoped, `@<owner>/bpmn-js-<name>`) needs two lines in the
consumer's `.npmrc` and a personal access token (classic) with
`read:packages`, also when the package is public:

```ini
@<owner>:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_PACKAGES_TOKEN}
```

Write `<owner>` in lowercase, as in the package name: npm matches the scope
case-sensitively. The import paths stay the same, with the scoped name in front
(`@<owner>/bpmn-js-<name>/properties-panel`). See
[Installing from GitHub Packages](CONTRIBUTING.md#installing-from-github-packages).

A modeler with the properties-panel group:

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import MyExtPropertiesPanelModule from 'bpmn-js-my-extension/properties-panel';
import myExtModdle from 'bpmn-js-my-extension/moddle';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    MyExtPropertiesPanelModule
  ],
  moddleExtensions: { myext: myExtModdle }
});
```

Without a properties panel, use the core module instead:
`additionalModules: [MyExtModule]` with
`import MyExtModule from 'bpmn-js-my-extension'`. A viewer needs only the
descriptor in `moddleExtensions`, and bpmn-moddle on its own takes it as
`new BpmnModdle({ myext: myExtModdle })`. The descriptor is what types the
`myext:` data: without it the data is still kept and saved, but only as untyped
generic elements that the properties-panel group cannot bind (see
[`docs/concepts.md`](docs/concepts.md#wiring-it-into-a-modeler--moddleextensions-vs-additionalmodules)).

The editor modules are meant for a bundler (Vite, webpack, Rollup, esbuild),
like bpmn-js itself: they import extensionless bpmn-js paths such as
`bpmn-js/lib/util/ModelUtil`, which Node's ES module loader does not resolve.
The descriptor and the XSD also work in plain Node:

```js
import myExtModdle from 'bpmn-js-my-extension/moddle' with { type: 'json' };
import { fileURLToPath } from 'node:url';

const xsdPath = fileURLToPath(import.meta.resolve('bpmn-js-my-extension/xsd'));
```

Any other path, e.g. `bpmn-js-my-extension/extension/src/index.js`, fails with
`ERR_PACKAGE_PATH_NOT_EXPORTED`. That leaves the files free to move: when you
rename or move a file behind an entry point, update its `exports` target. A
new entry point is a `feat:`; removing or renaming one breaks consumers
(`feat!:`). `npm run package:smoke` installs the packed package and fails on an
entry that does not resolve or is missing from the tarball.

### Linting diagrams with the plugin

The lint rules come as a package of their own, `bpmnlint-plugin-myext`,
released with the same version as the main package. bpmnlint resolves
`plugin:myext/...` only from an installed package of that name, not from a
path inside `bpmn-js-my-extension`. The rules also need the descriptor, which
the main package exports as `bpmn-js-my-extension/moddle`:

```bash
npm install --save-dev bpmnlint bpmnlint-plugin-myext bpmn-js-my-extension
```

`.bpmnlintrc` in the consuming project:

```json
{
  "extends": [
    "bpmnlint:recommended",
    "plugin:myext/recommended"
  ],
  "moddleExtensions": {
    "myext": "bpmn-js-my-extension/moddle"
  }
}
```

Then run `npx bpmnlint "diagrams/**/*.bpmn"`, or `npx bpmnlint diagrams/order.bpmn`
for a single file.

- A scoped plugin, `@<owner>/bpmnlint-plugin-<key>`, is configured with its
  scope: `plugin:@<owner>/<key>/recommended`, and bpmnlint reports its rules
  as `@<owner>/<key>/<rule>`. Packages from GitHub Packages need the scope's
  registry and a token in `.npmrc` (see
  [Consuming the extension](#consuming-the-extension)).

- bpmnlint lints nothing and exits 0 when a path or glob matches no file, and
  prints nothing for a file without problems, so a misspelled path or an empty
  directory passes silently. Make sure the paths name the files you mean.

- The key under `moddleExtensions` is the descriptor's `prefix`. bpmnlint
  loads each value with Node's `require` from the directory it runs in, so a
  package specifier resolves through the `exports` map. Without the entry,
  bpmnlint does not know the `myext:` types: `annotation-requires-category`
  then checks nothing, and `no-unrecognized-extension-elements` reports every
  `myext:` element as not recognised, so the lint fails instead of passing
  silently.
- bpmnlint honours `moddleExtensions` from **11.5** on; the plugin's peer range
  is `^11.5.0 || ^12.0.0`. bpmnlint 12.0.0 and 12.1.0 need Node 24.
- `bpmn-js-my-extension` is needed here only for the descriptor. npm (7+) also
  installs its required peers `bpmn-js` and `diagram-js`.

The plugin's own [`README.md`](extension/lint/bpmnlint-plugin-myext/README.md),
its page on npm, repeats this setup and lists the rules; keep it in step when
you add a rule. This repo's own `.bpmnlintrc` is the same, except that it
points `moddleExtensions` at the descriptor file in the checkout.
`npm run package:smoke` installs both packed packages into a scratch project,
writes this configuration and checks that bpmnlint reports exactly what it
reports in the repo.

---

## Agent skills

The `skills/` directory holds one `SKILL.md` per skill in the vendor-neutral
[Agent Skills](https://agentskills.io) format. It is the canonical copy. Each
skill wraps the deterministic tools above:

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

---

## License

MIT — Copyright (c) 2026 Forschungsgruppe Digital Health. See [`LICENSE`](LICENSE).

**Created your repo from this template?** Before you publish, replace the
copyright holder and year in `LICENSE` and the `author` field in `package.json`
with your own; npm ships `LICENSE` in every package. Make the same change in
`extension/lint/bpmnlint-plugin-myext/LICENSE`, the copy the lint plugin ships
(npm includes only the `LICENSE` in a package's own directory);
`npm run package:smoke` fails while the two differ. Leave
`skills/architecture-review/LICENSE` untouched: it is the upstream notice for
the vendored skill (Copyright (c) 2025 Addy Osmani) and must stay with it.
