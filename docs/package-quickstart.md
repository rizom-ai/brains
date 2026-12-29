# Package Quickstart

This walks through one package from an empty directory to a brain that runs it: a service that keeps memos, owns their entity type, archives them as durable work, and tests itself on the runtime. Every step uses only the public `@rizom/brain` entries.

## Try a working service first

With Bun 1.5.0 or later and the [Brain CLI](../packages/brain-cli/docs/cli-reference.md) installed, run:

```bash
brain package create service @example/memos
cd memos
bun install
bun run check
bun test
bun run build
```

This creates a `defineRead` greeting and a test that compares `brain.read(greet, input)` with calls to `memos_greet` directly and as a Trusted agent. The test also checks that Public callers cannot discover the read. You need neither a running brain nor a provider key. Try changing the greeting in `src/index.ts` and running the test again. For the walkthrough below, keep the generated manifest and TypeScript settings, replace `src/index.ts`, and replace `test/index.test.ts` with `test/memos.test.ts`.

For a different starting point, choose `entity`, `interface`, or `site` instead of `service`. See [which package family to use](./external-plugin-authoring.md#choose-the-narrowest-package-family).

Already have a starter? [Upgrade its scripts, TypeScript settings and peer versions](./public-release/AUTHORING_0.2_MIGRATION.md#upgrading-a-generated-starter) without replacing your code.

### Run the starter in a local brain

Try this before replacing the greeting example. `brain package api defineRead` explains the declaration. `brain package api capabilities` lists ways to share an agent tool. `bun pm pack` builds your package and includes its `dist` files, so you can try the actual tarball without publishing anything.

From `memos/`, create a sibling `demo/` directory with a local brain definition. Use the exact Brain version from the generated package in both manifests:

```bash
bun pm pack
version=$(bun -p 'require("./package.json").devDependencies["@rizom/brain"]')
mkdir -p ../demo/definition
cd ../demo
cat > package.json <<EOF
{
  "private": true,
  "workspaces": ["definition"],
  "dependencies": {
    "@rizom/brain": "$version",
    "@example/memo-brain": "workspace:*"
  }
}
EOF
cat > definition/package.json <<EOF
{
  "name": "@example/memo-brain",
  "version": "0.1.0",
  "type": "module",
  "exports": "./index.ts",
  "peerDependencies": { "@rizom/brain": "$version" },
  "dependencies": { "@example/memos": "file:../../memos/example-memos-0.1.0.tgz" }
}
EOF
```

The definition imports the installed package. The instance selects the definition by its scoped name and enables the bundle. Specify a model here or in `brain.yaml`; unlike the canonical brain, this definition has no default model.

```bash
cat > definition/index.ts <<'EOF'
import { defineBrain, defineBundle, use } from "@rizom/brain";
import memos from "@example/memos";

const service = use(memos, { greeting: "Welcome" });
export default defineBrain({
  name: "memo-brain",
  model: "gpt-6-luna",
  plugins: [service],
  bundles: [defineBundle({ id: "core", members: [service] })],
});
EOF
cat > brain.yaml <<'EOF'
brain: "@example/memo-brain"
bundles: [core]
database: "file:./brain.db"
embedding: { enabled: false }
EOF
bun install
OPENAI_API_KEY=local-test bun run brain tool memos_greet '{"name":"Ada"}'
```

Expect `{ "message": "Welcome, Ada" }`. The local CLI checks for a provider key at boot; the example uses a placeholder because this tool makes no model calls. `demo/brain.db` is local to this exercise. Return to `../memos` for the rest of the walkthrough.

## 1. The package

```text
memos/
├── package.json
├── tsconfig.json
├── tsconfig.test.json
├── src/
│   └── index.ts
└── test/
    └── memos.test.ts
```

`package.json`:

```json
{
  "name": "@example/memos",
  "version": "0.1.0",
  "type": "module",
  "files": ["dist"],
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "check": "bun check --no-script --declaration && bun check --no-script --declaration -p tsconfig.test.json",
    "build": "tsc -p tsconfig.json",
    "prepack": "bun run build",
    "test": "bun test"
  },
  "peerDependencies": {
    "@rizom/brain": ">=0.2.0 <0.3.0"
  },
  "devDependencies": {
    "@rizom/brain": "0.2.0",
    "@types/bun": "^1.5.0",
    "typescript": "^7.1.2"
  }
}
```

The peer range is the brains the package runs on; the development dependency is the one it is built and tested against. Before `0.2.0` is published, use the same exact alpha for both. The starter pins these to the CLI version for you.

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "target": "ES2022",
    "lib": ["ES2022", "DOM"],
    "types": [],
    "declaration": true,
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src"]
}
```

`tsconfig.test.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "rootDir": ".", "noEmit": true, "types": ["bun"] },
  "include": ["src", "test"]
}
```

`bun run check` checks the package without Bun globals, then checks the tests with Bun types. `bun test` executes tests but does not typecheck them. `bun run build` only emits the source package.

## 2. The definition, in two stages

A service is defined with two arguments. The header says what the package is: its `id`, its `config` schema, the entity types it owns and its `setup`. The behavior binds the `operations` and `jobs`. Declare one action per change, one read per query. Here the agent calls `memos_act` to keep or archive a memo and `system_analytics` for the count. Direct callers still get `memos_count`.

`src/index.ts`:

<!-- public-authoring-example: quickstart-package file=src/index.ts -->

```ts
import { defineEntity } from "@rizom/brain/entities";
import {
  SdkError,
  analytics,
  defineAction,
  defineJob,
  defineRead,
  defineServicePlugin,
  z,
} from "@rizom/brain/services";

