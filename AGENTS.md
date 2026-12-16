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
| `LIADN7/workout-tracker-data` | Private    | Future workout data (JSON files)   |

- Application work happens only in this repository.
- Do not modify the private data repository unless a batch explicitly says so.
- Development, tests and builds must never need credentials or access to the data repository.

## Workflow

Work is organised into batches, and batches into sub-batches. Batch 1 uses the integration branch
`batch/01-foundation` with four sequential sub-batches: 1.1 Development Foundation, 1.2 Architecture,
Application Shell and Tests, 1.3 CI and Quality Gates, 1.4 Deployment and Offline Foundation.

For every sub-batch:

1. Inspect the current state, then state the scope and plan.
2. Implement only the current sub-batch.
3. Run the automated checks and validate manually where applicable.
4. Review the change for unnecessary complexity, regressions and security issues; fix what you find.
5. Commit to the batch branch and push only the batch branch.
6. Report the results, then stop and wait for explicit human approval before the next sub-batch.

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
- The planned GitHub access token (a fine-grained PAT limited to the data repository) will be entered
  manually by the user at runtime and held in memory only. It is not implemented yet.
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

## Verification

```powershell
npm ci
npm run verify
```

`verify` runs the format check, ESLint, the type check, the Vitest unit tests, the production build
and the Playwright end-to-end tests (which run against the production build in `dist/`). The first
end-to-end run needs `npx playwright install chromium`.

See `docs/architecture.md` for the source layout and the layer dependency rules.
