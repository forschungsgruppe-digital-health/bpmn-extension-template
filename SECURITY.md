# Security policy

## Supported versions

Security fixes go only into the newest `0.x` minor release line. Older minor
lines get no backports.

| Version | Supported |
|---------|-----------|
| Latest `0.x` minor release (the newest `0.MINOR.x` on npm) | Yes |
| Older `0.x` minor releases | No |

A fix ships in the next release from `main`, made by the normal Release Please
workflow. That is a patch release of the newest minor line, or the next minor
if unreleased features or breaking changes are already queued (see the release
rules in [`CONTRIBUTING.md`](CONTRIBUTING.md)). To receive fixes, upgrade to the
latest release. This policy will be revised when `1.0.0` is released.

## Scope

In scope:

- The npm packages published from this repository: the main package (the
  contents of `extension/`: moddle descriptor, generated XSD, lint plugin,
  bpmn-js modules) and the lint plugin on its own (`bpmnlint-plugin-myext`).
- The workflows under `.github/workflows/` (CI, the PR title check, the GitHub
  Pages deploy and the release/publish workflow), the dev container, and the
  checkers in `tools/`.
- The demo modeler (`demo/`) deployed to GitHub Pages.
- Secrets that were committed or leaked by this repository, such as an npm
  access token.

Out of scope:

- Vulnerabilities in upstream packages such as `bpmn-js`, `bpmn-moddle`,
  `diagram-js` or `bpmnlint`. Report them to their maintainers. If such a
  vulnerability affects this package in a way that needs a change here, report
  that here too.
- Repositories created from this template. Report to their maintainers.

## Reporting a vulnerability

Do **not** open a public issue, pull request or discussion for a suspected
vulnerability that is not public yet.

Report it privately through GitHub's private vulnerability reporting: open the
repository's **Security** tab and click **Report a vulnerability**, or go
directly to
<https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/security/advisories/new>.

Please include:

- the affected version(s) and component (package, workflow, demo, …),
- steps or a minimal diagram/file that reproduces the issue,
- the impact you expect, and any fix you suggest.

If you cannot use private vulnerability reporting, open a public issue that
asks for a private contact. Do not put any details of the vulnerability in it.

A dependency with an already published advisory (for example a version range
that still admits a vulnerable release) is public knowledge: a normal issue or
pull request is fine for it. Dependabot security updates open such pull
requests in the open anyway.

## What to expect

We are a small research group and handle reports on a best-effort basis. We aim
to:

- acknowledge your report within **5 working days**,
- send a first assessment (accepted or declined, with a severity estimate)
  within **10 working days**,
- release a fix for confirmed high or critical issues within **30 days** of the
  assessment, and for other confirmed issues in a later regular release.

We keep you updated in the private advisory while we work on it. Once a fix is
released, we publish a GitHub security advisory (with a CVE if one applies) and
credit you, unless you prefer to stay anonymous. Please keep the details
private until that advisory is published.
