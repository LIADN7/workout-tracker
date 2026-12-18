# Roadmap

This is the maintained English roadmap. It supersedes the original Hebrew planning document, whose
batch numbering and some early decisions are outdated. Where the two conflict, this file and the
approved batch instructions win.

Product vision: a small personal workout tracker with a fixed ABC program, fast set tracking,
history and basic progress, usable offline and synchronized with a private GitHub repository.

## Batches

| Batch | Scope                                                                             | Status                    |
| ----- | --------------------------------------------------------------------------------- | ------------------------- |
| 0     | Readiness checks: repositories, PAT, Contents API behaviour                       | Complete                  |
| 1     | Foundation: tooling, architecture, shell, tests, CI/CD, Pages, offline shell      | Complete, merged and live |
| 2     | Exercise catalog with local images, fixed ABC program, data models                | Complete, merged and live |
| 3     | Workout tracking: sessions, sets, weights, repetitions, rest timer, local storage | Complete, merged and live |
| 4     | GitHub connection and synchronization, history, simple progress                   | Complete, merged and live |
| 5     | Production validation, reliability, UX polish, backup, authentication options     | Complete, merged (PR #3)  |
| 6     | Exercise library, program templates, personal programs, visual program editor     | Implemented, in review    |

Batch 6 adds program templates, personal programs and a program editor. The original ABC program is
unchanged and stays the default.

**Batch 6.1** (same branch and pull request) refined it after the owner's review: an expandable
**שרירים פעילים** section on every exercise card of a workout (primary and secondary muscles, from
the catalog), a reset button in the collapsed rest timer, supersets of two or three exercises, and
direct editing of the built-in templates through a personalized version with a way back to the
original. No schema changed and nothing is migrated; see [programs.md](programs.md),
[data-format.md](data-format.md#personal-programs) and
[synchronization.md](synchronization.md#personal-programs). Muscle data was audited against the
standard exercise references (ExRx and the like): one change, the barbell deadlift now lists the
quadriceps among its secondary muscles.

## Batches 2 to 4

Shared the branch `batch/02-04-workout-mvp`; merged as pull request #2 on 2026-12-17 and deployed.
Local storage was built in Batch 3 rather than 4, because drafts that survive a refresh need it.

## Batch 5

Branch `batch/05-validation-polish`, one pull request.

Done:

- Validated the deployed site (see [deployment.md](deployment.md#what-was-validated-and-where)).
- Fixed: a workout could be shown as synchronized without proof; the "skip" button of optional
  exercises was smaller than the touch minimum; timed set buttons had a name that did not match
  their visible text.
- Added a manual backup file and a restore that only adds workouts
  ([backup-and-recovery.md](backup-and-recovery.md)).
- Investigated authentication alternatives ([authentication-options.md](authentication-options.md))
  and, after the owner's approval, implemented option B: a token form that password managers can
  save and fill, and a token link pre-filled with GitHub's documented parameters. The token is
  still held in memory only.
- Persistence: the workout header says **נשמר במכשיר** only after IndexedDB has committed the
  latest change; leaving the workout screen and finishing wait for pending saves; the browser asks
  before closing during a write; write transactions request strict durability
  ([backup-and-recovery.md](backup-and-recovery.md#saving-the-active-workout)).

Open until the owner has done it:

- Review and merge the pull request.
- Run the [live test](synchronization.md#live-test-for-the-owner) with a real token. Until then,
  synchronization is verified against a mock only.
- Use the app on a real phone (Android and/or iPhone) during a real workout.
- Check on the phone that the password manager offers to save the token and fills it.

UX opportunities found in Batch 5, not implemented because they change how a workout is run:

- The rest timer always starts by hand and offers 1:00 by default, even where the program says
  90–120 s (the second superset of day B). It could start by itself after the last exercise of a
  superset, with that group's rest time.
- Completing a set does not move the screen on to the next exercise; on a phone this means
  scrolling between supersets.
- There is no way to see the workout's elapsed time during the workout.

Questions for the owner that do not block the MVP:

- The original page calls the second chest exercise "incline / shoulders" without saying which
  machine is meant. The wording is preserved.
- Pull-ups and the lat pulldown are one exercise in the original program. They stay together, which is
  why this exercise is never compared with earlier workouts.
- Whether a dumbbell weight means one dumbbell or both is not stated. The app records the number as
  entered.

## Batch 6

Branch `batch/06-workout-builder`, one pull request. Executed autonomously in five sub-batches on one
integration branch, each tested, reviewed, committed and pushed on its own; the pull request is for
the owner to review and merge.

| Sub-batch | Scope                                                                                                                 | Status                             |
| --------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 6.1       | 55 exercises with muscle and equipment data, 63 new drawings, original muscle map, exercise library                   | Implemented, tested locally        |
| 6.2       | Four immutable templates, personal programs as immutable revisions, IndexedDB v3, per-device active program, library  | Implemented, tested locally        |
| 6.3       | Visual program editor: replace, reorder by drag and by buttons, supersets, prescriptions, days, drafts, explicit save | Implemented, tested locally        |
| 6.4       | Program synchronization with parent-linked revisions and conflict handling, backup version 2                          | Implemented, tested against a mock |
| 6.5       | Integrated tests, manual UI review, upgrade simulation, review fixes, documentation                                   | Implemented, tested locally        |

What was decided and where it is documented:

- Design of programs, revisions and lineage: [data-format.md](data-format.md#personal-programs).
- Conflict rules and the owner's checklist: [synchronization.md](synchronization.md#personal-programs).
- What a user can do, and the editor: [programs.md](programs.md). Templates:
  [program-templates.md](program-templates.md). Pictures and licences: [exercise-images.md](exercise-images.md).

### Verified, and how

- Locally, with the whole suite (`npm run verify`): unit and integration tests, component tests, and
  Playwright end to end in a desktop and a Pixel 7 profile, including a real mouse drag and real touch
  events, axe, touch targets and overflow on the new screens, and an upgrade from browser data written
  the way the released app writes it.
- Synchronization and conflicts: against the **mock** of the GitHub API only.
- **Not verified:** the live repository (also not for workouts, see Batch 5), a physical phone, real
  Safari, a password manager, the deployed service worker update. The owner's checklist is in
  [synchronization.md](synchronization.md#programs-batch-6-a-checklist-for-after-the-merge).

### Known limitations and open points

- **Hebrew names and cues** of the 35 added exercises are drafts, as are the Hebrew texts of the new
  screens. The owner is asked to review them.
- AB day B has nine exercises, one optional (the reviewed proposal said "at most eight").
- Leg press, face pull and hanging leg raise have no drawing; Commons has no suitable line drawing.
  Five drawings differ slightly from the exercise and say so.
- Start and end pictures of six exercises could be swapped; both orders are defensible.
- Switching programs on a device never touches a running workout; the home screen simply shows the
  new program's days.
- Only the head of a program is edited. Older revisions are kept and readable by the app internally
  but there is no history screen, restore-to-revision or comparison.
- A conflict is resolved only by keeping the local version as a new program. There is no merge.
- Archived programs are never deleted from the device or the repository; there is no way to delete one.
- Dragging is implemented for vertical lists of a dozen items. Moving an exercise into another group
  of the same day has a button and a list of groups (no dragging between groups); moving one to
  another day is done with remove and add.
- Images are downloaded again once after this update (1.5 MB in all).
- Rolling back to the previous deployment needs the browser to run the new version once more: see
  [data-format.md](data-format.md#upgrading-the-database-version-2-to-3).
- The rest timer still starts by hand, as before.
- A synchronization run stops before it pulls if uploading a revision fails for a reason other than a
  conflict (for example a network error), as it already did for workouts. The next run starts again.
- A revision that would need a request body larger than the API accepts is reported as a conflict
  rather than as too large. The editor limits a day to 50 exercise groups, which keeps files far below that.
- Revisions that were set aside after a conflict stay in IndexedDB; only the copy made from them is
  visible, and no screen lists the set-aside intermediate revisions.
- After removing an exercise in the editor, keyboard focus is not moved to a neighbouring row: the
  button that had it is gone, so the browser falls back to the page. Moves keep focus on their button.
- Not included, as before: charts, editing or deleting workouts, background synchronization.

## Working method

- Integration branches (`batch/...`); no direct pushes to `main`.
- One central pull request per integration branch, merged only by the owner.
- Each step: inspect, plan, implement only that scope, test, review, commit, report.

## Notes on the original reference material

- The original single-file HTML app (ABC program in Hebrew, rest timer, `localStorage` persistence) is
  a functional and visual reference only and is not committed. Its program and instructions were
  transcribed in Batch 2; its code, its position-based identifiers and its image CDNs were not used.
- Data that the original page stored in `localStorage` is not imported.
