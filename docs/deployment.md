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
- **Separate illustration cache:** `workout-tracker-media-<hash>` covers `exercises/` (104 files, about
  1.5 MB since Batch 6; the first deployment of Batch 6 therefore downloads the images once more, in the
  background, because the cache name follows the content). It is filled in the background after every page load with whatever is missing, so a slow or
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

| Check                                                                                                                                                                                           | Where it is verified                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Production build serves correctly under `/workout-tracker/`                                                                                                                                     | Local + CI (Playwright, `vite preview`)                                                                             |
| Service worker registers with the correct scope                                                                                                                                                 | Local + CI (Playwright, own static server)                                                                          |
| Offline reload after the first online visit (server really stopped)                                                                                                                             | Local + CI                                                                                                          |
| Static assets and CSS load offline; no console errors                                                                                                                                           | Local + CI, desktop and mobile (Pixel 7)                                                                            |
| Cross-origin API request with `Authorization` is not intercepted/cached                                                                                                                         | Local + CI                                                                                                          |
| Update: new version replaces the old cache, new HTML shown, still offline                                                                                                                       | Local + CI                                                                                                          |
| Worker routing rules (unit tests with fakes)                                                                                                                                                    | Vitest                                                                                                              |
| Deployment workflow runs and publishes; site identical to the `main` build                                                                                                                      | Live, 2026-12-16 (Batch 1)                                                                                          |
| Live URL, asset paths, offline reload on the live site                                                                                                                                          | Live, 2026-12-16 (Batch 1, desktop Chromium)                                                                        |
| Deployed commit = merge commit of PR #2 (`fc0f81a`); live `sw.js` precache list identical to the local build of `main`                                                                          | Live, 2026-12-17 (Batch 5)                                                                                          |
| All 46 precached and media URLs answer 200 on the live site                                                                                                                                     | Live, 2026-12-17 (Batch 5)                                                                                          |
| MVP (not the Batch 1 shell), RTL, base path, SW registered and controlling, both caches filled, offline reload, draft kept across reload and offline, no horizontal overflow, no console errors | Live, 2026-12-17: Playwright Chromium (desktop, Pixel 7 emulation), Firefox (desktop), WebKit (iPhone 14 emulation) |
| Upgrade from the files live on 2026-12-17 to the Batch 5 build: old shell cache replaced, media cache kept, completed and active workouts kept, offline afterwards                              | Local (copy of the live files, own server), Chromium, 2026-12-17                                                    |
| **Batches 2 to 5 on a real phone (Android Chrome, iPhone Safari)**                                                                                                                              | **Open: owner**                                                                                                     |
| **Synchronization with the real repository**                                                                                                                                                    | **Open: owner's [live test](synchronization.md#live-test-for-the-owner)**                                           |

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

Emulation is not a physical device: touch, the on-screen keyboard, sound, background throttling,
download handling and storage eviction were not tested on a real phone.

**Other engines in the end-to-end suite.** The suite targets Chromium. A one-off run with
Playwright's Firefox and WebKit (iPhone 14 emulation) on 2026-12-17 found no application defect,
but it cannot be added as is:

- In WebKit, requests from a page that the service worker controls bypass Playwright's request
  routing, so the GitHub mock is not used: those requests reached the real API with the fake test
  token and were refused (401). A direct probe showed that WebKit, Firefox and Chromium all send
  the `Authorization` header to a cross-origin server. Running these tests in WebKit would need
  the worker blocked for them.
- In Firefox, the axe analysis hung inside `page.evaluate` until the test timeout; the app steps
  before it (including the backup download and restore preview) passed.
- One WebKit run lost the last set detail typed immediately before a reload on a heavily loaded
  machine; it did not reproduce in 18 further attempts (see the note in
  [backup-and-recovery.md](backup-and-recovery.md#what-can-lose-data)).

The Claude desktop app's built-in browser pane refuses every service worker registration on the
live site, including for a non-existent script, while Playwright's browsers register it. This is a
limitation of that pane, not of the site.

## Update safety of Batch 6

- **Service worker:** unchanged apart from the larger media list. The new media cache is filled in the
  background; until then an image that is not cached shows its text placeholder offline. The shell
  cache and the cleanup rule (only `workout-tracker-shell-*` and `workout-tracker-media-*`, so other
  projects on the origin are untouched) are unchanged. GitHub API requests carry an `Authorization`
  header and are never intercepted or cached (tested in `e2e/offline.spec.ts`).
- **Data:** IndexedDB moves to version 3 on the first start of the new code. The upgrade is additive
  and was simulated with browser data written the way the released app writes it
  (`e2e/upgrade.spec.ts`, `indexedDbProgramStore.test.ts`): completed workouts, the upload queue, the
  known repository files, the active workout (still running, with its rest advice) and settings
  survive. This was not tried on a physical phone or on the live site, where the first real upgrade
  will happen.
- **Old tabs:** an open tab of the previous version closes its connection when the new version
  upgrades the database and shows an error until reloaded.
- **Rolling back** is possible for the files but the previous version cannot open the version 3
  database: see [data-format.md](data-format.md#upgrading-the-database-version-2-to-3).

## Checklist after merging Batch 6

1. `CI`, then `Deploy`, succeed on the merge commit.
2. Open the live site once online: the **תוכניות** tab exists, the home screen shows **אימון ABC** as the
   active program and the history and any active workout are as before.
3. Reload offline: the app and the images that were cached still work (the new images appear after the
   background download).
4. The [programs checklist](synchronization.md#programs-batch-6-a-checklist-for-after-the-merge).

## Checklist after merging Batch 5

1. The `CI` run on the merge commit succeeds, then `Deploy` runs and succeeds.
2. <https://liadn7.github.io/workout-tracker/#/settings> shows the card **גיבוי ושחזור**. A page that
   was already open shows it after one reload.
3. On a phone: start a workout, complete sets (the header shows **נשמר במכשיר**), use the timer
   with sound, refresh, continue, finish.
4. Airplane mode and reload: the app, the illustrations and the history are still there.
5. Download a backup on the phone and check that the file can be found (Files app on iOS,
   Downloads on Android).
6. The [live synchronization test](synchronization.md#live-test-for-the-owner), including the
   password-manager check in its step 2.

**Rolling back:** revert the merge with a pull request. Batch 5 adds no database migration, so the
previous version reads the same data; workouts restored from a backup are ordinary records.
