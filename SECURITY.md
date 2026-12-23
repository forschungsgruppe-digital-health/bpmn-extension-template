# Security policy

## Reporting a vulnerability

Do **not** write about a vulnerability that is not public yet in an issue, a pull
request or a discussion.

Report it privately: open the **Security** tab of the repository and click
**Report a vulnerability**, or go to
<https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/security/advisories/new>.
Please include:

- the version and the part that is affected (package, workflow, demo, …),
- the steps or a small diagram that show the problem,
- the effect you expect, and a fix if you have one.

If you cannot use this form, open a public issue that only asks for a private
contact.

A dependency with a published advisory is public already: use a normal issue or
pull request.

## What to expect

We are a small research group and handle reports on a best-effort basis. We aim
to:

- acknowledge your report within **5 working days**,
- send a first assessment (accepted or declined, with a severity estimate)
  within **10 working days**,
- release a fix for confirmed high or critical issues within **30 days** of the
  assessment, and for other confirmed issues in a later regular release.

We keep you updated in the private advisory. When the fix is released, we publish
a security advisory (with a CVE if one applies) and credit you, unless you prefer
to stay anonymous. Please keep the details private until then.

## Supported versions

Only the newest release gets security fixes. To receive one, upgrade to the
latest release.

## Scope

In scope: the packages of this repository (the main package and the lint plugin
`bpmnlint-plugin-myext`), the demo, the workflows, the dev container, the checks
in `tools/`, and secrets that were leaked here.

Out of scope:

- Vulnerabilities in packages such as `bpmn-js` or `bpmnlint`: report them to
  their maintainers. If one needs a change here, report that here too.
- Repositories created from this template: report to their maintainers.
