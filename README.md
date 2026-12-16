# Workout Tracker

A small personal workout tracking web app. It is built incrementally in reviewed batches.

- Live site (after the first deployment, Sub-Batch 1.4): <https://liadn7.github.io/workout-tracker/>
- Application repository (this one): `LIADN7/workout-tracker` (public)
- Data repository: `LIADN7/workout-tracker-data` (private, not used yet and never required for development, tests or builds)

## Status

Batch 1 (foundation) is in progress. Only the development foundation exists so far
(Sub-Batch 1.1): the app is a placeholder page. There is no workout functionality yet.

## Stack

React, TypeScript (strict), Vite and npm. Vitest, Playwright, CI and GitHub Pages deployment are
added in later sub-batches of Batch 1.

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
npm run dev
```

The dev server prints its URL. The app is served under the production base path, so open
<http://localhost:5173/workout-tracker/>.

Use `npm ci` (not `npm install`) for a reproducible install from `package-lock.json`.

## Commands

| Command                | Purpose                                           |
| ---------------------- | ------------------------------------------------- |
| `npm run dev`          | Start the development server                      |
| `npm run build`        | Create a production build in `dist/`              |
| `npm run preview`      | Serve the production build locally                |
| `npm run lint`         | Run ESLint                                        |
| `npm run format:check` | Check formatting with Prettier (no changes)       |
| `npm run format`       | Apply Prettier formatting                         |
| `npm run typecheck`    | Run the TypeScript compiler without emitting      |
| `npm run verify`       | Format check, lint, type check and build together |

After `npm run build`, run `npm run preview` and open
<http://localhost:4173/workout-tracker/> to check the production build.

## Base path

The Vite `base` is `/workout-tracker/` for development, build and preview, matching the GitHub
Pages project URL. This keeps URL handling identical in every environment.

## Conventions

- All code, comments, identifiers, documentation and commit messages are in English.
- The application interface will be in Hebrew (RTL), introduced in Sub-Batch 1.2.
- Text files use UTF-8 and LF line endings (`.gitattributes`, `.editorconfig`).
- No secrets, tokens or credentials are ever committed. See `AGENTS.md`.

Contributor and agent workflow rules are in [AGENTS.md](AGENTS.md).
