# Roadmap

This is the maintained English roadmap. It supersedes the original Hebrew planning document, whose
batch numbering and some early decisions are outdated. Where the two conflict, this file and the
approved batch instructions win.

Product vision: a small personal workout tracker with a fixed ABC program, fast set tracking,
history and basic progress, usable offline and synchronized with a private GitHub repository.

## Batches

| Batch | Scope                                                                        | Status      |
| ----- | ---------------------------------------------------------------------------- | ----------- |
| 0     | Readiness checks: repositories, PAT, Contents API behaviour                  | Complete    |
| 1     | Foundation: tooling, architecture, shell, tests, CI/CD, Pages, offline shell | In progress |
| 2     | Exercise catalog, fixed ABC program and full data models                     | Planned     |
| 3     | Workout tracking: sessions, sets, weights, repetitions, rest timer           | Planned     |
| 4     | Production persistence: IndexedDB, GitHub sync, history, progress            | Planned     |
| 5     | Final product validation and polish                                          | Planned     |

Program editing and custom programs are future features beyond Batch 5. The initial ABC program is
fixed.

## Batch 1 sub-batches

| Sub-batch | Scope                                                 | Status                                        |
| --------- | ----------------------------------------------------- | --------------------------------------------- |
| 1.1       | Development foundation (tooling, conventions, docs)   | Complete                                      |
| 1.2       | Architecture, Hebrew RTL application shell, tests     | Complete                                      |
| 1.3       | CI, quality gates, Dependabot                         | Complete                                      |
| 1.4       | GitHub Pages deployment and offline application shell | Implemented; live deployment not yet verified |

Batch 1 is only fully complete after the central pull request is merged by the owner and the live
GitHub Pages site (`https://liadn7.github.io/workout-tracker/`) has been verified.

## Working method

- One integration branch per batch (`batch/01-foundation`); no direct pushes to `main`.
- One reviewed commit per sub-batch; one central pull request per batch, merged only by the owner.
- Each sub-batch: inspect, plan, implement only that scope, test, review, commit, report.

## Notes on the original reference material

- The original single-file HTML app (ABC program in Hebrew, rest timer, `localStorage` persistence)
  is a functional and visual reference only. It is not committed and its logic is not migrated in
  Batch 1.
- Differences noted between the references and the approved instructions: the roadmap puts the data
  model in Batch 1 and program editing in Batch 2 (now Batch 2 data models, editing later); it leaves
  repository visibility open (now: app public, data private); and it marks Batch 0 as unverified (now
  complete). The original app loads exercise images from public CDNs at runtime, which conflicts with
  the no-runtime-CDN rule, and it identifies exercises by array position; both must be redesigned
  when the catalog is migrated in Batch 2.
