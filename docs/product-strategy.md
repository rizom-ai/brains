# Rizom Brain product strategy

Rizom Brain is an open-source AI agent for a person or a team. Its knowledge base lives in Markdown files you control. You can edit them in Studio, ask an assistant to read or update them through the Model Context Protocol (MCP), publish selected work to a website and share knowledge with other Brains.

**We build an extensible product.** A person should be able to use it without writing code. The SDK lets developers and coding agents adapt it to that person's work. We would need evidence of demand from people building other products before investing in a standalone framework.

## Who we build for

Start with an independent professional who already has a body of work. A consultant should be able to find the reasoning behind a recommendation, turn it into an article and publish it without exposing the client notes. The website draws from the same files the agent reads. The consultant decides which work to publish.

For a team, the test is whether someone who missed a decision can later find out who made it and why. A second team should be able to contribute an answer without handing over its own archive. One Brain must be useful before anyone else joins.

## What the evidence supports

As of December 2026, the team operates roughly twenty Brains, one per instance. All run the same product with different [capability bundles and permissions](./brain-model.md). Professional publishing is in regular use. We are still testing whether teams return to a shared Brain as a record of their work.

We use plugins to keep the TypeScript runtime modular. So far, we know of no one outside our team who has built a plugin with the public SDK. Our tests show that a package can be built and installed outside this repository. They don't tell us whether anyone else wants to build a product on the runtime.

## How customization should work

Coding agents can make a one-off integration cheap to write. The owner still has to know who can use it, what it changed and whether it will survive an upgrade. That's where a shared runtime earns its keep.

| If an owner needs to…                                                                      | Start with…                                                                              |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Enable publishing or change who can see a note                                             | The Brain's existing bundles and visibility settings                                     |
| Ask a preferred assistant to find or update that note                                      | MCP, the default assistant interface, with the Brain's permissions and confirmation flow |
| Add a new [entity type](./entity-model.md), integrate a new service or build a custom site | A separately tested package using the [public SDK](./package-quickstart.md)              |

Developers and coding agents should be able to build and upgrade that package using published tools and documentation alone. For `0.2.x`, support the [documented authoring contract](./public-release/AUTHORING_API_0.2.md). Keep plugin boundaries inside the [runtime](./architecture-overview.md) without turning every internal interface into a public commitment. Add an API when a real extension needs it and we can test it across upgrades.

## Where to invest

Prioritize the first useful task, repeat use and safe operation. If several owners need a developer to publish their first page, fix the publishing experience before adding another site API. Track where owners need help, whether they return to earlier work and whether they can upgrade or recover a Brain without our intervention.

We expect some owners to pay for help migrating their files, connecting services and running a Brain. Test that assumption by tracking which services owners choose to pay for after setup. Self-hosting must remain possible without buying those services. We are not building a multi-tenant SaaS account system or a general-purpose agent orchestrator.

## What would change our minds

The strongest case for a framework is that coding agents may make custom applications more attractive than a common interface. Developers might want our storage, permissions and publishing capabilities while replacing most of our product. Waiting for inbound requests alone could miss that demand.

- Invite independent developers to ship an extension for a real owner. Check whether they keep it running through the next upgrade without private imports or maintainer help.
- Give a coding agent the same task with only the published SDK and docs. Have the owner review the permissions, run the tests and install the result.
- Look for a second product with a different user workflow that wants to reuse the runtime. Record what it can reuse and what still requires a fork.

If independent teams repeatedly build and maintain different products on the same interfaces, reconsider a standalone framework. If they mainly adapt their own Brain, improve the extension path. The [roadmap](./roadmap.md) records what we will build next.
