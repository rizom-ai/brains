# Capability catalog

A menu of things the Brain lets people _do_. Pick capabilities and combine them into a solution for a specific customer situation. Every capability is tagged by how mature it is and backed by a real technical feature with a source document.

This directory is the canonical copy. `bun run capabilities:build` renders it into [the capabilities page](../capabilities.md) and [the solutions page](../solutions.md), published at rizom.ai/docs/capabilities and rizom.ai/docs/solutions; other brains hold references to those pages, never copies. One markdown file per entry; the frontmatter is the data, and `scripts/check-capabilities.ts` checks it against the code in every pull request (`bun run docs:check`).

## How to read this

- **Capabilities** (`a01-….md`): every user-facing capability, grouped by theme.
- **Solutions** (`s1-….md`): capabilities combined for a customer situation, and whether we can deliver it _today_. The triggers and who they are for are in [solutions.md](solutions.md).
- **Planned** (`c01-….md`): things that are not in the product yet. Never demo these as working. Useful for "where this is going" only.
- **Retired ids** are in [retired.md](retired.md) and are never reused.

## Maturity tags

| Tag            | Meaning                                                                                                                                        | How to talk about it                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Production** | Proven in real, continuous production use, and on the default path.                                                                            | Demo freely, safe to promise.                                           |
| **Shipped**    | In the released product and working, but with one or more of: landed recently, off by default, needs an outside account, or known rough edges. | Demo freely, promise the capability, be measured about scale and edges. |
| **Pilot**      | Runs, but we are still validating it with real users — a POC or prototype internally.                                                          | Demo with a caveat, do not promise outcomes.                            |
| **Planned**    | Not in the product. Roadmap only.                                                                                                              | Do not demo or promise outcomes now.                                    |

**Production vs Shipped:** Production means we run it ourselves, daily, on live brains, and a new customer can lean on it. Shipped means it is in the box and works, but plan to validate it for the specific customer: it may be newer, optional, or dependent on an outside service.

## Plan status

None of the planned items is in the product today. Do not demo or promise; "on our roadmap" only.

| Status           | Meaning                                                                          |
| ---------------- | -------------------------------------------------------------------------------- |
| **Planned**      | On the roadmap with a written plan. Intended to be built.                        |
| **Parked**       | A plan exists, but it is deliberately on hold until a customer needs it.         |
| **Partly there** | Part of it already ships; the rest is planned.                                   |
| **Shelved**      | Built or prototyped once, then deliberately set aside. Could return with demand. |

## Fields

- A capability's `packages` are the workspace packages behind it. `bundles` are the canonical bundles that switch it on (`packages/brain-cli/src/model/canonical-bundles.ts`), `add-on` when a package is in no bundle and is added by name, or `built-in` when only the shell provides it. A capability Rizom provides as a service names no packages; its `service` is where it is offered.
- `maturity` is one tag, or one tag per part (such as Discord / Slack / Matrix). `note` is the short caveat.
- `checkedAt` is the `@rizom/brain` version the capability was last confirmed against. A changeset that names one of its packages fails CI until the capability's file changes in the same pull request: re-confirm it and update `checkedAt`.
- `docs` are `docs/<id>` and `guides/<id>` slugs from `docs/docs-manifest.yaml`, published at rizom.ai/docs/&lt;id&gt; and rizom.ai/guides/&lt;id&gt;.

## Notes

- **Lead with the proven core:** capture (A1–A4), search and ask (A10–A12, and A13 in Discord), publish from the same content (A18–A21), self-hosted or hosted by Rizom (A38, A56). All Production.
- **Self-hosted or hosted.** Every brain can run on the customer's own server, or Rizom sets it up, hosts and maintains it, on request. The files stay theirs either way.
- **The team story is real but young.** Multiple people on one brain (A25–A27) is Shipped. Action items and the board (A28, A52) are Shipped. Decisions, insights and a _shared, attributed team memory_ (A28 decisions, A29–A31, A53) are a Pilot.
- **"Bring your own AI provider" has limits.** The text and search models can be OpenAI, Anthropic or Google, each with its own key, and OpenAI is the exercised path. Local models are a pilot. Do not promise air-gapped.
- **Chat tools.** Discord is the proven one. Slack works, one workspace per brain. Matrix is a pilot.
- **One product, not a range.** The Brain is not sold as Basic / Pro / Enterprise editions with different code. It is one system; capabilities are switched on per customer. Going from "just me" to "the whole team" is a configuration change: not a new licence, a rebuild, or a data migration.
