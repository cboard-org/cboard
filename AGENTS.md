# AGENTS.md

## Commands

- Setup: `nvm use && npm ci`
- Start: `npm start` (dev server; keeps running)
- Format: `npm run format`
- Format check: `npm run format:check`
- Lint: `npm run lint`
- Typecheck: `npm run typecheck`
- Test: `npm test -- --ci --watchAll=false`
- Test one file: `npm test -- <path> --watchAll=false`
- Build: `npm run build` (takes several minutes)

## Architecture

## Domain Constraints

## Conventions

## Boundaries

### Always

- Before opening a PR, run format check, lint, typecheck, test and build.

### Ask First

### Never
