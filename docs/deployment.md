# Deployment and service worker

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

Goal: after one successful online visit, the app loads without a network. No installation
(PWA manifest) is required and none is provided.

**Decision: a small hand-written service worker, not `vite-plugin-pwa`.** The need is tiny (cache a
handful of static files, update reliably). The plugin would bring Workbox and a large transitive
dependency tree and a configuration surface that is much bigger than the ~100 lines of worker
code, which we can read and test completely.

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
- **Separate illustration cache:** `workout-tracker-media-<hash>` covers `exercises/` (38 files, about
  0.6 MB). It is filled in the background after every page load with whatever is missing, so a slow or
  failed download never blocks the app, and ordinary deployments do not download the images again.
- **Navigations are network-first** (revalidating, ignoring the 10-minute GitHub Pages HTTP cache),
  falling back to the cached `index.html` when offline. A new deployment is therefore picked up on
  the next online navigation. Assets are content-hashed and served cache-first.
- **Updates:** a changed `sw.js` installs a new cache, then `skipWaiting()` and `clients.claim()`
  activate it immediately. A page that is already open keeps running its loaded code until reloaded.
- **Weak signal and outages:** if the network does not answer within four seconds, or the host
  answers with a server error, the cached app is shown instead.
- **Shared origin:** all GitHub Pages sites of one account share `https://liadn7.github.io`, and
  therefore caches and IndexedDB. Names in this app start with `workout-tracker`.
- **Old tabs and new database versions:** a tab running older code closes its database connection when
  a newer version needs to upgrade, and asks for a reload if it can no longer open it.

## What was validated, and where

| Check                                                                      | Where it is verified                         |
| -------------------------------------------------------------------------- | -------------------------------------------- |
| Production build serves correctly under `/workout-tracker/`                | Local + CI (Playwright, `vite preview`)      |
| Service worker registers with the correct scope                            | Local + CI (Playwright, own static server)   |
| Offline reload after the first online visit (server really stopped)        | Local + CI                                   |
| Static assets and CSS load offline; no console errors                      | Local + CI, desktop and mobile (Pixel 7)     |
| Cross-origin API request with `Authorization` is not intercepted/cached    | Local + CI                                   |
| Update: new version replaces the old cache, new HTML shown, still offline  | Local + CI                                   |
| Worker routing rules (unit tests with fakes)                               | Vitest                                       |
| Deployment workflow runs and publishes; site identical to the `main` build | Live, 2026-12-16 (Batch 1)                   |
| Live URL, asset paths, offline reload on the live site                     | Live, 2026-12-16 (Batch 1, desktop Chromium) |
| **Batches 2 to 4 on the live site, on a real phone**                       | **Open: only after the owner merges**        |
| **Synchronization with the real repository**                               | **Open: needs the owner's token**            |

Local validation uses the production build, never the dev server.

## Repository settings

Read from the GitHub API on 2026-12-17:

| Setting                                    | Current                        | Recommendation                             |
| ------------------------------------------ | ------------------------------ | ------------------------------------------ |
| Pages                                      | Enabled, source GitHub Actions | Keep                                       |
| `github-pages` environment                 | Deployments from `main` only   | Keep                                       |
| Default workflow token permissions         | Read                           | Keep                                       |
| Workflows may create/approve pull requests | Off                            | Keep off                                   |
| Branch protection / rulesets for `main`    | **None**                       | See below                                  |
| Dependabot alerts / security updates       | **Off**                        | Turn both on                               |
| Secret scanning and push protection        | On                             | Keep                                       |
| Require actions pinned to full SHAs        | Off                            | Optional: turn on (all actions are pinned) |

Still to be decided by the owner, because it can lock people out: protect `main` with a ruleset.

- Require a pull request before merging, with **0 required approvals** (a required reviewer would
  block a single owner).
- Require the status check **`Verify`** (the CI job name).
- Block force pushes and deletion.
- Leave the admin bypass **off** if the rule should also stop accidental direct pushes by you or by an
  agent using your credentials.

**Honest limits:** GitHub identifies actors by account. If an agent and the owner share the same
account credentials, GitHub cannot tell them apart, so branch protection cannot prevent an agent
from merging a pull request with those credentials. The no-agent-merge rule is a process rule
(`AGENTS.md`). Branch protection still prevents accidental direct pushes to `main` and failing
builds from being merged. A separate machine account or a fine-grained token without merge
permission would be needed for a technical guarantee; that is not proposed here.

## Checklist after merging Batches 2 to 4

1. The `CI` run on the merge commit succeeds, then `Deploy` runs and succeeds.
2. <https://liadn7.github.io/workout-tracker/> shows the three workouts. A browser that had the old
   version open shows the new one after a reload.
3. On a phone: start a workout, complete sets, use the timer with sound, refresh, continue, finish.
4. Airplane mode and reload: the app, the illustrations and the history are still there.
5. The [first live synchronization test](synchronization.md#first-live-test).

**Rolling back:** revert the merge with a pull request. The database is then newer than the old code
expects; the Batch 1 version does not use it, so nothing is lost and a later version continues with
the data.
