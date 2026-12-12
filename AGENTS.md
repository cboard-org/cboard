# AGENTS.md

Cboard is an open-source, offline-first augmentative and alternative communication (AAC) application that enables people with speech and language impairments to communicate using symbols and text-to-speech. It runs on the web as a PWA and as Android, iOS and Windows (Electron) apps through Cordova.

## Commands

- Setup: `nvm use && npm ci`
- Start: `npm start` (keeps running)
- Format: `npm run format`
- Format check: `npm run format:check`
- Lint: `npm run lint`
- Typecheck: `npm run typecheck`
- Test: `npm test -- --ci --watchAll=false`
- Test one file: `npm test -- <path> --watchAll=false`
- Build: `npm run build`

## Domain Constraints

- The same bundle ships in the native apps, loaded from `file://` (Android, Electron) or `app://localhost` (iOS). CI doesn't test these.
  - Write bundled asset paths as `isPackagedApp() ? './images/x.png' : '/images/x.png'`.
  - Use `isPackagedApp()` for checks that run at module load, because `window.cordova` may not exist yet.
  - Load bundled data files the way `GazeController.js` does, because `fetch()` can fail there.
- `Communicator.reducer.js` mutates state in place, and adding a folder depends on it. Change that only in its own PR, with tests of the current behavior first.

## Conventions

- Add UI strings to both the component's `*.messages.js` and `src/translations/src/cboard.json`, then run `node scripts/check-messages.js`. Crowdin pulls overwrite the locale files (`src/translations/*.json`).
- Write PR descriptions with `.github/PULL_REQUEST_TEMPLATE.md`, and cut any line a busy maintainer wouldn't miss.

## Boundaries

### Always

- Before opening a PR, run format check, lint, typecheck, test and build.

### Ask First

- Adding, removing or upgrading a dependency.
