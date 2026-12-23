# Repository layout

```
.
├── AGENTS.md                  # canonical agent context (read by 30+ tools)
├── CLAUDE.md                  # imports AGENTS.md
├── README.md                  # front page: in your copy, replace it with docs/templates/README.md
├── CONTRIBUTING.md            # set up, change something, open a pull request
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
│   ├── using-the-template.md  # set up a copy, rename, release, get later template changes
│   ├── usage.md               # use the finished extension in a bpmn-js application
│   ├── validation.md          # every check, your own diagrams, fixtures
│   ├── packaging.md           # the two packages, naming rules, supported bpmn.io versions
│   ├── continuous-integration.md # workflows, their rules, and updates
│   ├── releasing.md           # bring dev into main, make a release, repair a failed one
│   ├── publishing.md          # turn on npmjs.com or GitHub Packages
│   ├── repository-layout.md   # this page
│   ├── templates/             # README.md and CITATION.cff for your repository, to copy to the root
│   └── adr/                   # architecture decision records (TEMPLATE.md)
├── extension/                 # >>> YOUR extension goes here <<<
│   ├── README.md               # descriptor conventions, lint rules, editor modules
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
│   ├── lib/                    # shared by the checks: descriptors from .bpmnlintrc, diagram discovery, lint plugin rules, release version, leftovers and changes of the template, protection of a repository, publish plan, npm runner
│   ├── lint.mjs                # bpmnlint over the diagrams of the paths given (lint:valid, lint:invalid)
│   ├── validate-xsd.sh         # BPMN-core XSD validation (xmllint)
│   ├── moddle-roundtrip.mjs    # fromXML -> toXML -> fromXML; fails on lossy reads or changes
│   ├── moddle-to-xsd.mjs       # generate extension XSD from the descriptor
│   ├── validate-xsd-ext.mjs    # validate examples (or the paths given) vs BPMN core + extension XSD
│   ├── lint-expect-fail.mjs    # negative lint: each fixture fails at exactly the rule its directory names
│   ├── check-package-conventions.mjs # bpmn.io packaging rules, both packages (--publish: nothing left of the template)
│   ├── check-versions.mjs      # one release version in every file that carries it; extra-files exist and are complete
│   ├── reset-version.mjs       # version:reset — once, in a new copy: own version history
│   ├── template-status.mjs     # template:status — what the template has changed since this repository was created
│   ├── template-update.mjs     # template:update — merges those changes on a new branch
│   ├── template-issue.mjs      # keeps the issue of template-status.yml
│   ├── check-src-syntax.mjs    # node --check over every script in extension/src/
│   ├── package-smoke.mjs       # pack + install + import + bundle the package as a consumer
│   ├── check-publish.mjs       # publish:check — where a release goes, and --pack for the release
│   └── test/                   # tests + fixtures for the tools (npm run test:tools)
├── skills/                     # agent skills (vendor-neutral, canonical copy)
│   ├── README.md               # how agents find them
│   ├── bpmn-conformance/
│   ├── moddle-extension-review/
│   ├── bpmn-naming-publishing/
│   └── architecture-review/
├── .claude/skills/             # symlinks to skills/* — loaded by Claude Code
├── .agents/skills/             # symlinks to skills/* — loaded by Codex
├── .devcontainer/             # reproducible dev env / Codespaces (modeler preinstalled)
└── .github/
    ├── PULL_REQUEST_TEMPLATE.md # target branch, title and checks of a pull request
    ├── dependabot.yml          # weekly npm + Actions update PRs against dev
    └── workflows/              # every action pinned to a commit SHA
        ├── validate.yml        # `npm run validate` + `npm audit` on Node 22 + 24, push / PR (and for releases)
        ├── pr-title.yml        # the PR title (= squash commit) is a Conventional Commit
        ├── pages.yml           # builds demo/ → GitHub Pages
        ├── template-status.yml # weekly issue about changes in the template (not in the template itself)
        └── release-please.yml  # full gate → SemVer release PR + publish to npm / GitHub Packages (opt-in)
```
