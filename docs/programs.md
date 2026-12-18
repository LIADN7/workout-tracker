# Programs, templates and the program editor

How a user works with programs, and the rules behind it. Content of the templates:
[program-templates.md](program-templates.md). Storage: [data-format.md](data-format.md#personal-programs).
Synchronization: [synchronization.md](synchronization.md#personal-programs).

![Home with a personal program, program library, a template, the editor, exercise settings, a superset, dragging, the exercise picker, an exercise with its muscle map, and the filtered library (375 px wide, Chromium emulation, Batch 6)](screens-batch6.png)

## What the user can do

| Where                                        | What                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Home (**אימונים**)                           | Shows the active program, its days and a **החלף תוכנית** link. Starting a workout is here      |
| **תוכניות**                                  | Active program, personal programs, the four templates (editable), the archive, **תוכנית חדשה** |
| Template screen                              | Read the days and exercises, **עריכת תוכנית**, **הפעל תוכנית**, **שכפל לתוכנית אישית**         |
| Personal program screen                      | **עריכת תוכנית**, **שנה שם**, **העבר לארכיון** / **שחזר מהארכיון**, sync status and conflicts  |
| Editor                                       | Everything in the table below, then **שמור תוכנית**                                            |
| Settings → **ספריית תרגילים**, or the picker | The exercise library: search, filters by body area and equipment, details, muscle map          |

- **Templates are edited directly, and never changed.** ABC, AB, Full Body and Full Body A/B/C have
  **עריכת תוכנית** like any program. The template itself stays as it is in the app; the edits are
  saved as revisions of one **personalized version** of that template (see below). Duplicating still
  makes a separate personal program, and keeps the template's ids and records it as the origin.
- **Activating** a program is a choice of this device only. Another phone or browser has its own. A
  missing, archived or too-new chosen program falls back to ABC with a notice; the choice is kept.
- **Archiving** hides a program and never deletes anything; restoring is another revision. History
  stays.
- **A running workout** keeps the program it started with, whatever is edited, archived or activated
  meanwhile.

### Editing a built-in template

- **First save creates the personalized version, later saves reuse it.** Its program id is derived
  from the template id (`templateDerivativeId`, a fixed function pinned by a test), so a template has
  at most one personalized version on a device and on every device that synchronizes: it is an
  ordinary personal program (immutable revisions, sync, backup) whose first revision records the
  template as its origin. Opening the editor creates nothing, and leaving it unchanged asks nothing.
- **It stands for the template.** In the library the template's card shows the personalized version
  (with an **ערוכה** tag), activating the template activates it, and a template that was active stays
  active as the edited version after the first save. The active program is still a choice of this
  device only; only the id of the template, or of the program, is stored.
- **Restoring the original.** **שחזר את התבנית המקורית** (shown while the version differs from the
  template) asks for confirmation and then saves the template's content as the next revision: nothing
  is deleted and the program stays active. Earlier revisions stay in the chain (there is no screen
  to return to one, see the limits in the roadmap).
- **Archiving** is not offered for a personalized version; restoring the original does the job. If
  one is archived anyway (another device), the original template is shown and used again until it is
  restored from the archive.
- **Two devices that edit the same template offline** both create revision 1 of the same program;
  the second upload is refused (create-only files), the existing conflict handling keeps both and
  offers **שמור את הגרסה שלי כתוכנית חדשה**. Nothing is overwritten.
- Completed workouts and running workouts are unaffected, as for any program edit.

## The editor

| Action                   | How                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add, replace, remove     | **הוסף תרגיל**, **החלף**, **הסר**. The picker is the exercise library; replacing starts with the same body area selected, and the filter can be cleared                                                                                                                                                                    |
| Reorder                  | Drag the handle, or the arrow buttons, or the arrow keys on the handle                                                                                                                                                                                                                                                     |
| Superset (2 or 3)        | **קבץ עם התרגיל הבא לסופר־סט** / **קבץ עם הסופר־סט הבא** joins a group with the next one (any muscles, at most three exercises together); **צרף תרגיל לסופר־סט** adds one from the library; **העבר** moves an existing exercise into another group; **הוצא** takes one out without deleting it; **פרק סופר־סט** splits all |
| Sets and repetitions     | **הגדרות** of an exercise: sets, optional sets, repetitions from–to or "quality repetitions", seconds for held exercises                                                                                                                                                                                                   |
| Optional, per side, drop | The same panel. A drop set is a single exercise whose last required set is continued with less weight; it is never inside a superset                                                                                                                                                                                       |
| Days                     | **הוסף אימון**, rename the day, **מחק את האימון הזה**. Letters follow the order (A, B, C…)                                                                                                                                                                                                                                 |
| Undo                     | **בטל שינוי** steps back through the edits of this session                                                                                                                                                                                                                                                                 |
| Save                     | **שמור תוכנית** creates exactly one revision. Nothing is created by single edits                                                                                                                                                                                                                                           |

Rules that the editor enforces (in `src/domain/programEditing.ts`, with tests):

- A group has one, two or three exercises (`MAX_GROUP_EXERCISES`); more is refused by the editor and by
  the decoder. A group left with one exercise becomes a single exercise block, with no rest advice.
  Exercises keep their slot ids and settings when grouped, moved, extracted or split; the number of
  sets and the repetitions are never changed, and the exercises of one group may differ in both.
- A drop set is never joined, moved into or out of a superset: turn the drop off first.
- A day cannot be saved without an exercise; the editor says which day.
- Replacing an exercise gives its place a **new slot id**, keeps the number of sets and which are
  optional, keeps the target only if it fits (seconds for held exercises, repetitions for the rest),
  and clears notes and the per-side setting. Nothing recorded for the old exercise can be mistaken for
  the new one; the previous performance shown in a workout is looked up per exercise, not per slot.
- Ids of programs, days, groups, slots and sets are stable and generated; repeated instances of the
  same exercise have different slot ids.
- Day titles are free text (the first day of a new program is called "יום חדש"); the letter label is
  positional and snapshotted into workouts as before.

### Saving and losing nothing

- Until **שמור**, the edit lives in the editor and in a **draft on this device** (written shortly
  after each change and when the page is hidden). A reload or crash brings it back with a notice and
  a way to discard it. A draft is not a revision, is never uploaded and is not in a backup.
- Leaving with unsaved changes asks first for in-app links (**שמור והמשך**, **המשך לערוך**, or leave
  and keep the draft), and the browser's own prompt is used for closing or reloading the tab. The
  browser's Back button cannot be held back; the draft covers it.
- If the program changed meanwhile (another tab, a synchronization), saving is refused, nothing is
  overwritten, and the edit can be saved as a **new program**.
- A draft that was started from an older revision is never loaded over the newer program and never
  overwritten by the next autosave: it is parked under its own key, announced when the editor opens,
  and can be saved as a new program or deleted after a confirmation. Only the most recent parked
  draft of a program is kept. Throwing away a resumed draft, and deleting the draft of a program
  that was never saved, also ask first.
- A new program started with **תוכנית חדשה** exists only as a draft until its first save, and is listed
  in the library meanwhile.
- A save is shown as saved only after the IndexedDB transaction has committed.

### Dragging

Implemented with Pointer Events in `src/features/programs/editor/useReorder.ts`, no dependency
(lists have at most a dozen items; a library would add weight and the buttons are required for
accessibility anyway). Only the handle has `touch-action: none`, so the page still scrolls when a
finger starts anywhere else; the page scrolls by itself while the pointer rests near a screen edge.
The drop position is the number of other items whose middle is above the pointer; a marker shows it.
Tested with simulated events in Vitest, and with a real mouse and real touch events (through the
browser's debugging protocol) in Chromium for the desktop and the Pixel 7 profile. Not tested on a
physical phone: see the checklist in [synchronization.md](synchronization.md#live-test-for-the-owner).

## Exercise library

55 exercises: the 20 of the first release (ids, names, cues, load rules and pictures unchanged, pinned
by a golden test), 32 added in Batch 6, and leg press, face pull and hanging leg raise, which have no
drawing and are shown with text and the muscle map. Each has typed primary and secondary muscles,
equipment and a measure. Pictures and licences: [exercise-images.md](exercise-images.md). Hebrew
names and cues of the added exercises are drafts written for the owner's review.

The muscle map (`src/features/shared/MuscleMap.tsx`) is an original front and back illustration made
for this project. Primary muscles are solid, secondary ones hatched, and the same information is
written next to it, so colour is never the only signal. It is a simplified educational picture, not a
medical diagram. It uses no inline style, so the content security policy is unchanged.

### Known limits of the template editing

- A backup restore adds only revisions whose number is free. A device that already customized a
  template has revision 1 of the same personalized program, so a backup's edits of that template
  count as **conflicts** in the restore summary and are not imported (the backup file keeps them).
  Restore before customizing, or copy the program's content by hand.
- A device that never edited a template shows the edited version once it has synchronized, without a
  notice; its own choice of the active program (the template) is unchanged.
