# Architecture

This document describes the architecture as implemented and the boundaries that later batches must
respect. It is deliberately small: directories and abstractions are added only when a batch needs
them. Do not create empty placeholder folders.

## Repositories

| Repository                    | Visibility | Responsibility                                        |
| ----------------------------- | ---------- | ----------------------------------------------------- |
| `LIADN7/workout-tracker`      | Public     | Application code, tests, CI/CD and documentation      |
| `LIADN7/workout-tracker-data` | Private    | Workout data files only (future; not used in Batch 1) |

The application never needs the data repository for development, tests or builds. Production access
to it is a future, runtime-only concern (see [security.md](security.md)).

## Technology stack

| Concern            | Choice                          | Notes                                             |
| ------------------ | ------------------------------- | ------------------------------------------------- |
| UI                 | React 19, TypeScript (strict)   | TypeScript pinned to 6.0.x (see below)            |
| Build and dev      | Vite 8, npm                     | Base path `/workout-tracker/` in every mode       |
| Unit tests         | Vitest, jsdom, Testing Library  | `npm test`                                        |
| End-to-end tests   | Playwright (Chromium)           | Runs against the production build, desktop+mobile |
| Hosting            | GitHub Pages via GitHub Actions | Static files only; added in Sub-Batch 1.4         |
| Future local data  | IndexedDB                       | Not implemented in Batch 1                        |
| Future remote data | GitHub REST API (Contents API)  | Not implemented in Batch 1                        |

There is no external runtime infrastructure: no backend server, database, authentication service or
runtime CDN.

TypeScript is on the 6.0 line because `typescript-eslint` does not support TypeScript 7 yet.

## Source layout

```text
index.html            Entry point: semantics, metadata, #root and the module script only
public/               Static files copied as-is (favicon)
e2e/                  Playwright end-to-end tests (production build)
src/
  main.tsx            Imports global styles and mounts the app
  app/                Application composition: wires features into the shell, registers the worker
  components/         Presentational UI building blocks, no knowledge of workouts or data
  service-worker/     Offline application-shell worker (plain JS, runs in worker scope)
  styles/             Global CSS
  test/               Test setup shared by unit tests
tools/                Build-time tooling (Vite plugin that generates dist/sw.js)
docs/                 Architecture, roadmap, security and deployment documentation
```

Unit tests live next to the code they test (`*.test.ts(x)`).

## Layers and dependency rules

Only the layers marked **exists** are present today. The others are the agreed direction and are
created by the batch that first needs them.

| Layer                   | Location (planned)  | Status    | Responsibility                                              |
| ----------------------- | ------------------- | --------- | ----------------------------------------------------------- |
| Application composition | `src/app/`          | exists    | Mounting, wiring, top-level layout and navigation           |
| UI components           | `src/components/`   | exists    | Reusable presentational components                          |
| Styles                  | `src/styles/`       | exists    | Global CSS, design tokens                                   |
| Local assets            | `src/assets/`       | on demand | Bundled images/fonts (never external at runtime)            |
| Feature modules         | `src/features/<x>/` | Batch 3+  | Screens and logic for one capability (e.g. workout session) |
| Domain / business logic | `src/domain/`       | Batch 2+  | Pure TypeScript types and rules; no React, no I/O           |
| Data access             | `src/data/`         | Batch 4   | Local (IndexedDB) and remote storage behind interfaces      |
| Synchronization         | `src/sync/`         | Batch 4   | Serialized write queue, conflict handling                   |

Dependency direction (an arrow means "may import"):

```text
app  ->  features  ->  components
              |            |
              v            v
           domain      (styles)
              ^
              |
         data, sync
```

- `domain` imports nothing from React, the browser or other layers.
- `components` never import from `features`, `data` or `sync`.
- `features` use `domain` and call data access through interfaces; they never talk to `fetch` or
  IndexedDB directly.
- `data` and `sync` implement interfaces defined by `domain`/`features`, so storage can be replaced
  or faked in tests.
- `app` is the only place where concrete implementations are chosen and injected.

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
- Routing: none yet. When more than one screen exists, prefer a GitHub Pages-compatible approach
  (hash-based or state-based) over adding a routing library early.

## Testing strategy

- **Unit/component tests (Vitest + Testing Library, jsdom):** rendering, landmarks, mounting, and
  static checks of `index.html`.
- **End-to-end tests (Playwright):** run against `vite preview` of the production build, in a desktop
  and a mobile (Pixel 7) Chromium project. They verify base-path serving, absence of console and
  network errors, Hebrew/RTL behaviour, responsive layout and keyboard access.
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
  content with intended content. Future writes must therefore be serialized.
- The disposable smoke-test branch was deleted and `main` of the data repository is untouched.

## Future data architecture (direction only)

Nothing below is implemented in Batch 1.

- Workout sessions are stored as one JSON file each: `sessions/YYYY/MM/<unique-session-id>.json` in
  the private data repository.
- The browser keeps a local copy in IndexedDB (offline use) and synchronizes through the GitHub
  Contents API using a fine-grained PAT entered manually and held in memory for the session.
- Writes go through a single serialized queue; on HTTP 409/422 the stored content is compared with the
  intended content before retrying.
- Full data models arrive in Batch 2, workout tracking in Batch 3, persistence and synchronization in
  Batch 4.

## Feature boundaries

In scope for Batch 1: tooling, application shell, tests, CI/CD, GitHub Pages deployment and an offline
application shell. Out of scope until later batches: the exercise catalog, the ABC program, program
editing, data schemas, workout screens, weight/repetition tracking, rest timer, history,
authentication, persistence, synchronization and analytics.

The original single-file workout HTML is a functional and visual reference only. Its monolithic
structure, inline handlers, positional identifiers, embedded data and runtime image CDNs are
deliberately not carried over.
