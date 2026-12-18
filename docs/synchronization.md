# Synchronization and offline use

The app is local first. Every workout is saved on the device before anything else happens, and every
function except synchronization works without a connection, an account or a token.

> **Verification status (2026-12-18, Batch 6).** Everything here is tested against a **mock** of
> the GitHub API (`src/test/fakeGitHub.ts`), in unit, integration and end-to-end tests. The API
> behaviour the mock follows was checked live in Batch 0, and CORS, ETag and 304 handling were
> checked in a browser without a token. The deployed app has **not** yet been run against the real
> private repository with a real token: that is the owner's
> [live test](#live-test-for-the-owner). The owner has connected from a phone; a real completed
> workout upload and the second device have still not been verified live, and personal programs
> (Batch 6) have only ever run against the mock.

## Connecting

### 1. Create a token

In Settings → **איך יוצרים אסימון**, open the link **יצירת אסימון fine-grained ב־GitHub**. It
opens GitHub's new fine-grained token page with the name, owner, a 90-day expiry and the permissions
already filled in, using GitHub's documented template parameters (`name`, `description`,
`target_name`, `expires_in`, `contents=write`, `metadata=read`). GitHub has no parameter for the
repository selection, so **choose the repository yourself**. Check every field:

| Field             | Value                                                               |
| ----------------- | ------------------------------------------------------------------- |
| Resource owner    | `LIADN7`                                                            |
| Expiration        | Short, for example 90 days                                          |
| Repository access | **Only select repositories** → `workout-tracker-data`, nothing else |
| Permissions       | Repository → **Contents: Read and write** (Metadata: Read is added) |

Classic tokens (`ghp_…`) give access to every repository of the account. The app refuses them.

### 2. Connect

Settings (הגדרות) → paste the token → **התחבר**. The app checks that the token works, that the
repository is private and that its files are readable. A missing _write_ permission can only be
noticed at the first upload and is then explained on the same screen.

The token stays in memory until the page is closed or reloaded and has to be entered again then. This
is deliberate, see [security.md](security.md).

The form is a sign-in form that browser password managers recognize: a read-only "username" with the
repository name `workout-tracker-data` and the token as the password (`autocomplete="username"` and
`"current-password"`). When the browser offers to save the password after connecting, accept. Next
time, tap the token field, choose the saved entry and tap **התחבר**: the app never connects by itself.
If the browser does not offer to save, add the entry by hand in the password manager for
`liadn7.github.io` (username `workout-tracker-data`, password: the token). Behaviour by browser:

| Browser                        | Offers to save after connecting  | Fills on the next visit      |
| ------------------------------ | -------------------------------- | ---------------------------- |
| Chrome (Android, desktop)      | Expected (heuristics, see below) | Expected                     |
| Safari (iOS, macOS)            | Expected (heuristics, see below) | Expected, above the keyboard |
| Firefox (Android, desktop)     | Expected (heuristics, see below) | Expected                     |
| Other password managers (apps) | Depends on the app               | Depends on the app           |

"Expected" means the form follows the documented conventions; it has **not been verified on a real
phone or in a real browser's password manager**. Save prompts in single-page apps depend on each
browser's heuristics (the form submits without leaving the page and then disappears on success),
and automated browsers used for testing have no password manager. Every saved entry is for
`liadn7.github.io`, which all of the account's Pages sites share: a password manager would offer it
on any of them, though no other site can read it without your tap.

### 3. Disconnect

**התנתק** forgets the token and stops all network activity. Workouts stay on the device. To revoke
access altogether, delete the token on GitHub.

## What happens, and when

Synchronization runs **while the app is open and connected**: after connecting, after finishing a
workout, when the network returns, when the app becomes visible again (at most once a minute unless
something is waiting) and with **סנכרן עכשיו**. A closed app does not synchronize.

1. **Upload.** Waiting workouts are sent one at a time, oldest first, with a second in between. Each
   becomes a new file; the app never updates or deletes a file.
2. **Download.** The list of files is requested with the last ETag, so an unchanged repository costs
   one small request. Only new or changed files are fetched, validated and added to the history. A
   list that GitHub cuts off is completed directory by directory, never used partially.

