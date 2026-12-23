# Continuous integration

What each workflow under `.github/workflows/` does and which permissions it has.
The repository settings they need are in
[Using the template](using-the-template.md#2-set-up-the-repository).

- **`validate.yml`** runs on every push to `main` or `dev` and every pull
  request (a newer push to the same PR cancels the outdated run). Its
  `gate (Node 22)` and `gate (Node 24)` jobs each install the locked
  dependencies (`npm ci`, with npm's download cache) and `xmllint`, then run
  `npm run validate` (every stage of the
  [validation pipeline](validation.md)). After the gate they run
  `npm audit --audit-level=high`, which fails on any high or critical advisory
  in the installed tree; it is kept out of `npm run validate` because its
  result depends on the advisory database, not on the change (see
  [npm audit in CI](../CONTRIBUTING.md#npm-audit-in-ci)). Once `NPM_PUBLISH` or
  `GITHUB_PACKAGES_PUBLISH` is set, they also run `npm run publish:check`
  (see `release-please.yml` below). The `validate` job
  passes only if both gate jobs passed; it is the status check to require in
  a ruleset on `main`, not the per-version jobs (see
  [Node.js versions](../CONTRIBUTING.md#nodejs-versions)).
- **`pr-title.yml`** runs on every pull request when it is opened, reopened
  or edited and on every push to it. Its `pr-title` job fails unless the PR
  title is a Conventional Commit with one of the types `feat`, `fix`, `perf`,
  `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore` or `revert`
  ([`amannn/action-semantic-pull-request`](https://github.com/amannn/action-semantic-pull-request),
  pinned to a commit SHA). PRs are squash-merged with the PR title as the
  commit title, so this is the message Release Please reads; see
  [Squash merges](../CONTRIBUTING.md#squash-merges-the-pr-title-is-the-commit).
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
- **`template-status.yml`** runs every Monday, and by hand, in a repository
  created from the template; in the template itself it is skipped. It compares
  `dev` (or the default branch) with the template and keeps one issue about the
  changes to take over (see
  [Getting later template changes](using-the-template.md#getting-later-template-changes)).
  It does not take them over itself: `GITHUB_TOKEN` must not change workflow
  files, so every repository would need a token with more rights. GitHub turns
  off the schedule in a public repository without activity for 60 days.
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
  [How a release happens](../CONTRIBUTING.md#how-a-release-happens). See
  [Publishing to npm and GitHub Packages](../CONTRIBUTING.md#publishing-to-npm-and-github-packages).
- **Release PRs and CI:** with the default `GITHUB_TOKEN`, the checks of Release
  Please's PR wait for approval: someone with write access presses *Approve
  workflows to run* on the PR, again after each update. To run them without that
  click, add a fine-grained PAT as the `RELEASE_PLEASE_TOKEN` secret, or use a
  GitHub App token. See [CI on release PRs](../CONTRIBUTING.md#ci-on-release-prs-optional-release_please_token).

Token scopes follow least privilege, so repos generated from this template stay
locked down even when their default workflow permissions are read/write. Every
workflow sets `permissions: contents: read` at the top, and only the jobs that
need other scopes declare them: `pr-title` in `pr-title.yml`
(`pull-requests: read` only, to read the PR's current title; it checks out
nothing), `build` in `pages.yml` (`pages: read`, so
`actions/configure-pages` can read the site's URL), `deploy` in `pages.yml`
(`pages: write`, `id-token: write`), `template-status` in
`template-status.yml` (`issues: write`, for its one issue; it installs no
dependencies), `release-please` and `release-pr`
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
([`.github/dependabot.yml`](../.github/dependabot.yml)) opens weekly update PRs
against `dev` for the actions (one grouped PR that updates SHA and comment
together) and for the npm dependencies (the bpmn-io packages grouped). See
[Dependency updates and pinned actions](../CONTRIBUTING.md#dependency-updates-and-pinned-actions).
