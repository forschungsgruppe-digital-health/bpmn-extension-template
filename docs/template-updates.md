# Getting later template changes

Your repository is a copy, so later changes of the template do not reach it by
themselves. Once the workflow `template-status` is on `main`, it looks for them
every week and keeps one issue about them. If you do not want the changes, close
the issue: it stays closed until the template changes again.

1. **See what is new:** `npm run template:status`. It changes nothing.
2. **Take it over,** from an up-to-date `dev` without uncommitted changes:

   ```sh
   npm run template:update
   ```

   This merges the changes on a new branch, under your names, and commits
   nothing. It touches only [the files the template
   maintains](../tools/lib/template-files.json), such as `tools/`, `docs/`, `demo/`,
   `skills/` and the release workflow, and four fields of `package.json`. What
   you changed there is kept, and a file you deleted stays deleted. Your extension
   (except `extension/README.md`), your examples and your README stay as they are.
   So do `validate.yml`, `pages.yml` and `dependabot.yml`, which you may have
   adapted: [what may differ](continuous-integration.md#what-a-copy-may-change),
   and what may not. The report of step 1 lists them when the template changed
   its own.
3. **Resolve the conflicts,** then `git add` the files: the commands below work only
   before that. No check tells you if a line of yours is lost.
   `git diff :1:AGENTS.md :2:AGENTS.md`, for example, lists your own changes in
   `AGENTS.md`. Decide for the whole file, not only at the marked places:

   - **You changed little:** take the new file with
     `git checkout --theirs AGENTS.md`, and put your changes in again.
   - **Most of it is yours:** keep it with `git checkout --ours AGENTS.md`.
     `git diff :1:AGENTS.md :3:AGENTS.md` shows what is new in the template.

   Look at the new files too, and remove what does not fit your repository, such as
   a page about releases if yours work in another way: `git rm -f <file>`, and its
   entry under `scripts` in `package.json`. It stays deleted in later updates.
4. **Install and check:** `npm install` on the Node version in `.nvmrc`, then
   `npm run validate` and what else your workflows check. If a new check rejects a
   file of yours, change it as the message says. If a file is missing that the
   update has listed as new in the template, commit first, then get it with
   `npm run template:update -- --include <path>`. A file you once deleted does not
   come back this way: copy it from the template.
5. **Commit, and open a pull request** into `dev`, titled for example
   `chore: update from the template`. Commit `.template.json` too: the next update
   starts from there.

To drop an update, run `git reset --hard`, switch back to `dev` and delete the
branch.

**If you have changed most of these files,** take what you want by hand. Then run
`npm run template:update -- --record`, which only notes that you have seen
everything up to now.

**If your repository does not have these commands,** run them from a checkout of
the template:

```sh
node tools/template-status.mjs --root ../my-repository
node tools/template-update.mjs --root ../my-repository
```

If the commands cannot find the template commit you started from, they name a
likely one. Check it, then record it once with
`npm run template:update -- --record --start <sha>`.
