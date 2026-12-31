# Publishing

For maintainers: how to turn on npmjs.com, GitHub Packages or both, once per
repository. Until you do, a release exists on GitHub only. How to make a release
is under [Releasing](releasing.md).

Two repository variables (*Settings → Secrets and variables → Actions →
Variables*) decide where a release goes:

| Variable | Value | A release |
|----------|-------|-----------|
| `NPM_PUBLISH` | `true` | goes to npmjs.com |
| | `stage` | waits on npmjs.com until a person approves it with 2FA |
| `GH_PACKAGES_PUBLISH` | `true` | goes to GitHub Packages |

Unset or `false` means off; any other value fails the checks. The second name
starts with `GH_`, because GitHub refuses a variable or secret whose name starts
with `GITHUB_`.

- **Which registry?** npmjs.com is the one for everybody. GitHub Packages asks
  every user for a token, even for a public package.
- **`true` or `stage`?** Choose `stage` if a person should look at each version
  before it is public, because a published version can never be replaced.

## 1. Choose the names

Do this before the first release. For npm, a renamed package is a new package,
and its users have to change their code.

- **Main package:** `bpmn-js-<name>`. GitHub Packages accepts only a name in the
  scope of the owner of the repository, in lowercase: `@<owner>/bpmn-js-<name>`,
  or any other `@<owner>/<name>`. For npmjs.com you then need an npm organization
  or user of that name.
- **Lint plugin:** without a scope (`bpmnlint-plugin-<key>`) it goes to npmjs.com
  only, so it reaches no registry if you turn on just GitHub Packages. With a
  scope (`@<owner>/bpmnlint-plugin-<key>`) it goes to both, but its rules are then
  called `@<owner>/<key>/<rule>`. Write `plugin:@<owner>/<key>/recommended` in
  `.bpmnlintrc`, move the examples to `examples/invalid/@<owner>/<key>/`, change
  the names in `README.md`, `docs/usage.md` and the plugin's `README.md`, and run
  `npm install`.

