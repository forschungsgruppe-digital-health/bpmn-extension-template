---
name: bpmn-naming-publishing
description: Check npm packaging and naming conventions before publishing a bpmn.io extension to npmjs.com or GitHub Packages. Use when preparing a release, editing package.json, or turning publishing on.
---

# Naming and publishing conventions

1. Run `npm run conventions`, `npm run versions` and `npm run package:smoke`.
2. Before a release, or before publishing is turned on, also run the publish check
   with the values the repository variables have or will have. It fails on the
   template itself by design:

   ```sh
   npm run publish:check -- --npm <true|stage> --github-packages <true|false> --repository <owner>/<repo> --private <true|false>
   ```

3. Report every field these commands name.
4. Check by hand what they cannot see:

**Always**

- The lint plugin has no `dependencies`, its `bpmnlint` peer is `^11.5.0 || ^12.0.0`,
  `files` lists `index.js`, `lib` and `rules`, and `repository.directory` is set.
- Each peer is also in the root `devDependencies` and matches the table in
  `docs/packaging.md`. If `demo/package.json` lists it, the range there is the same.
- A changed dependency comes with the `package-lock.json` that `npm install` wrote on
  the Node version in `.nvmrc`.

**In a repository made from the template**

- `npm run conventions -- --publish` finds nothing. It lists the names and texts of
  the template that are left.
- The text of `README.md`, the funding note and the citation are true.
- `SECURITY.md` leads to this repository, with response times the owner can keep.
- `LICENSE` and `author` name the right holder. Check this by hand inside the
  organization of the template, where the command accepts its holder. Leave
  `skills/architecture-review/LICENSE` alone.
- `npm run version:reset` has run once, before the first release. Without a
  `CHANGELOG.md`, `npm run versions` only prints a note about it, so read its output.

**Before a release**

- The titles of the pull requests since the last release have the right type; a
  breaking change has a `!`. For a pull request from `dev` to `main`, the list in its
  description counts instead: it names every change. See `docs/releasing.md`.
- The changelog in the release pull request shows all of them.

**Before publishing is turned on**

- GitHub Packages needs the main package in the scope of the repository's owner, in
  lowercase: `@<owner>/bpmn-js-<name>`, or another name in that scope. A scope for
  the lint plugin changes the ids of its rules. A new name after the first release
  breaks the users of the package.
- Publishing is off until `NPM_PUBLISH` is `true` or `stage`, or
  `GITHUB_PACKAGES_PUBLISH` is `true`. Recommend a value only after the publish check
  passes with it. Never set a variable, a secret or an environment without an explicit
  request.
- `NPM_TOKEN` belongs into the environment `npm`, never into the secrets of the
  repository, and only for the first publish. The trusted publisher is added, and the
  token deleted, right before the next release.
- A public package on GitHub Packages can never become private again. With `stage`,
  GitHub Packages does not wait for the approval on npmjs.com.
- `docs/publishing.md` has the steps in order. Follow them there.

**When you edit `release-please.yml`**

- Do not loosen the jobs that publish: `npm run test:tools` guards their layout.
- The packages have no build step. One that needs it changes the `pack` job, the
  publish check and their tests together: ask first.

Report the exact field to change. Do not change a version and do not publish unless
asked.
