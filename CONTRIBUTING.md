# Contributing to Cboard

Interested in contributing to Cboard? Thanks! There are plenty of ways you can help.

## Ways of contributing

- As a developer
- As a translator
- As a manual tester
- As an automation tester

**We're using Discord to collaborate, join us at: https://discord.gg/TEH8uxh**

## As a developer

### What you need to know

In order to contribute as a developer, you will need to have a basic understanding of [React](https://react.dev/learn) and probably [Redux](https://redux.js.org/introduction/getting-started), you will also need to be familiar with [Material-UI v4](https://v4.mui.com/), the version Cboard uses (the current MUI docs describe a newer major version with a different API).

### Submitting a Pull Request

Good pull requests, such as patches, improvements, and new features, are a fantastic help. To make yours easy to review:

- **Discuss bigger changes first.** For new features or larger changes, open an issue or comment on an existing one, so we can confirm nobody else is on it and that it fits Cboard. Small, obvious fixes such as typos or simple bugs don't need one.
- **Keep it focused.** One change per pull request, with no unrelated commits.
- **Fill in the template.** Say why the change is needed, what changed, what could break and how you tested it.
- **Check it before you push.** Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run i18n:check`, `npm test` and `npm run build`. CI also runs these checks.

### Setting Up a Local Copy

Follow [Development](README.md#development) in the README for setup.

To debug in the Android, iOS and Windows apps, use `npm run build-cordova-debug`, which builds without minifying.

## As a translator

Cboard is available in more than 40 languages, almost all machine translated and never reviewed by a human speaker. There are no official translators on the team: for most languages, the first person to proofread them is a volunteer from the community.

Translation happens on [Crowdin](https://crowdin.com/project/cboard). No installation and no code required.

1. Create a free [Crowdin account](https://crowdin.com/join), then open the [Cboard project](https://crowdin.com/project/cboard) and join it, selecting your language. If your language isn't listed, ask in [issue #89](https://github.com/cboard-org/cboard/issues/89).
2. Before you start, comment in [issue #89](https://github.com/cboard-org/cboard/issues/89) with the language you are taking, so two people don't review the same strings, and ask for **proofreader** rights on it. Only proofreaders can approve strings.
3. **Translate** empty strings and **proofread** the machine-translated ones. Watch for context: many strings are symbol labels (single words that must read as a child would say them), others are settings and buttons.
4. **Approve** each string as you review it, so others know it has been checked. Work in batches: a partly reviewed language is already an improvement.

A maintainer pulls translations into the app periodically, so there is nothing else you need to do.

## As a manual tester

We track bugs and feature requests in [GitHub issues](https://github.com/cboard-org/cboard/issues). New reports come in every week, and testers help a lot by reproducing them, adding clear steps and noting which platforms are affected.

**We'd also love help with a test plan.** Cboard still needs a comprehensive manual test plan. If you can design one that covers its main features across web, Android, iOS and Windows, please get in touch.

## As an automation tester

If you're experienced with test automation, we'd be happy to have your help. The end-to-end tests use [Playwright](https://playwright.dev/) and live in this repository under [`tests/`](tests/README.md). They run against the QA site on [Browserstack](https://www.browserstack.com/) after each deploy.

## For maintainers

### Pulling translations from Crowdin

You need a Crowdin personal access token:

```bash
CROWDIN_PERSONAL_TOKEN={token} npm run translations:pull
```

This updates the locale files in `src/translations`, such as `en-US.json`. Then commit the updated files. `npm run translations:push`, which uploads `cboard.json` to Crowdin, reads the same token.

### Showing symbol pictures in Crowdin

Crowdin can show [Mulberry Symbols](https://mulberrysymbols.org/) by Steve Lee ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) below source strings. The Crowdin project description must credit them, because the pictures don't. The script skips keys used with non-Mulberry pictures in the bundled board sets and keeps all Mulberry variants of each eligible key.

Start with an offline dry run. It checks the local catalog and renders PNGs in memory. It needs no token and never contacts Crowdin.

```bash
npm run test:e2e:install -- chromium
npm run translations:push-screenshots
```

Only `--upload <project-id>` enables Crowdin access. Set `CROWDIN_PERSONAL_TOKEN` in your environment using a [project-restricted token](https://support.crowdin.com/account-settings/#personal-access-tokens) with read access to source files and strings and read/write access to screenshots. For a small trial, set `CROWDIN_PROJECT_ID` to the ID of a test project containing `cboard.json` and run

```bash
npm run translations:push-screenshots -- --upload "$CROWDIN_PROJECT_ID" --limit 20
```

Check the pictures and tags in Crowdin before removing `--limit`. Run one uploader at a time. It skips correctly tagged pictures and never replaces them. If interrupted, check Crowdin before restarting. Resolve any untagged, duplicated or conflicting screenshots manually. The script stops on these conflicts before writing.

### Releases

Releases to QA and production go by Git tag (`qa-vX.Y.Z`, `prod-vX.Y.Z`); see [`.circleci/README.md`](.circleci/README.md).

## Financial contributions

We also welcome financial contributions, managed in full transparency on our [Open Collective](https://opencollective.com/cboard). Anyone can file an expense there. If it helps the project, the core contributors approve it and the person who filed it is reimbursed.

Thank you to everyone who has contributed so far. You can see [all contributors](https://github.com/cboard-org/cboard/graphs/contributors) on GitHub, and our [backers and sponsors](README.md#backers-and-sponsors) in the README.
