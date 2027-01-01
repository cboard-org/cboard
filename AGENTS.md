# AGENTS.md

Cboard is an open-source, offline-first augmentative and alternative communication (AAC) application that enables people with speech and language impairments to communicate using symbols and text-to-speech. It runs on the web as a PWA and as Android, iOS and Windows (Electron) apps through Cordova.

## Commands

- Setup: `npm ci`
- Start: `npm start` (keeps running)
- Format: `npm run format`
- Format check: `npm run format:check`
- Lint: `npm run lint`
- Typecheck: `npm run typecheck`
- Test: `npm test`
- Test one file: `npm test -- <path>`
- Build: `npm run build`

## Domain Constraints

### Native Apps

The Android, iOS and Windows apps ship this same bundle, loaded from `file://` or `app://localhost`.

- Write asset paths in UI code as `isPackagedApp() ? './images/x.png' : '/images/x.png'`. Keep `/symbols/...` in board data and convert it when rendering: `Symbol` does this, but a plain `<img>` doesn't.
- Don't use `fetch()` for bundled `file://` assets. Android WebView doesn't support it. Use `XMLHttpRequest` instead.
- At module load, use `isPackagedApp()`, not `isCordova()`, `isAndroid()`, `isIOS()` or `isElectron()`: `window.cordova` may not be set yet. The startup check in `src/index.js` is the one exception.
- Don't use JavaScript built-ins newer than Chromium 93, such as `findLast`, `structuredClone` or `AbortSignal.timeout`. The Windows app runs that version, and the build doesn't polyfill them.

### Saved Data

- Handle `undefined` when reading new keys in nested saved state, such as `navigationSettings`, or add a migration in `src/reducers.js`. Existing users don't have those keys.
- Don't rename or delete `public/symbols/` files, or translation keys starting with `symbol.`, `cboard.symbol.`, `cboard.board.` or `cboard.vocalization.`, even if they look unused. Saved boards use them.

### Sync and API

- Read `docs/sync-engine.md` before changing sync.
- Create board and communicator IDs with `shortid`. Sync treats longer IDs, such as UUIDs, as already on the server.
- Add new synced board or communicator fields to `cboard-api`'s schemas first, or the API silently drops them. Tile fields don't need this.

## Conventions

- Add each UI string, including `aria-label`s, to both the component's `*.messages.js` and `src/translations/src/cboard.json`. Then run `npm run i18n:check`. It fails if any `*.messages.js` ID is missing from `cboard.json`, and CI runs it.
- Don't edit `src/translations/*.json`; Crowdin overwrites them. Changed English text appears only after a Crowdin pull.

## Boundaries

### Always

- Before starting on an issue, run `gh pr list --repo cboard-org/cboard --state all --search "<issue number>"`. If there's an open or merged PR for it, tell the user before writing code. If one was closed, read why.
- When creating an issue, set its type and read the label descriptions before choosing labels.
- Before opening a PR or pushing further changes to it, review your diff and fix the problems you find. Then ensure format check, lint, typecheck, the full test suite and build all pass.
- After each push, review the PR title and description and update them if they no longer match the diff.
- Write issue and PR bodies with the sections of the templates in `.github/`; `gh ... --body` skips them. Attach images and videos with `gh ... --attach <file>`.

### Ask First

- Adding, removing or upgrading a dependency.

### Never

- Put infrastructure details in public issue, PR, commit or comment text: server paths, env files, hostnames, deploy internals, or anything from the private repos. Use an issue in the private repo and link to it.
