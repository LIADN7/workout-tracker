# AGENTS.md

Rules for AI coding agents and human contributors working in this repository.
Read this file and `README.md` before changing anything.

## Project summary

Workout Tracker is a small personal web app (React, TypeScript, Vite, npm) deployed to GitHub Pages.
It is built in sequential, human-approved batches. The product is intentionally small: do not add
features, abstractions or dependencies that the current batch does not require.

## Repositories

| Repository                    | Visibility | Purpose                            |
| ----------------------------- | ---------- | ---------------------------------- |
| `LIADN7/workout-tracker`      | Public     | Application code (this repository) |
| `LIADN7/workout-tracker-data` | Private    | Workout data (JSON files)          |

- Application work happens only in this repository.
- Do not read or modify the private data repository unless the owner explicitly asks for it. Tests use
  the mock in `src/test/fakeGitHub.ts`, never the real API.
- Development, tests and builds must never need credentials or access to the data repository.

## Workflow

Work is organised into batches on an integration branch (`batch/...`), each ending in one central pull
request. Batches 1 to 5 are merged. Batch 6 is on `batch/06-workout-builder`. See
`docs/roadmap.md` for the current status.

For every batch or sub-batch:

1. Inspect the current state, then state the scope and plan.
2. Implement only the approved scope.
3. Run the automated checks and validate manually where applicable.
4. Review the change for unnecessary complexity, regressions and security issues; fix what you find.
5. Commit to the batch branch and push only the batch branch.
6. Report the results, then stop and wait for explicit human approval, unless the owner has already
   approved the next step.

Do not silently expand scope. Functionality that belongs to a later batch must not be introduced early.

## Git rules

- Never push to `main`. Never force-push or rewrite shared history.
- **Agents never merge pull requests.** Only the human owner merges. An agent may open a pull request
  only after the owner approves it, and never merges it.
- Commits use the GitHub noreply identity configured locally in this repository. Do not change global
  Git configuration.
- Commit messages are in English, imperative mood, and describe why as well as what.

## No-secrets policy

- Never commit tokens, passwords, API keys, private keys, `.env` files or any credential.
- Never print, log or store credentials in documentation, tests, fixtures or CI output.
- The GitHub token (a fine-grained PAT limited to the data repository) is entered by the user at
  runtime and held in memory only, by `src/auth/tokenSession.ts`. Never add a way to store, log,
  return or display it, and never ask the owner for a real token during development.
- Reference material (the original HTML app and the Hebrew roadmap) lives outside this repository and
  must not be committed.

## Language

- Code, identifiers, comments, documentation, commit messages and reports: **English**.
- Application user interface: **Hebrew**, right-to-left.

## Dependencies

- Keep dependencies minimal and justified. Commit `package-lock.json`.
- Install with `npm ci`. Use Node.js 24 LTS (`.nvmrc`).
- No runtime CDN dependencies, external runtime fonts or third-party backend services
  (no Supabase, Firebase, Vercel, Netlify, external databases or auth services).
- TypeScript stays on 6.0.x until `typescript-eslint` supports TypeScript 7.

## Code conventions

- TypeScript strict mode. No `any` without a written justification.
- Formatting is owned by Prettier; linting by ESLint. Run `npm run verify` before committing.
- No inline scripts, inline event handlers or inline application styles in HTML.
- Do not copy structure, logic, positional identifiers or embedded data from the original single-file
  HTML app. It is a functional and visual reference only.

## Data rules

- Completed workouts are immutable, locally and remotely. Never add code that overwrites or deletes
  one without an explicit decision by the owner.
- `null` means "not recorded". Never turn it into zero, and never compare it.
- Never edit a released database migration or workout schema; add a new version
  (`docs/data-format.md`).
- Increase the programme `version` when its content changes. Exercise and slot ids are permanent.
  Built-in templates (`src/content/`) are immutable code: a change of content is a new `version` and
  must update `docs/program-templates.md` and its test. The original ABC program has a golden test.
- A personal program revision, local or in the data repository, is never edited or deleted. A save
  is a new revision whose parent is the revision it continues. Never choose "the highest revision
  number": use `src/domain/programLineage.ts`, upload a revision only after its parent is confirmed,
  and resolve conflicts only by keeping local work as a new program.
- The completed workout schema and paths do not change. A running workout takes what it needs from
  its program when it starts (`workoutPlan`), never from the current program.
- No workout data, real or synthetic, outside test code.

## Verification

```powershell
npm ci
npm run verify
```

`verify` runs the format check, ESLint, the type check, the Vitest tests, the production build and the
Playwright end-to-end tests (which run against the production build in `dist/`). The first
end-to-end run needs `npx playwright install chromium`, and again whenever `@playwright/test` is
updated.

A running `npm run dev` or `vite preview` locks files in `node_modules` on Windows, so `npm ci` fails
half-way and leaves `node_modules` incomplete. Stop such processes first; never stop a server that
you did not start.

See `docs/architecture.md` for the source layout and the layer dependency rules.
