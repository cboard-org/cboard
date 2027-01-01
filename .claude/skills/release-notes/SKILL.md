---
name: release-notes
description: Write a Cboard version's release notes for Google Play, App Store, Microsoft Store and Discord, in every store language, before the store builds are uploaded.
disable-model-invocation: true
---

# Release notes

Run as `/release-notes <version> <rc>`, for example `/release-notes 1.43.0 rc.6`, when the owner picks the RC that goes to the stores, before its `ios-v`/`android-v` tags. The output is one folder, `release-notes/<version>/`, merged into `master` through a PR, never onto `release/X.Y`: a commit there would move `prod-v` off the commit that passed QA.

The style of every text lives in [channels.md](channels.md). Read it before step 5.

## 1. Range

```bash
git fetch origin --tags
git rev-parse --verify "qa-v<version>-<rc>^{commit}"
git tag --list 'prod-v*' '[0-9]*.[0-9]*.[0-9]*' | sed 's/^prod-v//' | sort -uV
```

The range starts at the previous production release: the last version in that list below `<version>`, written back as its tag (`prod-vX.Y.Z` when that tag exists, else the plain `X.Y.Z` of the scheme before `prod-v`). It ends at `qa-v<version>-<rc>`. For 1.43.0 that is `1.42.5..qa-v1.43.0-rc.6`.

Done when the RC tag resolves and you have a start tag. Missing RC tag, or no earlier production tag: stop and ask the owner for the range.

## 2. Gather

- **PRs.** `git log --format='%h %s' <start>..qa-v<version>-<rc>`, taking every number from `Merge pull request #N` and `… (#N)` subjects. For each: `gh pr view <N> --repo cboard-org/cboard --json number,title,body,author,files`; a number that turns out to be an issue is skipped.
- **Commits without a PR.** The first-parent commits of the range whose subject has no `#N` (`git log --first-parent --format='%h %s' <range>`), such as security fixes merged from a fork. They go to step 3 like PRs.
- **Already shipped.** When `<start>` sits on a `release/X.Y` branch, its hotfixes were cherry-picked with `-x` and their `master` originals fall inside the range. List them with `git log --format=%b $(git merge-base <start> qa-v<version>-<rc>)..<start> | grep -o 'cherry picked from commit [0-9a-f]*'`, read each original's PR number with `git log -1 --format=%s <sha>`, and mark that PR as shipped in `<start>`.
- **QA issue.** `gh issue list --repo cboard-org/cboard --state all --search "QA: release <version> in:title" --json number,title`, then `gh issue view <N> --repo cboard-org/cboard`. Keep its feature groups and every item that starts with `Release note:`; those are **notices**.
- **First-time contributors.** For each PR author in the range, bots excluded: `gh pr list --repo cboard-org/cboard --author <login> --state merged --search "merged:<<start date>" --json number -q length`, with `<start date>` from `git log -1 --format=%cs <start>`. Authors with 0 are first-time contributors. The GitHub Release draft's list can be stale.

Done when every PR number in the range has its `gh pr view` data. `gh` not authenticated: stop and tell the owner to run `gh auth login`. No QA issue: continue with the PRs and say so in step 3.

## 3. Propose highlights

Show the owner:

- 3–5 **highlights**: one plain-language line each, written for people who use the app, with its PR numbers and the platforms it reaches (web, Android, iOS, Windows). Group PRs the way the QA issue groups them.
- The **notices**, each with the platform it names.
- **Left out**: every other PR and commit without a PR, each with its reason (docs, CI, tests, dependency bump, refactor with no visible change, already shipped in `<start>`).

**Stop and wait for the owner.** They pick, edit, reorder, or bring back a left-out PR.

## 4. Workspace and targets

Every later step runs in a fresh worktree of `master`, where an earlier RC's folder is already merged:

```bash
git fetch origin
git worktree add .claude/worktrees/release-notes-<version>-<rc> -b docs/release-notes-<version>-<rc> origin/master
cd .claude/worktrees/release-notes-<version>-<rc> && npm ci
```

Read `release-notes/stores.json`: per channel, its `limit`, its `locales` (codes exactly as the store writes them) and its `url`.

## 5. Write English

Write all four texts in English following [channels.md](channels.md): `play` in `en-US`, `appstore` and `windows` in their English locale, `discord`. Each highlight and notice goes only to the channels of the platforms it reaches. Show the four texts with their character counts (`node -e` with `[...text].length`).

**Stop and wait for the owner's OK.**

## 6. Translate

Write every other locale listed in `stores.json`, channel by channel, in the file formats below. Name a screen, button or setting the way the app does in that language: find the English label in `src/translations/src/cboard.json`, take its key, and read the same key in `src/translations/<lang>.json`, using the closest file when the store code differs (`es-419` → `es-ES`).

Files, in `release-notes/<version>/`:

- `play.txt`: one block per locale, nothing outside the blocks.
  ```
  <en-US>
  • …
  </en-US>
  <es-419>
  • …
  </es-419>
  ```
- `appstore.md` and `windows.md`: one `## <locale>` heading per locale, its text under it, nothing before the first heading.
- `discord.md`: the message, as Discord will render it.

When the folder already exists (an earlier RC's notes), update it in place.

## 7. Validate

```bash
npx prettier --write release-notes/<version>
node scripts/check-release-notes.js release-notes/<version>
```

Each failure line names a channel, and a locale when one is at fault. Fix exactly what it names: a `<length>/<limit>` failure follows the shortening order in [channels.md](channels.md); English keeps its text unless English itself fails. Validate again, up to 3 rounds.

Done when the command exits 0. Still failing after 3 rounds: show the owner the failing lines and the texts, and open no PR.

## 8. Open the PR

1. In the worktree, commit `docs(release): notes for <version>`.
2. Run the pre-PR checks from `AGENTS.md`, push, and open the PR against `master`. The body lists the highlights and the notices, and keeps out every infrastructure detail.
3. Leave the worktree and remove it: `git worktree remove .claude/worktrees/release-notes-<version>-<rc>`.
4. Tell the owner where each file goes:
   - `play.txt` → Play Console, the release's notes field, pasted whole.
   - `appstore.md` → App Store Connect, "What's New in This Version", one language at a time.
   - `windows.md` → Partner Center, after prod; see the Windows step.
   - `discord.md` → nothing to paste: CI posts it to #general after the `prod-v` deploy. The GitHub Release must be published by then, because the message links to it.

## Windows step

When the `win-v` build is ready, the owner exports the current listing CSV from Partner Center and hands it over. Fill only its `WhatsNew` column from `windows.md`, matching each language code exactly; leave every other cell as exported. Write it as UTF-8 next to the export, and keep it out of git: it carries the whole listing.
