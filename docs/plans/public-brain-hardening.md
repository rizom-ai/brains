# Plan: Hardening for public traffic

## Status

In progress. Four of the seven changes are built, two of them with a remainder; three are open.

| Change                      | State                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| Visitor address             | Built.                                                                                            |
| Edge caching                | Built in the brain. Open: paperstage.tech still runs its own dashboard Cache Rule.                |
| Fleet version bump          | Built as `brains-ops bump`. The duplicate `pin:site` helper is retired.                           |
| Capacity report             | Built as a contract, the `capacity` tool and a Studio panel. Open: the `/health/operate` section. |
| Admission as rows           | Open.                                                                                             |
| Change notices with entries | Open.                                                                                             |
| Browser code as modules     | Open.                                                                                             |

## Goal

A brain that opens to the public should be safe and observable by default. The operator does not hand-tune limits, maintain path lists in a CDN dashboard, or read code to find out what will break first. Seven changes, each independent:

1. The brain knows the visitor's real address behind its proxy.
2. Admission limits are configuration without a hard ceiling.
3. The brain owns its edge caching.
4. Proposing a fleet release is one command. An approved merge starts deployment automatically.
5. Browser code is built from modules and tested against a DOM.
6. A running brain reports its own capacity.
7. Change notices say which entries changed.

## Shipped baseline

- **Visitor address.** The HTTP host resolves the visitor's address once (`visitorAddress` in `shared/utils/src/network.ts`) and passes it in the transport context beside the socket peer. `http.proxy` names what is in front: behind a private peer it is `cf-connecting-ip` with `cloudflare` (the default), the last `x-forwarded-for` entry with `reverse-proxy`, else the peer; with `none`, or from a public peer, no header is read. Every limit on one network reads it through `countedNetwork`, which leaves out an address that is not public. The generated deploy scripts restrict a server's web ports to Cloudflare's address ranges (`origin-firewall.ts`).
- **Edge caching.** With `http.edgeCacheSeconds` set, production pages send `CDN-Cache-Control: max-age=<seconds>` and `Cache-Control: public, max-age=60`. A route's own response does not carry the edge header. After a production build, site-builder sends `siteEdgePurgeContract`; the `cloudflare-cache` plugin answers it by emptying the zone.
- **Fleet version bump.** `brains-ops bump <repo> <cohort|handle> (--brain <version> | --site <version>) [--contains <sha>]` sets the pin and locks images in a temporary worktree, then opens a scoped PR. The proposer never approves its own inputs. Approved merges start Build, Reconcile and Deploy; the deployment workflow verifies operational health.
- **Capacity report.** `capacityReportContract` collects limits from the shell (job slots, HTTP host), forms and public-spend. The `capacity` tool and a Studio panel show them.

## Today

### Edge caching

- paperstage.tech has a dashboard Cache Rule that ignores the origin's headers, caches for 5 minutes at the edge, and excludes a hand-kept path list.

### Capacity

- `/health/operate` does not include the capacity report.

### Admission storage

- `FormAdmission` keeps one JSON record per form, under key `ledger`: counters, every network bucket and every live token. Each request rewrites the whole record with compare-and-set, retrying up to 16 times (`shared/forms/src/admission.ts`).
- The schema caps every policy limit, counter, bucket map and entry map at 1,000 (`shared/forms/src/admission-state.ts:3,49-51,93,96`). The cap is what keeps the record small. No comment explains it.
- The same one-record shape is used by form receipts (`MAX_RECEIPTS = 1000`), the public spend ledger, web-chat guest admission, and A2A public asks and search allowance.
- Workaround in place: paperstage's paste form issues its token at save (`tokenAt: "save"`), so opening the editor touches no admission state.

### Browser code

- Plugin and site browser code is written as template strings. In paperstage-intake alone that is about 3,250 lines across 12 files; the editor script is about 850 lines with inlined logic blocks.
- Tests assert substrings and that `new Function(script)` parses. Pure logic is kept in separate strings and evaluated in tests.
- `Bun.build` already bundles browser code for web-chat, Studio, `packages/ui` and the operator view.
- happy-dom is already a dev dependency in ten packages. paperstage-intake has neither.

### Change notices

- `ProjectionWaveReady` carries `sourceTypes` and `changedTargetTypes` only (`shared/contracts/src/projection-wave.ts`).
- The scheduler holds each changed target's type, id and operation (`ProjectionChangedTarget`, `shell/entity-service/src/schema/projection-state.ts`) and drops them when it builds the summary (`shell/core/src/projection-wave-scheduler.ts`).
- Site-builder auto-rebuild is the only consumer. It rebuilds preview, or production when there is no preview, for any non-note type.

## Design

### Edge caching

- paperstage.tech sets `http.edgeCacheSeconds` and enables `cloudflare-cache`. Its dashboard rule becomes one generic rule, "eligible for cache, respect origin headers", with no path list.

### Fleet version bump

- Use `brains-ops bump --site` from a trusted operator checkout. Keep the preparation of executable inputs separate from their approval under the [deployment trust plan](./deploy-host-identity.md).

### Capacity

- The capacity report becomes a section of `/health/operate` for operators.

### Admission as rows

- Runtime state gains a counter primitive: an atomic increment-with-limit per key inside a window. Tokens become one row each, with an expiry.
- `FormAdmission` moves to it. A request touches its bucket row, the global row and at most one token row, never the whole ledger.
- The 1,000 ceilings go away. Limits keep a sanity maximum sized to the store, not to a JSON record.
- Migration: on first run, the old `ledger` record is read once and dropped. Live tokens are carried over, and counters restart with the window.
- Receipts, the spend ledger and the guest and A2A allowances move later, one at a time, only where their records grow with traffic.

### Browser code as modules

- A plugin's browser code lives in `src/browser/*.ts`, as ordinary modules with imports.
- A build step (`Bun.build`, `target: "browser"`) emits one file per entry. The plugin serves the files through `staticAssets` with the content hash it uses today, so routes and `scriptSrc` do not change.
- Pure logic is imported, not inlined, and unit tested directly. Page scripts are tested under happy-dom against the rendered page, following `plugins/studio/test/ui-dom-preload.ts`.
- paperstage-intake moves first, one script per PR, starting with the editor. Sites' inline scripts, such as `HOMEPAGE_ATLAS_SCRIPT`, follow the same shape later.

### Change notices with entries

- `ProjectionWaveReady` gains `changedTargets: {entityType, entityId, operation}[]`, capped. Over the cap, it sends types only, so a consumer must treat a missing list as "anything changed".
- Site-builder uses it to skip a production rebuild when every changed entry is an upsert of a draft. A delete always rebuilds, because a deleted entry's status can no longer be read. Preview behavior is unchanged.
- Status is read at decision time from the entity service, not carried in the notice.

## Phases

Each phase is one PR, or a short series, and ships on its own.

1. **Edge caching remainder.** paperstage.tech moves to the generic rule.
2. **Bump remainder.** rover-pilot's `pin:site` removed.
3. **Capacity remainder.** The `/health/operate` section.
4. **Admission as rows.** The runtime-state counter primitive, then forms. The ceilings go after.
5. **Change notices with entries.** Contract field, scheduler and site-builder.
6. **Browser modules.** Build step and happy-dom harness with the editor first, then the remaining paperstage-intake scripts one at a time.

Phases 1–2 remove the launch workarounds. 4–6 remove the ceilings and the drag behind them.
