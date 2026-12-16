# Package Authoring Quick Reference

Use this checklist when choosing a declarative extension family. For package and composition guidance, see [External Package Authoring](./external-plugin-authoring.md). The authoritative standalone examples live under [`packages/brain-cli/test/fixtures/public-authoring`](../packages/brain-cli/test/fixtures/public-authoring).

## Choose a definition family

| Need                                                           | Entry point               | Use                                                                      |
| -------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------ |
| Durable markdown-backed entities and deterministic derivation  | `@rizom/brain/entities`   | `defineEntity()`, `defineProjection()`, `defineEntityPackage()`          |
| Reads, actions, resources, prompts, templates, or durable jobs | `@rizom/brain/services`   | `defineServicePlugin()`, `defineRead()`, `defineAction()`, `defineJob()` |
| HTTP routes or supervised event listeners                      | `@rizom/brain/interfaces` | `defineInterface()`, `defineRoute()`, `defineDaemon()`                   |
| Conversational or outbound channels                            | `@rizom/brain/interfaces` | `defineMessageInterface()`                                               |
| Site layouts, routes, sections, content, and assets            | `@rizom/site`             | `defineSite()`, `defineSection()`, `sectionGroup()`                      |

Every extension package default-exports one definition. A package with several concerns composes focused packages rather than exposing runtime classes.

## Import rules

Import helpers and the blessed `z` from one family entry point:

<!-- public-authoring-example: quick-service-import -->

```ts
import { defineRead, defineServicePlugin, z } from "@rizom/brain/services";
```

Do not import:

- internal `@brains/*` packages;
- `zod` directly;
- package manifests;
- runtime plugin classes, registries, queues, or process-role types.

## Configuration and setup

Declare one config schema. `use()` and `brain.yaml` accept its inferred input; definition callbacks receive its parsed output, including defaults and transforms.

<!-- public-authoring-example: quick-service-definition -->

```ts
import { defineRead, defineServicePlugin, z } from "@rizom/brain/services";

const greet = defineRead({
  name: "greet",
  description: "Return a greeting.",
  permission: "trusted",
  input: z.object({ name: z.string() }),
  output: z.object({ message: z.string() }),
});

export default defineServicePlugin(
  {
    id: "demo",
    config: z.object({ greeting: z.string().default("Hello") }),
    setup: ({ config }) => ({
      greet: (name: string) => `${config.greeting}, ${name}`,
    }),
  },
  {
    operations: (context) => [
      greet.bind(context, ({ input, state }) => ({
        message: state.greet(input.name),
      })),
    ],
  },
);
```

The first argument says what the package is and sets up the `state` it holds; the second says what it does with that state. Package name, version, and runtime capability scoping are loader-owned.

Use `defineRead` for a query and `defineAction` for a change. Bind both in `operations`. Use `brain package api capabilities` to see which shared tools accept them. Keep `defineTool` for a specific tool contract that does not fit an operation, such as a write with an existing non-batch input.

## Templates and entity data

An entity type can declare presentation `templates` and a `feed` of its own
through `defineEntity()`; the entity fixture's
[presentation canary](../packages/brain-cli/test/fixtures/public-authoring/entity/src/presentation-type-canary.ts)
shows both. Formatting that a service's work produces belongs in that service's
`templates`: read the entity through a service job, transform it into a
schema-backed render value, and call the service-local formatter:

<!-- public-authoring-example: quick-template-flow source=packages/brain-cli/test/fixtures/public-authoring/service/src/index.tsx -->

```ts
const saved = await entities.get(bookmark, input.bookmarkId);
if (!saved) {
  // The code reaches whoever reads the job's status; the message stays
  // with the brain's diagnostics.
  throw new SdkError("not_found", {
    message: `Bookmark not found: ${input.bookmarkId}`,
  });
}

const result = state.summarize(saved.id, saved.metadata.title, saved.content);

await progress.report({
  progress: 100,
  total: 100,
  message: "Digest ready",
});
// Entity data reaches the template only through the declared render schema.
await messaging.publish(digestReady, {
  ...result,
  markdown: templates.format("digest", result),
});
```

Declare `digest` under the owning service's `templates` field. The runtime
validates `value` against that template's schema before formatting it. The same
template renders on the web when it declares `renderers.web`, a component given
the parsed value as props.

Do not confuse service templates with an entity's persistence `markdown` codec
or a site's `namespace:section` route template. See
[Entity data and templates](./external-plugin-authoring.md#entity-data-and-templates)
for the complete rules and checked reference.

## Lifecycle ownership

- Use `setup` for package-owned state and resources; register teardown with `lifecycle.onCleanup()`.
- Use schema-first jobs for durable worker work.
- Use supervised interface daemons for long-running listeners.
- Use projections for deterministic entity derivation.
- Return or register nothing through shell registries; definition fields are the registration contract.
- Honor provided abort signals. Runtime shutdown and rollback own cleanup order.

## Brain composition

Import default definitions into a brain-definition package and configure them with `use()`:

<!-- public-authoring-example: quick-brain-composition -->

```ts
import demo from "@example/demo";
import { defineBrain, defineBundle, use } from "@rizom/brain";

const configuredDemo = use(demo, { greeting: "Hi" });
const core = defineBundle({ id: "core", members: [configuredDemo] });

export default defineBrain({
  name: "example",
  plugins: [configuredDemo],
  bundles: [core],
});
```

Secrets belong in instance configuration, not package defaults.

## Validation checklist

- Package default-exports a canonical `define*` result.
- Package declares a compatible `@rizom/brain` peer range.
- Source contains no `@brains/*`, direct `zod`, package metadata import, cast, or duplicated schema-derived type.
- Generated declarations resolve only public package exports.
- Packed installation and startup run outside the monorepo.
- Deterministic behavior is covered without provider credentials; provider-backed evidence is opt-in.

Class constructors, tuple factories, named `plugin` exports, positional tools, and `brain.yaml` plugin package declarations are removed alpha contracts and are not compatibility paths in stable `0.2.x`.
