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

## Native apps

The Android, iOS and Windows apps ship this same bundle, loaded from `file://` or `app://localhost`. CI doesn't test them.

- Write asset paths in UI code as `isPackagedApp() ? './images/x.png' : '/images/x.png'`. Keep `/symbols/...` in board data; `Symbol.js` converts it.
- Use `isPackagedApp()`, not `isCordova()`, in checks that run at module load. The startup check in `src/index.js` is the one exception.
- Don't use JavaScript built-ins newer than Chromium 93, such as `findLast`, `structuredClone` or `AbortSignal.timeout`. The Windows app runs that version, and the build doesn't polyfill them.

## Saved data and sync

- When you add a key to a nested state object such as `navigationSettings`, handle `undefined` where it's read or add a migration in `src/reducers.js`. Existing users don't get the new default.
- Don't rename or delete files in `public/symbols/`, or `symbol.*` and `cboard.symbol.*` translation keys, even if they look unused. Saved boards refer to them.
- Create board and communicator IDs with `shortid`. Sync treats longer IDs, such as UUIDs, as already on the server.
- Read `docs/sync-engine.md` before changing sync.
- Add new board fields to the `Board` schema in `cboard-api` first. The API drops fields it doesn't know. Tile fields don't need this.

## UI strings

- Add each string to both the component's `*.messages.js` and `src/translations/src/cboard.json`. Then run `node scripts/check-messages.js` and check that it reports 0 missing; it never fails.
- Don't edit `src/translations/*.json`. Crowdin pulls overwrite those files, and changed English text appears only after a pull.

## Pull requests

- Ask before adding, removing or upgrading a dependency.
- Run format check, lint, typecheck, test and build before opening a PR.
- Write the description with `.github/PULL_REQUEST_TEMPLATE.md`, and cut any line a busy maintainer wouldn't miss.
