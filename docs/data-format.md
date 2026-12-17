# Data format

How workouts are stored, locally and in the private repository. The types and validators in
`src/domain/session.ts`, `src/domain/program.ts` and `src/domain/common.ts` are the definition; this
page explains them.

## Principles

- **One validator per record.** TypeScript types are derived from runtime decoders, so a type cannot
  drift from its validation. Every value read from IndexedDB or GitHub passes a decoder; unknown
  fields, wrong types and out-of-range numbers are rejected.
- **`null` means "not recorded", never zero.** A missing weight or repetition count stays missing in
  storage, on screen and in comparisons. Completing a set says nothing about its repetitions.
- **Snapshots, not references.** A workout carries the names and prescriptions it was performed with
  and stays readable if the program or the catalog changes later.
- **Stable identifiers.** Exercises, groups, slots and sets have readable ids such as
  `machine-chest-press`. Nothing is identified by its position.
- **Completed workouts are immutable.** There is no edit or delete function.

## Completed workout (`schemaVersion: 1`)

```jsonc
{
  "schemaVersion": 1,
  "id": "5f0c8f8e-1c59-4d7e-9a53-0d7e0a1b2c3d", // UUID v4, created when the workout starts
  "program": { "id": "abc", "version": 1, "name": { "he": "…", "en": "…" } },
  "day": { "id": "a", "label": "A", "title": "…" },
  "startedAt": "2026-01-05T16:00:00.000Z", // UTC
  "localDate": "2026-01-05", // calendar date at the start, in timeZone
  "timeZone": "Asia/Jerusalem",
  "completedAt": "2026-01-05T16:50:00.000Z", // UTC, never before startedAt
  "groups": [
    {
      "id": "a1",
      "kind": "single", // "single" | "superset" | "drop-set"
      "exercises": [
        {
          "slotId": "machine-chest-press",
          "exerciseId": "machine-chest-press",
          "name": { "he": "…", "en": "Machine chest press" },
          "optional": false,
          "perSide": "none", // "none" | "side" | "leg"
          "skipped": false, // only optional exercises can be skipped
          "weight": { "kind": "external", "kg": 40 }, // applies to every set without an override
          "sets": [
            {
              "id": "set-1",
              "target": { "kind": "reps", "min": 8, "max": 12 },
              "optional": false,
              "drop": false,
              "completed": true,
              "weightOverride": null,
              "actualReps": null,
              "actualSeconds": null,
              "dropWeight": null, // the reduced-weight part of a drop set
              "dropReps": null,
            },
          ],
        },
      ],
    },
  ],
}
```

- **Weight:** `{ "kind": "external", "kg": > 0 … 1000 }`, `{ "kind": "bodyweight" }` or `null`.
- **Target:** `reps` with `min`/`max`, `quality-reps` (as many good ones as possible) or `duration`
  with `seconds`.
- A suggested weight becomes a record only if a set was completed while it was shown. Workouts never
  contain suggestions that were not used.

An unfinished workout (a draft) has the same structure plus a `suggestedWeight` per exercise and
without `completedAt`. Drafts stay on the device and are never uploaded.

## Local database

IndexedDB database `workout-tracker` (all GitHub Pages projects of one account share an origin, hence
the specific name), currently version 2:

| Store         | Key         | Content                                                               |
| ------------- | ----------- | --------------------------------------------------------------------- |
| `drafts`      | `slot`      | The one active workout with a revision number                         |
| `sessions`    | `id`        | Completed workouts                                                    |
| `preferences` | `key`       | Rest timer state                                                      |
| `outbox`      | `sessionId` | Workouts that are not confirmed in the repository, with an issue code |
| `remoteFiles` | `path`      | Files seen in the repository: content hash and what became of them    |
| `syncMeta`    | `key`       | ETag and time of the last complete download                           |

- Finishing a workout removes the draft, stores the session and adds the outbox entry in **one
  transaction**. Repeating it returns the stored workout and changes nothing.
- Saving, finishing and discarding a draft name the revision or workout they are based on. A window
  with outdated content cannot overwrite, finish or delete newer data; it shows the stored state.
- A workout without any synchronization record counts as _pending_, never as synchronized.
- Unreadable records are kept, counted and reported; they are not deleted.

**Changing the schema.** `src/data/local/database.ts` holds an ordered list of migrations. Released
ones are never edited; a change is a new entry at the end. `indexedDbWorkoutStore.test.ts` upgrades a
filled database from every earlier version and checks that the data survives.

## Remote files

```text
LIADN7/workout-tracker-data (private, default branch)
└── sessions/YYYY/MM/<workout id>.json
```

- One file per completed workout: UTF-8 JSON as above, indented by two spaces, with a final newline.
- `YYYY/MM` comes from `localDate`. The path depends only on fields that never change, so every retry
  targets the same file.
- Files outside `sessions/` and files that do not end in `.json` are ignored.
- A file is accepted only if it validates **and** lies at the path that its own content implies.

**Backup files** wrap completed workouts in this format in a small versioned envelope; see
[backup-and-recovery.md](backup-and-recovery.md#file-format-backupversion-1).

**Changing the workout schema.** Increase `SESSION_SCHEMA_VERSION`, keep the old decoder and convert
old records when reading. A file with a newer version than the app knows is reported as "created by a
newer version", left untouched and examined again after an app update.
