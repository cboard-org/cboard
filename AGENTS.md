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
  - Write asset paths in UI code as `isPackagedApp() ? './images/x.png' : '/images/x.png'`. Board data keeps `/symbols/...`; `Symbol.js` converts it.
  - Use `isPackagedApp()`, not `isCordova()`, for checks that run at module load. The startup check in `src/index.js` is the exception.
  - Load bundled data files the way `GazeController.js` does, because `fetch()` can fail there.
- The Windows app runs Chromium 93 (Electron 14), and the build doesn't polyfill newer built-ins. Don't use ones such as `findLast`, `structuredClone` or `AbortSignal.timeout`.
- Redux state is saved on users' devices. A new key inside a nested object such as `navigationSettings` is `undefined` for existing users: handle that where it's read, or add a migration in `src/reducers.js`.
- Saved boards refer to symbol files and translation keys. Don't rename or delete files in `public/symbols/`, or `symbol.*` and `cboard.symbol.*` keys, even if they look unused.
- Create board and communicator IDs with `shortid`. Sync treats longer IDs, such as UUIDs, as already on the server. Read `docs/sync-engine.md` before changing sync.
- The API drops board fields that aren't in `cboard-api`'s `Board` schema, so add new ones there first. Tile fields are stored as sent.
- `Communicator.reducer.js` mutates state in place, and `handleApiUpdates` in `Board.container.js` relies on it when a folder is added. Fix that caller before making the reducer immutable; the current tests don't catch the break.

## Conventions

- Add UI strings to both the component's `*.messages.js` and `src/translations/src/cboard.json`, then check that `node scripts/check-messages.js` reports 0 missing (it never fails). Don't edit `src/translations/*.json`: Crowdin pulls overwrite them, and changed English text appears only after a pull.
- Tests mock `react-intl` automatically, so `FormattedMessage` and `IntlProvider` render nothing. To test rendered text, call `jest.unmock('react-intl')` and wrap in a real `IntlProvider`.
- Write PR descriptions with `.github/PULL_REQUEST_TEMPLATE.md`, and cut any line a busy maintainer wouldn't miss.

## Boundaries

### Always

- Before opening a PR, run format check, lint, typecheck, test and build.

### Ask First

- Adding, removing or upgrading a dependency.
