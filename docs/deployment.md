# Deployment and offline shell

Production URL: <https://liadn7.github.io/workout-tracker/>

## How deployment works

```text
feature/batch branch -> pull request -> owner merges into main
                                              |
                                  CI workflow (Verify) runs on the push
                                              |  success only
                                  Deploy workflow: build -> upload Pages artifact -> deploy
```

- **`ci.yml`** validates. It never deploys.
- **`deploy.yml`** only publishes. It is triggered by `workflow_run` of the CI workflow and does
  nothing unless CI **succeeded** for a **push** to **`main`**. Branch and pull request runs cannot
  start it, so no feature or batch branch deploys to production.
- It uses GitHub's official Pages actions (`upload-pages-artifact`, `deploy-pages`), pinned to commit
  SHAs, and the `github-pages` environment. Token permissions: `contents: read` for the build job;
  `pages: write` and `id-token: write` for the deploy job only.
- Deployments are serialized (`concurrency: pages`, no cancellation of a running deployment).
- No secrets, no production credentials and no access to the private data repository.
- The Vite base path is `/workout-tracker/`, so every asset URL in `dist/index.html` is under that
  path. This is asserted by the end-to-end tests against the production build.

## Offline application shell

Goal: after one successful online visit, the app shell loads without a network. No installation
(PWA manifest) is required and none is provided.

**Decision: a small hand-written service worker, not `vite-plugin-pwa`.** The need is tiny (cache a
handful of static files, update reliably). The plugin would bring Workbox and a large transitive
dependency tree and a configuration surface that is much bigger than the ~60 lines of worker code,
which we can read and test completely.

| Piece                              | Role                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `src/service-worker/sw.js`         | The worker: install, activate, fetch rules                                    |
| `tools/serviceWorkerPlugin.ts`     | Build plugin: writes `dist/sw.js` with a generated precache list and version  |
| `src/app/registerServiceWorker.ts` | Registers `/workout-tracker/sw.js` with scope `/workout-tracker/` (prod only) |

Behaviour:

- **Scope:** `/workout-tracker/` only. Requests outside it, cross-origin requests (including the
  GitHub API), non-GET requests and requests with an `Authorization` header are never intercepted,
  so credentials and private API responses are never cached.
- **Versioned shell cache:** the cache is named `workout-tracker-shell-<hash>`, where the hash covers
  every shipped file and the worker template. It changes exactly when a deployment changes
  something. Install precaches all files (bypassing the HTTP cache); activation deletes older
  `workout-tracker-shell-*` caches and nothing else, so other projects on `liadn7.github.io` are not
  affected.
- **Navigations are network-first** (revalidating, ignoring the 10-minute GitHub Pages HTTP cache),
  falling back to the cached `index.html` when offline. A new deployment is therefore picked up on
  the next online navigation. Assets are content-hashed and served cache-first.
- **Updates:** a changed `sw.js` installs a new cache, then `skipWaiting()` and `clients.claim()`
  activate it immediately. A page that is already open keeps running its loaded code until reloaded.
- **Limitation:** a very slow but technically online connection waits for the network before falling
  back. Acceptable for the shell; revisit if it matters in the gym.
- **Shared origin warning:** all GitHub Pages project sites of one account share the origin
  `https://liadn7.github.io`, and therefore the same `localStorage` and IndexedDB namespace. Future
  storage in this app must use clearly prefixed names (for example `workout-tracker-...`).

## What was validated, and where

| Check                                                                     | Where it is verified                           |
| ------------------------------------------------------------------------- | ---------------------------------------------- |
| Production build serves correctly under `/workout-tracker/`               | Local + CI (Playwright, `vite preview`)        |
| Service worker registers with the correct scope                           | Local + CI (Playwright, own static server)     |
| Offline reload after the first online visit (server really stopped)       | Local + CI                                     |
| Static assets and CSS load offline; no console errors                     | Local + CI, desktop and mobile (Pixel 7)       |
| Cross-origin API request with `Authorization` is not intercepted/cached   | Local + CI                                     |
| Update: new version replaces the old cache, new HTML shown, still offline | Local + CI                                     |
| Worker routing rules (unit tests with fakes)                              | Vitest                                         |
| **Deployment workflow runs and publishes**                                | **Live only (after merge and Pages settings)** |
| **Real GitHub Pages URL, headers, mobile device, offline on live site**   | **Live only (see checklist below)**            |

Local validation uses the production build, never the dev server.

## Repository settings: proposed changes (owner approval required)

Nothing has been changed. Current state, read from the GitHub API on 2026-12-16:

| Setting                                    | Current            | Proposed                                   |
| ------------------------------------------ | ------------------ | ------------------------------------------ |
| Pages                                      | Not enabled        | Source: **GitHub Actions**                 |
| `github-pages` environment                 | Does not exist yet | Deployment branches: **`main` only**       |
| Default workflow token permissions         | Read               | Keep read-only                             |
| Workflows may create/approve pull requests | Off                | Keep off                                   |
| Branch protection / rulesets for `main`    | None               | See below                                  |
| Require actions pinned to full SHAs        | Off                | Optional: turn on (all actions are pinned) |
| Dependabot alerts / security updates       | Disabled           | Enable both                                |
| Secret scanning and push protection        | Enabled            | Keep                                       |

**When:**

1. Before merging the central pull request: enable Pages with source **GitHub Actions** (Settings ->
   Pages). Without it the deploy job fails on the first run after the merge. Creating the
   `github-pages` environment happens automatically; then restrict its deployment branches to `main`
   (Settings -> Environments -> github-pages).
2. Before or right after the merge: protect `main` with a ruleset or branch protection rule:
   - Require a pull request before merging, with **0 required approvals** (a required reviewer would
     block a single owner).
   - Require status check **`Verify`** (the CI job name; it must have run once, which it has).
   - Block force pushes and deletion.
   - Leave admin bypass **off** if you want the rule to also stop accidental direct pushes by you or
     an agent using your credentials; turn it on only if you want an emergency escape hatch.
3. Any time: enable Dependabot alerts and security updates.

**Honest limits:** GitHub identifies actors by account. If an agent and the owner share the same
account credentials, GitHub cannot tell them apart, so branch protection cannot prevent an agent
from merging a pull request with those credentials. The no-agent-merge rule is a process rule
(`AGENTS.md`). Branch protection still prevents accidental direct pushes to `main` and failing
builds from being merged. A separate machine account or a fine-grained token without merge
permission would be needed for a technical guarantee; that is not proposed here.

## Post-merge verification checklist

Batch 1 is not complete until these are done on the live site:

1. `CI` run on the merge commit succeeds, then the `Deploy` workflow runs and succeeds.
2. <https://liadn7.github.io/workout-tracker/> returns the app; `/workout-tracker/sw.js` returns
   JavaScript; asset URLs under `/workout-tracker/assets/` return 200.
3. No console errors; Hebrew, RTL and mobile layout correct on a real phone or emulation.
4. Service worker active with scope `/workout-tracker/`; after one visit, airplane mode + reload
   still shows the app.
5. A later deployment shows up on the next online load and the old cache is removed.
6. `main` protection and Pages/environment settings match the table above.
