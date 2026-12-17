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
| 2     | Exercise catalog with local images, fixed ABC program, data models                | Implemented, in review    |
| 3     | Workout tracking: sessions, sets, weights, repetitions, rest timer, local storage | Implemented, in review    |
| 4     | GitHub connection and synchronization, history, simple progress                   | Implemented, in review    |
| 5     | Final product validation and polish                                               | Planned                   |

Program editing and custom programs are future features beyond Batch 5. The initial ABC program is
fixed.

## Batches 2 to 4

They share the branch `batch/02-04-workout-mvp` and one pull request, with one commit per batch.
Local storage was built in Batch 3 rather than 4, because drafts that survive a refresh need it.

Open until the owner has done it:

- Review and merge the pull request.
- Run the [first live test](synchronization.md#first-live-test) with a real token. Until then,
  synchronization is verified against a mock only.
- Use the app on a real phone during a real workout.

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
