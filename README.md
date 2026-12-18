# Workout Tracker

A small personal web app for a fixed ABC strength programme: Hebrew, right-to-left, made for a phone
in one hand at the gym. It works offline, needs no account, and can synchronize with a private
GitHub repository.

- Live site, deployed from `main`: <https://liadn7.github.io/workout-tracker/>
- Application repository (this one): `LIADN7/workout-tracker` (public)
- Data repository: `LIADN7/workout-tracker-data` (private; never needed for development, tests or
  builds)

![Home, active workout, exercise instructions with the rest timer, details per set, and settings](docs/screens.png)

## Status

Batches 1 to 5 (foundation, programme, workout experience, storage and synchronization, production
validation, backup and restore, save status, password-manager-friendly token form) are merged and
live. Batch 6 (exercise library, program templates, personal programs and a visual program editor) is
on `batch/06-workout-builder` and waits for the owner's review. Synchronization is tested
against a mock of the GitHub API only; the first run against the real repository is a
[manual step for the owner](docs/synchronization.md#live-test-for-the-owner). Details:
[docs/roadmap.md](docs/roadmap.md).

## What it does

- **Exercises:** a library of 55 exercises with Hebrew and English names, instructions, locally stored
  illustrations, muscle and equipment data and a front and back muscle map; search and filters.
- **Programs:** four built-in templates (ABC unchanged, AB, Full Body, Full Body A/B/C) that cannot be
  edited, personal copies or new programs built in a visual editor (add, replace, reorder by dragging,
  supersets, sets and repetitions), archived instead of deleted. The active program is chosen per
  device. See [docs/programs.md](docs/programs.md).
- **Workout:** one weight per exercise for all sets (with the last used weight as a suggestion), one
  tap per completed set, optional weight and repetitions per set, supersets, drop sets, timed and
  optional sets. An unfinished workout survives a refresh or a crash.
- **Rest timer:** started by hand, one for the whole workout, ±15 seconds, presets, sound.
- **History and progress:** all completed workouts with details, and a cautious comparison with the
  previous performance of the same exercise.
- **Synchronization (optional):** one immutable JSON file per workout and per saved program revision in
  the private repository; conflicts between devices keep both versions.
- **Backup:** a JSON file with every completed workout and personal program, and a restore that only
  adds what is missing.

Needs a current browser: Chrome or Edge 116, Firefox 124, Safari or iOS 17.4, or newer. Automated
tests run in Chromium. The live site was also checked once with Playwright's Firefox and WebKit
engines (desktop and iPhone emulation); real Safari and real phones have not been tested.

Not included: editing or deleting completed workouts, merging program versions, charts, background
synchronization.

## Stack

React, TypeScript (strict), Vite and npm; Vitest and Testing Library for unit and
integration tests; Playwright and axe for end-to-end tests against the production build. React is the
only runtime dependency.

## Documentation

- [docs/architecture.md](docs/architecture.md): stack, source layout, layers and main decisions
- [docs/data-format.md](docs/data-format.md): workout and program schemas, local database, remote files
- [docs/programs.md](docs/programs.md): using programs and the editor; the rules behind them
- [docs/program-templates.md](docs/program-templates.md): the content of the four templates, for review
- [docs/synchronization.md](docs/synchronization.md): creating a token, connecting, sync and conflict
  rules, offline use, limitations
- [docs/deployment.md](docs/deployment.md): Pages deployment, service worker, repository settings
- [docs/exercise-images.md](docs/exercise-images.md): source and licence of every illustration
- [docs/roadmap.md](docs/roadmap.md): batches and current status
- [docs/backup-and-recovery.md](docs/backup-and-recovery.md): what can lose data, backup file,
  restore rules
- [docs/security.md](docs/security.md): no-secrets policy, authentication decision, merge policy
- [docs/authentication-options.md](docs/authentication-options.md): alternatives to entering the
  token after every reload (option B implemented, the others not)
- [AGENTS.md](AGENTS.md): rules for agents and contributors

## Requirements

- Node.js 24 LTS (see `.nvmrc`; npm enforces `engines` through `.npmrc`).
- npm (bundled with Node.js).
- Git.

Works on Windows, macOS and Linux. All scripts are plain npm scripts with no shell-specific syntax.

TypeScript is pinned to the 6.0 line (`~6.0.3`) because `typescript-eslint` does not support
TypeScript 7 yet. Revisit this when `typescript-eslint` adds support.

## Getting started

```powershell
npm ci
npx playwright install chromium
npm run dev
```

`npx playwright install chromium` downloads the test browser once; it is only needed for the
end-to-end tests.

The dev server prints its URL. The app is served under the production base path, so open
<http://localhost:5173/workout-tracker/>.

Use `npm ci` (not `npm install`) for a reproducible install from `package-lock.json`.

## Commands

| Command                | Purpose                                            |
| ---------------------- | -------------------------------------------------- |
| `npm run dev`          | Start the development server                       |
| `npm run build`        | Create a production build in `dist/`               |
| `npm run preview`      | Serve the production build locally                 |
| `npm run lint`         | Run ESLint                                         |
| `npm run format:check` | Check formatting with Prettier (no changes)        |
| `npm run format`       | Apply Prettier formatting                          |
| `npm run typecheck`    | Run the TypeScript compiler without emitting       |
| `npm test`             | Run the Vitest unit and integration tests once     |
| `npm run test:watch`   | Run Vitest in watch mode                           |
| `npm run test:e2e`     | Run Playwright tests against `dist/` (build first) |
| `npm run verify`       | Every check above, in order                        |

After `npm run build`, run `npm run preview` and open
<http://localhost:4173/workout-tracker/> to check the production build. Stop the preview before
running the end-to-end tests; they start their own.

To try the app on a phone in the same network, use `npm run preview -- --host`. Offline use and
synchronization need HTTPS or `localhost`, so test those on the live site or on the computer.

## Continuous integration

`.github/workflows/ci.yml` runs one job, **Verify**, on pull requests to `main` and on pushes to
`main` and `batch/**` branches. It runs the same steps as `npm run verify`, one step each, so a
failure points at the exact check: `npm ci`, format check, ESLint, type check, Vitest, production
build and Playwright against that build. Playwright reports and traces are uploaded as an artifact
when the job fails.

- Permissions are `contents: read`; the workflow uses no secrets and never touches the data repository.
- Third-party actions are pinned to full commit SHAs (version noted in a comment).
- Dependabot (`.github/dependabot.yml`) proposes weekly npm and GitHub Actions updates as pull
  requests. Nothing is merged automatically.
- The workflow does not deploy anything. `.github/workflows/deploy.yml` is a separate workflow that
  publishes to GitHub Pages only after CI succeeded for a push to `main`.

## Offline use

In production builds a small service worker (`src/service-worker/sw.js`, scope `/workout-tracker/`)
caches the application and, separately, the illustrations. It never touches API requests or
credentials and is not registered by the dev server. Workouts are stored in IndexedDB. Details:
[docs/deployment.md](docs/deployment.md) and [docs/synchronization.md](docs/synchronization.md).

## Base path

The Vite `base` is `/workout-tracker/` for development, build and preview, matching the GitHub
Pages project URL. This keeps URL handling identical in every environment.

## Conventions

- All code, comments, identifiers, documentation and commit messages are in English.
- The application interface is in Hebrew (RTL).
- Text files use UTF-8 and LF line endings (`.gitattributes`, `.editorconfig`).
- No secrets, tokens or credentials are ever committed. See `AGENTS.md`.

Contributor and agent workflow rules are in [AGENTS.md](AGENTS.md).
