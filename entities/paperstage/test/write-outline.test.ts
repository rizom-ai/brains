import { describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import {
  instantiatePluginPackageDefinition,
  type BaseEntity,
} from "@brains/plugins";
import {
  createPluginHarness,
  isDeclaredEntityType,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { CallbackProgressReporter } from "@brains/utils/progress";
import paperstagePackage, { paperstageSetPackage } from "../src";

const OUTLINE = `<!-- .actor: id="hills" src="les-hills" alt="Green hills" place="bottom" size="full" depth="back" enter="rise" keep -->

# Why the sky is dark

A question a child can ask.

## Look up

<!-- .place: left -->

Stars everywhere, and yet the night is black.

## Count them

<!-- .place: right -->

An endless forest of stars would leave no gap.

## Yet it is dark

<!-- .place: left -->

So something is missing.

## The answer is time

<!-- .screen: clear -->

<!-- .place: right -->

Light from the farthest stars has not reached us yet.
`;

const WRITTEN = {
  title: "Why the sky is dark",
  description: "Olbers' paradox, told as a bedtime story.",
  outline: OUTLINE,
};

interface Writing {
  run: (data: unknown) => Promise<unknown>;
  prompts: string[];
}

/** The paperstage packages, with a published set for theatre and one for night. */
async function writing(
  answers: Array<Record<string, unknown>>,
): Promise<Writing> {
  const harness = createPluginHarness({ logger: createSilentLogger("write") });
  const install = async (
    definition: typeof paperstagePackage | typeof paperstageSetPackage,
    pluginId: string,
  ): Promise<void> => {
    const [plugin] = instantiatePluginPackageDefinition(
      definition,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId },
    );
    if (!plugin || !isDeclaredEntityType(plugin))
      throw new Error(`No ${pluginId} plugin`);
    await harness.installPlugin(plugin);
  };
  await install(paperstagePackage, "paperstage");
  await install(paperstageSetPackage, "paperstage-set");
  const shell = harness.getMockShell();
  const entityService = shell.getEntityService();
  const now = new Date().toISOString();
  const image = async (id: string): Promise<BaseEntity> => ({
    id,
    entityType: "image",
    content: (await entityService.stageAsset(Buffer.from(id))).ref,
    visibility: "public",
    metadata: { title: id, format: "webp", mediaType: "image/webp" },
    created: now,
    updated: now,
    contentHash: `${id}-hash`,
  });
  shell.addEntities([
    await image("les-hills"),
    await image("les-stars"),
    await image("ag-robot"),
    createTestEntity("paperstage-set", {
      id: "classroom",
      content: [
        '![Green hills](entity://image/les-hills "place=bottom size=full depth=back enter=rise keep")',
        '![A few stars](entity://image/les-stars "place=top size=l depth=far enter=fade")',
        "",
      ].join("\n"),
      metadata: {
        title: "Classroom",
        status: "published",
        stages: ["theatre"],
      },
    }),
    createTestEntity("paperstage-set", {
      id: "agents",
      content:
        '![A boxy robot](entity://image/ag-robot "place=bottom-right size=m")\n',
      metadata: { title: "Agents", status: "published", stages: ["night"] },
    }),
  ]);
  const prompts: string[] = [];
  const queue = [...answers];
  shell.generateObject = async <T>(
    prompt: string,
    schema: { parse: (value: unknown) => T },
  ): Promise<{ object: T }> => {
    prompts.push(prompt);
    return { object: schema.parse(queue.shift() ?? {}) };
  };
  const reporter = CallbackProgressReporter.from(async (): Promise<void> => {});
  if (!reporter) throw new Error("No reporter");
  return {
    prompts,
    async run(data): Promise<unknown> {
      const job = shell
        .getJobQueueService()
        .getHandler("paperstage:write-outline");
      if (!job) throw new Error("No write-outline job");
      const parsed = job.validateAndParse(data);
      if (parsed === null) throw new Error("Invalid input");
      return job.process(
        parsed,
        "job-1",
        reporter,
        new AbortController().signal,
      );
    },
  };
}

const INPUT = {
  prompt: "A bedtime story about why the night sky is dark",
  stage: "theatre",
};

describe("writing an outline for a visitor", () => {
  it("teaches the format and the stage's pieces, and returns the outline", async () => {
    const write = await writing([WRITTEN]);
    expect(await write.run(INPUT)).toEqual(WRITTEN);
    const [prompt] = write.prompts;
    expect(prompt).toContain(INPUT.prompt);
    expect(prompt).toContain('src="les-hills"');
    expect(prompt).toContain("Green hills");
    expect(prompt).toContain('depth="back"');
    expect(prompt).toContain("clear");
    // Only the pieces of sets that suit the stage.
    expect(prompt).not.toContain("ag-robot");
  });

  it("writes again, told what was wrong, when the outline uses a piece it was not offered", async () => {
    const stray = {
      ...WRITTEN,
      outline: `${OUTLINE}\n## More\n\n<!-- .actor: src="ag-robot" alt="A robot" -->\n`,
    };
    const write = await writing([stray, WRITTEN]);
    expect(await write.run(INPUT)).toEqual(WRITTEN);
    expect(write.prompts).toHaveLength(2);
    expect(write.prompts[1]).toContain("ag-robot");
  });

  it("writes again when the parser warns, and fails when it still does", async () => {
    const broken = {
      ...WRITTEN,
      outline: `${OUTLINE}\n<!-- .remove: nowhere -->\n`,
    };
    const write = await writing([broken, broken]);
    expect(write.run(INPUT)).rejects.toThrow("could not be written");
    await Promise.resolve();
    expect(write.prompts).toHaveLength(2);
  });

  it("fails on an outline with too few screens", async () => {
    const thin = { ...WRITTEN, outline: "# Only a curtain\n\nNothing more.\n" };
    const write = await writing([thin, thin]);
    expect(write.run(INPUT)).rejects.toThrow("could not be written");
  });
});
