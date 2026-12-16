# Plan: Installable Studio

## Status

**Complete — shipped as A59.** All 18 active pilot brains serve installable Studio.
Chrome 142 desktop passed installation, standalone launch, virtual-passkey sign-in,
sign-out, offline retry and worker coexistence. The operator confirmed installation,
passkey sign-in, keyboard behavior and offline recovery on Android and iOS.
Studio needs a connection: its worker offers a retry page, not offline reading or
editing. A separate install offer when the public app is already installed remains
browser-dependent (see Risks).

## Baseline

- Studio is the operator console. Its shell serves Home, Account, entity workspaces, and
  native Chat. The shell answers at `{routePath}` (default `/studio`) and at `/chat`, and
  redirects a signed-out request to `/login?return_to=…`.
- The Dashboard is the anonymous public brain card, and web-chat is the guest Ask at
  `/ask`. Neither is an operator surface, so neither is part of the installed app.
- Studio assets are content-hashed and immutable. The shell is `no-store`.
- The shell already sets `viewport-fit=cover` and pads for safe areas.
- A public site can already be installed: site-builder's `installable` setting emits
  `/site.webmanifest` (start URL `/`, scope `/`) and `/site-sw.js`, a worker with scope `/`
  that keeps only responses the brain marks cacheable. Its code is in
  `plugins/site-builder/src/lib/installable-site.ts` and `shared/installable/src/`.

## Goal

An operator installs Studio from a supported browser and launches it in its own window,
signed in or not, with the brain's name and icon. Studio in a browser tab is unchanged.

## Non-goals

- Offline reading, offline editing, queued mutations, or conflict resolution.
- Caching entity data, API responses, conversations, or authenticated HTML.
- Web push, Background Sync, or badge APIs.
- Installing the Dashboard or the guest Ask.
- Changing passkey authentication, session cookies, or the `/chat` and `/login` paths.
- A second worker at scope `/`.

## Decisions

### Studio owns it

The Studio plugin serves its own manifest and icons and writes its own head tags. There is
no separate PWA package: one surface is installed, and it already owns its shell.

### No configuration

Every Studio is installable. A manifest link changes nothing for an operator who does not
install, so there is no setting to turn it on.

### Manifest scope is `/`, start URL is the Studio route

| Field              | Value                                          |
| ------------------ | ---------------------------------------------- |
| `id`               | `{routePath}`                                  |
| `start_url`        | `{routePath}`                                  |
| `scope`            | `/`                                            |
| `display`          | `standalone`                                   |
| `name`             | `{brain name} Studio`                          |
| `short_name`       | `{brain name}`                                 |
| `theme_color`      | the paper climate's background                 |
| `background_color` | the paper climate's background                 |
| `icons`            | 192 and 512 PNG, plus the SVG                  |
| `shortcuts`        | Home; Chat only when native Chat is configured |

Scope `/` is required because `/chat` and `/login` sit outside `{routePath}`. With a
narrower scope, signing in and opening Chat would leave the app window.

The site's manifest also has scope `/`. The two apps differ by `id` (`/` and
`{routePath}`) and by manifest URL, so both can be installed from one origin.

### Shared icon and manifest code

Studio is the second user of icon drawing, so `drawIconPng` and the manifest icon types
live in a shared package, `@brains/installable`, which carries the
`@resvg/resvg-wasm` dependency. Site-builder and Studio both import it. Site-builder's
behavior and output do not change.

Studio draws its icons from the default console favicon in `@brains/contracts`: a 180 px
opaque touch icon and 192 and 512 px manifest icons, drawn once per process and served
under a versioned URL.

### Routes

All three are `public: true`, because browsers fetch manifests and icons without
credentials. They carry the brain's name and the console icon, both already public on the
Dashboard.

| Route                          | Cache                 |
| ------------------------------ | --------------------- |
| `{routePath}/app.webmanifest`  | revalidate            |
| `{routePath}/icons/{name}?v=…` | long-lived, immutable |
| `{routePath}/sw.js` (Phase 3)  | `no-cache`            |

