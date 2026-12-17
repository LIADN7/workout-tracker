# Backup and recovery

Workouts are stored in the browser (IndexedDB) first. Synchronized workouts also exist as files in
the private repository. Everything else is lost when the browser's data for the site is deleted.

## What can lose data

| Event                                                      | Synchronized workouts | Not synchronized workouts | Active workout |
| ---------------------------------------------------------- | --------------------- | ------------------------- | -------------- |
| Page reload, crash, closed tab, app update                 | Kept                  | Kept                      | Kept           |
| Clearing the site data or the browser's storage            | In the repository     | **Lost** without a backup | **Lost**       |
| Safari removing data of a site unused for about seven days | In the repository     | **Lost** without a backup | **Lost**       |
| Private/incognito window closed                            | In the repository     | **Lost** without a backup | **Lost**       |
| Lost or broken phone                                       | In the repository     | **Lost** without a backup | **Lost**       |
| A file deleted in the repository                           | Local copy kept       | –                         | –              |

Every change is saved within milliseconds, but asynchronously: an edit made in the instant before
the page is killed (reload, closing the tab, the phone ending the app) can be lost. Once the next
screen update has happened it is stored.

The app asks the browser for persistent storage when the first workout starts; browsers may
refuse. Workouts reach the repository only while the app is open and connected.

## Manual backup (implemented in Batch 5)

Settings → **גיבוי ושחזור** → **הורדת קובץ גיבוי** saves `workout-tracker-backup-YYYY-MM-DD.json`
through the browser's normal download.

- **Contains:** every completed workout on this device, including workouts that are not synchronized
  yet, with their stable ids and exact content, plus which of them were not synchronized when the
  file was made.
- **Does not contain:** the access token, settings, the rest timer, synchronization bookkeeping or
  the unfinished workout. A test checks that a file made while connected contains no token.
- **Sends nothing:** the file is created in memory and downloaded from a local object URL. No
  request is made.
- **Privacy:** the file holds the workout history in plain text. Keep it where you would keep the
  data repository itself.

### File format (`backupVersion: 1`)

```jsonc
{
  "format": "workout-tracker-backup",
  "backupVersion": 1,
  "createdAt": "2026-12-17T18:00:00.000Z", // UTC
  "contents": "Completed workouts stored on this device, including workouts that are not synchronized yet. No access token, no settings and no unfinished workout.",
  "sessionSchemaVersion": 1, // schema of the workouts below (data-format.md)
  "counts": { "sessions": 2, "notSynchronized": 1 },
  "notSynchronized": ["…workout id…"],
  "sessions": [/* completed workouts exactly as in data-format.md, newest first */],
}
```

`src/domain/backup.ts` is the definition. A future change of the envelope increases
`backupVersion`; the reader must keep accepting version 1.

## Restore (implemented in Batch 5)

Settings → **שחזור מקובץ** → choose a backup file.

1. **Validation, nothing changed yet.** The file must be a backup of this app (`format`) of a
   version it knows. Each workout is validated on its own with the same decoder as local and remote
   data; damaged entries and workouts from a newer app version are counted and skipped.
2. **Preview.** The app shows how many workouts are new, already present with identical content,
   present with different content, invalid or too new.
3. **Restore on confirmation.** Only new workouts are added, all in one IndexedDB transaction.
   - Identical workouts are skipped, so restoring the same file twice creates no duplicate.
   - A workout whose id exists locally with different content is **not** changed; it is reported.
     The same applies to an unreadable local record with that id.
   - Nothing is ever deleted or replaced, locally or remotely.
4. **Synchronization.** Restored workouts are queued like newly completed ones. When the app is
   connected they are uploaded with the normal rules: a file that already exists with the same
   content is recognised as synchronized, one with different content is flagged as a conflict.
   Restoring therefore never creates a duplicate file in the repository.

Tests: `src/domain/backup.test.ts` (format, validation), `src/application/backupService.test.ts`
(recovery after cleared storage, repeated restore, conflicts, upload once against the GitHub
mock) and `e2e/backup.spec.ts` (real download under the production CSP, restore into an empty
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
- The unfinished workout is not part of the backup.
- No merge or edit tool for conflicts; resolve them in the repository, as described in
  [synchronization.md](synchronization.md#conflict-rules).
- Download and file selection were tested in desktop and Pixel 7 emulation of Chromium, not on a
  physical Android phone or iPhone. iOS Safari saves downloads to the Files app.