// A type the package owns: it alone writes memos.
export const memo = defineEntity({
  type: "memo",
  purpose: "A short note worth keeping",
  metadata: z.object({ archived: z.boolean().default(false) }),
});

// Durable work, declared once so an action, a route or another package can queue it.
export const archiveMemo = defineJob({
  name: "archive",
  input: z.object({ id: z.string() }),
  output: z.object({ archived: z.number().int() }),
});

export const keep = defineAction({
  name: "keep",
  description: "Keep a memo",
  permission: "admin",
  input: z.object({ id: z.string(), content: z.string() }),
  output: z.object({ id: z.string() }),
});
export const archive = defineAction({
  name: "archive",
  description: "Queue a memo for archiving",
  permission: "admin",
  confirmation: { kind: "static", message: "Archive this memo?" },
  input: archiveMemo.input,
  output: z.object({ jobId: z.string() }),
});
export const count = defineRead({
  name: "count",
  description: "Count all saved memos, including archived ones",
  permission: "admin",
  input: z.object({}),
  output: z.object({ total: z.number().int() }),
});

export default defineServicePlugin(
  // The header: what the package is.
  {
    id: "memos",
    config: z.object({ maxLength: z.number().int().default(280) }),
    entities: [memo],
    // Runs once when the package registers; what it returns is `state`.
    setup: ({ runtimeState }) => ({
      archived: runtimeState({
        namespace: "archived",
        schema: z.object({ count: z.number().int() }),
      }),
    }),
  },
  // Bind once; each handler receives its caller's context and parsed input.
  {
    operations: (context) => [
      keep.bind(context, ({ config, entities, input }) => {
        if (input.content.length > config.maxLength) {
          throw new SdkError("invalid_input", {
            publicMessage: `A memo holds at most ${config.maxLength} characters`,
          });
        }
        return entities.create(memo, { ...input, metadata: {} });
      }),
      archive.bind(context, async ({ jobs, input }) => ({
        jobId: (await jobs.enqueue(archiveMemo, input)).id,
      })),
      analytics.report(
        "memo-count",
        count.bind(context, async ({ entities }) => ({
          total: await entities.count(memo),
        })),
      ),
    ],
    jobs: ({ state, entities }) => [
      archiveMemo.handle(async ({ input }) => {
        const kept = await entities.get(memo, input.id);
        if (!kept) {
          throw new SdkError("not_found", {
            message: `Memo ${input.id} is missing`,
          });
        }
        await entities.update(memo, kept, { metadata: { archived: true } });
        const count = ((await state.archived.get("total"))?.count ?? 0) + 1;
        await state.archived.set("total", { count });
        return { archived: count };
      }),
    ],
  },
);
```

What the two stages give you:

- `config` is declared once and inferred everywhere: a brain configures it with the schema's input, and the slots read its parsed output.
- `entities` in the header installs the `memo` type with the package. The slots' `entities` reads any type and writes the header's types, as the current caller: the action's caller in an action, the job's requester in a job.
- `setup` builds what the slots share. Its runtime state is kept under the package's name, so no other package reads it.
- An action operates on one item. The runtime groups actions under `memos_act` and reports each item's outcome. A single `keep` runs immediately. `archive` asks before queueing work, even for one memo. Check `failed` and `skipped` even when the batch succeeded. An `SdkError` can supply a safe `publicMessage` for a failed item.
- `analytics.report` routes the bound read to a shared agent tool. Omit that wrapper for a dedicated agent read like the starter's greeting.

## 3. A test on the runtime

`@rizom/brain/testing` starts a brain in the test's own process, on the runtime's own services and a temporary storage of its own. It runs the packages under the name the working directory's `package.json` gives them.

`test/memos.test.ts`:

<!-- public-authoring-example: quickstart-test file=test/memos.test.ts -->

```ts
import { expect, test } from "bun:test";
import { use } from "@rizom/brain";
import { startTestBrain } from "@rizom/brain/testing";
import memos, { archive, archiveMemo, count, keep, memo } from "../src/index";

