# Review instructions

Cboard is how some people speak. Weigh a finding by what it does to someone who can't ask for help: losing boards, losing speech or losing access to the app is the worst outcome.

## What Important means here

Mark a finding Important only if the change makes one of these happen, or leaves its own fix incomplete (see Evidence):

- Boards, tiles, settings or communicators are lost, overwritten, duplicated or left pointing at a missing board.
- The app crashes, hangs, shows a blank screen, stops speaking or says something other than what was chosen.
- Something works on the web but breaks in the Android, iOS or Windows app, or offline.
- Someone is logged out, locked out or charged wrongly, or a paid feature is unlocked for free.
- Tokens, emails or the text a person communicates reach logs, analytics or a third party.
- Untrusted code runs, a secret is exposed, or someone reaches another person's data.
- A feature can't be used with a keyboard, switch scanning or a screen reader when it could before.
- Existing users' saved data can't be read after the update.
- A build, release or deploy stops working.

Everything else is a Nit at most.

## Evidence

- For a bug, give the `file:line` and the steps a user or an attacker would take to hit it. If you can't describe the steps, don't report the bug.
- Before saying a case is unhandled, read the callers and the code that would handle it.
- If the description claims to fix something, check that the change fixes every way of reaching the problem, not only the reported one. Report an unfixed way as Important, not as pre-existing: the change doesn't do what it says.
- Read the pull request's description before reporting. If it already states a limit or a decision, don't report it as a new problem. If that limit causes one of the harms above, report it as a Nit that starts with "Known limit:", so a person decides.
- Don't report a problem that was there before, unless the change makes it worse or says it fixes it.

## Always check

- The rules in `AGENTS.md`, above all Native Apps, Saved Data, and Sync and API.
- Board IDs: a board's local ID is replaced by a server ID on first upload. Look for code that keeps the old one.
- A failed, slow or repeated request, and an action taken twice or after the screen has closed.
- A bug fix in JavaScript or TypeScript has a test that would fail without it. A missing one is a Nit. Don't ask for tests of CSS.

## Do not report

- Anything CI checks: formatting, lint, types, missing message IDs, failing tests.
- Style, naming and refactoring preferences.
- The wording of `src/translations/*.json`, the drawing in symbol images, and routine `package-lock.json` changes. Do report renamed or deleted symbol files or translation keys, and packages downloaded from a new place.
- Missing translations of new English text. Crowdin adds them later.

Report at most three Nits, not counting known limits.
