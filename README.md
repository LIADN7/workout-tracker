# Workout Tracker

A small personal workout tracking web app. It is built incrementally in reviewed batches.

- Live site (after the first deployment, Sub-Batch 1.4): <https://liadn7.github.io/workout-tracker/>
- Application repository (this one): `LIADN7/workout-tracker` (public)
- Data repository: `LIADN7/workout-tracker-data` (private, not used yet and never required for development, tests or builds)

## Status

Batch 1 (foundation) is in progress. The development environment, a minimal Hebrew RTL application
shell, the unit and end-to-end test setup and GitHub Actions CI exist (Sub-Batches 1.1 to 1.3).
GitHub Pages deployment and the offline shell follow in Sub-Batch 1.4. There is no workout
functionality yet.

## Stack

React, TypeScript (strict), Vite and npm; Vitest and Testing Library for unit tests; Playwright for
end-to-end tests against the production build.

## Documentation

- [docs/architecture.md](docs/architecture.md): stack, source layout, layer boundaries, future data direction
- [docs/roadmap.md](docs/roadmap.md): batches and current status
- [docs/security.md](docs/security.md): no-secrets policy, authentication decision, merge policy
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
| `npm test`             | Run the Vitest unit tests once                     |
| `npm run test:watch`   | Run Vitest in watch mode                           |
| `npm run test:e2e`     | Run Playwright tests against `dist/` (build first) |
| `npm run verify`       | Every check above, in order                        |

After `npm run build`, run `npm run preview` and open
<http://localhost:4173/workout-tracker/> to check the production build.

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
- The workflow does not deploy anything. Deployment is a separate workflow added in Sub-Batch 1.4.

## Base path

The Vite `base` is `/workout-tracker/` for development, build and preview, matching the GitHub
Pages project URL. This keeps URL handling identical in every environment.

## Conventions

- All code, comments, identifiers, documentation and commit messages are in English.
- The application interface will be in Hebrew (RTL), introduced in Sub-Batch 1.2.
- Text files use UTF-8 and LF line endings (`.gitattributes`, `.editorconfig`).
- No secrets, tokens or credentials are ever committed. See `AGENTS.md`.

Contributor and agent workflow rules are in [AGENTS.md](AGENTS.md).
