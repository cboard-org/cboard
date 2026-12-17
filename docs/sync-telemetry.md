# Sync Engine Telemetry — Operations Guide

How to read the operational telemetry that ships with the [board sync engine](./sync-engine.md).

Use this doc when you want to answer, from production data: is the rollout reaching users, does
first sync _complete_, do local boards _graduate_ without jamming, and how often does sync throw.
It documents the events the engine emits, where they fire, the Kusto queries that interpret them,
and the alerts that watch them.

> **What this telemetry is.** It is **observational** — it records what the engine does, it does
> not change how the engine runs. See §0 for the one consequence of that worth keeping in mind.

---

## 0. What this telemetry can and cannot tell you

This telemetry is read-only instrumentation. That bounds what it delivers:

- ✅ It tells you, across the fleet, **whether the rollout is reaching users**, whether first
  sync **completes**, whether **graduation** jams, and **how often sync throws**.
- ❌ It does **not** prevent board data loss. The engine guards pulled deletions itself:
  `confirmServerDeletions` deletes a board only when it is missing from the manifest **and** from
  a fresh `POST /board/byids` read, so a stale manifest alone can't delete boards.
  `Sync_RemoteDeletions` (§4.4) watches that guarded path, but it fires just before the delete is
  applied, in the same cycle, so it can't stop or recover a board that was wrongly deleted.
- ❌ It does **not** see deletions pushed from a device. When the push loop deletes boards marked
  `syncMeta[id].isDeleted` (via `deleteApiBoard`), no `Sync_*` event records it on that device. The
  §4.4 / §5 alert only sees those deletions if another signed-in device later pulls them.

---

## 1. Events the engine emits