### Head tags

The shell emits, on both `{routePath}` and `/chat`:

- `<link rel="manifest">`;
- `<link rel="apple-touch-icon">` and `<link rel="icon">`;
- `<meta name="theme-color">` for each climate, kept current by the climate script when
  the operator chooses a climate.

The framework-neutral tag builder lives in `@brains/console-theme`.

### Worker scope is the Studio route, not `/`

The Phase 3 worker registers with scope `{routePath}`. A browser gives a page to the worker
with the most specific scope, so the Studio worker and the site worker coexist: Studio
pages belong to the Studio worker, everything else to the site worker when the site is
installable.

- The script is served at `{routePath}/sw.js` with `Service-Worker-Allowed: {routePath}`,
  since the default maximum scope `{routePath}/` would not cover the shell path itself.
- Scope matching is a string prefix, so the worker handles a request only when its path is
  `{routePath}` or starts with `{routePath}/`.
- It handles navigations only: network first, the offline page when the network fails.
  Every other request passes through unhandled.
- It embeds the offline page in the worker and stores only that page in a `studio-`
  cache. No network response enters it. The site worker deletes only `site-` caches.
- A Studio mounted at `/` emits install metadata but no worker. Choose a distinct mount
  to get the retry page and an app identity separate from the public site's.
- It uses the default lifecycle: no `skipWaiting()`, no `clients.claim()`.
- `/chat` is outside its scope. A cold offline launch at `/chat` gets the site worker's
  offline page when the site is installable, otherwise the browser's error. The installed
  app starts at `{routePath}`, so this affects only a direct `/chat` bookmark.

## Flows

### Install

1. The operator opens Studio in a browser tab.
2. The browser reads the manifest and icons.
   - Chromium desktop and Android: the browser offers to install.
   - iOS: the operator uses Add to Home Screen.
   - A browser with no install support: nothing is offered; Studio works as before.
3. The installed app appears as `{brain name} Studio` with the console icon.

### Launch

1. The app opens `{routePath}` in a standalone window.
2. The shell checks the session.
   - Signed in: Studio Home renders.
   - Signed out: the shell redirects to `/login`, inside the window. After the passkey
     sign-in, `return_to` brings the operator back to `{routePath}`.
   - Brain unreachable, before Phase 3: the browser's own error page.
   - Brain unreachable, after Phase 3: the Studio offline page with a retry control. It
     says the brain cannot be reached and nothing about the session.

### Leaving Studio from the installed app

Studio's account menu already opens the site and Dashboard in a new tab with `noopener`.
The installed app keeps this behavior, so following a link does not replace an open editor.
For same-window navigation, scope `/` includes both destinations.

1. The operator chooses the site or the Dashboard from the account menu.
2. If the platform opens a separate tab or window, the original Studio is still open.
3. If navigation stays in the same window, the operator returns to Studio.
   - Desktop Chromium: the back button in the window's title bar.
   - Android: the system back.
   - iOS: the edge-swipe back gesture; the window has no visible back button.
4. A link to another origin is out of scope, so the platform opens it outside the app
   window.

## Phases

Tests are written first within each phase.

### Phase 1 — Installable Studio

1. Create `@brains/installable` from site-builder's icon drawing and manifest icon types;
   site-builder imports it. Its existing tests pass unchanged.
2. Add the manifest and icon routes to Studio.
3. Add the head-tag builder to `@brains/console-theme` and call it from the Studio shell.
4. Export the climate background colors as constants from the brand package for the
   manifest and `theme-color`.

Gate:

- Chromium desktop and Android offer installation from `{routePath}` with no worker
  registered. If a target browser refuses without a worker, Phase 3 moves ahead of Phase 2.
- iOS Add to Home Screen opens standalone with the right name and icon.
- A signed-out launch completes passkey sign-in inside the window.
- With the site also installable, the site app and the Studio app install separately, and
  the browser offers the Studio install on a Studio page while the site app is installed.
