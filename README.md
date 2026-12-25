[![CircleCI build status](https://circleci.com/gh/cboard-org/cboard.svg?style=shield)](https://app.circleci.com/pipelines/github/cboard-org/cboard)
[![DPG Badge](https://img.shields.io/badge/Verified-DPG-3333AB?logo=data:image/svg%2bxml;base64,PHN2ZyB3aWR0aD0iMzEiIGhlaWdodD0iMzMiIHZpZXdCb3g9IjAgMCAzMSAzMyIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTE0LjIwMDggMjEuMzY3OEwxMC4xNzM2IDE4LjAxMjRMMTEuNTIxOSAxNi40MDAzTDEzLjk5MjggMTguNDU5TDE5LjYyNjkgMTIuMjExMUwyMS4xOTA5IDEzLjYxNkwxNC4yMDA4IDIxLjM2NzhaTTI0LjYyNDEgOS4zNTEyN0wyNC44MDcxIDMuMDcyOTdMMTguODgxIDUuMTg2NjJMMTUuMzMxNCAtMi4zMzA4MmUtMDVMMTEuNzgyMSA1LjE4NjYyTDUuODU2MDEgMy4wNzI5N0w2LjAzOTA2IDkuMzUxMjdMMCAxMS4xMTc3TDMuODQ1MjEgMTYuMDg5NUwwIDIxLjA2MTJMNi4wMzkwNiAyMi44Mjc3TDUuODU2MDEgMjkuMTA2TDExLjc4MjEgMjYuOTkyM0wxNS4zMzE0IDMyLjE3OUwxOC44ODEgMjYuOTkyM0wyNC44MDcxIDI5LjEwNkwyNC42MjQxIDIyLjgyNzdMMzAuNjYzMSAyMS4wNjEyTDI2LjgxNzYgMTYuMDg5NUwzMC42NjMxIDExLjExNzdMMjQuNjI0MSA5LjM1MTI3WiIgZmlsbD0id2hpdGUiLz4KPC9zdmc+Cg==)](https://digitalpublicgoods.net/r/cboard)
[![Crowdin](https://d322cqt584bo4o.cloudfront.net/cboard/localized.svg)](https://crowdin.com/project/cboard)

# Cboard

Cboard helps people with speech and language impairments communicate using symbols and text-to-speech. It's an open-source augmentative and alternative communication (AAC) app.

Use it [on the web](https://app.cboard.io), or install it on [Android](https://play.google.com/store/apps/details?id=com.unicef.cboard), [iOS](https://apps.apple.com/app/id6453683048) or [Windows](https://apps.microsoft.com/detail/XP9M5KQV699FLR). The installed apps also work offline, as long as you use a voice that's on your device.

![Tapping symbols in Cboard to build a message, then switching the language to Spanish, which translates the board and the message](public/videos/demo.gif)

Tap a symbol and Cboard says it aloud. You can use thousands of symbols from Mulberry, ARASAAC and Global Symbols. Cboard supports more than 40 languages, depending on the voices on your device.

## See it in use

Srna is one of the children who got Cboard through UNICEF's ["For every child, a voice"](https://www.unicef.org/innovation/stories/giving-every-child-voice-aac-technology) project.

<a href="https://youtu.be/wqLauXnyLhY"><img src="docs/images/srna-video.svg" alt="Watch Srna use Cboard on YouTube" width="640" height="360"></a>

## Contributing

- [Write code](#development). See also the [contributing guide](CONTRIBUTING.md).
- [Translate or proofread](#translations) your language.
- [Report or reproduce bugs](https://github.com/cboard-org/cboard/issues).
- [Donate](https://opencollective.com/cboard) through Open Collective.
- Ask questions or just say hi on [Discord](https://discord.gg/TEH8uxh).

## Translations

Most of Cboard's languages are machine translated and no human speaker has checked them, so expect mistakes. If you speak one of them, you can fix it on [Crowdin](https://crowdin.com/project/cboard), no coding needed.

See [the steps](CONTRIBUTING.md#as-a-translator), then claim your language in [issue #89](https://github.com/cboard-org/cboard/issues/89).

## Development

### Setup

Cboard uses the Node.js version pinned in `.nvmrc`. Switch to it with your Node version manager (for example, `nvm use`) before you install.

```bash
git clone https://github.com/cboard-org/cboard.git
cd cboard
npm ci
npm start
```

`npm start` serves the app at [http://localhost:3000](http://localhost:3000) and reloads when you edit a file.

`npm test` runs the tests for the files you changed. Before opening a pull request, run the checks in the [contributing guide](CONTRIBUTING.md#submitting-a-pull-request).

Most work needs no backend: use the app without signing in. Sign-in and sync require a running [cboard-api](https://github.com/cboard-org/cboard-api).

To edit boards or open the settings, press the lock button (top right) four times.

### Strings and languages

Add each new UI string to its component's `*.messages.js` file and to `src/translations/src/cboard.json`, then run `npm run i18n:check`. Don't edit `src/translations/*.json` directly: Crowdin overwrites them.

To add a new language, follow [Add a language](docs/add-a-language.md).

### Docker

- `make image` builds a Docker image with Cboard built for production, tagged `cboard/cboard:latest`.
- `make run` runs that image and serves it at [http://localhost:8080](http://localhost:8080).

## Special thanks

To the libraries behind Cboard's symbols:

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

And to:

- [Crowdin](https://crowdin.com/) for the translation platform
- [BrowserStack](https://www.browserstack.com/) for the test automation platform
- [CSS-Tricks](https://css-tricks.com) for early feedback and support

## Backers and sponsors

Thank you to everyone who supports Cboard on [Open Collective](https://opencollective.com/cboard). [Become a backer](https://opencollective.com/cboard#backer), or [become a sponsor](https://opencollective.com/cboard#sponsor) to have your logo shown here.

<a href="https://opencollective.com/cboard#sponsors" target="_blank"><img src="https://opencollective.com/cboard/sponsors.svg?width=890&button=false" alt="Cboard sponsors on Open Collective"></a>

<a href="https://opencollective.com/cboard#backers" target="_blank"><img src="https://opencollective.com/cboard/backers.svg?width=890&button=false" alt="Cboard backers on Open Collective"></a>

## Legal & licenses

Copyright © 2017-2026, Assistive Technology LLC & Cboard contributors.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License version 3 as published by the Free Software Foundation.

- Code — [GPLv3](LICENSE.txt)
- Mulberry Symbols — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- ARASAAC Symbols — [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
