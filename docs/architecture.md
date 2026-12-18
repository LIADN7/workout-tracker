# Architecture

This document describes the architecture as implemented and the boundaries that later work must
respect. It is deliberately small: directories and abstractions are added only when something needs
them.

Related: [data-format.md](data-format.md), [synchronization.md](synchronization.md),
[backup-and-recovery.md](backup-and-recovery.md), [security.md](security.md),
[deployment.md](deployment.md).

## Repositories

| Repository                    | Visibility | Responsibility                                    |
| ----------------------------- | ---------- | ------------------------------------------------- |
| `LIADN7/workout-tracker`      | Public     | Application code, tests, CI/CD and documentation  |
| `LIADN7/workout-tracker-data` | Private    | One JSON file per completed workout, nothing else |

The data repository is used only by the running app, with a token entered by the user. Development,
tests and builds never need it.

## Technology stack

| Concern          | Choice                                         | Notes                                               |
| ---------------- | ---------------------------------------------- | --------------------------------------------------- |
| UI               | React 19, TypeScript (strict)                  | React is the only runtime dependency                |
| Build and dev    | Vite 8, npm                                    | Base path `/workout-tracker/` in every mode         |
| Local data       | IndexedDB, used directly                       | The source of truth                                 |
| Remote data      | GitHub REST API                                | Optional                                            |
| Unit/integration | Vitest, jsdom, Testing Library, fake-indexeddb | `npm test`                                          |
| End-to-end       | Playwright (Chromium), axe                     | Runs against the production build, desktop + mobile |
| Hosting          | GitHub Pages via GitHub Actions                | Static files only; `deploy.yml`                     |

There is no external runtime infrastructure: no backend server, database, authentication service or
runtime CDN.

TypeScript is on the 6.0 line because `typescript-eslint` does not support TypeScript 7 yet.

## Source layout and layers

```text
index.html            Entry point: semantics, metadata, #root and the module script only
public/exercises/     Exercise illustrations (104 files, licences in docs/exercise-images.md)
src/
  main.tsx            Imports global styles and mounts the app
  app/                Composition root: creates the services, mounts the app, registers the worker
  features/           Screens: home, workout, history, settings, exercises, programs (library, editor);
                      shared/ holds what they have in common
  components/         Presentational building blocks without knowledge of workouts
  navigation/         Hash router
  application/        Services with state: active workout, rest timer, history, programs, backup
  sync/               Synchronization service
  auth/               Token held in memory
  domain/             Types, validation and rules; pure TypeScript. Interfaces of the stores
  content/            The exercise catalog and the four built-in program templates (ABC and three more)
  data/local/         IndexedDB implementations
  data/remote/        GitHub implementation
  platform/           Browser facilities: sound, persistent storage, file download
  service-worker/     Offline worker (plain JS, runs in worker scope)
  styles/             Global CSS
  test/               Test helpers, including the GitHub mock
e2e/                  Playwright tests
tools/                Build plugins: service worker, content security policy
```

Tests live next to the code they test (`*.test.ts(x)`).

```text
app ──> features ──> components
 │          │
 │          └──────> application, sync ──> domain <── content
 │                                           ▲
 └──> data (local, remote) ──────────────────┘
```

- `domain` imports no other layer, no React and no browser API. Program rules live here as pure
  functions: `programRevision` (envelope), `programLineage` (which revisions are the program and what
  may be uploaded), `programEditing` (every edit the editor makes), `programRestore` (backup),
  `workoutPlan`, `exerciseSearch`. It defines the interfaces
  (`ports.ts`, `remote.ts`, `sync.ts`) that `data` implements.
- `features` talk to services only, never to IndexedDB or `fetch`.
- `sync` additionally uses the token session from `auth` and the small observable from `application`.
- `app/createServices.ts` is the only place where implementations are chosen. Tests pass a fake
  clock, database name, sound and network there and use the real rest.
- ESLint enforces these directions (`layer(...)` in `eslint.config.js`).

## Main decisions

Batch 6 added the rows at the end of this table.