- A Studio with a non-default `routePath` produces a correct manifest.

### Phase 2 — Standalone behavior

1. Verify 390×844, 768×1024, and desktop standalone windows: safe areas, the virtual
   keyboard, the Chat composer, the editor save bar, and scroll containment.
2. Verify the leaving-Studio flow on desktop, Android, and iOS for site, Dashboard, and
   external links, and for downloaded documents and images. If a platform has no way back,
   Studio opens the site and Dashboard links in the system browser on that platform.
3. Add an Install row to the Account workspace only where `beforeinstallprompt` exists.
   On iOS, Account shows a line of Add to Home Screen guidance and no button.
4. Verify sign-out, an expired session, and a session revoked while the app is open.

Gate: every Studio workspace is usable in standalone mode on desktop, Android, and iOS;
browser-tab behavior is unchanged; the authenticated smoke passes.

### Phase 3 — Offline page

1. Serve the worker and the offline page from Studio.
2. Register the worker from the shell with scope `{routePath}`. A registration failure is
   logged to the console and nothing else changes.
3. Test coexistence with the site worker on a brain that has both.

Gate:

- Offline navigation inside Studio renders the offline page; reconnecting and retrying
  loads the live shell.
- Cache Storage holds the offline page and nothing else under `studio-`.
- An active editor save and an active Chat stream continue across a worker update.
- With the site installable, the site worker still controls public pages and the Studio
  worker controls Studio pages.

## Validation

### Unit and route tests

- Manifest shape, content type, start URL and `id` for default and custom `routePath`.
- Chat shortcut present only when native Chat is configured.
- Icon routes: sizes, content type, immutable caching.
- Manifest and icon routes answer without a session.
- Shell head tags on both `{routePath}` and `/chat`.
- Worker request matrix: handles navigations under `{routePath}` only; ignores `/chat`,
  `/login`, `{routePath}/api/**`, assets, and sibling paths such as `{routePath}-config`.
- Studio API and shell responses are never keepable by the site worker: `Cache-Control`
  absent, `no-store`, or `private`.

### Browser tests

Build the UI with `bun run --filter @brains/studio build:ui`, then run
`CONSOLE_CHROMIUM_PATH=/path/to/chrome bun test scripts/console-visual/studio-install.test.ts`
from the repository root. The test uses an isolated profile and the console fixtures.

- Installability criteria pass in Chromium.
- No document-level overflow in the standalone viewports.
- Cache Storage contents after visiting Home, an editor, Chat, Account, and `/login`.

### Manual smoke

- Chromium desktop: install, relaunch, sign out, sign in.
- Android: install, safe areas, keyboard.
- iOS: Add to Home Screen, passkey sign-in, leaving and returning to Studio.
- Brain stopped, then restarted.

## Risks

- **A browser still requires a worker to install.** Chrome 142 desktop reports no
  installability errors for a manifest with 192 and 512 px icons and no worker. The
  released app includes the scoped worker and passed Android installation checks.
- **Two apps with scope `/` on one origin.** Chrome 142 can install and launch both
  identities via its DevTools protocol, but suppresses `beforeinstallprompt` when the
  site is already installed. Narrowing Studio's scope to `/studio` did not restore the
  offer and Chrome ignored the Chat shortcut. Keep `/` for Chat and sign-in. Account
  never shows a button without an actual browser offer.
- **The operator is stranded on a public page in the app window.** Each target platform
  has its own way back; Phase 2 verifies it on a device, iOS in particular.
- **The site worker keeps a Studio response.** Studio responses stay non-keepable, and a
  test asserts it.
- **Installation reads as an offline promise.** The offline page states that the brain is
  unreachable; release notes describe an installable app that needs a connection.

## Done when

- An operator can install Studio on Chromium desktop, Android, and iOS and relaunch it.
- Sign-in, Chat, and every workspace work inside the installed window.
- A brain with an installable site and an installed Studio shows no interference between
  the two.
- Nothing authenticated is stored in Cache Storage.
- Studio in a browser tab behaves as before.
