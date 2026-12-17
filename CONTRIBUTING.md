# Contributing to Cboard

Interested in contributing to Cboard? Thanks! There are plenty of ways you can help.

Please take a moment to review this document in order to make the contribution process easy and effective for everyone involved.

Following these guidelines helps to communicate that you respect the time of the developers managing and developing this open source project. In return, they should reciprocate that respect in addressing your issue or assessing patches and features.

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

Good pull requests, such as patches, improvements, and new features, are a fantastic help. They should remain focused in scope and avoid containing unrelated commits.

Please **ask first** if somebody else is already working on this or the core developers think your feature is in-scope for Cboard. Generally always have a related issue with discussions for whatever you are including.

### Setting Up a Local Copy

1. Clone the repo with `git clone https://github.com/cboard-org/cboard.git`

2. Run `npm ci` in the root `cboard` folder.

Once it is done, you can modify any file locally and run `npm start`, `npm test` or `npm run build`.

## As a translator

Cboard is available in more than 40 languages, almost all machine translated and never reviewed by a human speaker. There are no official translators on the team: for most languages, the first person to proofread them is a volunteer from the community.

Translation happens on [Crowdin](https://crowdin.com/project/cboard). No installation and no code required.

1. Create a free [Crowdin account](https://crowdin.com/join), then open the [Cboard project](https://crowdin.com/project/cboard) and join it, selecting your language. If your language isn't listed, ask in [issue #89](https://github.com/cboard-org/cboard/issues/89).
2. Before you start, comment in [issue #89](https://github.com/cboard-org/cboard/issues/89) with the language you are taking, so two people don't review the same strings, and ask for **proofreader** rights on it. Only proofreaders can approve strings, and only approved strings ship.
3. **Translate** empty strings and **proofread** the machine-translated ones. Watch for context: many strings are symbol labels (single words that must read as a child would say them), others are settings and buttons.
4. **Approve** each string as you review it. Work in batches: approved strings ship without waiting for the rest of the language.

A maintainer pulls approved translations into the app periodically, so there is nothing else you need to do.

## As a manual tester

We track all of the project issues using Github:
https://github.com/cboard-org/cboard/issues

Our issue tracker is quite active, typically we got two-three bugs/week, then active tester participation is highly appreciated in order to clarify, reproduce, and track the bugs.
**We need help on writing a test plan!**
We have never written a test plan for cboard and it feels really bad. We will appreciate people that is able to design and create a comprehensive test plan covering all of the features and functions of the applications that are available in the Cboard system.

## As an automation tester

If you are proficient with automation testing, we will be happy if you can help us!.
The end-to-end tests use [Playwright](https://playwright.dev/) and live in this repository under [`tests/`](tests/README.md). They run against the QA site on [Browserstack](https://www.browserstack.com/) after each deploy.

## For maintainers

### Pulling translations from Crowdin

You need a Crowdin personal access token:

```bash
CROWDIN_PERSONAL_TOKEN={token} npm run translations:pull
```

This updates the locale files in `src/translations`, such as `en-US.json`. Then commit the updated files. `npm run translations:push`, which uploads `cboard.json` to Crowdin, reads the same token.

### Releases

Releases to QA and production go by Git tag (`qa-vX.Y.Z`, `prod-vX.Y.Z`); see [`.circleci/README.md`](.circleci/README.md).

## Financial contributions

We also welcome financial contributions in full transparency on our [open collective](https://opencollective.com/cboard).
Anyone can file an expense. If the expense makes sense for the development of the community, it will be "merged" in the ledger of our open collective by the core contributors and the person who filed the expense will be reimbursed.

## Credits

### Contributors

Thank you to all the people who have already contributed to cboard!
<a href="https://github.com/cboard-org/cboard/graphs/contributors"><img src="https://opencollective.com/cboard/contributors.svg?width=890" alt="Cboard contributors" /></a>

### Backers

Thank you to all our backers! [[Become a backer](https://opencollective.com/cboard#backer)]

<a href="https://opencollective.com/cboard#backers" target="_blank"><img src="https://opencollective.com/cboard/backers.svg?width=890" alt="Cboard backers on Open Collective"></a>

### Sponsors

Thank you to all our sponsors! (please ask your company to also support this open source project by [becoming a sponsor](https://opencollective.com/cboard#sponsor))

<a href="https://opencollective.com/cboard/sponsor/0/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/0/avatar.svg" alt="Cboard sponsor 1"></a>
<a href="https://opencollective.com/cboard/sponsor/1/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/1/avatar.svg" alt="Cboard sponsor 2"></a>
<a href="https://opencollective.com/cboard/sponsor/2/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/2/avatar.svg" alt="Cboard sponsor 3"></a>
<a href="https://opencollective.com/cboard/sponsor/3/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/3/avatar.svg" alt="Cboard sponsor 4"></a>
<a href="https://opencollective.com/cboard/sponsor/4/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/4/avatar.svg" alt="Cboard sponsor 5"></a>
<a href="https://opencollective.com/cboard/sponsor/5/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/5/avatar.svg" alt="Cboard sponsor 6"></a>
<a href="https://opencollective.com/cboard/sponsor/6/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/6/avatar.svg" alt="Cboard sponsor 7"></a>
<a href="https://opencollective.com/cboard/sponsor/7/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/7/avatar.svg" alt="Cboard sponsor 8"></a>
<a href="https://opencollective.com/cboard/sponsor/8/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/8/avatar.svg" alt="Cboard sponsor 9"></a>
<a href="https://opencollective.com/cboard/sponsor/9/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/9/avatar.svg" alt="Cboard sponsor 10"></a>
