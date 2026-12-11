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

## Architecture

## Domain Constraints

## Conventions

## Boundaries

### Always

- Before opening a PR, run format check, lint, typecheck, test and build.

### Ask First

### Never

- Put infrastructure details in public issue, PR or comment text: server paths, env files, hostnames, deploy internals, or anything from the private repos (cboard-bootstrap, ccboard, cboard-deploy). Use an issue in the private repo and link to it.
