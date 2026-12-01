# Plan: Capability catalog

Last updated: 2026-12-01

## Status

The catalog, its checks and the public page are merged ([#1168](https://github.com/rizom-ai/brains/pull/1168)) and live at rizom.ai/docs/capabilities; the brand book is in rizom-content #6. The team brain's copy now comes by pull instead of push (decision 5): once the release has written `capability-menu.md` into rizom-content, the team brain and the rizom.ai brain approve each other as peers and the team brain takes a shared copy, which then replaces its hand-kept `rizom capability menu` note.
The Brain's capability menu (what a person or team can do with a Brain, how mature each capability is, which solutions they combine into, and what is planned) lives as a hand-edited note in the team brain (`rizom capability menu`). It drifted for two months: written on 2026-09-22, by 2026-12-01 it still described `cms` (renamed `studio` in August), conversation summaries (removed in October), one shared `AI_API_KEY` and OpenAI-only search indexing, and missed fifteen capabilities that had shipped. It was refreshed by hand on 2026-12-01 and is the starting content for this catalog.

## Goal

One canonical capability catalog that cannot silently fall behind the code:

- it lives in this repository, next to the packages it describes;
- CI checks it against the code on every pull request, and a change to a package forces its capabilities to be re-confirmed in the same pull request;
- every other copy is generated from it on release, or pulled from what the release generates: the public capabilities page on rizom.ai/docs, and the full menu, which the team brain reads as a shared copy.

## Non-goals

- A designed product page on rizom.ai. The generated docs page is the first public surface; a designed spec page can read the same catalog later.
- Pricing or offers. Those belong to rizom.work.
- Judging maturity automatically. CI checks facts (packages, bundles, links, references) and forces a re-confirmation; a person still decides the tag.

## Decisions

1. **The catalog is public.** It lives in this public repository, maturity caveats included. Being honest about status is the brand's rule; the catalog makes it checkable.
2. **Everything is in the repo, the solutions too.** Capabilities (the menu), solutions (capabilities combined for a customer situation) and planned items all live in the catalog. Sales edits to solutions go through pull requests like everything else.
3. **Four maturity tags, everywhere.** Production, Shipped, Pilot and Planned, with the definitions from the menu. Planned items carry a plan status: Planned, Parked, Partly there or Shelved. The site shows the tags with a legend; no other vocabulary maps onto them. The brand book separates **status** (these four tags) from **scope** (you / team / network) instead of "available now / the team bundle / emerging".
4. **The drift check fails CI.** It does not warn.
5. **Other copies are generated, and the team pulls.** The release writes the generated files; nothing writes into another brain's content repo. The full menu goes into rizom-content as a `shared` note, so the rizom.ai brain serves it to trusted peers but not to the public. The team brain keeps a shared copy: signed, read-only, refreshed daily from the source, and erased to a stub if the source stops sharing it. It says at the top that it is generated from this repository.
6. **No names of people or clients.** Rows describe what the product does and how mature it is, not who uses it.

## The catalog

`docs/capabilities/`, one markdown file per entry, frontmatter validated by a Zod schema:

- **Capabilities** (`a01-plain-files.md` … ): `id` (A1…), `theme` (one of the eight themes), `title`, `canDo` (the "so you can…" sentence), `packages` (workspace package names behind it), `bundles` (where it is switched on, or `add-on`), `docs` (doc or guide slugs on rizom.ai), `maturity` (one tag, or several per part, such as Discord / Slack / Matrix), `note` (the short caveat), `checkedAt` (the `@rizom/brain` version it was last confirmed against).
- **Solutions** (`s1-departing-expert.md` … ): `id`, `title`, `pain`, `triggers` (T1–T6), `capabilities` (ids, in setup-to-use order), `deliverable` (Yes / Yes, with a pilot caveat / Partly) and the explanation. The triggers and the "who it is for" text live in one `solutions.md`.
- **Planned** (`c01-ask-the-team.md` … ): `id`, `title`, `unlocks`, `plan` (a file in `docs/plans/`), `status` (Planned / Parked / Partly there / Shelved), and for Partly there the capability ids that already cover part of it.

The ids are the ones in the 2026-12-01 menu (A1–A56, S1–S7, C1–C18), so references made before the move stay valid. Retired ids are not reused.

## CI checks

`scripts/check-capabilities.ts`, run by `bun run docs:check` and in CI:

- every file parses against the schema; ids are unique;
- every `packages` entry is a workspace package; every `bundles` entry matches the bundle that contains the package in `packages/brain-cli/src/model/bundle-policy.ts`;
- every `docs` slug exists in `docs/docs-manifest.yaml`; every `plan` exists in `docs/plans/`;
- every capability id a solution or planned item names exists;
- a solution marked **Yes** names no Pilot or Planned capability; one that does must say **Yes, with a pilot caveat** or **Partly**;
- **re-confirmation:** when a pull request adds a changeset for a package, every capability that lists that package must be changed in the same pull request, at least its `checkedAt`. A changeset that touches no catalog package passes.
- **retirement:** a package removed from the workspace, or a plan removed from `docs/plans/`, fails every entry that still names it until the entry is updated.

## Generated copies

`scripts/build-capabilities.ts` renders the catalog three ways:

- **`docs/capabilities.md`**, a public page: the themes as tables (capability, what you can do, maturity, docs link) with the tag legend, then the planned items. It is in `docs/docs-manifest.yaml`, so the existing release sync publishes it at rizom.ai/docs/capabilities. Solutions are not on rizom.ai; they belong with the offer on rizom.work.
- **`docs/feature-overview.md` links to the page** instead of carrying capability tables. Its tables describe how a brain is composed (bundles, postures, optional plugins), which is a different view; a second copy of the capabilities would only be another thing to keep in step.
- **The full menu**: capabilities, solutions, planned items and notes, with a generated-from header, as `capability-menu.md` in rizom-content with `visibility: shared`. The "Sync docs content repo" step in `.github/workflows/release.yml` writes it (`build-capabilities.ts --menu`) with the docs. The team brain takes it once with `agent_shared_entities` (`take`) from the rizom.ai brain, and the daily check keeps it current.

A check in CI fails when a committed generated file differs from what the catalog renders.

## Phases

1. **Catalog and checks.** Schema, the files converted from the 2026-12-01 menu, `check-capabilities.ts` with tests (each check fails on a fixture that breaks it), wired into `docs:check` and CI.
2. **Public page.** `build-capabilities.ts`, `docs/capabilities.md` in the manifest, and a link to it from `docs/feature-overview.md`.
3. **Team brain copy.** The release writes the menu into rizom-content; the two brains approve each other; the team brain takes the shared copy, and its hand-kept note is removed.
4. **Brand book.** Split the status line into status and scope in rizom-content `BRAND.md` and its mirror `docs/brand.md`.

## Validation

- Phase 1: breaking each fact in a fixture (a renamed package, a missing doc slug, a solution claiming Yes over a Pilot, a changeset without its re-confirmation) fails the check with a message naming the entry.
- Phase 2: after a release, rizom.ai/docs/capabilities shows every capability with its tag and links, and `bun run capabilities:check` fails when `docs/capabilities.md` is out of date with the catalog.
- Phase 3: after a release, the team brain holds a shared copy of the rizom.ai brain's `capability-menu` note with the generated-from header, and the next release's change reaches it within a day.
- Ongoing: the next package rename or removal fails CI until its capabilities are updated, instead of surfacing months later.