test("keeps a memo, and archives it as durable work", async () => {
  const brain = await startTestBrain({
    plugins: [use(memos, { maxLength: 40 })],
  });
  try {
    expect(
      await brain.action(keep, { id: "milk", content: "Buy milk" }),
    ).toMatchObject({
      success: true,
      data: { done: 1 },
    });
    expect(
      await brain.action(keep, { id: "long", content: "x".repeat(41) }),
    ).toMatchObject({
      data: {
        failed: 1,
        results: [{ message: "A memo holds at most 40 characters" }],
      },
    });

    expect(brain.agentTools("trusted")).not.toContain("memos_act");
    expect(brain.agentTools("admin")).not.toContain("memos_count");
    const operations = brain.operations("admin");
    expect(operations.find((op) => op.operation === "count")).toMatchObject({
      tool: "system_analytics",
      member: "memo-count",
    });
    const report = await brain.agentTool("admin", "system_analytics", {
      type: "memo-count",
    });
    expect(report).toEqual({ success: true, data: { total: 1 } });
    expect(report).toEqual(await brain.read(count, {}));
    expect(report).toEqual(await brain.tool("memos_count", {}));

    expect(operations.find((op) => op.operation === "archive")).toMatchObject({
      tool: "memos_act",
      confirmation: "static",
    });
    const proposal = await brain.action(archive, { id: "milk" });
    if (!("needsConfirmation" in proposal))
      throw new Error("Expected approval");
    expect(proposal.preview).toContain("milk");
    const approved = await proposal.approve();
    if (!approved.success) throw new Error(approved.error);
    const [item] = approved.data.results;
    if (item?.status !== "done") throw new Error("Archive not queued");
    expect(await brain.jobs.wait(archiveMemo, item.output.jobId)).toMatchObject(
      {
        status: "completed",
        result: { archived: 1 },
      },
    );
    const archived = await brain.entities.get(memo, "milk");
    expect(archived?.metadata).toEqual({ archived: true });
  } finally {
    await brain.stop();
  }
}, 60_000);
```

Run `bun run check` and then `bun test` from the package's directory. The test checks agent permissions, verifies the report against the direct read, approves a single archive and waits for its worker. `item.output.jobId` is inferred from the action; `jobs.wait` is typed by the job. The `60_000` gives the test a minute, since booting a brain on a busy machine can outlast Bun's 5-second default. To test rejection instead, call `proposal.reject()` and check that no job ran. A test brain reaches no AI provider, and `stop()` deletes what it stored.

## 4. A brain that runs it

Build and publish the package (`bun run build`, then `bun pm pack` or `npm publish`). A brain definition imports it and configures it with `use()`:

<!-- public-authoring-example: quickstart-brain -->

```ts
import memos from "@example/memos";
import { defineBrain, use } from "@rizom/brain";

const keptMemos = use(memos, { maxLength: 140 });

export default defineBrain({
  name: "memo-brain",
  plugins: [keptMemos],
});
```

## Next

- [External Package Authoring](./external-plugin-authoring.md) covers every package family: entities, services, interfaces, message interfaces and operator surfaces.
- [External Site and Theme Authoring](./external-site-authoring.md) covers sites, themes and `@rizom/brain-ui`.
- The [public API ledger](./public-release/AUTHORING_API_0.2.md) states every stable contract.
