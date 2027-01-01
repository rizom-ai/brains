import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import brain from "../../package.json" with { type: "json" };
import site from "../../../site/package.json" with { type: "json" };
import type { CommandResult } from "../lib/command-result";
import { starterSite } from "./init";

const family = z.enum(["service", "entity", "interface", "site"]);
type Family = z.infer<typeof family>;

// One local id doubles as a directory, an npm name and a domain id. A
// package scope belongs only in the manifest, not in a tool or route name.
const namePattern = /^(?:@[a-z][a-z0-9-]*\/)?([a-z][a-z0-9-]*)$/;

function source(kind: Family, id: string): string {
  switch (kind) {
    case "site":
      return starterSite;
    case "entity":
      return `import { defineEntity, defineEntityPackage, z } from "@rizom/brain/entities";

export const entry = defineEntity({
  type: "${id}",
  purpose: "A saved entry",
  metadata: z.object({ title: z.string() }),
});

export default defineEntityPackage({ id: "${id}", entities: [entry] });
`;
    case "interface":
      return `import { defineInterface, defineRoute, z } from "@rizom/brain/interfaces";

export default defineInterface(
  { id: "${id}", config: z.object({}) },
  {
    routes: () => [
      defineRoute({
        method: "GET",
        path: "/${id}/health",
        security: { kind: "public" },
        response: z.object({ status: z.literal("ok") }),
        handle: () => ({ status: "ok" }),
      }),
    ],
  },
);
`;
    case "service":
      return `import { defineRead, defineServicePlugin, z } from "@rizom/brain/services";

export const greet = defineRead({
  name: "greet",
  description: "Greet someone by name",
  permission: "trusted",
  input: z.object({ name: z.string() }),
  output: z.object({ message: z.string() }),
});

export default defineServicePlugin(
  { id: "${id}", config: z.object({ greeting: z.string().default("Hello") }) },
  {
    operations: (context) => [
      greet.bind(context, ({ config, input }) => ({
        message: config.greeting + ", " + input.name,
      })),
    ],
  },
);
`;
  }
}

function testSource(kind: Family, id: string): string {
  if (kind === "site") {
    return `import { expect, test } from "bun:test";
import site from "../src/index";

test("the home page starts with the hero's content", () => {
  expect(site.routes[0]?.sections?.[0]?.content).toMatchObject({ heading: "Your site" });
});
`;
  }
  const assertions = {
    service: `const input = { name: "Ada" };
    expect(brain.agentTools("public")).not.toContain("${id}_greet");
    const greeting = await brain.read(greet, input, { level: "trusted" });
    expect(greeting).toEqual({ success: true, data: { message: "Hello, Ada" } });
    expect(await brain.agentTool("trusted", "${id}_greet", input)).toEqual(greeting);
    expect(await brain.tool("${id}_greet", input)).toEqual(greeting);`,
    entity: `expect(await brain.entities.count(entry)).toBe(0);`,
    interface: `const response = await brain.fetch(new Request("http://localhost/${id}/health"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });`,
  };
  return `import { expect, test } from "bun:test";
import { use } from "@rizom/brain";
import { startTestBrain } from "@rizom/brain/testing";
import plugin${kind === "entity" ? ", { entry }" : kind === "service" ? ", { greet }" : ""} from "../src/index";

test("${id} runs on a test brain", async () => {
  const brain = await startTestBrain({ plugins: [use(plugin)] });
  try {
    ${assertions[kind]}
  } finally {
    await brain.stop();
  }
}, 60_000);
`;
}

function manifest(name: string, isSite: boolean): object {
  const { version, dependencies, devDependencies } = brain;
  const react = {
    react: dependencies.react,
    "react-dom": dependencies["react-dom"],
  };
  return {
    name,
    version: "0.1.0",
    type: "module",
    files: ["dist"],
    exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } },
    scripts: {
      check:
        "bun check --no-script --declaration && bun check --no-script --declaration -p tsconfig.test.json",
      build: "tsc -p tsconfig.json",
      test: "bun test",
      verify: "bun run check && bun test && bun run build",
      prepack: "bun run build",
    },
    ...(isSite && { dependencies: { "@rizom/site": site.version } }),
    peerDependencies: {
      "@rizom/brain": version.includes("-") ? version : `^${version}`,
      ...(isSite && react),
    },
    devDependencies: {
      "@rizom/brain": version,
      "@types/bun": devDependencies["@types/bun"],
      typescript: devDependencies.typescript,
      ...(isSite && {
        ...react,
        "@types/react": dependencies["@types/react"],
        "@types/react-dom": devDependencies["@types/react-dom"],
      }),
    },
  };
}

export function createPackage(
  args: readonly string[],
  cwd: string,
): CommandResult {
  const [kind, name] = args;
  const parsed = family.safeParse(kind);
  const id = name?.match(namePattern)?.[1];
  if (
    !parsed.success ||
    !name ||
    !id ||
    args.length !== 2 ||
    name.length > 214
  ) {
    return {
      success: false,
      message:
        "Usage: brain package create <service|entity|interface|site> <name> (e.g. my-calendar or @example/my-calendar)",
    };
  }
  const isSite = parsed.data === "site";
  if (isSite && !name.startsWith("@")) {
    return {
      success: false,
      message: `Site packages need an npm scope so brain.yaml can load them. Try: brain package create site @example/${id}`,
    };
  }
  const dir = join(cwd, id);
  if (existsSync(dir)) {
    return {
      success: false,
      message: `${id} already exists. Choose a new package name or run the command in a different directory.`,
    };
  }
  const json = (value: object): string => JSON.stringify(value, null, 2) + "\n";
  try {
    // Exclusive creation: never merge a starter into an existing project.
    mkdirSync(dir);
    mkdirSync(join(dir, "src"));
    mkdirSync(join(dir, "test"));
    writeFileSync(join(dir, "package.json"), json(manifest(name, isSite)));
    writeFileSync(join(dir, ".gitignore"), "node_modules/\ndist/\n");
    writeFileSync(
      join(dir, "tsconfig.json"),
      json({
        compilerOptions: {
          strict: true,
          exactOptionalPropertyTypes: true,
          noUncheckedIndexedAccess: true,
          module: "ESNext",
          moduleResolution: "bundler",
          target: "ES2022",
          lib: ["ES2022", "DOM"],
          types: [],
          declaration: true,
          rootDir: "src",
          outDir: "dist",
          ...(isSite && { jsx: "react-jsx" }),
        },
        include: ["src"],
      }),
    );
    // Bun's test globals must not leak into the published source contract.
    writeFileSync(
      join(dir, "tsconfig.test.json"),
      json({
        extends: "./tsconfig.json",
        compilerOptions: { rootDir: ".", noEmit: true, types: ["bun"] },
        include: ["src", "test"],
      }),
    );
    writeFileSync(
      join(dir, isSite ? "src/index.tsx" : "src/index.ts"),
      source(parsed.data, id),
    );
    writeFileSync(join(dir, "test/index.test.ts"), testSource(parsed.data, id));
  } catch (error) {
    return {
      success: false,
      message: `Could not create ${id}: ${String(error)}`,
    };
  }
  return {
    success: true,
    message: [
      `Created ${name}. Run:`,
      `  cd ${id} && bun install && bun run verify`,
      `Edit src/index.${isSite ? "tsx" : "ts"} and run bun test --watch test/index.test.ts to see changes.`,
      ...(parsed.data === "service"
        ? [
            "For writes: brain package api defineAction",
            "For shared agent tools: brain package api capabilities",
          ]
        : []),
    ].join("\n"),
  };
}
