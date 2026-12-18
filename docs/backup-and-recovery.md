# Backup and recovery

Workouts are stored in the browser (IndexedDB) first. Synchronized workouts also exist as files in
the private repository. Everything else is lost when the browser's data for the site is deleted.

## What can lose data

| Event                                                      | Synchronized workouts | Not synchronized workouts | Active workout |
| ---------------------------------------------------------- | --------------------- | ------------------------- | -------------- |
| Page reload, crash, closed tab, app update                 | Kept                  | Kept                      | Kept (\*)      |
| Clearing the site data or the browser's storage            | In the repository     | **Lost** without a backup | **Lost**       |
| Safari removing data of a site unused for about seven days | In the repository     | **Lost** without a backup | **Lost**       |
| Private/incognito window closed                            | In the repository     | **Lost** without a backup | **Lost**       |
| Lost or broken phone                                       | In the repository     | **Lost** without a backup | **Lost**       |
| A file deleted in the repository                           | Local copy kept       | –                         | –              |

(\*) Except a change made in the few milliseconds before the page ends, see below.

### Saving the active workout

Every change is shown at once and written to IndexedDB right away, one save at a time; changes that
arrive during a save are written together by the next one, so quick consecutive edits all end up
stored. Write transactions ask for strict durability, so a write counts as done only once the
browser reports it on disk (browsers without that option ignore it).

- **Status:** the workout header shows **נשמר במכשיר** only after the transaction with the latest
  change has committed. While a save takes longer than 400 ms it shows **שומר…**; if it fails it
  shows **לא נשמר** with an error that says not to close the page. The next change, or leaving the
  screen, retries the save.
- **Finishing** waits for every pending save and stores the workout as it is on screen.
- **Leaving the workout screen** with the back link waits for pending saves. If the change still
  cannot be stored, the screen stays, with the error, instead of leaving it behind.
- **Closing or reloading** while a workout change or a timer change is being written makes the
  browser ask for confirmation (the `beforeunload` prompt). The listener exists only during such a
  write.

**What cannot be prevented.** A write is lost if the page is ended before IndexedDB has committed
it, which normally takes a few milliseconds:

- the phone or the browser killing the page (low memory, swiping the app away, a crash, the battery
  running out); no page code runs then;
- a reload or close where the browser does not show the prompt: mobile browsers often skip it
  (Safari on iOS does not support it), and desktop browsers show it only after the user has
  interacted with the page.

Only the very last change can be affected, and the screen never shows **נשמר במכשיר** for it. A
completed workout is written in one transaction together with its synchronization record, so it is
either stored completely or not at all; in the second case the stored draft is still active and can
be finished again. The rest timer is a convenience: losing its last change resets it to the
previous state, nothing more. These behaviours are covered by unit tests that hold storage writes
until released, not by timing.

The app asks the browser for persistent storage when the first workout starts; browsers may
refuse. Workouts reach the repository only while the app is open and connected.

## Manual backup (Batch 5; personal programs added in Batch 6)

Settings → **גיבוי ושחזור** → **הורדת קובץ גיבוי** saves `workout-tracker-backup-YYYY-MM-DD.json`
through the browser's normal download.

- **Contains:** every completed workout on this device, including workouts that are not synchronized
  yet, with their stable ids and exact content, plus which of them were not synchronized when the
  file was made. Since version 2 also every revision of every personal program (archived programs
  included, with their stable program and revision ids), and which revisions were not synchronized.
  Revisions that were set aside after a conflict are left out: their work lives on in the program
  that was made from it.
- **Does not contain:** the access token, settings, the choice of the active program, the rest
  timer, synchronization bookkeeping, the unfinished workout or an unsaved editor draft. A test checks that a file made while connected contains no token.
- **Sends nothing:** the file is created in memory and downloaded from a local object URL. No
  request is made.
- **Privacy:** the file holds the workout history in plain text. Keep it where you would keep the
  data repository itself.

### File format (`backupVersion: 2`)