| Decision                                       | Reason                                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Services outside React                         | A workout, timer or upload must not depend on which screen is mounted. `useSyncExternalStore` reads them            |
| Types derived from decoders                    | Stored and remote data is untrusted; one definition serves as type and as validation                                |
| Every change is saved at once                  | There is no save button. Writes are queued and carry a revision, so two tabs cannot overwrite each other            |
| Outbox written with the workout                | One transaction: a completed workout cannot exist without being known as not synchronized                           |
| One immutable file per workout                 | No shared file, so devices never compete for one; every step can be repeated safely                                 |
| Compare content after 409/422                  | The status does not tell a lost answer from a conflict                                                              |
| Timer stores its end time                      | Background throttling, sleep and reloads cannot make it drift                                                       |
| Weight belongs to the exercise                 | Matches how people train; a set stores a weight only when it differs                                                |
| Suggestions are visibly not records            | A weight from last time becomes data only when a set is completed with it                                           |
| "Synchronized" needs proof                     | Only an upload, a read-back or a download marks a workout as synchronized; no record means waiting                  |
| Backup is a manual local file                  | Covers cleared browser storage without a server; restore only adds, never replaces                                  |
| Hash routing, about 60 lines                   | GitHub Pages has no rewrites; no library needed                                                                     |
| No state, database or sync library             | The needs are small and the behaviour must be fully understood and tested                                           |
| Personal programs are immutable revisions      | A save is one create-only file, like a workout: no update-in-place, no shared mutable file, history for free        |
| The program is a chain, not the highest number | Two devices that edit offline both create "revision 3"; only parent links tell which one a later revision continues |
| A revision is uploaded after its parent        | The repository can never hold a gap or a fork made by this app; conflicts stop everything behind them               |
| Conflicts are resolved by a copy               | Nothing is merged, overwritten or discarded; the user keeps the local version as a new program                      |
| Active program is per device                   | Needs no mutable shared file; a phone and a tablet may train different programs                                     |
| A workout copies its plan when it starts       | Editing, archiving or switching a program (or a conflict) cannot change a running workout                           |
| Explicit save in the editor                    | One revision per save keeps the repository small; a local draft protects unfinished work                            |
| Built-in templates are code                    | Always readable, never edited, validated at start-up like ABC                                                       |
| Muscle map is original artwork                 | Exercise drawings cannot be recoloured without breaking their licence terms; no third-party anatomy art needed      |
| Drag and drop with Pointer Events              | About 150 lines, tested with real mouse and touch input; the arrow buttons are the accessible path anyway           |

## HTML entry point

`index.html` contains document semantics (`lang="he"`, `dir="rtl"`), metadata, the `#root` mount
element and one module script reference. It contains no inline scripts, styles or event handlers, no
business logic, no data and no external resources. This is enforced by `src/indexHtml.test.ts`.

## UI baseline

- Hebrew interface, right-to-left, mobile first.
- CSS uses logical properties (`inline-size`, `margin-inline`, `inset-inline-start`, ...) so layout
  does not depend on writing direction.
- Semantic landmarks (banner, main, contentinfo), a skip link and visible focus styles.
- System font stack only. No runtime fonts, images or scripts from other origins.
- Touch targets are at least 44 × 44 px, and state is never shown by colour alone.
- Mixed Hebrew and Latin text is isolated (`<bdi>`, isolate characters), otherwise ranges such as
  8–12 would be displayed reversed.
- Screens have their own address (`#/workout`, `#/history/<id>`), so the back button works.

## Testing strategy

- **Domain tests:** rules, validation, statistics, the content of the programme and the illustrations.
- **Integration tests:** the real services on an in-memory IndexedDB. Synchronization runs against
  `src/test/fakeGitHub.ts`, a **mock** that follows the API behaviour verified in Batch 0 and can
  inject lost responses, failures and limits. They prove the app's rules, not the live API.
- **Component tests:** complete flows through the rendered app in jsdom.
- **End-to-end tests:** the production build in a desktop and a mobile (Pixel 7) Chromium: the whole
  journey from starting a workout to synchronizing after being offline, real offline reloads, axe,
  touch targets and overflow on every screen, console errors, and that the token reaches neither
  storage nor any other host. GitHub is mocked here too.
- `npm run verify` runs every check in order: format, lint, type check, unit tests, build and
  end-to-end tests.

## Continuous integration

- `.github/workflows/ci.yml`: one job named **Verify** (the stable status-check name for future branch
  protection). Triggers: pull requests to `main`, pushes to `main` and `batch/**`.
- Same checks as `npm run verify`, as separate steps, on `ubuntu-24.04` with Node from `.nvmrc`.
- `contents: read` permissions, no secrets, actions pinned to commit SHAs, per-ref concurrency
  (superseded runs are cancelled everywhere except `main`), failure diagnostics uploaded as an artifact.
- Deployment is a separate workflow (`deploy.yml`, triggered only by a successful CI run for a push
  to `main`); CI never deploys. See [deployment.md](deployment.md).
- Dependabot opens weekly PRs for npm and GitHub Actions. TypeScript minor/major and `@types/node`
  major updates are ignored on purpose (see pins above); nothing auto-merges.

## Verified Batch 0 findings

Validated through live tests before Batch 1:

- Both repositories exist and are reachable.
- A fine-grained PAT can be restricted to `workout-tracker-data` with Contents read/write; that token
  cannot write to `workout-tracker`.
- The GitHub Contents API supports create, read and update; UTF-8 Hebrew content is preserved.
- Updating with a stale SHA returns HTTP 409; creating an existing file without a SHA returns 422.
- Conditional GET requests with ETags work.
- Parallel writes can cause SHA conflicts, and duplicate/conflict handling requires comparing stored
  content with intended content. Writes are therefore serialized.
- The disposable smoke-test branch was deleted and `main` of the data repository is untouched.

## Reference material

The original single-file workout HTML is a functional and visual reference only. Its monolithic
structure, inline handlers, positional identifiers, embedded data and runtime image CDNs are
deliberately not carried over.
