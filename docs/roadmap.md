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
| 5     | Production validation, reliability, UX polish, backup, authentication options     | Implemented, in review    |

Program editing and custom programs are future features beyond Batch 5. The initial ABC program is
fixed.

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

## Working method

- Integration branches (`batch/...`); no direct pushes to `main`.
- One central pull request per integration branch, merged only by the owner.
- Each step: inspect, plan, implement only that scope, test, review, commit, report.

## Notes on the original reference material

- The original single-file HTML app (ABC program in Hebrew, rest timer, `localStorage` persistence) is
  a functional and visual reference only and is not committed. Its program and instructions were
  transcribed in Batch 2; its code, its position-based identifiers and its image CDNs were not used.
- Data that the original page stored in `localStorage` is not imported.