```jsonc
{
  "format": "workout-tracker-backup",
  "backupVersion": 2,
  "createdAt": "2026-12-17T18:00:00.000Z", // UTC
  "contents": "Completed workouts and personal program revisions stored on this device, …",
  "sessionSchemaVersion": 1, // schema of the workouts below (data-format.md)
  "programRevisionSchemaVersion": 1, // schema of the revisions below
  "counts": {
    "sessions": 2,
    "notSynchronized": 1,
    "programs": 1,
    "programRevisions": 3,
    "programRevisionsNotSynchronized": 1,
  },
  "notSynchronized": ["…workout id…"],
  "sessions": [/* completed workouts exactly as in data-format.md, newest first */],
  "programRevisionsNotSynchronized": ["…revision id…"],
  "programs": [/* program revisions exactly as in data-format.md, by program and number */],
}
```

`src/domain/backup.ts` is the definition. **Compatibility:** version 1 files (workouts only, written by
Batch 5) are still read: they restore workouts and no programs. A file of a newer version than the
app knows is refused as a whole. The Batch 5 app refuses a version 2 file explicitly ("created by a
newer version") instead of silently ignoring its programs. A future change of the envelope
increases `backupVersion`; the reader must keep accepting versions 1 and 2.

## Restore (Batch 5; personal programs added in Batch 6)

Settings → **שחזור מקובץ** → choose a backup file.

1. **Validation, nothing changed yet.** The file must be a backup of this app (`format`) of a
   version it knows. Each workout is validated on its own with the same decoder as local and remote
   data; damaged entries and workouts from a newer app version are counted and skipped.
2. **Preview.** The app shows how many workouts are new, already present with identical content,
   present with different content, invalid or too new.
3. **Restore on confirmation.** Only new workouts are added, all in one IndexedDB transaction, and
   then the new program revisions in another (rules below).
   - Identical workouts are skipped, so restoring the same file twice creates no duplicate.
   - A workout whose id exists locally with different content is **not** changed; it is reported.
     The same applies to an unreadable local record with that id.
   - Nothing is ever deleted or replaced, locally or remotely.
4. **Synchronization.** Restored workouts are queued like newly completed ones. When the app is
   connected they are uploaded with the normal rules: a file that already exists with the same
   content is recognised as synchronized, one with different content is flagged as a conflict.
   Restoring therefore never creates a duplicate file in the repository.

### Restoring program revisions

`planProgramRestore` (`src/domain/programRestore.ts`) decides, and the same plan is shown in the
preview and applied in the transaction. Histories are never merged:

- a revision whose id is already here with the same content is **identical** and skipped, so a file
  can be restored twice;
- the same id with other content, or another revision at a number that is already taken in that
  program (including a second first revision), is a **conflict**: the local revision stays, the
  backup's is not added and the preview says so;
- a revision whose parent is not known (here or earlier in the file), for example the descendant of
  a conflicting one, is **unlinked** and not added;
- everything else is added, parents first. Revisions added from a file continue a local chain if they
  follow its head; they never replace or reorder anything.

Restored revisions are **not** marked as synchronized. They wait like any new revision; when
connected, a revision that the repository already holds with identical content is recognised as
synchronized by the normal read-back, and no second file is created. Archive state travels inside the
revisions, so an archived program is restored archived.

Tests: `src/domain/backup.test.ts` (format, validation), `src/application/backupService.test.ts`
(recovery after cleared storage, repeated restore, conflicts, upload once against the GitHub
mock), `src/application/programBackup.test.ts` and `src/domain/programRestore.test.ts` (programs: round
trip with stable ids, archive state, nothing marked synchronized, repeated restore, clashing histories,
version 1 and newer files) and `e2e/backup.spec.ts` (real download under the production CSP, restore into an empty
browser profile, accessibility of the preview).

## Recovery paths

| Situation                                        | Recovery                                                               |
| ------------------------------------------------ | ---------------------------------------------------------------------- |
| Browser data cleared, workouts were synchronized | Connect with the token: the history is downloaded again                |
| Browser data cleared, a backup file exists       | Restore the file; connect to upload anything that was not synchronized |
| New phone or second browser                      | Connect (synchronized workouts) and/or restore a backup file           |
| Moving the app to another origin (custom domain) | Backup on the old address, restore on the new one                      |

## Remaining gaps

- No automatic or scheduled backup: the browser cannot write files without a user action, and
  there is no server.
- The unfinished workout and unsaved program drafts are not part of the backup.
- No merge or edit tool for conflicts; resolve them in the repository, as described in
  [synchronization.md](synchronization.md#conflict-rules).
- Download and file selection were tested in desktop and Pixel 7 emulation of Chromium, not on a
  physical Android phone or iPhone. iOS Safari saves downloads to the Files app.
