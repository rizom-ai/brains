# NPM Package Boundary Plan

## Status

Accepted direction. Near-term: the external authoring path is already alpha-usable through `@rizom/brain/*`, and this plan narrows the publishing target for official plugin/entity packages. The stable `0.2` authoring boundary itself is owned by [public-authoring-api-0.2.md](./public-authoring-api-0.2.md).

Fact-checked against the tree 2026-12-05:

- The authoring surface lives in the private `@brains/sdk` workspace (`packages/brain-sdk`). `@rizom/brain` (packages/brain-cli) ships `.`, `./chat`, `./model`, `./entities`, `./services`, `./interfaces`, `./testing`, `./deploy`, and the `./cli` bin; the root, `./entities`, `./services`, and `./interfaces` entries re-export `@brains/sdk`.
- Declaration cleanliness is already guarded: `findInternalDeclarationImports` in `packages/brain-cli/scripts/build.ts` fails the build when generated declarations contain `@brains/*` imports.
- The in-repo authoring boundary is closed: every entity, plugin, interface, and site package is a declarative definition with no class bases, and `bun run arch:check` enforces that its source imports `@brains/sdk` and shared libraries, never the shell. That rule still admits private workspaces, so it is not the published-official-plugin dependency rule from migration step 4.
- The blessed `z` is exported from `@rizom/brain/entities`, `@rizom/brain/services`, and `@rizom/brain/interfaces`, so external plugin fixtures no longer declare their own `zod` dependency.
- Milestone A has not started: `@brains/note` is private and still depends on private workspaces (`@brains/sdk` including `internal/entity-runtime` and `internal/presentation`, `@brains/utils/*`, `@brains/contracts`, `@brains/atproto-contracts`, `@brains/document`); `@brains/plugins` is only a dev dependency. No `@rizom/brain-plugin-*` package exists yet.

New external-facing plugin/entity work should not add private `@brains/*` shortcut imports when a suitable public `@rizom/brain/*` surface exists or should be added. Existing packages can migrate package-by-package, but new work should move toward the public-only shape instead of deepening private coupling.

## Goal

Make official plugins/entities publishable to npm without exposing internal workspace packages as part of the public authoring contract.

The public contract should answer two questions:

1. What packages can an external plugin author depend on?
2. What packages can an official publishable plugin/entity package depend on?

## Publishing source

Official plugin/entity packages should publish from this monorepo first. Extract packages to separate repositories only when independent lifecycle, ownership, or community-maintenance needs justify the extra release infrastructure.

## Naming convention

Public plugin packages should use distinctive Rizom Brain names for npm discovery:

- official packages: `@rizom/brain-plugin-*`, for example `@rizom/brain-plugin-note`
- scoped third-party packages: `@scope/rizom-brain-plugin-*`, for example `@yeehaa/rizom-brain-plugin-calendar`
- unscoped third-party packages: `rizom-brain-plugin-*`

Recommended discovery keywords:

```json
["rizom", "rizom-brain", "rizom-brain-plugin"]
```

Keep `@brains/*` as the private workspace/internal implementation scope, not the public npm plugin namespace.

## Package tiers

### Tier 1: public runtime package

- `@rizom/brain`

This is the installed product and public authoring package. It owns the stable plugin-authoring subpaths already planned/documented under `@rizom/brain/*`.

### Tier 2: public authoring subpaths

Published from `@rizom/brain`, not separate `@brains/*` npm packages unless a later need proves otherwise. Shipping today (2026-12-05):

- `@rizom/brain` (root)
- `@rizom/brain/entities`
- `@rizom/brain/services`
- `@rizom/brain/interfaces`
- `@rizom/brain/chat`
- `@rizom/brain/model`
- `@rizom/brain/testing`
- `@rizom/brain/deploy`
- optional future `@rizom/brain/ui` or equivalent template/UI subpath

These subpaths are the public face of `@brains/sdk`. They must have generated declarations with no `@brains/*` imports (enforced by `findInternalDeclarationImports` in `scripts/build.ts`).

Subpath curation rule (decided 2026-06-10): the list above is the
registry. Adding a subpath requires a named concrete consumer (a
package or fixture that needs it today, not speculatively), a
declaration-leak-clean build, and an edit to this list in the same
change. Anything that can't name its consumer stays internal; this
rule exists so the SDK doesn't accrete the way `@brains/utils` did.

