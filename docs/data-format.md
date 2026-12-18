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
the specific name), currently version 3:

| Store              | Key          | Content                                                                      |
| ------------------ | ------------ | ---------------------------------------------------------------------------- |
| `drafts`           | `slot`       | The one active workout with a revision number                                |
| `sessions`         | `id`         | Completed workouts                                                           |
| `preferences`      | `key`        | Rest timer state                                                             |
| `outbox`           | `sessionId`  | Workouts that are not confirmed in the repository, with an issue code        |
| `remoteFiles`      | `path`       | Files seen in the repository: content hash and what became of them           |
| `syncMeta`         | `key`        | ETag and time of the last complete download                                  |
| `programRevisions` | `revisionId` | Immutable personal program revisions (version 3), indexed by program         |
| `programSync`      | `revisionId` | Per revision: upload issue, and the program it was set aside for (version 3) |

- Finishing a workout removes the draft, stores the session and adds the outbox entry in **one
  transaction**. Repeating it returns the stored workout and changes nothing.
- Saving, finishing and discarding a draft name the revision or workout they are based on. A window
  with outdated content cannot overwrite, finish or delete newer data; it shows the stored state.
- A workout without any synchronization record counts as _pending_, never as synchronized.
- Unreadable records are kept, counted and reported; they are not deleted.

**Changing the schema.** `src/data/local/database.ts` holds an ordered list of migrations. Released
ones are never edited; a change is a new entry at the end. `indexedDbWorkoutStore.test.ts` upgrades a
filled database from every earlier version and checks that the data survives.

## Personal programs

Source: `src/domain/programRevision.ts`, `programLineage.ts`, `programEditing.ts`, `workoutPlan.ts`. Built-in
templates are code and are never stored.

A personal program is a chain of **immutable revisions**. A revision is an envelope around the existing
program content:

```jsonc
{
  "schemaVersion": 1, // of this envelope. Not the revision number, not the content schema
  "programId": "p-0123456789ab", // p- and 12 hex digits, generated once, permanent
  "revision": 3, // 1, 2, 3 … saves of this program; equals program.version
  "revisionId": "…uuid v4…", // identity of this save
  "parentRevisionId": "…uuid…", // the save it continues; null only for revision 1
  "origin": { "templateId": "ab", "templateVersion": 1 }, // or null
  "archived": false, // archiving and restoring are revisions
  "savedAt": "2026-03-10T08:00:00.000Z",
  "program": {/* WorkoutProgram: schemaVersion 1, id = programId, version = revision, days… */},
}
```

**Personalized version of a template.** Editing a built-in template saves its edits in the personal
program whose id is `templateDerivativeId(templateId)`: `p-` and 12 hex digits computed from the
template id with two 32-bit FNV-1a hashes, so every device derives the same id. The function is
pinned by a test and must never change. Its first revision has the template as `origin`; there is no
other marker. Restoring the original is one more revision with the template's content. No schema
changed for this: a program is the same envelope and the id is an ordinary personal id.

**Group size.** An exercise group holds one to three exercises (`MAX_GROUP_EXERCISES`). The content
schema (`schemaVersion` 1) always allowed up to six and no stored program has more than two, so
nothing was migrated and older code reads programs with three-exercise supersets. A group with more
than three exercises is refused when reading, which keeps the whole revision as an unreadable record
(kept, counted, never rewritten).

The decoder rejects, among others: another program's content, a version that differs from the
revision number, a parent that does not fit the number, a day without exercises, and unknown
properties. A revision that names an exercise this app version does not know **is valid and is kept**;
the program is shown as "needs a newer app" and cannot be started, activated, copied or edited.
Newer envelope or content schemas are reported as unsupported, not as damaged.

**Which revision is the program.** Never the highest number. Two devices that edit offline both
create "revision 3", with different ids; a later "revision 4" of one of them continues only its own 3.
The program is therefore the chain that starts at revision 1 in which every revision names the one
before as its parent; where two revisions continue the same parent, the one the repository holds
wins, otherwise the older one. Anything else is kept and never adopted or uploaded: _diverged_ (device
only, branches off the chain), _incompatible_ (in the repository but not continuing the chain) or
_orphaned_ (history missing). It is a pure function of what the device holds, so the answer does not
depend on the order in which revisions arrived (`programLineage.test.ts`).

A save is accepted only if it continues the head that the same transaction reads (compare-and-set),
which is what keeps two tabs from forking a program.

**Other device-local records** (preference store, never synchronized): `activeProgram` (the chosen
program), `editorDraft:<programId>` (an unsaved edit) and `newProgramDrafts` (ids of programs that
exist only as a draft).

**An active workout** stores, next to the workout (not inside it), a _plan_: the rest advice of each
group and the program's notes of each slot, copied when the workout starts, plus the revision id. It
replaces the lookup of the current program that the first release did. A draft written by the first
release has no plan; it is recognised by program id and version (only ABC version 1 can be). The
completed workout and its schema are unchanged, and so are their paths.

### Upgrading the database (version 2 to 3)

Migration 3 only creates the two stores and their index; nothing that exists is read or changed. It is
tested by writing a database exactly as the released app does (workouts, an active draft, the upload
queue, known remote files, ETag, preferences), opening it with the new code, and in the browser by the
same in `e2e/upgrade.spec.ts`. One deliberate effect: the stored listing ETag is no longer trusted
(the bookkeeping version changed), so the first synchronization after the update lists the whole
repository once and also finds program files.

**Compatibility with the version that is live now.** After the upgrade the database is version 3. If
the previous version of the app ran again (a rolled back deployment, or a tab that was open before the
update), it cannot open version 3: the browser refuses with a version error and the old code shows its
error screen; no data is touched. An old tab that is open when the new version upgrades closes its
connection and works again after a reload. Rolling the deployment back therefore needs the owner to
accept that the old version cannot read this browser's data until the new one runs again; fixes go
forward. The old version also ignores program files in the repository (it lists `sessions/` only).

## Remote files

```text
LIADN7/workout-tracker-data (private, default branch)
├── sessions/YYYY/MM/<workout id>.json
└── programs/<program id>/<six digit revision>.json
```

- Program revisions: `programs/p-0123456789ab/000003.json`, the envelope above, same formatting rules
  as workouts. Created once, never updated, never deleted. The path is derived from the content and
  checked when a file is read: a file at a path that its content does not name is reported as
  unreadable.

- One file per completed workout: UTF-8 JSON as above, indented by two spaces, with a final newline.
- `YYYY/MM` comes from `localDate`. The path depends only on fields that never change, so every retry
  targets the same file.
- Files outside `sessions/` and `programs/`, and files that do not end in `.json`, are ignored.
- A file is accepted only if it validates **and** lies at the path that its own content implies.

**Backup files** wrap completed workouts in this format in a small versioned envelope; see
[backup-and-recovery.md](backup-and-recovery.md#file-format-backupversion-1).

**Changing the workout schema.** Increase `SESSION_SCHEMA_VERSION`, keep the old decoder and convert
old records when reading. A file with a newer version than the app knows is reported as "created by a
newer version", left untouched and examined again after an app update.