| Shown on a workout          | Meaning                                                 |
| --------------------------- | ------------------------------------------------------- |
| מסונכרן (synchronized)      | The repository is known to hold exactly this workout    |
| ממתין לסנכרון (waiting)     | Connected; will be uploaded                             |
| רק במכשיר הזה (device only) | Not connected; uploaded after the next connection       |
| התנגשות עם המאגר (conflict) | The repository holds different content for this workout |
| לא התקבל במאגר (refused)    | GitHub refused the file                                 |
| נמחק מהמאגר (removed)       | It was saved before but is gone from the repository     |

"Synchronized" is shown only with proof: a confirmed upload (201), a read-back of identical content
after 409/422, or a download of that file. A workout without any record, for example one that
another tab has just finished, counts as waiting. A write whose response was lost stays waiting
until the next attempt reads the file back.

## Conflict rules

- HTTP 409 and 422 are **not** taken for success. The app reads the file at that path:
  - same content (compared after validation, independent of formatting): an earlier attempt succeeded
    and its answer was lost. The workout is synchronized.
  - different content: a conflict. Both versions stay as they are and the workout is flagged.
  - no file after 409: the branch moved meanwhile. Temporary, tried again.
  - no file after 422: refused. Flagged.
- A synchronized file that changes in the repository later is a conflict as well. The local workout
  is never replaced.
- A file that disappears is flagged and uploaded again only on request. Because listings can lag
  behind writes, this is reported at the earliest ten minutes after the last confirmation.
- Invalid or too new files are listed in the settings and left alone.

There is no merge function. To resolve a conflict, correct or delete the file on GitHub and press
**בדוק שוב**.

## Personal programs