### Tier 3: official publishable plugin/entity packages

Examples:

- internal workspace: `@brains/note` → public package: `@rizom/brain-plugin-note`
- internal workspace: `@brains/topics` → public package: `@rizom/brain-plugin-topics`
- internal workspace: `@brains/blog` → public package: `@rizom/brain-plugin-blog`
- internal workspace: `@brains/link` → public package: `@rizom/brain-plugin-link`
- internal workspace: `@brains/decks` → public package: `@rizom/brain-plugin-decks`
- internal workspace: `@brains/social-media` → public package: `@rizom/brain-plugin-social-media`

These packages may be published as official plugins, but they should consume only the same public authoring contract available to external plugins.

Allowed dependencies for published official plugins:

- `@rizom/brain` public subpaths
- normal third-party npm dependencies
- optional public UI/template package or subpath once defined

Disallowed dependencies for published official plugins:

- shell internals
- app internals
- private `@brains/*` workspaces
- internal shared packages such as `@brains/utils` unless intentionally promoted to a public npm package

### Tier 4: private internal workspaces

Examples:

- `@brains/utils`
- `@rizom/brain-ui/internal`
- shell service implementations
- registries, storage adapters, DB helpers, test harnesses

These may remain workspace-internal implementation details. They can be used by the runtime package and internal implementation code, but should not appear in published plugin package dependencies or generated declarations.

## Decision: do not publish `@brains/utils` as the SDK

`@brains/utils` is currently useful, but publishing it directly would freeze an accidental grab bag as public API. Instead:

- keep `@brains/utils` private/internal for now
- promote only proven stable utilities into curated `@rizom/brain/*` subpaths
- expose a blessed `z` from the `@rizom/brain/*` authoring subpaths for plugin/entity schema authoring, avoiding schema-version skew without publishing all utilities

### Zod version policy (decided 2026-06-10; updated after Zod 4 migration)

The blessed `z` cannot diverge from the workspace zod: the public
subpaths re-export schemas built with the workspace `z`, and mixing zod
majors in author code produces incompatible schema classes. So:

1. The blessed `z` **is** the workspace zod — now Zod 4. Plugin packages
   must not declare their own `zod` dependency; they use the blessed
   export exclusively (enforce with the step-4 dependency rules). The
   zod major is an SDK internal that authors inherit.
2. The repo-wide Zod 4 migration was a **release blocker for the first
   stable (non-alpha) `@rizom/brain`**; do not reintroduce Zod 3 into
   repo-owned schema boundaries or external plugin examples.
3. External plugin packages import `z` from `@rizom/brain/*`, not from `zod`,
   so the SDK owns the schema-version boundary.

The internal grab-bag has already been broken up: ops/env/cert moved to `@brains/deploy-support`, shared contracts to `@brains/contracts`, presentation/UI helpers to `@rizom/brain-ui`, entity URL/preview helpers to `@brains/site-composition`, formatters to `@brains/content-formatters`, and image markdown to `@brains/image`. Remaining boundary work is the curation question below: deciding which of the surviving `@brains/utils` primitives belong on the public `@rizom/brain/*` surface.

Candidate utilities to promote deliberately:

- public schema helpers that are part of entity/plugin contracts
- `Logger` type or a narrow public logger interface
- `ProgressReporter` type if plugin authors implement jobs
- stable ID helpers only if official plugins cannot avoid them
- frontmatter/markdown helpers required by entity adapters
- public error/result helpers used by tools/jobs

Non-candidates for promotion without more review:

- broad formatting internals
- filesystem/path helpers
- package build helpers
- internal process/env helpers
- implementation-specific logger constructors

## Decision: a narrow public UI package

`@rizom/brain-ui` (`packages/ui`) publishes a narrow stable surface: the components a site or plugin view renders entities with, each used by the public-authoring `site` fixture and classified in the export ledger. The rest of the component library is first-party, in `@rizom/brain-ui/internal`, which is not published.

A component moves to the public entry only with a fixture that uses it and a ledger entry. A publishable entity package does not depend on `@rizom/brain-ui/internal`.

## Import policy matrix

