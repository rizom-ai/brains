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
import {
  outlineFaults,
  outlinePrompt,
  type OutlinePiece,
} from "../src/jobs/write-outline";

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
  evals: Map<string, (input: unknown) => Promise<unknown>>;
}

/** The paperstage packages, with a published set for theatre and one for night. */
async function writing(
  answers: Array<Record<string, unknown>>,
): Promise<Writing> {
  const harness = createPluginHarness({ logger: createSilentLogger("write") });
  const evals = new Map<string, (input: unknown) => Promise<unknown>>();
  harness.getMockShell().registerEvalHandler = (
    _pluginId,
    id,
    handler,
  ): void => {
    evals.set(id, handler);
  };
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
    evals,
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
    await expect(write.run(INPUT)).rejects.toThrow("could not be written");
    await Promise.resolve();
    expect(write.prompts).toHaveLength(2);
  });

  it("fails on an outline with too few screens", async () => {
    const thin = { ...WRITTEN, outline: "# Only a curtain\n\nNothing more.\n" };
    const write = await writing([thin, thin]);
    await expect(write.run(INPUT)).rejects.toThrow("could not be written");
  });
});

describe("the write-it-for-me eval", () => {
  it("writes as a visitor's outline is written and reports plain checks", async () => {
    const write = await writing([WRITTEN]);
    const report = await write.evals.get("writeOutline")?.(INPUT);
    expect(report).toMatchObject({
      written: true,
      title: WRITTEN.title,
      outline: OUTLINE,
      clean: true,
      hasCurtain: true,
      staged: true,
      screens: 4,
      screensInRange: false,
      screensShort: true,
      hasNotes: false,
      attempts: 1,
      firstDraftFaults: [],
    });
    expect(write.prompts[0]).toContain('src="les-hills"');
  });

  it("reports an outline that could not be written instead of throwing", async () => {
    const thin = { ...WRITTEN, outline: "# Only a curtain\n\nNothing more.\n" };
    const write = await writing([thin, thin]);
    expect(await write.evals.get("writeOutline")?.(INPUT)).toMatchObject({
      written: false,
      attempts: 2,
      clean: false,
    });
  });
});

const STRIPS: OutlinePiece[] = [
  {
    id: "town-far",
    alt: "A far skyline",
    actor:
      '<!-- .actor: src="town-far" alt="A far skyline" place="bottom" size="full" depth="far" -->',
  },
  {
    id: "town-near",
    alt: "A brick wall",
    actor:
      '<!-- .actor: src="town-near" alt="A brick wall" place="bottom" size="full" depth="near" -->',
  },
];

const WOOD: OutlinePiece = {
  id: "wood-far",
  alt: "Wooded hills",
  actor:
    '<!-- .actor: src="wood-far" alt="Wooded hills" place="bottom" size="full" depth="back" -->',
};

const RERAISED = `<!-- .actor: id="far" src="town-far" alt="A far skyline" place="bottom" size="full" depth="far" keep -->

<!-- .place: left -->

# A town

One line.

## First

<!-- .place: left -->

A point.

## Second

<!-- .place: left -->

Another point.

## Third

<!-- .place: left -->

A third.

## Again

<!-- .screen: clear -->

<!-- .actor: id="far-again" src="town-far" alt="A far skyline" place="bottom" size="full" depth="far" keep -->

<!-- .place: left -->

The same town, raised again.
`;

describe("changing scene in a visitor's outline", () => {
  it("finds fault with a clear that raises the same strips again", () => {
    expect(outlineFaults(RERAISED, STRIPS)).toEqual([
      'The screen "Again" clears the scene only to raise the same strips again: keep them standing, and change the scene by taking a strip off or raising another.',
    ]);
  });

  it("lets a clear raise another landscape", () => {
    const changed = RERAISED.replace(
      /id="far-again" src="town-far"/,
      'id="wood" src="wood-far"',
    );
    expect(outlineFaults(changed, [...STRIPS, WOOD])).toEqual([]);
  });

  it("tells the model never to clear when its strips make one landscape", () => {
    const input = { prompt: "A talk about towns", stage: "paper" };
    expect(outlinePrompt(input, STRIPS)).toContain(
      "The strips listed make one landscape",
    );
    expect(outlinePrompt(input, [...STRIPS, WOOD])).not.toContain(
      "The strips listed make one landscape",
    );
  });
});

const PINES: OutlinePiece = {
  id: "pines",
  alt: "A stand of pines",
  actor:
    '<!-- .actor: src="pines" alt="A stand of pines" place="bottom-left" size="l" depth="front" -->',
};

const COVERED = `<!-- .actor: id="far" src="town-far" alt="A far skyline" place="bottom" size="full" depth="far" keep -->

<!-- .place: right -->

# Pines

One line.

## The pines arrive

<!-- .actor: id="pines" src="pines" alt="A stand of pines" place="bottom-left" size="l" depth="front" keep -->

<!-- .place: top-right -->

Beside the pines.

## Still standing

<!-- .place: left -->

Words over the pines.

## Gone

<!-- .remove: pines -->

<!-- .place: left -->

The left is free again.

## Last

<!-- .place: right -->

The end.
`;

describe("words and large pictures in a visitor's outline", () => {
  it("finds fault with words placed over a large picture that still stands", () => {
    expect(outlineFaults(COVERED, [...STRIPS, PINES])).toEqual([
      'On "Still standing", the words at left stand over the large picture "pines": put them on the other side, or take the picture off first.',
    ]);
  });

  it("names a screen once, though both its sides place words there", () => {
    const turned = COVERED.replace(
      "## Still standing\n\n<!-- .place: left -->\n\nWords over the pines.\n",
      '## Still standing\n\n<!-- .screen: role="counter" -->\n\n<!-- .place: left -->\n\nFront.\n\n<!-- .back -->\n\n<!-- .place: left -->\n\nBack.\n',
    );
    expect(outlineFaults(turned, [...STRIPS, PINES])).toHaveLength(1);
  });

  it("teaches the model to keep words off a large picture's side", () => {
    expect(
      outlinePrompt({ prompt: "A talk", stage: "paper" }, [PINES]),
    ).toContain("takes its side of the stage for as long as it stands");
  });
});
