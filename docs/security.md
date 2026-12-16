# Security

## No-secrets policy

- No token, password, API key, private key or `.env` file is ever committed to this public repository.
- Development, tests, builds, CI and deployment require **no credentials** and no access to the
  private data repository.
- Secrets are never printed to logs, written to documentation or stored in test fixtures.
- `.gitignore` excludes `.env*`, key files and local tool settings. Review diffs for accidental
  secrets before committing.
- The temporary credential used in Batch 0 testing must not be reused anywhere.

## Authentication decision (future)

- A **fine-grained personal access token** limited to the private `workout-tracker-data` repository
  with Contents read/write permission.
- Entered manually by the user and held **in memory only** for the active session: not stored in
  `localStorage`, IndexedDB, cookies, the service worker cache or the URL.
- Not implemented in Batch 1.

## Browser and deployment security

- The application is static, served from GitHub Pages, and makes no network calls in Batch 1.
- No third-party runtime scripts, fonts or images, so there is no third-party code execution surface.
- The offline service worker caches only the same-origin application-shell files listed at build
  time. It ignores cross-origin requests (including `api.github.com`), non-GET requests, requests
  with an `Authorization` header and anything outside `/workout-tracker/`. Unit and end-to-end tests
  assert this. Future features must not add runtime caching of data or API responses.
- All GitHub Pages project sites of one account share an origin, so `localStorage`/IndexedDB names
  must be clearly prefixed.
- CI and deployment workflows use least-privilege permissions, contain no secrets and pin
  third-party actions to commit SHAs. Deployment runs only after CI succeeded on `main`.

## Dependency hygiene

- Dependencies are minimal, justified and pinned through `package-lock.json`; installs use `npm ci`.
- Dependabot proposes npm and GitHub Actions updates as reviewable pull requests; none are merged
  automatically.
- `npm audit` findings are reviewed and reported at the end of each batch.

## Agent and merge policy

- AI agents never merge pull requests and never push to `main`; only the human owner merges.
- GitHub cannot distinguish an agent from the owner when both use the same account credentials, so
  this is a process rule recorded here and in `AGENTS.md`, not a technical guarantee. Branch
  protection (proposed in [deployment.md](deployment.md)) reduces accidents but does not change that.

## Reporting

This is a personal project. Report suspected security issues to the repository owner privately
rather than opening a public issue.
