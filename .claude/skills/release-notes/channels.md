# Channel style

## Every channel

Readers are people who use AAC, their families, therapists and teachers. Tell them what they can do now, in plain language: short sentences, present tense, everyday words.

| Instead of                                                               | Write                                                                                  |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Refactored the communicator builder into a board management dashboard   | Manage all your boards from one new screen: create, copy, rename and choose your home board. |
| Fix IndexedDB record overwrite after loss                                | Changes you save in the app stay saved after you close it.                              |

- Every claim traces to a highlight or notice the owner approved.
- A highlight goes only to the channels of the platforms it reaches; a notice goes only to the store it names.
- PR numbers, code names and library names stay in GitHub.
- When the release has fixes beyond the highlights, the last line is `Bug fixes and improvements.`
- Bullets start with `•`, and every other line is plain prose with no `*`, `_`, `-`, `+` or `1.` at its start, so Prettier keeps each text exactly as written.

## Google Play: 500 per locale

Plain text: Play shows Markdown symbols as typed. 3–4 bullets starting with `•`, one sentence each. English may use all 500.

## App Store: 4000 per locale

Plain text. Only the first three lines show before "more", so the most important highlight comes first. 3–5 bullets with `•`, then a `Good to know:` line followed by the iOS notices. Aim for about 1000 characters.

## Windows: 1500 per locale

Same shape as App Store, with the Windows highlights and Windows notices.

## Discord: 2000, English, Markdown

```
**Cboard <version> is out!** 🎉
<one-sentence summary>

**What's new**
• <highlight, 1–2 lines>

**Thanks** to our first-time contributors: <new users>. Welcome! 💙
**Get it:** web <https://app.cboard.io> · Android <<play url>> · iOS <<appstore url>> · Windows <<windows url>>
Store updates roll out gradually over the next few days.
Full changelog: <https://github.com/cboard-org/cboard/releases/tag/<version>>
```

- The thanks line names only first-time contributors, as bare GitHub usernames so nobody gets pinged. With none, drop the line.
- Every link sits inside `<…>`, which keeps Discord from expanding previews.
- URLs come from `release-notes/stores.json`.
- The rollout line stays: on `prod-v` the web app is live while the stores roll out over days.

## Shortening order

For a translation over its limit, apply these in order and stop as soon as it fits:

1. Rewrite shorter, keeping every point.
2. Drop the `Bug fixes and improvements.` line.
3. Drop the last bullet, the lowest-priority highlight.

Notices always stay.
