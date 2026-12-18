# Security

## No-secrets policy

- No token, password, API key, private key or `.env` file is ever committed to this public repository.
- Development, tests, builds, CI and deployment require **no credentials** and no access to the
  private data repository.
- Secrets are never printed to logs, written to documentation or stored in test fixtures.
- `.gitignore` excludes `.env*`, key files and local tool settings. Review diffs for accidental
  secrets before committing.
- The temporary credential used in Batch 0 testing must not be reused anywhere.

## GitHub token

- **Fine-grained personal access token**, limited to `workout-tracker-data` with Contents read/write.
  How to create one: [synchronization.md](synchronization.md#connecting). Classic tokens are refused.
- Held **in memory only**, in a private field of `src/auth/tokenSession.ts`. It is not written to
  IndexedDB, `localStorage`, `sessionStorage`, cookies, caches, URLs, logs or error messages. The
  price is that it must be entered again after every reload.
- It leaves the page only as the `Authorization` header of requests to
  `https://api.github.com/repos/LIADN7/workout-tracker-data`. The address is fixed in the code, and
  redirects are not followed.
- The input is masked, has no field name and is cleared as soon as it is submitted. It is marked as
  a password (`autocomplete="current-password"`, with a read-only `username` field naming the
  repository) so that the browser's password manager can keep it outside the app; the app itself
  stores nothing and never connects without a tap on **התחבר**. A saved entry belongs to the shared
  origin `liadn7.github.io`; the password manager fills it only when the user chooses it.
- A 401 answer, **התנתק** and closing the page remove it.
- The app refuses to connect if the data repository is public.
- An end-to-end test searches all browser storage, caches, requests, console output and the page for
  the (fake) token.

What this cannot prevent: malicious code running in the page while a token is in memory, for example
from a compromised dependency or browser extension. A short expiry and access to a single repository
limit the damage. The app cannot see how far a fine-grained token reaches, so that part is up to the
person who creates it.

Alternatives that avoid entering the token after every reload were investigated in Batch 5:
[authentication-options.md](authentication-options.md). Password-manager autofill (option B) and
the pre-filled token link are implemented. Storing the token in the app, passkeys and OAuth are not;
each needs the owner's decision.

## Data

- JSON from GitHub and records from IndexedDB are validated completely before use. Text is rendered
  by React as text; there is no raw HTML, `eval` or dynamic code.
- Workouts stay in the browser and, if connected, in the private repository. There is no analytics or
  any other service.
- Local data is not encrypted. Anyone with access to the unlocked device and browser can read it.
- Personal programs are stored like workouts: in the browser and, if connected, as create-only
  files in the same private repository, with the same token and the same rules. Nothing about
  authentication changed in Batch 6, and the token is still never stored.
- A backup file ([backup-and-recovery.md](backup-and-recovery.md)) contains the workouts and program
  revisions in plain JSON and nothing else: no token, settings, drafts or bookkeeping. It is created locally and sent nowhere.
  Restoring validates every record and never replaces or deletes one.

## Browser and deployment security

- The production page has a content security policy (`tools/contentSecurityPolicyPlugin.ts`): scripts,
  styles and images only from the app itself, connections only to the app and `api.github.com`, no
  inline code, no form targets. The referrer is never sent.
- GitHub Pages cannot send custom headers, so the policy is a `<meta>` element. `frame-ancestors` does
  not work there: the app cannot forbid being embedded in another site's frame.
- The service worker caches only files listed at build time. It ignores cross-origin requests
  (including `api.github.com`), non-GET requests, requests with an `Authorization` header and
  anything outside `/workout-tracker/`. Unit and end-to-end tests assert this. Never add caching of
  data or API responses.
- All GitHub Pages sites of one account share an origin. Database and cache names are therefore
  specific to this app, and **another project published on `liadn7.github.io` could read the local
  workouts**. Publish only trusted code there.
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