[Renaming the placeholder](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/blob/main/docs/using-the-template.md#renaming-the-placeholder) has
the commands for a fresh copy. If your names are set already, those commands find
nothing. This one adds the scope to the main package. Replace `<name>` and
`<owner>` in it, and run `npm install` after it:

```sh
git grep -lz bpmn-js-<name> -- . ':!CHANGELOG.md' |
  xargs -0 perl -pi -e 's{(?<!/)bpmn-js-<name>}{\@<owner>/bpmn-js-<name>}g'
```

Point `repository`, `homepage` and `bugs` in both `package.json` files at your
repository.

## 2. Run the publish check

Use the values you want to set:

```bash
npm run publish:check -- --npm stage --github-packages true --repository <owner>/<repo> --private false
```

It fails on everything in the repository that would stop a release, and says how
to fix it. Once a variable is set, CI runs it on every pull request and before
each tag. It cannot see your accounts and settings on the registries.

## 3. Set up npmjs.com

The repository must be public, and your npm account needs 2FA.

1. **Create the environment `npm`** (*Settings → Environments*) and allow only
   the branch `main` to deploy. Do not skip this: GitHub would create the
   environment by itself, without that limit. With *Required reviewers*, a person
   must also approve each run.
2. **Add a token for the first publish.** A trusted publisher can only be added
   to a package that exists, so a new package needs the token first, and the
   trusted publisher after it (step 4). If both packages are on npm already,
   skip this: set `NPM_PUBLISH` and go on with step 4. On npmjs.com, create a
   granular access token for *All Packages* with *Read and write (publish and
   stage)* and a short expiry. Leave *Bypass two-factor authentication* off. Save
   it as the secret `NPM_TOKEN` **of the environment `npm`**, never of the
   repository, where a workflow on any branch could read it.
3. **Set `NPM_PUBLISH` to `stage`,** even if you want `true` later: npm ends
   direct publishing with such a token in January 2027. Merge the next release
   pull request and [approve](#approve-a-staged-version) each package. For a new
   package, npm publishes an empty version `0.0.0-stage` at once, before any
   approval: from then on the name is taken and everybody can see it. Until the
   first stable version is approved, a plain `npm install <package>` gets that
   empty version, and a release candidate needs `@rc`: say so where the README of
   each package shows the command.
4. **Right before the next release, replace the token.** If you want `true`, set
   it now. On npmjs.com, open the settings of **each** package and add a trusted
   publisher:

   | Field | Value |
   |-------|-------|
   | Publisher | GitHub Actions |
   | Organization or user, repository | yours |
   | Workflow | `release-please.yml` |
   | Environment | `npm` |
   | Allowed action | `npm publish` for `true`, only `npm stage publish` for `stage` |

   Upper and lower case matter, and npm does not check what you type. A new
   trusted publisher expires if no publish succeeds with it within 2 days.
5. **Delete the secret `NPM_TOKEN` and revoke the token.** Under *Publishing
   access*, choose *Require two-factor authentication and disallow tokens*. If the
   secret stayed, npm would use it without a word whenever the trusted publisher
   does not work.
6. **Merge the release pull request.** If `publish-npm` fails, delete the trusted
   publisher and add it again, because npm cannot edit one. With `stage`, approve
   what was staged. Then
   [re-run the failed job](releasing.md#when-a-release-run-fails).

Repeat steps 4 to 6 if you rename `release-please.yml`. A renamed package starts
at step 2.

### Approve a staged version

The summary of the job `publish-npm` lists what waits. A published version is
final, so check first:

- The version is the one of the release pull request, and the tag is `latest`
  (for a prerelease, its own tag).
- The `shasum` is the one in `publish-plan.json`, in the artifact `packages` of
  the run. `npm stage download <stage-id>` gets the package itself, to try it.

Then approve it on npmjs.com, under *Staged Packages* in the menu of your avatar,
or here. This needs npm 11.15 or later; with an older one, write
`npx npm@11 stage …`:

```bash
npm login --registry https://registry.npmjs.org
npm stage list <package> --registry https://registry.npmjs.org
npm stage view <stage-id> --registry https://registry.npmjs.org
npm stage approve <stage-id> --registry https://registry.npmjs.org
```

`npm stage reject <stage-id>` rejects it. Release the fix as the next version,
because the tag and the release on GitHub exist already.

## 4. Set up GitHub Packages

1. In an organization, check under its *Settings → Packages* that members may
   create packages.
2. Create the environment `github-packages`, for the branch `main` only and
   without a secret. Add *Required reviewers*, at least with `stage`: this job
   does not wait for the approval on npmjs.com, so without a reviewer the
   version is on GitHub Packages before anybody has looked at it.
3. Set `GH_PACKAGES_PUBLISH` to `true` and merge the next release pull
   request.
4. Open the new package on GitHub, then its *Package settings*:
   - It must be linked to this repository. If it is not, add the repository under
     *Manage Actions access* with the role *Write*.
   - It may be private. You can change that under *Danger Zone*, but a public
     package can never become private again.

[Using the extension](usage.md#install) says how to install from there.

## Good to know

- **To stop publishing,** delete the variable.
- **Never publish by hand,** not even to fix a mistake: release the next version.
- **While a release run waits for a reviewer,** merge nothing into `main`, as
  for any run that is [not finished](releasing.md#the-release-pull-request).
- **To see what is set:** `npm run template:status -- --settings` reads the two
  variables and both environments, and lists what is left to do. It changes
  nothing.
- **Prereleases** get a tag of their own: `1.0.0-rc.1` is installed with
  `npm install <package>@rc`, never by a plain `npm install`. How to release one
  is under [Release candidates](releasing.md#release-candidates).
- **To check where a package comes from:**
  `gh attestation verify <file>.tgz --repo <owner>/<repo>` (public repositories
  only).
