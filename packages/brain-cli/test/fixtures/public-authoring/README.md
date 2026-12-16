# Public authoring `0.2` reference packages

These eleven standalone packages are the executable reference for the external
`0.2.x` authoring API. They are one cohesive example rather than unrelated
snippets: a Brain that saves bookmarks, derives reading digests, keeps a reader
profile under one steward, keeps reminders, accepts webhook and Campfire events,
and renders a reading-library site.

The existing `@rizom/brain` peer floors record the original contracts:
`>=0.2.0-alpha.272` for the original packages, `>=0.2.0-alpha.304` for
account settings and `>=0.2.0-alpha.339` for operator composition. The
fixtures have evolved since then. At nomination, verify the first published
release containing every contract each fixture now uses. In particular, the
operator and reminders fixtures use capability APIs not in Brain alpha 1048.
Use local packed proofs until a matching alpha is published.

Start with the practical guide at `docs/external-plugin-authoring.md`. Use this
directory when you want complete source, manifests, and TypeScript
configuration that have actually passed the package boundary.

## System map

```text
@fixture/reading-entities
  bookmark ──bookmark-digest projection──▶ reading-digest
      ▲                                      ▲
      │                                      │
@fixture/reading-insights                    │
  compile-reading-digest tool ──▶ durable job┘
      ▲
      │
@fixture/reading-webhook
  authenticated HTTP route + event-feed daemon

@fixture/campfire-interface
  authenticated inbound chat + send/edit/deliver

@fixture/reading-site
  layout + route + schema-backed hero + shelf of @rizom/brain-ui cards
  + entity display + assets

@fixture/reader-brain
  use() + bundle + identity + site composition
```

## Read in this order

| Step | Package                                                                   | What it demonstrates                                                                                         |
| ---- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1    | [`entity`](./entity/src/index.ts)                                         | `defineEntity`, inferred `EntityOf`, definition-based projection, typed target writes                        |
| 2    | [`service`](./service/src/index.tsx)                                      | Parsed config/setup state, resources/prompts/templates, reusable job contract, handler, tools                |
| 3    | [`interface`](./interface/src/index.ts)                                   | Two-stage definition, protocol routes, idempotent deliveries in runtime state, cross-package jobs, daemon    |
| 4    | [`message-interface`](./message-interface/src/index.ts)                   | Channel/recipient declaration, a resume cursor in runtime state, authenticated inbound, normalized transport |
| 5    | [`site`](./site/src/index.tsx)                                            | Site definition, typed content, routes/layout, public UI components, entity display, CSS, head script, asset |
| 6    | [`brain-definition`](./brain-definition/src/index.ts)                     | Typed `use()`, configured definitions, bundle membership, identity, and site selection                       |
| 7    | [`operator-surface`](./operator-surface/src/index.ts)                     | Account settings, Dashboard semantics, Studio query state/catalogs/actions, and prepared confirmation        |
| 8    | [`account-settings-interface`](./account-settings-interface/src/index.ts) | Interface-family account settings and runtime-owned account daemon lifecycle                                 |
| 9    | [`profile-steward`](./profile-steward/src/index.ts)                       | Stewardship: the one package that writes the reader profile, and the contract it answers for changes         |
| 10   | [`profile-import`](./profile-import/src/index.ts)                         | An importer that asks the steward through its contract instead of writing the profile itself                 |
| 11   | [`reminders`](./reminders/src/index.ts)                                   | One service end to end, and [its own test](./reminders/test/reminders.exercise.ts) on `@rizom/brain/testing` |

The message transport keeps its ordinary protocol client in
[`campfire-client.ts`](./message-interface/src/campfire-client.ts). That split
is intentional: the public API owns Brain integration, while the package owns
its transport SDK code.

## Additive operator contracts

[`operator-surface`](./operator-surface/) and
[`account-settings-interface`](./account-settings-interface/) are the checked
fixtures for the post-`v0.2.0` Dashboard, Studio, and per-account settings
milestone. The second fixture keeps the IMAP proof in the interface family that
owns inbound connection lifecycle. Their approved exports are classified in
the stable ledger, and the Phase 6 packed consumer installs both with the
entity/service dependencies from one immutable Brain tarball. The operator
fixture compiles typed Dashboard and Studio profiles, host-owned query state,
prepared confirmation, and bounded view composition without UI code. The
account-settings fixture's floor is `>=0.2.0-alpha.304`, and the operator
fixture's `>=0.2.0-alpha.339`. The operator fixture's
[capability inventory](./operator-surface/CAPABILITY_INVENTORY.md) records the
checked built-in equivalence boundary.

## Entity-to-template flow

The reference entity package declares no presentation templates; its
`presentation-type-canary.ts` shows the entity `templates` and `feed` slots and
a package's `dataSources`. The service fixture shows the composition path:

1. export the `bookmark` entity definition from the entity package;
2. import it into the service package;
3. read it with `entities.get(bookmark, id)` in the durable job;
4. transform it into the shared `digestResult` schema;
5. call `templates.format("digest", result)`;
6. publish the formatted text or return/persist it through the desired domain
   capability.

The `digest` template and `digest` view deliberately reuse the exact
`digestResult` schema object. The template produces Markdown; the view produces
web output. Neither is the entity's optional persistence Markdown codec, and a
site route's `template: "library:hero"` is a section reference rather than a
service formatter.

## What to copy