| Importer                           | Allowed imports                                                                    | Forbidden imports                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| External plugin package            | `@rizom/brain/*`, third-party deps                                                 | `@brains/*`, shell/app internals                    |
| Official publishable plugin/entity | `@rizom/brain/*`, third-party deps, approved public UI surface                     | shell/app internals, private `@brains/*` workspaces |
| `@rizom/brain` public entries      | curated contract modules only                                                      | exports that leak `@brains/*` declarations          |
| Internal runtime implementation    | internal workspaces as needed                                                      | leaking internal types through public entries       |
| Tests/fixtures                     | public entries for external-authoring tests; internal harnesses for internal tests | using internal imports in public fixture tests      |

## Migration strategy

### 1. Inventory official plugin dependencies

For each candidate official plugin/entity package, classify imports as:

- already public via `@rizom/brain/*`
- should be promoted to public contract
- should remain internal and be replaced by a local implementation or different abstraction
- should move to third-party dependency

Start with `@brains/note` because it is the smallest proof package: no TSX/UI dependency and only a narrow set of plugin/entity, contract, and utility imports to replace. Use `@brains/topics` later as a second-stage proof once the UI/template and formatter boundaries are clearer.

### 2. Expand public entries only from concrete needs

Add exports to `@rizom/brain/*` one small slice at a time. Each slice must satisfy the public contract rules:

- generated declarations contain no `@brains/*` imports
- external fixture or official plugin typecheck proves usage
- no shell/app implementation classes leak through the API

### 3. Convert one official plugin to public-only imports

Use `@brains/note` as the first proof package.

Acceptance for that package:

- package source imports no private `@brains/*` workspaces except its own package-relative imports
- package declarations/build output do not require private workspaces
- unit tests, package evals, and canonical professional-posture evals still pass

### 4. Add enforcement

Once one package proves the shape, add dependency-cruiser or lint rules:

- published official plugins cannot import private workspaces
- public entry declarations cannot contain `@brains/*`
- external plugin fixture cannot import `@brains/*`

### 5. Repeat package by package

Refactor packages in isolated worktrees, one package at a time. Do not combine public SDK expansion, dependency enforcement, and multiple package migrations in one PR unless the change is purely mechanical and already proven.

Sequencing gate: the `@brains/note` proof (Milestone A) waits for
nothing. Note is already a declarative SDK definition, so its migration
replaces `@brains/sdk/internal/*`, `@brains/utils/*`, and the contract
packages with public `@rizom/brain/*` imports or local code.

## Suggested first worktree

Branch/worktree:

```bash
refactor/npm-package-boundaries
```

### Milestone A: non-UI publish-path proof

First implementation slice:

1. inventory `@brains/note` imports
2. map each non-relative import to a public/private decision
3. add only the smallest missing `@rizom/brain/*` public exports needed by note
4. convert note imports
5. run targeted typecheck/tests/evals plus the canonical professional-posture eval

This milestone intentionally avoids the UI/template question. It proves the official-package dependency model, public SDK gaps, declaration cleanliness, and package-build shape without freezing a broader UI surface.

### Milestone B: UI/template publishing decision

Immediately after the non-UI proof, choose the public surface for TSX-heavy official packages. Do not move `@rizom/brain-ui/internal` components to the public entry just to unblock plugins. Decide from concrete package needs among:

1. package-local TSX/components plus `react` and `react-dom`;
2. narrow renderer/template contracts on a public `@rizom/brain/*` subpath; and/or
3. the stable `@rizom/brain-ui` components.

(`@rizom/ui` is no longer an option: it existed for multiple app-owned Rizom
site variants, and the one-site consolidation retired that need — its
components were folded into `@rizom/site-rizom-ai`; both `@rizom/ui` and the
intermediate `@rizom/site-rizom` package are deprecated.)

Then migrate the first UI-heavy package as the second proof before broad package-by-package rollout.

## First release scope

No official plugin/entity packages are targets for the first public release. The first public release remains centered on `@rizom/brain` and its public authoring subpaths.

`@brains/note` is the first proof package for the later official-plugin publishing path, not a required first-release package.

The UI/template public-surface decision is not needed before the non-UI `@brains/note` proof. It must be made in Milestone B before publishing TSX-heavy official packages.

## Success criteria

- The public authoring contract is `@rizom/brain/*`, not internal `@brains/*` packages.
- At least one official entity package builds and typechecks using only public authoring imports.
- Generated public declarations contain no `@brains/*` imports.
- Enforcement prevents regressions after the first package migration.
- Public docs explain what external and official plugin packages may depend on.
