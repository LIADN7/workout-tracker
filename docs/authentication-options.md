# Authentication options (Batch 5 investigation)

Status: **investigation only, nothing implemented.** The app still keeps a fine-grained personal
access token (PAT) in memory and asks for it after every full reload ([security.md](security.md)).
Any change described here needs the owner's decision first.

Researched on 2026-12-17 from official GitHub, W3C, MDN, Apple and web.dev documentation. Where a
statement rests on our own header probe rather than documentation, it says so. No account,
application or token was created for this investigation.

## The question

The owner wants a more convenient daily connection on a phone, without a backend, an OAuth proxy,
an external auth provider, an external database or secrets in the app, and with GitHub Pages and
GitHub storage unchanged.

Batch 0 left no recorded findings about OAuth or the device flow (only the PAT and Contents API
results in [architecture.md](architecture.md#verified-batch-0-findings)), so everything below was
researched again.

## What limits every option

- **Signing in to github.com does not give the app API access.** `api.github.com` answers CORS
  requests with `Access-Control-Allow-Origin: *`, and browsers never send cookies to such a
  response. The REST API is authenticated by a token in a header.
  ([GitHub CORS](https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests),
  [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS))
- **Every GitHub flow that turns a login into a token needs a server today.** See F below.
- **The origin is shared.** Every Pages project of the account is served from
  `https://liadn7.github.io`, and IndexedDB, `localStorage`, caches and passkeys belong to that
  origin (or its RP ID). Today `workout-tracker` is the only public repository of the account with
  Pages enabled (checked 2026-12-17), but any future Pages project would run in the same origin and
  could read anything this app stores. Database names are not a boundary.
  ([About Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages),
  [MDN same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy))
- **Script in the page sees everything the page can use.** XSS, a compromised dependency or a
  malicious extension can read or use a token while it is available to the page, whatever storage
  or encryption is used. The CSP and the single runtime dependency (React) make this unlikely, not
  impossible.

## Comparison

| Approach                                  | Feasible    | Daily use on the phone                      | Security trade-off                                                                                      | Effort | External infrastructure | Recommendation                               |
| ----------------------------------------- | ----------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------ | ----------------------- | -------------------------------------------- |
| A. Memory-only PAT (kept)                 | Yes         | Paste the token after every full reload     | Smallest exposure: gone on reload; nothing at rest in the origin                                        | None   | None                    | Keep as the default                          |
| B. Password manager autofill              | Yes         | Tap the autofill suggestion, then **התחבר** | Token at rest in the browser/OS password store, outside the shared origin; same in-page exposure as A   | Small  | None                    | **Implemented** (Batch 5)                    |
| C. "Remember this device" (stored PAT)    | Yes         | None after the first connection             | Token at rest in the shared origin; readable at any time by script in any `liadn7.github.io` page       | Small  | None                    | Only with safeguards and owner acceptance    |
| D. Local vault, passphrase-encrypted      | Yes         | Type a passphrase after every reload        | Protects at rest only as well as the passphrase; no protection once unlocked; little better UX than B   | Medium | None                    | Not recommended                              |
| E. Passkey (WebAuthn PRF) encrypted vault | Conditional | Fingerprint or face after every reload      | Protects at rest; not authentication (no server); the shared RP ID lets other Pages projects ask for it | High   | None                    | Not now; revisit if C is wanted without risk |
| F. GitHub OAuth App / GitHub App / device | **No**      | –                                           | –                                                                                                       | –      | Would need a proxy      | Not possible within the constraints          |
| G. PAT prefill link; own custom domain    | Yes         | Easier token rotation; separate origin      | Prefill changes nothing at rest. A custom domain removes the shared-origin risk of C and E              | Small  | A domain name (DNS)     | Prefill link: implemented. Domain: owner's   |

## Details per option

### A. Memory-only PAT (current)

- **Setup:** create a fine-grained PAT for `workout-tracker-data` with Contents read/write.
- **Refresh / reopen:** the token is gone; paste it again. Returning to a tab that the browser kept
  alive keeps the connection.
- **Android / iOS:** works everywhere. Typing a 93-character token by hand is not realistic, so in
  practice it is copied from somewhere, often a notes app, which is worse than a password manager.
- **Expiry / revocation:** the owner chooses the expiry (custom, or none; an organization policy
  could cap it, which does not apply to a personal repository). Unused tokens are removed after a
  year. Revocation on GitHub takes effect at the next request; the app then disconnects on 401.
  ([Managing PATs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens))
- **Lost device:** nothing to steal at rest. Revoke the token if it was stored elsewhere on the
  device.

### B. Browser password manager

The browser keeps the token in its own credential store (Google Password Manager, iCloud Keychain,
Firefox), encrypted by the browser or OS and synchronized with the user's account, and offers it
in the token field.

- **What it needs:** a real `<form>` with a username field (`autocomplete="username"`, may be
  hidden, with a fixed value such as `workout-tracker-data`), the token field with
  `autocomplete="current-password"`, and a signal that the form was submitted successfully (in a
  single-page app: remove the form or change the history entry after the connection works).
  **Implemented in Batch 5** this way: the username is a visible read-only field with the value
  `workout-tracker-data`, and the form disappears once the connection works.
  ([web.dev sign-in forms](https://web.dev/articles/sign-in-form-best-practices),
  [Apple password AutoFill](https://developer.apple.com/documentation/security/enabling-password-autofill-on-an-html-input-element))
- **Daily use:** after a reload, tap the field, accept the suggestion (often with biometrics), tap
  **התחבר**. Filling and connecting automatically would require the programmatic
  `PasswordCredential` API, which only Chrome supports
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PasswordCredential)), so it is not
  proposed.
- **Android / iOS:** both platforms document the autocomplete attributes. Whether each browser
  offers to _save_ in a single-page app depends on heuristics; **not verified** on real phones.
  Saving by hand in the password manager is the fallback.
- **Storage:** none in the app. The token never touches IndexedDB, `localStorage` or caches; the
  existing end-to-end test that searches all storage for the token keeps passing.
- **Shared origin / XSS:** other Pages projects cannot read the password store. A filled value is
  in the page, exactly as a pasted one is; Chrome withholds autofilled passwords from scripts
  until the user interacts with the page (behaviour as documented by Chromium, **not verified**
  here).
- **Lost device:** protected by the device lock and the password manager's own protection; revoke
  the token on GitHub.
- **Effort:** a few lines in `SyncSettings.tsx` plus an end-to-end test. It changes the
  authentication UI, so it waits for approval.

### C. "Remember this device"

The token is saved in IndexedDB after an explicit opt-in and used on every load.

- **Daily use:** nothing to do.
- **Risk, exactly:**
  - Any script running in the origin `https://liadn7.github.io` can read it at any time, not only
    while the app is open: another Pages project of this account (none today), a compromised
    dependency in a future build, or XSS. With memory-only storage the same attack only works
    while a token has been entered in that tab.
  - Anyone who can use the unlocked phone's browser, or reads its storage (backup, forensic
    access), gets a token that can read and write the workout repository until it expires.
  - Encrypting it with a key stored next to it adds nothing against these attackers: they read
    the key too.
- **Safeguards if the owner wants it:** an explicit opt-in per device with this explanation; a
  short token expiry (for example 30 to 90 days); the existing single-repository, Contents-only
  scope; automatic deletion on 401 and on **התנתק**; a visible "this device remembers the token"
  state with a "forget" button; no other Pages project on the account, or better, a custom domain
  (G) so that the app has an origin of its own.
- **Effort:** small in code, but it reverses a documented security decision and the
  "never store it" rule in `AGENTS.md`.

### D. Encrypted vault with a passphrase

The token is encrypted with a key derived from a passphrase (PBKDF2 or similar in WebCrypto) and
stored in IndexedDB.

- **Daily use:** type the passphrase after every reload. On a phone that is no easier than
  accepting a password-manager suggestion (option B), and a strong passphrase is likely to be kept
  in a password manager anyway.
- **Protects:** the token at rest against someone who copies the storage, as long as the passphrase
  is strong enough to resist offline guessing.
- **Does not protect:** against script in the origin, which can capture the passphrase as it is
  typed or read the token once decrypted. It is not complete protection against malicious
  JavaScript while the vault is unlocked.
- **Verdict:** more code and more to get wrong than B, for a worse daily experience.

### E. Passkey / WebAuthn PRF

A passkey's PRF extension returns a secret only after the user verifies with biometrics or a PIN;
that secret can encrypt the token stored in IndexedDB.

- **Support:** PRF is available in Safari 18 on iOS, iPadOS and macOS, in Chrome 116+ on desktop and
  in Firefox 139+ on desktop. For Android Chrome with Google Password Manager passkeys, MDN's data
  says yes but no official Google statement was found: **not verified**. `largeBlob` is not usable
  across platforms (Safari supports it only at creation).
  ([Safari 18 notes](https://developer.apple.com/documentation/safari-release-notes/safari-18-release-notes),
  [MDN WebAuthn extensions](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API/WebAuthn_extensions))
- **Not authentication:** WebAuthn assumes the relying party checks challenges on a server
  ([WebAuthn Level 3, §13.4.3](https://www.w3.org/TR/webauthn-3/)). Without one it is only a
  user-verification gate for a local key.
- **Shared RP ID:** `github.io` is a public suffix, so the RP ID can only be `liadn7.github.io`,
  shared by all Pages projects of the account. Another project could ask for the same PRF output;
  the user would see a prompt, which is the only barrier.
- **Protects:** the token at rest (lost device, copied storage). **Does not protect** against
  script in the page once it is decrypted, or against a user who approves a prompt from a
  malicious page in the same origin.
- **Effort:** high (credential registration, recovery when the passkey is lost, browser
  differences), with real-phone testing on both platforms.

### F. GitHub OAuth App, GitHub App, device flow

- **Web flow (OAuth App or GitHub App user token):** the token endpoint
  `https://github.com/login/oauth/access_token` still requires the `client_secret`. PKCE has been
  supported since July 2025, but GitHub states that it does not distinguish public and
  confidential clients: PKCE is added to the secret, not a replacement for it. The documentation
  also says CORS preflight requests are not supported there.
  ([OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps),
  [GitHub App user tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app),
  [PKCE changelog](https://github.blog/changelog/2025-07-14-pkce-support-for-oauth-and-github-app-authentication/))
- **Device flow:** needs no client secret, but neither `/login/device/code` nor the token endpoint
  returns CORS headers (our header probe on 2026-12-17; the documentation does not mention CORS for
  them), so browser JavaScript cannot read the answers. A proxy would be required.
- **GitHub App user tokens** would otherwise be attractive: 8-hour tokens, 6-month refresh tokens,
  installable on a single repository. Refreshing needs the client secret unless the token came
  from the device flow, which is itself blocked by CORS.
  ([Refreshing tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens))
- **Verdict:** not feasible without a server or proxy. An embedded client secret would violate the
  no-secrets rule and is public by definition in a static app.

### G. Other GitHub-native measures

- **PAT prefill link:** GitHub supports a URL that pre-fills a new fine-grained token (name,
  expiry, permissions). It makes creating and rotating the token quicker; it does not store
  anything. Low effort, no risk. ([Managing PATs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens))
- **Custom domain for this Pages site:** a domain the owner owns (for example
  `workouts.example.com`) gives the app its own origin, separate from other `liadn7.github.io`
  projects. It is still GitHub Pages with HTTPS; the only addition is a registered domain and a
  DNS record. It does not remove XSS or dependency risks. Moving origin means the existing local
  data stays under the old origin; it would be carried over with the backup file.
  ([Custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages))

## Recommendation

1. **Adopt B** (password-manager-friendly token form) as the next step. It removes most of the daily
   friction, stores nothing in the shared origin, and keeps today's in-memory model and its tests.
   It needs a real-phone check on Android and iOS, because save prompts depend on browser
   heuristics.
2. **Add the PAT prefill link** to the "איך יוצרים אסימון" instructions, and choose a token expiry
   the owner is willing to renew (for example 90 days).
3. **Do not implement C** unless the owner, having read the risks above, prefers zero interaction.
   If so, do it only as an explicit per-device opt-in with the listed safeguards, ideally after
   moving the app to its own custom domain.
4. **Do not pursue D, E or F** now: D and E add complexity without fixing the main risk (script in
   the page), and F is impossible without a server.

**Status (Batch 5, approved by the owner):** B and the prefill link are implemented. The prefill
uses GitHub's documented parameters `name`, `description`, `target_name`, `expires_in` (1–366 or
`none`; the app uses 90) and one parameter per permission (`contents=write`, `metadata=read`).
GitHub documents no parameter for choosing repositories, so the app tells the user, in bold, to
select `workout-tracker-data` only. The token is still held in memory only; nothing from C, D, E or
F is implemented. Password-manager behaviour has not been verified on a real phone; see
[synchronization.md](synchronization.md#2-connect) for the per-browser notes.
