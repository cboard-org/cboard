[![DPG Badge](https://img.shields.io/badge/Verified-DPG-3333AB?logo=data:image/svg%2bxml;base64,PHN2ZyB3aWR0aD0iMzEiIGhlaWdodD0iMzMiIHZpZXdCb3g9IjAgMCAzMSAzMyIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTE0LjIwMDggMjEuMzY3OEwxMC4xNzM2IDE4LjAxMjRMMTEuNTIxOSAxNi40MDAzTDEzLjk5MjggMTguNDU5TDE5LjYyNjkgMTIuMjExMUwyMS4xOTA5IDEzLjYxNkwxNC4yMDA4IDIxLjM2NzhaTTI0LjYyNDEgOS4zNTEyN0wyNC44MDcxIDMuMDcyOTdMMTguODgxIDUuMTg2NjJMMTUuMzMxNCAtMi4zMzA4MmUtMDVMMTEuNzgyMSA1LjE4NjYyTDUuODU2MDEgMy4wNzI5N0w2LjAzOTA2IDkuMzUxMjdMMCAxMS4xMTc3TDMuODQ1MjEgMTYuMDg5NUwwIDIxLjA2MTJMNi4wMzkwNiAyMi44Mjc3TDUuODU2MDEgMjkuMTA2TDExLjc4MjEgMjYuOTkyM0wxNS4zMzE0IDMyLjE3OUwxOC44ODEgMjYuOTkyM0wyNC44MDcxIDI5LjEwNkwyNC42MjQxIDIyLjgyNzdMMzAuNjYzMSAyMS4wNjEyTDI2LjgxNzYgMTYuMDg5NUwzMC42NjMxIDExLjExNzdMMjQuNjI0MSA5LjM1MTI3WiIgZmlsbD0id2hpdGUiLz4KPC9zdmc+Cg==)](https://digitalpublicgoods.net/r/cboard)
[![Crowdin](https://d322cqt584bo4o.cloudfront.net/cboard/localized.svg)](https://crowdin.com/project/cboard)
[![Backers on Open Collective](https://opencollective.com/cboard/backers/badge.svg)](#backers)
[![Sponsors on Open Collective](https://opencollective.com/cboard/sponsors/badge.svg)](#sponsors)
[![cboard-org](https://circleci.com/gh/cboard-org/cboard.svg?style=shield)](https://app.circleci.com/pipelines/github/cboard-org/cboard)

# Cboard - AAC Communication Board for browsers

[Cboard](https://app.cboard.io) is an augmentative and alternative communication (AAC) web application, allowing users with speech and language impairments (such as autism or cerebral palsy) to communicate with symbols and text-to-speech.

![Cboard GIF demo](public/videos/demo.gif)

The app uses the browser's Speech Synthesis API to generate speech when a symbol is clicked. There are thousands of symbols from the most popular AAC symbol libraries to choose from when creating a board. Cboard is available in more than 50 languages (support varies by platform - Android, iOS, Windows).

**We're using Discord to collaborate, join us at: https://discord.gg/TEH8uxh**

## How does it work?

This video shows Srna. She is one of the children who have received the Cboard Communicator thanks to UNICEF’s ["For every child, a voice"](https://www.unicef.org/innovation/stories/giving-every-child-voice-aac-technology) project.

<a href="https://youtu.be/wqLauXnyLhY"><img src="https://img.youtube.com/vi/wqLauXnyLhY/0.jpg" alt="Watch the Cboard video on YouTube" width="480" height="360"></a>

## Contributing

There are plenty of ways you can help:

- [Translate or proofread](#translations) your language.
- [Write code](#getting-started). See also the [contributing guide](CONTRIBUTING.md).
- [Report or reproduce bugs](https://github.com/cboard-org/cboard/issues).
- [Donate](https://opencollective.com/cboard) through Open Collective.

## Translations

Cboard is available in more than 60 locales (language and region variants), but almost all of them were machine translated and have never been reviewed by a human speaker. There are no official translators on the team: for most languages, the first person to proofread them is a volunteer from the community or a special translator chosen for that language.

**You do not need to be a programmer!** Machine translation gets the words roughly right and the meaning often wrong — a speaker who knows the language and sees the app in context produces something no automatic translation can match. For a child using Cboard to communicate, that difference is the difference between a board that makes sense and one that does not.

Ongoing translation work is tracked in [issue #89](https://github.com/cboard-org/cboard/issues/89) — comment there to claim a language or to ask for one to be added.

### Contributing as a translator

Translation happens on [Crowdin](https://crowdin.com/project/cboard), our localization platform. No installation and no code required.

1. Create a free [Crowdin account](https://crowdin.com/join).
2. Open the [Cboard project](https://crowdin.com/project/cboard) and join it, selecting the language you want to work on. If your language is not listed, ask for it in [issue #89](https://github.com/cboard-org/cboard/issues/89).
3. Say on [issue #89](https://github.com/cboard-org/cboard/issues/89) which language you are taking, so two people don't review the same strings, and ask there for **proofreader** rights on it. Do this before you start: only proofreaders can approve strings, and approved strings are the ones shipped to the app.
4. **Translate** empty strings and **proofread** the existing machine-translated ones. Watch for context: many strings are symbol labels (single words that must read as a child would say them), others are settings and buttons. Crowdin shows the source string.
5. **Approve** each string as you review it, so your pass through the language leaves nothing to redo later.
6. Work in manageable batches — a partially reviewed language is already an improvement, and approved strings reach users on the next release.

A maintainer pulls approved translations into the codebase periodically, so there is nothing else you need to do to publish your work.

## Getting Started

### Setup

Cboard uses the Node.js version pinned in `.nvmrc`.

```bash
git clone https://github.com/cboard-org/cboard.git
cd cboard
npm ci
npm start
```

`npm start` serves the app at [http://localhost:3000](http://localhost:3000) and reloads when you edit a file.

You can do most work without a backend: use the app without signing in. Features such as sign-in and sync require a running [cboard-api](https://github.com/cboard-org/cboard-api).

To edit boards or open the settings, press the lock button four times.

### Commands

| Command                       | What it does                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| `npm test`                    | Runs the Jest tests in watch mode, for the files changed since the last commit                 |
| `npm run lint`                | Checks `src` with ESLint                                                                       |
| `npm run typecheck`           | Checks types with TypeScript                                                                   |
| `npm run format`              | Formats the code with Prettier (`npm run format:check` only checks)                            |
| `npm run build`               | Builds the app for production into `build`, with a service worker so it loads from local cache |
| `npm run build-cordova-debug` | Builds without minifying, for debugging inside the Android, iOS and Windows apps               |
| `npm run test:e2e`            | Runs the end-to-end tests with Playwright                                                      |

The end-to-end tests run against the deployed QA site (`https://app.qa.cboard.io`, set as `baseURL` in `playwright.config.ts`), not your local dev server, so they do not exercise local changes. Run `npm run test:e2e:install` once beforehand to install the browsers.

### Docker

- `make image` builds a Docker image with Cboard built for production, tagged `cboard/cboard:latest`.
- `make run` runs that image and serves it at http://localhost:8080.

### Translation files

English strings live in `src/translations/src/cboard.json`. Please don't edit `src/translations/*.json` directly, because Crowdin overwrites them.

#### Adding a new language

To add a new language, [follow this guide](https://github.com/cboard-org/cboard/wiki/How-to-Add-a-New-Language). The language must also exist in the Crowdin project. If it doesn't, ask a maintainer on [issue #89](https://github.com/cboard-org/cboard/issues/89) to add it.

#### Pulling translations from Crowdin

To pull the latest translations from Crowdin, you need a Crowdin personal access token:

```bash
CROWDIN_PERSONAL_TOKEN={token} npm run translations:pull
```

This updates the locale files in `src/translations`, such as `en-US.json`. Then commit the updated files. `npm run translations:push`, which uploads `cboard.json` to Crowdin, reads the same token.

## Thanks

### Symbols sources

<img src="https://mulberrysymbols.org/assets/examples/hello.svg" alt="Mulberry" width="40" height="40"> [Mulberry](https://mulberrysymbols.org/)

<img src="https://static.arasaac.org/images/arasaac-logo.svg" alt="ARASAAC" width="40" height="40"> [ARASAAC](https://arasaac.org/)

<img src="https://github.com/globalsymbols.png?size=80" alt="Global Symbols" width="40" height="40"> [Global Symbols](https://globalsymbols.com/)

### Translation

<img src="https://github.com/crowdin.png?size=80" alt="Crowdin" width="40" height="40"> [Crowdin](https://crowdin.com/) - for providing the localization management platform.

### Testing platform

<img src="https://avatars2.githubusercontent.com/u/1119453?s=200&v=4" alt="BrowserStack" width="40" height="40"> [BrowserStack](https://www.browserstack.com/) - for providing the automation infrastructure for testing.

### Development

[CSS-Tricks](https://css-tricks.com) - for providing feedback and support from the early stage.

## Contributors

This project exists thanks to all the people who contribute. [[Contribute](CONTRIBUTING.md)].
<a href="https://github.com/cboard-org/cboard/graphs/contributors"><img src="https://opencollective.com/cboard/contributors.svg?width=890&button=false" alt="Cboard contributors" /></a>

## Backers

Thank you to all our backers! 🙏 [[Become a backer](https://opencollective.com/cboard#backer)]

<a href="https://opencollective.com/cboard#backers" target="_blank"><img src="https://opencollective.com/cboard/backers.svg?width=890" alt="Cboard backers on Open Collective"></a>

## Sponsors

Support this project by becoming a sponsor. Your logo will show up here with a link to your website. [[Become a sponsor](https://opencollective.com/cboard#sponsor)]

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

## :memo: Legal & licenses

Copyright © 2017-2026, Assistive Technology LLC & Cboard contributors.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License version 3 as published by the Free Software Foundation.

- Code - [GPLv3](https://github.com/cboard-org/cboard/blob/master/LICENSE.txt)
- Mulberry Symbols - [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- ARASAAC Symbols - [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
