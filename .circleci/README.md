# CircleCI

## Releases by tag

The same scheme as cfluent (`cboard-org/cfluent`, `.circleci/README.md` section 9).

| Tag                             | Workflow       | What it does                                                                                                                                                                                          |
| ------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `qa-vX.Y.Z` or `qa-vX.Y.Z-rc.N` | `release_qa`   | Runs `check`, builds the image, pushes `cboard/cboard:<tag>` (plus `sha-<commit>` and `0.1.<build>`), triggers the QA deploy.                                                                         |
| `prod-vX.Y.Z`                   | `release_prod` | Rebuilds nothing: retags the `qa-vX.Y.Z` image of the same commit (else the highest `qa-vX.Y.Z-rc.N`) as `cboard/cboard:vX.Y.Z` and triggers the prod deploy. Fails if the commit has no such QA tag. |

```bash
git checkout master && git pull
git tag qa-v1.43.0-rc.1 && git push origin qa-v1.43.0-rc.1
# fixes go out as qa-v1.43.0-rc.2, -rc.3, ... (or qa-v1.43.0)
# after QA signs off, tag the commit of the QA tag that was signed off, not HEAD:
git tag prod-v1.43.0 'qa-v1.43.0-rc.2^{commit}' && git push origin prod-v1.43.0
```

`master` has usually moved on by the time QA signs off, so a plain `git tag prod-v…` would
tag a commit nobody tested. `^{commit}` points the prod tag at the QA tag's commit.

### Hotfixes

To ship a fix without the rest of `master`, use a `release/X.Y` branch: `release/1.43`
for every `1.43.*` tag. The tag check accepts a tag on `master` or on the release branch
of its own version, so `qa-v1.44.0-rc.1` on `release/1.43` fails. Any other name, such as
`release/1.43-hotfix`, is ignored.

1. Merge the fix into `master` through a normal PR, so the next release keeps it.
2. Create the release branch from the tag you're fixing, unless it already exists, in
   which case reuse it:

   ```bash
   # still in QA (no prod-v1.43.0 yet): branch from the QA tag
   git checkout -b release/1.43 'qa-v1.43.0-rc.4^{commit}' && git push -u origin release/1.43
   # already in production: branch from the prod tag
   git checkout -b release/1.43 'prod-v1.43.0^{commit}' && git push -u origin release/1.43
   ```

3. Cherry-pick the fix from `master` with `-x`, which records the original commit, and
   open a PR into `release/1.43`:

   ```bash
   git checkout -b hotfix/legal-links release/1.43
   git cherry-pick -x <commit on master>
   git push -u origin hotfix/legal-links   # PR into release/1.43, then merge it
   ```

4. Tag the release branch. A version still in QA gets the next release candidate; a
   version in production gets a patch version, because its `prod-v` tag exists:

   ```bash
   git checkout release/1.43 && git pull
   git tag qa-v1.43.0-rc.5 && git push origin qa-v1.43.0-rc.5   # or qa-v1.43.1-rc.1
   # after QA signs off:
   git tag prod-v1.43.0 'qa-v1.43.0-rc.5^{commit}' && git push origin prod-v1.43.0
   ```

- Use release branches only for hotfixes. Regular releases still tag `master`.
- CircleCI runs the `config.yml` of the tagged commit, so a release branch cut from a
  commit before this check accepted release branches needs this change cherry-picked too.
- Store builds in `cboard-org/ccboard` need a matching tag (`ios-v1.43.0-rc.5`,
  `ios-v1.43.1`, ...) and, for a new version, a matching `<widget version>` in its
  `config.xml`.
- Keep the release branch until its `prod-v` tag has deployed: the tag check runs again
  on the prod tag and on any rerun.
- The tag check trusts every commit on a release branch, so protect `refs/heads/release/*`
  with a GitHub ruleset: the same required checks as `master`, block force pushes and
  restrict deletions.

Both workflows first check that the tagged commit is on `master` or on the release
branch of its version.

### QA while a release candidate is being tested

Pushes to `master` always run `check` and push `latest` (`build_image_deploy_e2e-qa`).
They also deploy it to QA and run the E2E tests, unless a release candidate is in QA: the
highest `qa-vX.Y.Z` version has no `prod-vX.Y.Z` tag yet. In that case `deploy-qa` and
`e2e-qa` stop at their first step and stay green, so merges to `master` don't replace the
candidate.

- The hold starts when the `qa-v*` tag is pushed and ends when its `prod-v*` tag is. QA
  then gets `master` again on the next merge.
- **Abandoned version:** the hold lasts until a higher version is released or you delete
  all of its `qa-v` tags (`git push origin :refs/tags/qa-v1.43.0-rc.1`).
- **Deploy to QA by hand:** trigger cboard-deploy's frontend pipeline with `environment`
  set to `qa` and `cboard_image_tag` set to the tag you want, such as `qa-v1.43.0-rc.6`,
  or `latest` for `master`. It doesn't run the E2E tests.

Store builds (Microsoft Store, App Store, Google Play) aren't released from this repo:
the native and desktop apps are built in `cboard-org/ccboard`, which has its own release
tags.

The deploy runs in `cboard-org/cboard-deploy` (`.circleci/config-frontend.yml`).
`trigger_deploy` starts that pipeline through the CircleCI API with `environment` and
`cboard_image_tag`, the same as picking it in **Trigger Pipeline** by hand.

**Rollback:** trigger cboard-deploy's frontend pipeline by hand with `environment` set to
`prod` and `cboard_image_tag` set to an earlier `vX.Y.Z`. Set both: the defaults are `qa`
and `latest` (the head of `master`), which redeploys `master` to QA. Before the first
`prod-v*` tag, write down the version prod serves today (`https://app.cboard.io/version`,
a `0.1.N`): that image is `cboard/cboard:0.1.N` and is the rollback target until there is
an earlier `vX.Y.Z`.

`trigger_deploy` uses two contexts.

Context `cboard-deploy-trigger` (new, shared by every repo that triggers cboard-deploy, so the token lives and rotates in one place):

| Variable                     | Description                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CBOARD_DEPLOY_CIRCLE_TOKEN` | CircleCI personal API token of a user (preferably a bot) who can trigger cboard-deploy pipelines. A project token can't trigger another project. |

Context `cboard-release` (new, only this repo's pipeline ID):

| Variable                      | Description                                                                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CBOARD_DEPLOY_DEFINITION_ID` | ID of cboard-deploy's frontend pipeline. How to find it: [cboard-deploy README](https://github.com/cboard-org/cboard-deploy#triggering-deploys-from-release-tags). |

Context `azure` (used by the `image` job, which builds the image that QA and prod share):

| Variable                                        | Description                                                                      |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING` | App Insights connection string, preferred. The build inlines it into the bundle. |
| `REACT_APP_AZURE_INST_KEY`                      | Instrumentation key, used only if the connection string is absent.               |

`image` fails if both are empty. QA and prod run the same image: the origin check in `src/appInsights.js` sends telemetry only from `app.cboard.io`, `www.app.cboard.io` and packaged apps, so QA sends nothing. A `docker build` without the variables still works (forks): telemetry is just off.

Not decided yet:

- **Manual approval before prod.** `release_prod` has a commented `hold_prod` approval
  job; uncomment it and point `trigger_deploy` at it to require a click after the tag.
- **Who may create `prod-*` tags.** Restrict with a GitHub tag ruleset (Settings → Rules
  → Rulesets → New tag ruleset, pattern `prod-v*`). Nothing in CI limits it today.