Copy the package closest to your use case, then delete capabilities you do not
need. In particular:

- an entity package with one entity can default-export its focused entity
  package without inventing adapter classes;
- a service without durable work can omit `defineJob()` and `jobs` entirely;
- an interface without a listener can omit `daemons`;
- an outbound-only message transport can omit `listen`, `send`, and `edit` and
  implement only `channel` plus `deliver`;
- a site can omit any structural field it does not use.

Do not copy fixture package names or IDs as framework conventions. Names such as
`reading-insights` and `bookmark-digest` are domain choices.

## What the examples intentionally do not contain

Author source contains no:

- private workspace imports or direct Zod dependency;
- package-manifest/name/version import;
- cast or `unknown` bridge around public callbacks;
- runtime-owned entity base fields;
- fully qualified capability names;
- registry call, queue contract, or process-role branch;
- class-based plugin lifecycle;
- placeholder method required only to satisfy a base class.

The runtime supplies package scoping, registration/finalization, rollback,
shutdown, entity storage/search, projection scheduling, durable execution,
caller permissions, conversations, attachment policy, and progress tracking.

## Standalone package shape

Every reference package has:

- a private fixture manifest that mirrors a publishable ESM package;
- one default definition export;
- generated JavaScript/declaration export paths;
- a self-contained strict `tsconfig.json` with no monorepo `extends`;
- the Brain peer floor for the contract it was written for;
- only public family imports in author source.

The test harness injects exact SDK development dependencies while building the
fixtures. A real external package should declare both:

```json
{
  "peerDependencies": {
    "@rizom/brain": ">=0.2.0 <0.3.0"
  },
  "devDependencies": {
    "@rizom/brain": "0.2.0"
  }
}
```

A site package also needs exact direct dependencies on `@rizom/site` and
`@rizom/brain-ui`. The component library versions with `@rizom/brain`;
the Site SDK releases independently. The harness substitutes the tested
artifacts for the fixture's original pins.

## How the evidence works

Normal PR and pre-commit tests run focused contract coverage plus one canonical
packed-install/startup canary. The complete local compatibility matrix runs
nightly, on demand, and before publication. It builds and packs local SDK
artifacts, then builds each fixture and installs the complete consumer outside
the monorepo. The compatibility scenarios exercise:

- package loading, metadata inference, and typed composition;
- entity CRUD/FTS/visibility, projection convergence, and restart durability;
- durable job enqueue, worker execution, progress, result, and recovery;
- route authentication/caller resolution, daemon readiness, shutdown, and
  worker exclusion;
- message descriptor/delivery/listener/send/edit behavior;
- running-app preview rebuild and generated site output.

Run the source/ledger and checked-documentation examples:

```bash
bun test packages/brain-cli/test/public-authoring-golden.test.ts \
  packages/brain-cli/test/public-authoring-docs.test.ts
```

Run all local packed proofs through the same command used by nightly and release
CI. It builds and packs Brain once, then reuses that immutable tarball while
each scenario keeps isolated mutable state:

```bash
bun run test:packed:compat
```

The packed files the matrix runs are skipped by ordinary `bun test`
unless `RIZOM_PUBLIC_API_PACKED_EVIDENCE=1`; use the command above rather than
setting the flag directly. The canonical packed consumer remains in ordinary
tests.

The npm registry matrix is opt-in and exact-version only. Set `BRAIN_ALPHA`
and `SITE_VERSION` to the versions under review, not npm tags:

```bash
RIZOM_PUBLIC_API_REGISTRY_EVIDENCE=1 \
RIZOM_PUBLIC_API_BRAIN_VERSION="${BRAIN_ALPHA:?}" \
RIZOM_PUBLIC_API_SITE_VERSION="${SITE_VERSION:?}" \
bun test packages/brain-cli/test/public-authoring-registry-packed.test.ts
```

It verifies installed versions, licenses, declarations, export maps, removed
entry points, the builds of the eight fixtures it covers, and standalone
startup. It refuses
ranges and preserves each fixture's first-containing-release floor while
requiring the nominated alpha to satisfy every peer range.

The provider-backed nomination harness is separately opt-in and requires an
explicitly supplied provider key. It installs the same exact registry versions
and never reads repository secret files:

```bash
RIZOM_PUBLIC_API_LIVE_EVIDENCE=1 \
RIZOM_PUBLIC_API_BRAIN_VERSION="${BRAIN_ALPHA:?}" \
RIZOM_PUBLIC_API_SITE_VERSION="${SITE_VERSION:?}" \
OPENAI_API_KEY="${OPENAI_API_KEY:?}" \
bun test packages/brain-cli/test/public-authoring-live-packed.test.ts
```

## Contract files

- [`export-ledger.json`](./export-ledger.json) classifies every authoring export
  as stable, advanced-with-consumer, or internal/removable. The advanced list
  must stay empty for `0.2`; only stable names are exported. Every stable name
  is imported by a fixture, a fixture's own test or canary, or one of the
  packed consumers, and the golden test checks it. The ledger lists as stable
  or advanced only names its entry exports; internal/removable names are not
  exported.
- `docs/public-release/AUTHORING_API_0.2.md` is the human-readable patch-stable
  symbol ledger.
- `docs/public-release/AUTHORING_0.2_MIGRATION.md` maps removed alpha signatures
  to the declarative API.

There is no compatibility-facade category. If prose and fixture source disagree,
the checked fixture and export ledger are authoritative.
