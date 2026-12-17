[![CircleCI build status](https://circleci.com/gh/cboard-org/cboard.svg?style=shield)](https://app.circleci.com/pipelines/github/cboard-org/cboard)
[![DPG Badge](https://img.shields.io/badge/Verified-DPG-3333AB?logo=data:image/svg%2bxml;base64,PHN2ZyB3aWR0aD0iMzEiIGhlaWdodD0iMzMiIHZpZXdCb3g9IjAgMCAzMSAzMyIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTE0LjIwMDggMjEuMzY3OEwxMC4xNzM2IDE4LjAxMjRMMTEuNTIxOSAxNi40MDAzTDEzLjk5MjggMTguNDU5TDE5LjYyNjkgMTIuMjExMUwyMS4xOTA5IDEzLjYxNkwxNC4yMDA4IDIxLjM2NzhaTTI0LjYyNDEgOS4zNTEyN0wyNC44MDcxIDMuMDcyOTdMMTguODgxIDUuMTg2NjJMMTUuMzMxNCAtMi4zMzA4MmUtMDVMMTEuNzgyMSA1LjE4NjYyTDUuODU2MDEgMy4wNzI5N0w2LjAzOTA2IDkuMzUxMjdMMCAxMS4xMTc3TDMuODQ1MjEgMTYuMDg5NUwwIDIxLjA2MTJMNi4wMzkwNiAyMi44Mjc3TDUuODU2MDEgMjkuMTA2TDExLjc4MjEgMjYuOTkyM0wxNS4zMzE0IDMyLjE3OUwxOC44ODEgMjYuOTkyM0wyNC44MDcxIDI5LjEwNkwyNC42MjQxIDIyLjgyNzdMMzAuNjYzMSAyMS4wNjEyTDI2LjgxNzYgMTYuMDg5NUwzMC42NjMxIDExLjExNzdMMjQuNjI0MSA5LjM1MTI3WiIgZmlsbD0id2hpdGUiLz4KPC9zdmc+Cg==)](https://digitalpublicgoods.net/r/cboard)
[![Crowdin](https://d322cqt584bo4o.cloudfront.net/cboard/localized.svg)](https://crowdin.com/project/cboard)

# Cboard

[Cboard](https://app.cboard.io) is an open-source augmentative and alternative communication (AAC) app that helps people with speech and language impairments communicate with symbols and text-to-speech. It runs on the web, Android, iOS and Windows.

![Cboard GIF demo](public/videos/demo.gif)

Tap a symbol and Cboard speaks it aloud. Boards draw on thousands of symbols from Mulberry, ARASAAC and Global Symbols. Cboard supports more than 40 languages; which ones a device offers depends on its text-to-speech voices.

## See it in use

This video shows Srna. She is one of the children who have received the Cboard Communicator thanks to UNICEF's ["For every child, a voice"](https://www.unicef.org/innovation/stories/giving-every-child-voice-aac-technology) project.

<a href="https://youtu.be/wqLauXnyLhY"><img src="docs/images/srna-video.svg" alt="Watch Srna use Cboard on YouTube" width="640" height="360"></a>

## Contributing

There are plenty of ways you can help:

- [Write code](#getting-started). See also the [contributing guide](CONTRIBUTING.md).
- [Translate or proofread](#translations) your language.
- [Report or reproduce bugs](https://github.com/cboard-org/cboard/issues).
- [Donate](https://opencollective.com/cboard) through Open Collective.
- Join us on [Discord](https://discord.gg/TEH8uxh) to ask questions or collaborate.

## Getting started

### Setup

Cboard uses the Node.js version pinned in `.nvmrc`. Switch to it with your Node version manager (for example, `nvm use`) before you install.

```bash
git clone https://github.com/cboard-org/cboard.git
cd cboard
npm ci
npm start
```

`npm start` serves the app at [http://localhost:3000](http://localhost:3000) and reloads when you edit a file.

Most work needs no backend: use the app without signing in. Sign-in and sync require a running [cboard-api](https://github.com/cboard-org/cboard-api).

To edit boards or open the settings, press the lock button (top right) four times.

### Commands

| Command                       | What it does                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `npm test`                    | Runs the Jest tests for changed files in watch mode (add `-- --watchAll=false` to run all once) |
| `npm run lint`                | Checks `src` with ESLint                                                                        |
| `npm run typecheck`           | Checks types with TypeScript                                                                    |
| `npm run format`              | Formats the code with Prettier (`npm run format:check` only checks)                             |
| `npm run i18n:check`          | Checks that every message ID in `*.messages.js` is in `cboard.json` (CI runs it)                |
| `npm run build`               | Builds for production into `build`, with a service worker for offline use                       |
| `npm run build-cordova-debug` | Builds without minifying, for debugging in the Android, iOS and Windows apps                    |
| `npm run test:e2e`            | Runs the end-to-end tests with Playwright                                                       |

The end-to-end tests run against the deployed QA site (the `baseURL` in `playwright.config.ts`), not your local dev server, so they don't exercise local changes. Run `npm run test:e2e:install` once beforehand to install the browsers.

### Strings and languages

Add each new UI string to its component's `*.messages.js` file and to `src/translations/src/cboard.json`, then run `npm run i18n:check`. Don't edit `src/translations/*.json` directly: Crowdin overwrites them.

To add a new language, [follow this guide](https://github.com/cboard-org/cboard/wiki/How-to-Add-a-New-Language). The language must also exist in the Crowdin project; if it doesn't, ask in [issue #89](https://github.com/cboard-org/cboard/issues/89).

### Docker

- `make image` builds a Docker image with Cboard built for production, tagged `cboard/cboard:latest`.
- `make run` runs that image and serves it at [http://localhost:8080](http://localhost:8080).

## Translations

Almost all of Cboard's languages were machine translated and have never been reviewed by a human speaker. **You don't need to be a programmer** to fix that. Machine translation gets the words roughly right and the meaning often wrong; a speaker who sees the app in context catches that. For a child using Cboard, that is the difference between a board that makes sense and one that doesn't.

Translation happens on [Crowdin](https://crowdin.com/project/cboard), with no installation or code. See [translating Cboard](CONTRIBUTING.md#as-a-translator) for the steps, and claim a language in [issue #89](https://github.com/cboard-org/cboard/issues/89).

## Special thanks

### Symbol libraries

<table>
  <tr>
    <td align="center" valign="top" width="150">
      <a href="https://mulberrysymbols.org/"><img src="public/symbols/mulberry/hello.svg" alt="" width="40" height="40"><br>Mulberry</a>
    </td>
    <td align="center" valign="top" width="150">
      <a href="https://arasaac.org/"><img src="https://github.com/ARASAAC.png?size=80" alt="" width="40" height="40"><br>ARASAAC</a>
    </td>
    <td align="center" valign="top" width="150">
      <a href="https://globalsymbols.com/"><img src="https://github.com/globalsymbols.png?size=80" alt="" width="40" height="40"><br>Global Symbols</a>
    </td>
  </tr>
</table>

### Tools and support

- [Crowdin](https://crowdin.com/) — Localization platform
- [BrowserStack](https://www.browserstack.com/) — Test automation platform
- [CSS-Tricks](https://css-tricks.com) — Early feedback and support

## Contributors

This project exists thanks to all the people who contribute. [[Contribute](CONTRIBUTING.md)].

<a href="https://github.com/cboard-org/cboard/graphs/contributors"><img src="https://opencollective.com/cboard/contributors.svg?width=890&button=false" alt="Cboard contributors"></a>

## Backers

Thank you to all our backers! 🙏 [[Become a backer](https://opencollective.com/cboard#backer)]

<a href="https://opencollective.com/cboard#backers" target="_blank"><img src="https://opencollective.com/cboard/backers.svg?width=890" alt="Cboard backers on Open Collective"></a>

## Sponsors

Support this project by becoming a sponsor. Your logo will show up here. [[Become a sponsor](https://opencollective.com/cboard#sponsor)]

<a href="https://opencollective.com/cboard#sponsors" target="_blank"><img src="https://opencollective.com/cboard/sponsors.svg?width=890" alt="Cboard sponsors on Open Collective"></a>

## Legal & licenses

Copyright © 2017-2026, Assistive Technology LLC & Cboard contributors.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License version 3 as published by the Free Software Foundation.

- Code — [GPLv3](LICENSE.txt)
- Mulberry Symbols — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- ARASAAC Symbols — [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
