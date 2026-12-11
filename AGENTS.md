# AGENTS.md

Scope: this file applies to the whole cboard web-client repository. The
backend (`cboard-api`), the mobile/Electron packaging (`ccboard`), and the
symbols API (`cboard-ai-builder`) are different repositories; see
Architecture.

## Project

Cboard is an open-source, offline-first augmentative and alternative
communication (AAC) application that enables people with speech and language
impairments to communicate using symbols and text-to-speech. It runs on the
web as a PWA and as Android, iOS and Windows (Electron) apps through
Cordova.

## Setup

```bash
nvm use
npm ci
npm start          # dev server, keeps running
```

## Commands

```bash
nvm use
npm run format:check
npm run lint       # eslint src --max-warnings=0
npm run typecheck  # tsc --noEmit
npm test -- --ci --watchAll=false
npm test -- <path> --watchAll=false   # one test file
npm run build
```

## Architecture

- **This repo is the web client.** React 17, Material-UI v4
  (`@material-ui/core`, never `@mui/*`), Redux with `redux-thunk`,
  `react-intl`, TypeScript under `src/idb/`, Playwright under `tests/`.
- **`cboard-api` owns the backend and database.** Login emails are
  lowercased there; remember that when you touch anything account-shaped
  (see #2454).
- **`ccboard` owns Android, iOS and Electron packaging.** It rewrites two
  literals in this repo during its build. See Domain constraints.
- **`cboard-ai-builder` owns the symbols API.**
- Sync engine rules live in `docs/sync-engine.md`; read it before changing
  anything under `src/api/` or the board/communicator action creators.
- Test setup: `src/setupTests.js` (fake-indexeddb, jest-dom, speechSynthesis
  and gtag stubs).

## Domain constraints

- **Packaging literals are contracts, not formatting.** `ccboard` rewrites
  the literal `"homepage": "https://app.cboard.io"` in `package.json` and
  the literal `<head>` in `public/index.html` (`ccboard/scripts/lib/common.js`).
  Do not reformat, reorder or rename either, or the native builds break.
- **Native builds load from `file://` (Android, Electron) and
  `app://localhost` (iOS).** Anything that assumes `http://` origins will
  fail only on device.
- **Local IDs are shorter than server IDs.** `isLocalBoard` in
  `src/components/Board/Board.utils.js` uses `SHORT_ID_MAX_LENGTH = 14`
  (`src/components/Board/Board.constants.js`); `upsertApiCommunicator` in
  `src/components/Communicator/Communicator.actions.js` uses 15. Do not
  "unify" them in passing.
- **`purchaseVersion: '1.0.0'`** is sent by `src/api/api.js` and read by
  `cboard-api`. Changing it is a cross-repo contract change.
- **`scripts/crowdin-fetch-latest.js` remaps locales** (`sr-ME`, `sr-RS`,
  `pt-TL`, `nb-NO`). Locale changes belong there, not in call sites.
- **Reducers mutate state in place, and save paths depend on it.** The
  add-folder path in `Board.container.js` and
  `src/components/Communicator/Communicator.reducer.js` rely on the
  mutation. Making reducers immutable silently drops new folder boards.
  That change needs its own PR with characterization tests and maintainer
  review first.

## Conventions

- One change per PR. Say what you tested and what you could not.
- Material-UI v4 only: import from `@material-ui/core`, never `@mui/*`.
- No new Enzyme tests; the suite is migrating to React Testing Library
  (99 test files under `src/`). Enzyme-era tests still exist; do not add
  more.
- Snapshot updates are reviewed line by line. Never run
  `--updateSnapshot` unreviewed to make a red test go away.
- No `package.json` or lockfile edits outside dependency PRs. That file
  also carries the literal `homepage` above.

## Testing

```bash
npm test -- --ci --watchAll=false            # full suite
npm test -- src/components/Board --ci --watchAll=false
```

- Run the narrow file first, then the full suite before opening a PR.
- Read every changed snapshot before committing it.

## Boundaries

### Always

- Before opening a PR, run format check, lint, typecheck, test and build.

### Ask First

- Changing `homepage` in `package.json` or `<head>` in `public/index.html`
  (see Domain constraints).
- Changing `purchaseVersion` or the ID-length thresholds (14 / 15).
- Making reducers immutable, or touching the two save paths that depend on
  mutation.
- Any `package.json` or lockfile change.

### Never

- Never reformat the `homepage` literal or the `<head>` literal.
- Never commit `--updateSnapshot` output you have not read.
- Never import from `@mui/*` in this MUI v4 codebase.
- Never add a new Enzyme test.
- Never lowercase or otherwise transform login emails client-side;
  `cboard-api` owns that behaviour.

## Done means

- [ ] `npm run format:check` clean
- [ ] `npm run lint` clean (max-warnings=0)
- [ ] `npm run typecheck` clean
- [ ] `npm test -- --ci --watchAll=false` green
- [ ] `npm run build` succeeds
- [ ] Every snapshot diff read by a human before commit
- [ ] PR description says what was tested and what was not