All events go through `trackSyncEvent` / `trackSyncException` in
[`src/components/Board/Board.sync.analytics.js`](../src/components/Board/Board.sync.analytics.js),
thin wrappers over `appInsights` (auto-disabled in dev). The SDK attaches `user_Id`,
`user_AuthenticatedId` and `session_Id` to every item; see [User identity](#user-identity) for
which id to count.

**Convention:** numeric counts live in `measurements` (`customMeasurements` in Kusto);
categorical context lives in `properties` (`customDimensions`). Every event and exception carries
`feature: "sync"`, so the `customEvents` and `exceptions` tables join cleanly. All telemetry items
also carry `customDimensions.runtimePlatform` (`android`, `ios`, `electron`, `packaged`, `pwa`, or
`web`), and builds with `REACT_APP_VERSION` set populate the top-level `application_Version` column
(see §3).

### User identity

Two columns identify who sent an item. They hold different ids:

- `user_AuthenticatedId` is the Cboard account id (`userData.id`, never the email). The app sets
  it with `appInsights.setAuthenticatedUserContext` in `loginSuccess` (`Login.actions.js`) and
  again on every launch while logged in (`App.container.js`), and clears it in `logout()`. It is
  the same on every device the account uses.
- `user_Id` is the SDK's own anonymous id, kept in its `ai_user` cookie. Cboard never sets it. It
  identifies a browser profile or app install, not a person, and changes when that cookie is
  cleared or can't be kept.

Sync only runs while logged in, so nearly all `Sync_*` events carry `user_AuthenticatedId`. One
account on two devices is one `user_AuthenticatedId` and two `user_Id`s. Use
`user_AuthenticatedId` for "how many users", and `user_Id` (with `session_Id`) to follow one
device's sequence of cycles.

### `Sync_FirstRun`

The first onboarding sync of a device — fires at the top of `syncBoards()` when `syncMeta` is
empty but boards exist. It can fire more than once for the same account: again if that first sync
fails before `syncMeta` is written, again after logout and login (`LOGOUT` resets `syncMeta`), and
on each device the account syncs from. The §4.1 queries count each `user_AuthenticatedId` once.

| field          | bag          | meaning              |
| -------------- | ------------ | -------------------- |
| `totalBoards`  | measurements | boards at first sync |
| `localBoards`  | measurements | short-id boards      |
| `serverBoards` | measurements | objectId boards      |

### `Sync_Graduation`

Once per cycle, in `classifyBoardsForPush`, whenever any untracked board was seen.

| field           | bag          | meaning                                          |
| --------------- | ------------ | ------------------------------------------------ |
| `untrackedSeen` | measurements | untracked boards entering Pass 2                 |
| `graduated`     | measurements | remote exists + same/older → SYNCED, no API call |
| `pushedNew`     | measurements | `needsCreate: true`                              |
| `pushedUpdate`  | measurements | `needsCreate: false`                             |

### `Sync_BoardsStarted`

At the top of every board-sync cycle (`syncBoards()`), before PULL classification. Captures the
inputs the cycle is about to act on, so any later deletion/push anomaly can be replayed against
the exact manifest snapshot and local state the engine saw — including `manifestWatermark`, which
directly exposes a stale manifest (a watermark hours old while the device is actively creating
boards was the signature of the 2026-07-01 incident).

| field               | bag          | meaning                                                                                                                      |
| ------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `manifestWatermark` | properties   | newest `lastEdited` in the manifest, compared by parsed time (`"null"` for an empty manifest, or one with no parseable date) |
| `pendingBefore`     | measurements | PENDING boards entering the cycle                                                                                            |
| `manifestSize`      | measurements | boards in the remote manifest                                                                                                |
| `localBoards`       | measurements | total local boards                                                                                                           |
| `localServerBoards` | measurements | local boards with a server id                                                                                                |
| `untrackedBefore`   | measurements | local boards with no `syncMeta` entry that the engine would onboard (owned by the user, or created while logged out)         |

### `Sync_Completed`

On every **board-sync cycle**, success or failure. Scope is the board phase only
(`syncBoards()`); it does not cover the communicators phase. For the whole sync flight, see
`Sync_FullRun`.

| field                | bag          | meaning                                                                                                                                                                |
| -------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `outcome`            | properties   | `success` \| `failure`                                                                                                                                                 |
| `durationMs`         | measurements | wall time of the cycle                                                                                                                                                 |
| `pendingBefore`      | measurements | PENDING boards pre-sync                                                                                                                                                |
| `pendingAfter`       | measurements | PENDING boards post-sync                                                                                                                                               |
| `pendingOverwritten` | measurements | PENDING boards whose local edits a pull replaced with the server version                                                                                               |
| `untrackedAfter`     | measurements | onboardable local boards with no `syncMeta` entry post-sync (pairs with `Sync_BoardsStarted.untrackedBefore`; a device where this never reaches 0 is graduation-stuck) |

### `Sync_FullRun`

On every full sync flight driven by `getApiObjects()` — the top-level entry point that runs the
board phase (`getApiMyBoards` → `syncBoards`) **and** the communicators phase
(`getApiMyCommunicators`). Where `Sync_Completed` covers only the board phase, this event reports
whether the whole path completed, so a communicators-only failure (previously swallowed by a
`console.error`) is now visible. Fires once per call, including when the single-flight guard skips
the run.

| field             | bag          | meaning                                                                                                    |
| ----------------- | ------------ | ---------------------------------------------------------------------------------------------------------- |
| `outcome`         | properties   | `success` (both phases ok) \| `failure` (a phase threw) \| `skipped` (guard hit, sync already in progress) |
| `source`          | properties   | what triggered the sync (e.g. login, manual `SyncButton`)                                                  |
| `boardsOk`        | properties   | `"true"` \| `"false"` — did the board phase complete                                                       |
| `communicatorsOk` | properties   | `"true"` \| `"false"` — did the communicators phase complete                                               |
| `durationMs`      | measurements | wall time of the full flight (omitted on `skipped`)                                                        |

`boardsOk` means the manifest fetch (`getApiMyBoards`) succeeded, not that the board-sync cycle
did. `syncBoards()` catches its own errors, emits `Sync_Completed` with `outcome: failure` and
returns, so the same flight can report `Sync_FullRun` `success` with `boardsOk: "true"`. To catch
failed board cycles, read `Sync_Completed`.

### `Sync_RemoteDeletions` — passive data-loss detector

Once per cycle in `syncBoards()`, after the per-id confirmation pass, **only when
`boardIdsToDelete` is non-empty**. Every counted deletion carried the double signal — absent from
the manifest AND absent from a fresh `POST /board/byids` read. This event makes the fleet-wide
volume of those deletions visible, so an anomalous spike (e.g. the server omitting boards that
should exist) is caught the day it deploys. It **counts** what the cycle is about to delete — it
does not stop it.

| field               | bag          | meaning                                                                                               |
| ------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| `deletedCount`      | measurements | boards this cycle will hard-delete via PULL                                                           |
| `manifestSize`      | measurements | boards in the remote manifest (`remoteBoards.length`)                                                 |
| `localServerBoards` | measurements | local boards with a server id, pre-delete (deletion denominator)                                      |
| `manifestWatermark` | properties   | newest `lastEdited` in the manifest — a stale watermark alongside deletions is the incident signature |
| `boardIds`          | properties   | comma-joined ids being deleted (first 50) — makes post-incident DB verification possible              |

### `Sync_PushNotFoundDelete`

In the push-loop catch, when a board's push PUT returns **404**, the board is **absent from this
cycle's manifest**, and a confirmation **`POST /board/byids` read also omits it** — the triple
signal that hard-deletes it locally (untracked zombies and edit-vs-delete conflicts, see
`docs/sync-engine.md` §14). This event is the safety monitor for that path: it should be rare and
near-exclusively `tracked: "false"`. Firings for boards that still exist in the DB would mean the
by-ids confirmation itself is unreliable — investigate server-side before touching the client.

| field               | bag          | meaning                                                                                              |
| ------------------- | ------------ | ---------------------------------------------------------------------------------------------------- |
| `boardId`           | properties   | the board being hard-deleted                                                                         |
| `tracked`           | properties   | `"true"` = had `syncMeta` (edit-vs-delete conflict, local edit lost) \| `"false"` = untracked zombie |
| `boardLastEdited`   | properties   | the board's local `lastEdited`                                                                       |
| `manifestWatermark` | properties   | newest `lastEdited` in the manifest at delete time                                                   |
| `manifestSize`      | measurements | boards in the remote manifest                                                                        |

### Data-safety events

Three events from [`src/dataSafetyTelemetry.js`](../src/dataSafetyTelemetry.js) count board edits
lost outside the sync cycle and storage that may not keep them. They call `appInsights` directly, so
they don't carry `feature: "sync"`. They send counts only: no board ids, names or driver strings.

`Login_DiscardedLocalBoards` fires in `loginSuccess` just before a login with
`discardLocalChanges` replaces local boards with the account's boards. `Logout_DroppedPendingBoards`
fires in `logout()` just before boards reset to the defaults. Both read state before the reset.

| field              | bag          | meaning                                                                                                                |
| ------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `nonDefaultBoards` | measurements | local boards that aren't default boards; an edited default still counts as default (`Login_DiscardedLocalBoards` only) |
| `pendingBoards`    | measurements | PENDING boards, edited default boards included                                                                         |

`Storage_Health` fires once per launch from `src/index.js`. Each field is sent only when the
browser reports it, so a missing field means unknown, not 0. The event is skipped if none are.

| field          | bag          | meaning                                                    |
| -------------- | ------------ | ---------------------------------------------------------- |
| `nonIndexedDb` | measurements | `1` when localForage fell back from IndexedDB, else `0`    |
| `persisted`    | measurements | `1` when `navigator.storage.persisted()` is true, else `0` |
| `usageBytes`   | measurements | `navigator.storage.estimate().usage`                       |
| `quotaBytes`   | measurements | `navigator.storage.estimate().quota`                       |

### Sync exceptions

Several failure paths additionally call `trackSyncException`, each tagged with a `phase` so you can
tell them apart in the `exceptions` table:

| `phase`                 | where                                                                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pullBulkFetch`         | bulk board-body fetch catch                                                                                                                                            |
| `confirmDeletions`      | per-chunk catch in `confirmServerDeletions` — a failing `/board/byids` keeps every candidate (fail-safe) but silently disables remote deletions, so it must be visible |
| `pushBoard`             | per-board push catch (also carries `boardId`)                                                                                                                          |
| `syncBoards`            | top-level cycle catch                                                                                                                                                  |
| `getApiMyBoards`        | full-path board phase catch in `getApiObjects` (also carries `source`)                                                                                                 |
| `getApiMyCommunicators` | full-path communicators phase catch in `getApiObjects` (also carries `source`)                                                                                         |

---

## 2. Where each signal fires

| Event / signal            | File / function                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Sync_FirstRun`           | `Board.actions.js` → `syncBoards()`, after the pre-PULL `getState().board` read                                                                              |
| `Sync_Graduation`         | `Board.actions.js` → `classifyBoardsForPush`, before the batched `markBoardsSynced`                                                                          |
| `Sync_Completed`          | `Board.actions.js` → `syncBoards()` success & catch (board phase only)                                                                                       |
| `Sync_FullRun`            | `Board.actions.js` → `getApiObjects()` `finally` (and the early `isSyncing` guard)                                                                           |
| `Sync_BoardsStarted`      | `Board.actions.js` → `syncBoards()`, first statement inside the cycle `try`, before PULL classification                                                      |
| `Sync_RemoteDeletions`    | `Board.actions.js` → `syncBoards()`, after the per-id confirmation pass (`confirmServerDeletions`), guarded by `boardIdsToDelete.length > 0`                 |
| `Sync_PushNotFoundDelete` | `Board.actions.js` → `pushLocalChangesToApi` push-loop catch, before the 404 hard delete                                                                     |
| `trackSyncException`      | `Board.actions.js` → the six sync `catch` blocks (`pullBulkFetch`, `confirmDeletions`, `pushBoard`, `syncBoards`, `getApiMyBoards`, `getApiMyCommunicators`) |

The helper lives in `Board.sync.analytics.js` and is kept in the actions layer because these
events need computed before/after state and timing that the redux-beacon `eventsMap` can't
express. It mirrors the existing `StorageMigration_*` pattern in `src/reducers.js`.

---

## 3. Cohorting by version, platform, and time

Builds injected with `REACT_APP_VERSION` (passed from `$TAG` in the CircleCI `image` job) populate
the top-level `application_Version` column (`ai.application.ver`) on every telemetry item; builds
without `REACT_APP_VERSION` leave it blank. Every telemetry item also tags
`customDimensions.runtimePlatform` with `android`, `ios`, `electron`, `packaged` (native startup
before `window.cordova` is ready), `pwa`, or `web`. Both are filled only from
[#2661](https://github.com/cboard-org/cboard/pull/2661) onwards (merged 2026-12-14, live once that
build is deployed to prod), so events from older builds have them blank.

The queries in §4 default to `bin(timestamp, 1d)` so they work across both versioned and
unversioned builds; group or filter by `application_Version` or
`tostring(customDimensions.runtimePlatform)` whenever you want to slice a rollout by release or
runtime.

`customMeasurements` values are dynamic, so cast them with `todouble(...)` before aggregating.

---

## 4. Queries

Paste these into App Insights → Logs. Adjust the `ago(...)` lookbacks to your window.

### 4.1 Adoption — is the rollout reaching users?

New accounts per day: each account counts once, on its first `Sync_FirstRun` in the window. An
account whose first sync was before the window, but fires `Sync_FirstRun` again inside it (after a
logout, say), counts as new on that later day.

```kusto
customEvents
| where timestamp > ago(30d) and name == "Sync_FirstRun" and isnotempty(user_AuthenticatedId)
| summarize firstSeen = min(timestamp) by user_AuthenticatedId
| summarize newUsers = count() by day = bin(firstSeen, 1d)
| render timechart
```

Cumulative adoption S-curve, with the same window rule: it counts accounts first observed within
the lookback, not all-time adoption. Widen `ago(...)` to cover the whole rollout for that:

```kusto
customEvents
| where timestamp > ago(30d) and name == "Sync_FirstRun" and isnotempty(user_AuthenticatedId)
| summarize firstSeen = min(timestamp) by user_AuthenticatedId
| summarize newUsers = count() by day = bin(firstSeen, 1d)
| order by day asc
| extend cumulativeUsers = row_cumsum(newUsers)
| render timechart
```

To count devices instead of accounts, replace every `user_AuthenticatedId` with `user_Id`.

### 4.2 Completion funnel — did first sync finish?

```kusto
let lookback = 14d;
let firstRuns =
    customEvents
    | where timestamp > ago(lookback) and name == "Sync_FirstRun"
    | project user_Id, session_Id;
let completions =
    customEvents
    | where timestamp > ago(lookback) and name == "Sync_Completed"
    | extend outcome = tostring(customDimensions.outcome)
    | project user_Id, session_Id, outcome;
firstRuns
| join kind=leftouter completions on user_Id, session_Id
| summarize
    started        = dcount(user_Id),
    completedOk    = dcountif(user_Id, outcome == "success"),
    completedFail  = dcountif(user_Id, outcome == "failure"),
    neverCompleted = dcountif(user_Id, isempty(outcome))
| extend completionRatePct = round(100.0 * completedOk / started, 1)
```

Healthy: `completionRatePct` near 100, `neverCompleted` ≈ 0.

### 4.3 Graduation-stuck detector

A board seen untracked in one cycle should be tracked by the next. The same device (`user_Id`)
reporting `untrackedSeen > 0` across ≥2 cycles means graduation has jammed.

```kusto
let lookback = 7d;
customEvents
| where timestamp > ago(lookback) and name == "Sync_Graduation"
| extend untrackedSeen = todouble(customMeasurements.untrackedSeen)
| where untrackedSeen > 0
| summarize cyclesStuck = count(), lastSeen = max(timestamp), maxUntracked = max(untrackedSeen)
    by user_Id
| where cyclesStuck >= 2
| order by cyclesStuck desc
```

Graduate-vs-push distribution (sanity that Pass 2 takes the no-API graduation path):

```kusto
customEvents
| where timestamp > ago(14d) and name == "Sync_Graduation"
| extend
    graduated    = todouble(customMeasurements.graduated),
    pushedNew    = todouble(customMeasurements.pushedNew),
    pushedUpdate = todouble(customMeasurements.pushedUpdate)
| summarize totalGraduated = sum(graduated), totalPushedNew = sum(pushedNew), totalPushedUpdate = sum(pushedUpdate)
    by bin(timestamp, 1d)
```

### 4.4 Remote deletions — is the engine deleting more than expected?

A check on the guarded pull-deletion path: every counted board was missing from both the
manifest and a fresh `POST /board/byids` read. A spike means the server reported many boards
gone, either real deletions elsewhere or a server-side fault that hides boards from both reads.
Deletions a device pushes to the server don't show up here (see §0). Watch for a spike the day a
release deploys, or any cycle where `deletedCount` is large relative to `manifestSize` (a small
manifest alongside many confirmed deletions is the shape to investigate).

```kusto
customEvents
| where timestamp > ago(30d) and name == "Sync_RemoteDeletions"
| extend
    deletedCount      = todouble(customMeasurements.deletedCount),
    manifestSize      = todouble(customMeasurements.manifestSize),
    localServerBoards = todouble(customMeasurements.localServerBoards)
| summarize
    cyclesWithDeletions = count(),
    usersAffected       = dcount(user_Id),
    boardsDeleted       = sum(deletedCount),
    maxDeletedInOne     = max(deletedCount)
    by bin(timestamp, 1d)
| render timechart
```

Suspicious-cycle drill-down (manifest implausibly small vs. what's being deleted):

```kusto
customEvents
| where timestamp > ago(30d) and name == "Sync_RemoteDeletions"
| extend
    deletedCount      = todouble(customMeasurements.deletedCount),
    manifestSize      = todouble(customMeasurements.manifestSize),
    localServerBoards = todouble(customMeasurements.localServerBoards)
| where deletedCount >= 5 and manifestSize <= localServerBoards * 0.5
| project timestamp, user_Id, deletedCount, manifestSize, localServerBoards
| order by deletedCount desc
```

### 4.5 Stuck PENDING — boards that never finish pushing

`Sync_Completed` reports `success` even when a per-board push silently failed (that path emits a
`pushBoard` exception but the cycle still succeeds). A user whose `pendingAfter` stays > 0 across
cycles has boards stuck local.

```kusto
let lookback = 7d;
customEvents
| where timestamp > ago(lookback) and name == "Sync_Completed"
| extend pendingAfter = todouble(customMeasurements.pendingAfter)
| where pendingAfter > 0
| summarize cyclesStuck = count(), lastSeen = max(timestamp), maxPending = max(pendingAfter)
    by user_Id
| where cyclesStuck >= 3
| order by maxPending desc
```

Cross-reference a stuck user against their `pushBoard` exceptions:

```kusto
exceptions
| where timestamp > ago(7d)
    and tostring(customDimensions.feature) == "sync"
    and tostring(customDimensions.phase) == "pushBoard"
| project timestamp, user_Id, boardId = tostring(customDimensions.boardId), problemId, outerMessage
| order by timestamp desc
```

### 4.6 Health — sync error rate

Sync exceptions per completed board-sync cycle. The denominator is `Sync_Completed` (one per
cycle, success or failure), not every `Sync_*` event: a cycle also emits `Sync_BoardsStarted`,
`Sync_FullRun` and others, so counting those would under-report the rate.

```kusto
let lookback = 14d;
union
    (customEvents
    | where timestamp > ago(lookback) and name == "Sync_Completed"
    | project timestamp, isCycle = 1, isError = 0),
    (exceptions
    | where timestamp > ago(lookback) and tostring(customDimensions.feature) == "sync"
    | project timestamp, isCycle = 0, isError = 1)
| summarize syncCycles = sum(isCycle), errors = sum(isError) by day = bin(timestamp, 1d)
| extend errorRatePct = iff(syncCycles == 0, real(null), round(100.0 * errors / syncCycles, 2))
| project day, syncCycles, errors, errorRatePct
| order by day asc
| render timechart
```

One cycle can log several exceptions (a `pushBoard` exception per failing board), and the
`getApiMyBoards` manifest fetch and `getApiMyCommunicators` phases run outside the board cycle, so
the rate can pass 100%. For the share of failed board cycles, use
`customDimensions.outcome == "failure"` on `Sync_Completed`. For whole sync runs, including
manifest-fetch failures, use `outcome` on `Sync_FullRun` (ignore `skipped`), but it misses failed
board cycles (see [`Sync_FullRun`](#sync_fullrun)).

The `union` keeps every day with either events or exceptions. A day with exceptions but no
completed cycles (every run failed before `syncBoards`, say) shows its `errors` with an empty
`errorRatePct`, instead of dropping out or dividing by zero.

Don't name a column `cycles`: it's a reserved word in KQL, and the query fails to parse.

---

## 5. Alerts to configure

Set up one scheduled log alert (run every 1h, fire when result count > 0) per critical signal:

| Alert                    | Query basis                               | Means                                                                                                                        |
| ------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Mass remote deletion** | §4.4 drill-down, any row in last 1h       | a cycle deleted many boards against a tiny manifest, with the server confirming each one; check the server reads immediately |
| **Graduation stuck**     | §4.3 with `cyclesStuck >= 2` over last 2h | a device can't onboard its boards                                                                                            |
| **Sync error spike**     | §4.6 `errorRatePct` over threshold        | sync is throwing more than baseline                                                                                          |

> The mass-deletion alert is the highest priority. It watches a path the engine already guards,
> so a trip means the server confirmed a large deletion: either real bulk deletes elsewhere, or a
> server fault that hides boards from both reads. Treat it as a signal to **halt the ramp** and
> check whether those boards are really gone, not just to observe. It can't see deletions a
> device pushes to the server until another device pulls them (see §0).

---

## 6. Dashboard layout

One Workbook, three tiles:

1. **Adoption** — §4.1 timechart.
2. **Health** — §4.2 funnel + §4.5 stuck-PENDING + §4.6 error rate.
3. **Safety & graduation** — §4.4 remote-deletions timechart + §4.3 graduation-stuck detector.

---

## 7. Retention — how long to keep each signal

Two tiers, deliberately:

- **Rollout/migration events** (`Sync_FirstRun`, `Sync_Graduation`): keep through the ramp
  **plus a ~2–4 week stabilization tail** with the stuck signal flat. Then retire or sample down
  — they answer a one-time migration question that expires.
- **Health/safety telemetry** (`Sync_Completed`, `Sync_RemoteDeletions`, all sync exceptions):
  **keep.** These are invariants of the engine, not rollout metrics, and should outlive the
  release — `Sync_RemoteDeletions` especially, since it is the only fleet-wide view of how many
  boards the guarded pull-deletion path removes.

Operational notes:

- Payloads are scalar counts and short ids only. These events ride authenticated user context —
  treat as personal data; no labels/emails.
- App Insights / Kusto is the store; don't export — exporting a transient ops signal creates a
  governance obligation.
- Consider excluding `Sync_*` names from ingestion sampling during the ramp so counts are exact
  rather than estimated.