Personal programs synchronize through the same machinery as workouts: the same GitHub adapter, one
create-only file per immutable revision, the outbox pattern, one request at a time with a pause
between writes, the same rate-limit and retry behaviour. The workout rules, file format and paths are
unchanged. Three existing workout tests were adapted, because the repository listing now also covers
`programs/` and the service takes the program store as a dependency; no workout assertion was
weakened. What a program revision is, and how the program is told from the
revisions around it: [data-format.md](data-format.md#personal-programs).

| Step         | Rule                                                                                                                                                                                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save locally | An explicit save stores the revision durably and makes it _waiting_. Nothing is sent while not connected                                                                                                                                                                                |
| Upload       | After the workouts, one revision at a time, in a fixed order. A revision is uploaded **only when its parent is already in the repository**, and never while an earlier revision of the same program is in conflict, whatever its number. The decision is made afresh after every upload |
| Success      | 201, or a refusal (409/422) followed by a read of the file at that path with **identical content** (an earlier attempt whose answer was lost). Only then is it shown as synchronized                                                                                                    |
| Conflict     | A refusal and **different** content at that path. Nothing is written, replaced or deleted; the revision is flagged and everything after it waits                                                                                                                                        |
| Download     | One listing covers `sessions/` and `programs/` (ETag, truncated listings completed directory by directory). New files are read, validated and stored. A file is accepted only at the path its content names                                                                             |
| Unusable     | Damaged files, files at the wrong path and files of a newer format are listed under "דורש תשומת לב" and left alone. Revisions that name an unknown exercise are **stored** and shown as needing a newer app                                                                             |
| Removed      | A confirmed revision that vanishes from the repository is flagged after the listing lag (ten minutes), kept on the device, and uploaded again on request                                                                                                                                |

Status shown for a program: **מסונכרנת** only when every revision is known to be in the repository;
**ממתינה לסנכרון** (connected) or **רק במכשיר הזה** (not connected); **התנגשות עם המאגר**; **לא התקבל
במאגר**; **נמחק מהמאגר**. The home screen and the settings count waiting revisions and programs that
need attention.

### Concurrent editing on two devices

Scenario the design is built around: device A saves revisions 3 and 4 offline, device B saves its own
3, 4 and 5 offline, and B synchronizes first.

1. B's files are created. Nothing of A's is in the repository.
2. A connects. Its revision 3 is refused (the path is taken) and found to hold different content: a
   conflict. Its revision 4 is **never sent**, because its parent (A's revision 3) is not in the
   repository. The download adds B's revisions; they are chained correctly, so they are the program.
3. A shows B's program with a clear conflict message. A's revisions 3 and 4 are untouched on the
   device and can be viewed (**הצג את הגרסה שלי**).
4. **Resolution (explicit, by the user): שמור את הגרסה שלי כתוכנית חדשה.** The newest content of each
   conflicting branch becomes a new personal program (named "… (העתק מקומי)"), which is uploaded as
   any new program. The old revisions are set aside, not deleted, and the original program continues
   from the repository's version. No file in the repository is changed by the resolution. A revision
   made on A after step 3 continues the repository's head and is uploaded normally.

Never done: choosing the highest revision number, uploading a revision whose parent is not
confirmed, overwriting a file, merging two histories, resolving automatically, discarding the local
branch. Tests: `src/domain/programLineage.test.ts` (pure rules, including this scenario and the
order of arrival), `src/sync/programSync.test.ts` (against the mock: upload order, lost responses,
identical retry, different content at one path, two devices with several offline revisions each,
fork-based resolution, blocked dependents, invalid, unsupported and unknown-exercise files, mixed
listings, rate limits, removed files), `src/app/programSync.test.tsx` (the screens) and
`e2e/programSync.spec.ts` (browser, mocked API).

The active program is **not** synchronized, by design: a phone and a tablet may train different
programs, and a shared pointer would need a mutable file and a replace operation that the app avoids.

## Failures

| Situation                          | Behaviour                                                           |
| ---------------------------------- | ------------------------------------------------------------------- |
| No network, timeout (20 s), 5xx    | Automatic retry after about 5, 15, 45, 120, then every 300 s        |
| Rate limit (429, or 403 with hint) | Waits as long as GitHub says, at least a minute without a hint      |
| 401                                | Token is dropped and the app disconnects. Workouts keep waiting     |
| 403 without rate limit, 404        | Explained; no automatic retry, because it does not fix itself       |
| Repository is public               | Connection refused, so private data cannot be published by accident |
| Refresh or crash during a sync     | Continues from the stored outbox after the next connection          |

Waiting workouts are never discarded.

## Offline use

- After one online visit the app opens without a network. The illustrations are downloaded in the
  background during that visit; until this has finished, some may be missing offline and a
  placeholder with the exercise name is shown.
- Workouts, drafts, history, progress and the timer need no network.
- A draft survives a refresh, a crash and a closed tab. The rest timer stores its end time and is
  therefore still correct afterwards.

## Limitations

- The browser owns the local data. Clearing site data, private windows and some automatic clean-up
  (Safari may remove the data of a site that was not opened for about seven days) delete workouts
  that are not synchronized. The app asks for persistent storage, but browsers may decline. A manual
  backup file protects against this: see [backup-and-recovery.md](backup-and-recovery.md).
- A device without a token cannot see workouts from other devices.
- No background synchronization, no editing, deleting or merging of workouts. Programs are never
  merged either: a conflict is resolved by keeping the local version as a new program.
- Two open windows share workouts but not a running timer; each shows the one it started or loaded.
- The timer cannot alert while the phone is locked or the app is in the background on most phones.

## Live test for the owner

Only the owner does this, with a real token entered directly into the deployed app. Never paste the
token into a chat, an issue, a commit or a notes app. Agents do not take part and do not use any
other GitHub credential to imitate the app.

You need the live site on a phone (device A) and a second browser or browser profile (device B).
Allow about 15 minutes plus the workout.

1. **Token.** Create a fine-grained token with the link in the app, as described under
   [Connecting](#connecting): owner `LIADN7`, **only `workout-tracker-data`**, Contents **Read and
   write**, 90 days or an expiry you accept.
2. **Connect A.** Open <https://liadn7.github.io/workout-tracker/#/settings>, paste the token,
   **התחבר**. Expected: **מחובר**, no red message. If the browser offers to save the password,
   accept; reload, tap the token field and check that the saved token is offered and that nothing
   happens before you tap **התחבר**. Note which browser did or did not offer it.
3. **Repository check.** Still on that screen, nothing should be listed under "דורש תשומת לב".
4. **Workout.** Do a real workout you want to keep (or a short real one), record a few weights, and
   finish it.
5. **Upload.** Within a few seconds the summary shows **מסונכרן**, and settings show "סונכרן
   לאחרונה". If it says **ממתין לסנכרון**, wait or press **סנכרן עכשיו**.
6. **File exists.** On GitHub, `LIADN7/workout-tracker-data` → `sessions/<year>/<month>/` contains
   exactly one new file `<id>.json`, added by a commit named `Add sessions/…`.
7. **Content matches.** Open the file: day, date (`localDate`), weights and completed sets match the
   workout. To compare the id, download a backup in settings (גיבוי ושחזור) and find the same `id`.
8. **Device B.** Open the live site there, connect with the same token.
9. **Retrieved.** B's history shows the workout, marked **מסונכרן**, with the same details.
10. **No duplicates.** On A and B press **סנכרן עכשיו** a few times, reload A, connect again and
    synchronize. The folder still contains exactly one file for this workout, and no new commit
    appeared.

Optional, if you have time:

- **Offline:** on A, airplane mode, finish another workout (it shows **רק במכשיר הזה** or
  **ממתין לסנכרון**), switch airplane mode off with the app open: it becomes **מסונכרן** without
  any action.
- **Revocation:** delete the token on GitHub, then press **סנכרן עכשיו**: the app disconnects with
  "האסימון כבר לא תקף…" and keeps the workouts as waiting. Create a new token afterwards.

### Programs (Batch 6): a checklist for after the merge

Nothing below has been run against the real repository or on a real phone. Use two devices as above.
Programs are small; the live repository will get a new directory `programs/`.

1. **Workout first.** Finish steps 1 to 10 above if you have not: a real workout reaches the
   repository and the second device (this has not been verified live yet).
2. **Create a program.** Programs → copy a template (or **תוכנית חדשה**), rename it, edit it, **שמור
   תוכנית**. While not connected the program shows **רק במכשיר הזה**.
3. **Upload.** Connect on A. Within seconds the program shows **מסונכרנת**. On GitHub,
   `programs/p-…/` holds `000001.json`, `000002.json`, … one file per save, each in a commit named
   `Add programs/…`.
4. **Download.** Connect on B: the program appears under **התוכניות שלי** with the same content.
5. **Independent choice.** Activate the program on A. B still shows ABC as active, and B's choice does
   not change A's.
6. **No duplicates.** Press **סנכרן עכשיו** several times on both devices and reload: no new commit
   and no new file appears.
7. **Offline.** On A: airplane mode, edit and save the program, reload (the edit is still there,
   **רק במכשיר הזה**), turn airplane mode off with the app open and connect: it uploads once.
8. **Conflict (optional).** Disconnect both (reload), rename the program differently on A and B, then
   connect B and afterwards A. A shows **התנגשות עם המאגר** with its own version visible. Choose
   **שמור את הגרסה שלי כתוכנית חדשה**: a second program appears and uploads; the repository's files
   from B are unchanged.
9. **On the phone itself:** drag an exercise by its handle (scrolling elsewhere on the card must
   still scroll the page), the arrow buttons, a superset, save and reload; Hebrew right-to-left
   layout of the editor on the narrowest screen you have. Dragging was tested with real touch events
   in Chromium emulation only.
10. **Edit a template (Batch 6.1).** On A: Programs → **ערוך תוכנית** on a template, change something,
    save. One program appears in the repository (`programs/p-…/000001.json`, with the template as
    its origin), the template's card shows **ערוכה**, and no second program is listed. Edit again:
    `000002.json`, still the same program. On B the same card shows the edited version after a
    synchronization. **שחזר את התבנית המקורית** on A adds one more file and nothing is deleted.
    If both devices edit the same template for the first time while offline, one upload is refused
    and the other device offers **שמור את הגרסה שלי כתוכנית חדשה** (step 8).
11. **Update safety.** The first start after the update keeps the history and an active workout (the
    update was simulated, not run on your phone). Images are downloaded again once (about 1.5 MB).

Report the result of each step (passed, or the exact message shown). If you finished a test workout
you do not want to keep, delete its file on GitHub; the local copy is then flagged **נמחק מהמאגר**
and stays on the device until the site data is cleared.
