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

Both workflows first check that the tagged commit is on `master`. Pushes to `master` work
as before: they push `latest` and deploy it to QA with E2E (`build_image_deploy_e2e-qa`).
So a `qa-v*` deploy stays on QA only until the next merge to `master`.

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
- **QA from `master`.** Whether merges to `master` keep deploying `latest` to QA once
  releases go by tag.
