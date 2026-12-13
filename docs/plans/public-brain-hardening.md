# Plan: Hardening for public traffic

## Status

Proposed. Nothing in this plan is built. The defects it names are live on every fleet brain; paperstage.tech found them first, as the first brain with anonymous public writes. Its launch-time workarounds are listed under [Today](#today) so they can be removed as each phase lands.

## Goal

A brain that opens to the public should be safe and observable by default. The operator does not hand-tune limits, maintain path lists in a CDN dashboard, or read code to find out what will break first. Seven changes, each independent:

1. The brain knows the visitor's real address behind its proxy.
2. Admission limits are configuration without a hard ceiling.
3. The brain owns its edge caching.
4. Moving a fleet brain to a release is one command.
5. Browser code is built from modules and tested against a DOM.
6. A running brain reports its own capacity.
7. Change notices say which entries changed.

## Today

### 1. Visitor address

- The HTTP host passes the socket peer as `remoteAddress` and deliberately ignores headers (`shell/http-host/src/server-manager.ts:242-246`).
- The request path is visitor → Cloudflare (proxied DNS, `packages/brain-cli/templates/deploy/scripts/update-dns.ts:101`) → kamal-proxy → brain. So the peer is always kamal-proxy's private container address.
- The forms engine buckets by that peer (`shared/forms/src/network.ts`, `peerNetwork`). In production every visitor shares one bucket, so per-network limits never bind before the global ones.
- Two places already read a client header, and they disagree:
  - `plugins/paperstage-intake/src/visitors.ts:168-179` trusts `cf-connecting-ip` only when the peer is private. This is the right rule, but it is local to one plugin.
  - `shell/auth-service/src/oauth-endpoints.ts:123-135` trusts `cf-connecting-ip`, then `x-forwarded-for`, then `x-real-ip`, from any peer, assuming a proxy canonicalizes them. That holds for requests through Cloudflare. A request that reaches the server directly, or a brain without Cloudflare, can pick its own bucket for dynamic client registration.

### 2. Admission storage

- `FormAdmission` keeps one JSON record per form, under key `ledger`: counters, every network bucket and every live token. Each request rewrites the whole record with compare-and-set, retrying up to 16 times (`shared/forms/src/admission.ts:242-292`).
- The schema caps every policy limit, counter, bucket map and entry map at 1,000 (`shared/forms/src/admission-state.ts:3,49-51,93,96`). The cap is what keeps the record small. No comment explains it.
- The same one-record shape is used by form receipts (`MAX_RECEIPTS = 1000`), the public spend ledger, web-chat guest admission, and A2A public asks and search allowance.
- Workaround in place: paperstage's paste form issues its token at save (`tokenAt: "save"`), so opening the editor touches no admission state.

### 3. Edge caching

- The host sets `public, max-age=3600` for production pages, `no-cache` for preview, `no-cache` for any status ≥ 400, and immutable for content-addressed files. A handler's own header wins, which is how forms send `no-store` (`server-manager.ts:64-73,212-223,403-418`).
- Nothing tells a CDN anything different from what it tells a browser: there is no `s-maxage` and no `CDN-Cache-Control`.
- Nothing purges the edge after a production build. The only Cloudflare API use in the repo is analytics (`plugins/analytics/src/lib/cloudflare-client.ts`).
- Workaround in place: paperstage.tech has a dashboard Cache Rule that ignores the origin's headers, caches for 5 minutes at the edge, and excludes a hand-kept path list (`/studio`, `/api`, `/mcp`, `/health`, `/ask`, `/auth`, `/oauth`, `/.well-known`, `/a2a`, `/paperstage/`, `/write`). The list fell behind the brain's routes twice, both times serving one form token to every visitor.

### 4. Fleet version bump

To move an instance to a release, an operator in rover-pilot has to:

- find the `chore(release): version packages` commit and check that it contains the change;
- edit `brainVersionOverride` in `cohorts/<cohort>.yaml`;
- run `brains-ops images:lock .`, with a fresh Bun cache if npm published minutes ago;
- commit the new `deploy/runtime/<tag>/`;
- push;
- watch Build, then the Deploy that Reconcile's commit triggers.

A missed lock fails Build with "Missing or invalid runtime lock". `scripts/pin-site.ts` already covers the site half: it bumps `siteOverride.version`, checks the release's git head against a commit, opens, merges and watches a PR. It neither locks images nor bumps brain versions. Sessions also share one rover-pilot checkout, so a commit can land on another session's branch.

### 5. Browser code

- Plugin and site browser code is written as template strings. In paperstage-intake alone that is about 3,250 lines across 12 files; the editor script is about 850 lines with inlined logic blocks.
- Tests assert substrings and that `new Function(script)` parses. Pure logic is kept in separate strings and evaluated in tests.
- `Bun.build` already bundles browser code for web-chat, Studio, `packages/ui` and the operator view.
- happy-dom is already a dev dependency in ten packages. paperstage-intake has neither.

### 6. Capacity

- Each limit lives in its own place:
  - job slots: `jobQueue.workerConcurrency` and per-type `slots`;
  - forms admission: `FORM_POLICY_DEFAULTS` plus a plugin's `intake` overrides;
  - spend: the public-spend ledger;
  - HTTP: only `idleTimeout`.
- `/health/ready`, `/health/operate` and the `status` tool report none of them.

### 7. Change notices

- `ProjectionWaveReady` carries `sourceTypes` and `changedTargetTypes` only (`shared/contracts/src/projection-wave.ts:13-45`).
- The scheduler holds each changed target's type, id and operation (`ProjectionChangedTarget`, `shell/entity-service/src/schema/projection-state.ts:240-245`) and drops them when it builds the summary (`shell/core/src/projection-wave-scheduler.ts:349-367`).
- Site-builder auto-rebuild is the only consumer. It rebuilds preview, or production when there is no preview, for any non-note type.

## Design

### 1. One trusted visitor address

- The HTTP host resolves the visitor address once and passes it in the transport context beside the peer.
- **Rule:** if the socket peer is private, use `cf-connecting-ip`, then the first valid `x-forwarded-for`. Otherwise, or when neither header is valid, use the peer. This is paperstage's rule, moved down.
- **Field:** `WebRouteTransportContext` gains `visitorAddress`. `remoteAddress` stays the socket peer, so loopback-only routes keep their meaning.
- **Callers:**
  - Forms, paperstage-intake and auth-service read `visitorAddress`.
  - `visitors.ts` loses its own header handling.
  - auth-service stops trusting headers from public peers.
- **Exposure:** the rule is only as strong as the origin's reachability. Every request reaches the brain through kamal-proxy, so the peer is always private. A request sent straight to the server, past Cloudflare, can carry a forged `cf-connecting-ip` that kamal-proxy passes on. See Decisions.

```text
request → host
  peer private? ── no ──→ visitorAddress = peer
       │ yes
  cf-connecting-ip valid? ── yes → visitorAddress = header
       │ no
  x-forwarded-for first valid? ── yes → header
       │ no
  visitorAddress = peer
```

### 2. Admission as rows

- Runtime state gains a counter primitive: an atomic increment-with-limit per key inside a window. Tokens become one row each, with an expiry.
- `FormAdmission` moves to it. A request touches its bucket row, the global row and at most one token row, never the whole ledger.
- The 1,000 ceilings go away. Limits keep a sanity maximum sized to the store, not to a JSON record.
- Migration: on first run, the old `ledger` record is read once and dropped. Live tokens are carried over, and counters restart with the window.
- Receipts, the spend ledger and the guest and A2A allowances move later, one at a time, only where their records grow with traffic.

### 3. The brain owns its caching

- **Production pages** send `Cache-Control: public, max-age=60` for browsers, and `CDN-Cache-Control: max-age=300` for the edge (configurable as `site.edgeCache`, default off).
- **Per-response rules** need no list:
  - a handler that sends `no-store` or `private` is never edge-cached;
  - status ≥ 400 is never edge-cached;
  - forms, Studio, auth, MCP, A2A and health keep their own headers.
- **Edge purge:** after a successful production build, site-builder asks a purge contract to empty the zone's cache. A Cloudflare implementation lives in a small plugin that uses a zone-scoped purge token; brains without it simply wait out the 300 seconds.
- **The dashboard rule** becomes one generic rule, "eligible for cache, respect origin headers", with no path list. paperstage.tech's custom rule is replaced by it.

### 4. `brains-ops bump`

`brains-ops bump <cohort|handle> --brain <version> [--site <version>] [--contains <sha>]` runs from any rover-pilot checkout and does all of it:

1. Creates a temporary worktree on a fresh `origin/main`, never touching the operator's checkout.
2. Resolves the version's release commit. With `--contains`, it checks that the commit is an ancestor and refuses otherwise.
3. Sets `brainVersionOverride` and, with `--site`, the site pin.
4. Runs `images:lock` with a throwaway Bun cache, and checks that `bun.lock` exists and no `.incomplete` marker is left.
5. Commits, opens a PR, waits for a clean merge state, and merges.
6. Watches Build, Reconcile and the Deploy that Reconcile triggers. Then it reads `/health/ready` on the instance, and reports the deployed image tag or the first failing run.

`pin:site` becomes `bump --site` and is removed.

### 5. Browser code as modules

- A plugin's browser code lives in `src/browser/*.ts`, as ordinary modules with imports.
- A build step (`Bun.build`, `target: "browser"`) emits one file per entry. The plugin serves the files through `staticAssets` with the content hash it uses today, so routes and `scriptSrc` do not change.
- Pure logic is imported, not inlined, and unit tested directly. Page scripts are tested under happy-dom against the rendered page, following `plugins/studio/test/ui-dom-preload.ts`.
- paperstage-intake moves first, one script per PR, starting with the editor. Sites' inline scripts, such as `HOMEPAGE_ATLAS_SCRIPT`, follow the same shape later.

### 6. Capacity report

- A `capacity` contract, collected from every plugin, like status. Each answer names a limit, its configured value, its current use where known, and where it is set.
- The shell answers for job slots, the HTTP host for its settings, forms for each form's admission policy and current window, and public-spend for budget and spend.
- Surfaced as the `capacity` tool, so `brain tool capacity --remote` works, as a section of `/health/operate` for operators, and as a Studio panel.

### 7. Change notices with entries

- `ProjectionWaveReady` gains `changedTargets: {entityType, entityId, operation}[]`, capped. Over the cap, it sends types only, so a consumer must treat a missing list as "anything changed".
- Site-builder uses it to skip a production rebuild when every changed entry is an upsert of a draft. A delete always rebuilds, because a deleted entry's status can no longer be read. Preview behavior is unchanged.
- Status is read at decision time from the entity service, not carried in the notice.

## Phases

Each phase is one PR, or a short series, and ships on its own.

1. **Visitor address.** Host resolution, the forms and auth-service callers, and `visitors.ts` folded in. Tests use forged headers from public and private peers.
2. **Edge caching.** Origin headers, the purge contract and the Cloudflare plugin. paperstage.tech moves to the generic rule.
3. **`brains-ops bump`.** In `packages/brains-ops`, with rover-pilot's `pin:site` removed.
4. **Capacity report.** Contract, tool and `/health/operate` section first, then the Studio panel.
5. **Admission as rows.** The runtime-state counter primitive, then forms. The ceilings go after.
6. **Change notices with entries.** Contract field, scheduler and site-builder.
7. **Browser modules.** Build step and happy-dom harness with the editor first, then the remaining paperstage-intake scripts one at a time.

Phases 1–3 remove the launch workarounds. 4 makes the next launch a lookup. 5–7 remove the ceilings and the drag behind them.

## Decisions

- **Origin exposure (phase 1).** Restrict the fleet servers' web ports to Cloudflare's address ranges with a Hetzner firewall, or require authenticated origin pulls. Without one of them, a forged `cf-connecting-ip` sent straight to the origin is trusted. Recommended: the firewall, which also blocks bypassing the cache.
- **Purge scope (phase 2).** Purge the whole zone after a production build, or only changed URLs. Recommended: the whole zone. A build rewrites most pages anyway, and URL lists need the build's diff.
- **Edge time-to-live (phase 2).** The 300-second edge default when `site.edgeCache` is on.
- **Bump merge path (phase 3).** Direct push to rover-pilot main, or PR and merge as `pin:site` does. Recommended: PR, which keeps the Operator Commit Guard on the change and a record of each bump.
