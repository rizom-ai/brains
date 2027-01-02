import { isVisibleWithinScope } from "@brains/contracts";
import { createMockEntityService } from "@brains/entity-service/test";
import { createMockEntityPluginContext } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import type {
  BaseEntity,
  ListEntitiesRequest,
  ProjectionExecutionContext,
  ProjectionInputContext,
  ProjectionWriteIntent,
} from "@brains/plugins";
import { createSilentLogger } from "@brains/test-utils";
import { generateIdFromText } from "@brains/utils/string-utils";
import { createSeriesProjectionRule } from "../src/lib/series-projection";

function entity(input: {
  id: string;
  entityType: string;
  content?: string;
  metadata: Record<string, unknown>;
}): BaseEntity {
  return {
    id: input.id,
    entityType: input.entityType,
    content: input.content ?? `# ${input.id}`,
    contentHash: `hash:${input.id}`,
    metadata: input.metadata,
    visibility: "public",
    created: "2025-01-01T00:00:00.000Z",
    updated: "2025-01-01T00:00:00.000Z",
  };
}

function inputContext(
  entities: BaseEntity[],
  listRequests: unknown[] = [],
): ProjectionInputContext {
  const entityTypes = [
    ...new Set(entities.map(({ entityType }) => entityType)),
  ];
  const service = createMockEntityService({
    entityTypes,
    listEntitiesImpl: async (request) => {
      listRequests.push(request);
      return entities.filter(
        (candidate) =>
          candidate.entityType === request.entityType &&
          isVisibleWithinScope(
            candidate.visibility,
            request.options?.filter?.visibilityScope ?? "public",
          ),
      );
    },
    getEntityImpl: async ({ entityType, id }) =>
      entities.find(
        (candidate) =>
          candidate.entityType === entityType && candidate.id === id,
      ) ?? null,
  });
  return {
    entities: service,
    resolvePrompt: async (_reference, fallback) => fallback,
    appInfo: async (): Promise<never> => {
      throw new Error("not used");
    },
    identityInput: () => ({}),
  };
}

function executionContext(description = "A connected body of work."): {
  context: ProjectionExecutionContext;
  generate: ProjectionExecutionContext["ai"]["generate"];
} {
  const pluginContext = createMockEntityPluginContext({
    returns: { ai: { generate: { description } } },
  });
  return {
    context: {
      ai: pluginContext.ai,
      logger: createSilentLogger("series-projection-test"),
    },
    generate: pluginContext.ai.generate,
  };
}

describe("series projection rule", () => {
  it("scans every entity type by reference, never loading binary content", async () => {
    const listRequests: unknown[] = [];
    await createSeriesProjectionRule("series:description").selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext(
        [entity({ id: "cover", entityType: "image", metadata: {} })],
        listRequests,
      ),
      new AbortController().signal,
    );

    expect(listRequests).toContainEqual(
      expect.objectContaining({
        entityType: "image",
      }),
    );
  });

  it("passes voice guidance to series descriptions without injecting identity", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "style-guide",
          entityType: "style-guide",
          // As the declared style guide reads: a body, its fields metadata.
          content: "",
          metadata: { name: "Voice", voice: { summary: "Plain and exact" } },
        }),
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["Systems"] },
        }),
      ]),
      signal,
    );
    const { context, generate } = executionContext();

    await rule.derive(selected, context, signal);

    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        templateName: "series:description",
        representedIdentity: "none",
        styleGuide: { voice: expect.stringContaining("Plain and exact") },
      }),
      expect.anything(),
    );
  });

  it.each([
    [
      "body",
      {
        content: "",
        metadata: { name: "Voice", voice: { summary: "Plain and exact" } },
      },
    ],
    [
      "document",
      {
        content: "---\nname: Voice\nvoice:\n  summary: Plain and exact\n---\n",
        metadata: {},
      },
    ],
  ] as const)(
    "reads the style guide in the form its type's reads hold it: %s",
    async (form, styleGuide) => {
      const rule = createSeriesProjectionRule("series:description");
      const signal = new AbortController().signal;
      const context = inputContext([
        entity({ id: "style-guide", entityType: "style-guide", ...styleGuide }),
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["Systems"] },
        }),
      ]);
      const readForms: string[] = [];
      const selected = await rule.selectInput(
        { waveId: "wave-1", inputs: [] },
        {
          ...context,
          entities: {
            ...context.entities,
            getEntityReadForm: (type: string) => {
              readForms.push(type);
              return form;
            },
          },
        },
        signal,
      );
      const { context: execution, generate } = executionContext();

      await rule.derive(selected, execution, signal);

      expect(readForms).toEqual(["style-guide"]);
      expect(generate).toHaveBeenCalledWith(
        expect.objectContaining({
          styleGuide: { voice: expect.stringContaining("Plain and exact") },
        }),
        expect.anything(),
      );
    },
  );

  it("selects all series members and derives one series per distinct name", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "post-1",
          entityType: "post",
          metadata: {
            title: "Post one",
            excerpt: "First",
            series: ["Systems"],
          },
        }),
        entity({
          id: "deck-1",
          entityType: "deck",
          metadata: { title: "Deck one", series: ["Practice"] },
        }),
      ]),
      signal,
    );
    const { context, generate } = executionContext();

    const intents = await rule.derive(selected, context, signal);

    expect(intents).toHaveLength(2);
    expect(intents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operation: "upsert",
          entity: expect.objectContaining({
            id: "practice",
            entityType: "series",
            metadata: {
              title: "Practice",
              slug: "practice",
              generatedDescriptionHash: expect.any(String),
            },
          }),
        }),
        expect.objectContaining({
          operation: "upsert",
          entity: expect.objectContaining({
            id: "systems",
            entityType: "series",
            metadata: {
              title: "Systems",
              slug: "systems",
              generatedDescriptionHash: expect.any(String),
            },
          }),
        }),
      ]),
    );
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("gives a series whose name has no letters an id too", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["🎉"] },
        }),
        entity({
          id: "post-2",
          entityType: "post",
          metadata: { title: "Post two", series: ["🌱"] },
        }),
        entity({
          id: "post-3",
          entityType: "post",
          metadata: { title: "Post three", series: ["Fine"] },
        }),
      ]),
      signal,
    );

    const intents = await rule.derive(
      selected,
      executionContext().context,
      signal,
    );

    const series = intents.flatMap((intent) =>
      intent.operation === "upsert" ? [intent.entity] : [],
    );
    expect(
      new Map(series.map(({ id, metadata }) => [metadata["title"], id])),
    ).toEqual(
      new Map([
        ["🎉", generateIdFromText("🎉")],
        ["🌱", generateIdFromText("🌱")],
        ["Fine", "fine"],
      ]),
    );
    expect(series.every(({ id, metadata }) => metadata["slug"] === id)).toBe(
      true,
    );
  });

  it("writes a series once when its posts spell its name in two ways", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const posts = [
      entity({
        id: "post-1",
        entityType: "post",
        metadata: { title: "Post one", series: ["My Series"] },
      }),
      entity({
        id: "post-2",
        entityType: "post",
        metadata: { title: "Post two", series: ["my series"] },
      }),
    ];
    const upserts = async (
      stored: BaseEntity[],
    ): Promise<readonly ProjectionWriteIntent[]> => {
      const selected = await rule.selectInput(
        { waveId: "wave-1", inputs: [] },
        inputContext([...posts, ...stored]),
        signal,
      );
      return rule.derive(selected, executionContext().context, signal);
    };

    const [first, ...rest] = await upserts([]);
    expect(rest).toEqual([]);
    if (first?.operation !== "upsert") throw new Error("No series was made");

    const { content, metadata } = first.entity;
    const stored = entity({
      id: "my-series",
      entityType: "series",
      content: content.replace("My Series", "my series"),
      metadata: { ...metadata, title: "my series" },
    });
    // The spelling it has stays, so nothing is written anew.
    expect(await upserts([stored])).toEqual([
      {
        operation: "upsert",
        entity: expect.objectContaining({
          content: stored.content,
          metadata: stored.metadata,
        }),
        readContentHash: stored.contentHash,
      },
    ]);
  });

  it("preserves described series and deletes every orphan without a model call", async () => {
    const describedContent =
      "---\ntitle: Systems\nslug: systems\n---\n\n## Description\n\nExisting description.";
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["Systems"] },
        }),
        entity({
          id: "systems",
          entityType: "series",
          content: describedContent,
          metadata: { title: "Systems", slug: "systems" },
        }),
        entity({
          id: "orphan",
          entityType: "series",
          metadata: { title: "Orphan", slug: "orphan" },
        }),
      ]),
      signal,
    );
    const { context, generate } = executionContext();

    const intents = await rule.derive(selected, context, signal);

    expect(intents).toEqual([
      {
        operation: "upsert",
        entity: {
          id: "systems",
          entityType: "series",
          content: describedContent,
          metadata: { title: "Systems", slug: "systems" },
          visibility: "public",
        },
        readContentHash: "hash:systems",
      },
      {
        operation: "delete",
        entityType: "series",
        id: "orphan",
        readContentHash: "hash:orphan",
      },
    ]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("keeps a body the owner wrote outside the description section", async () => {
    const ownerContent =
      "---\ntitle: Systems\nslug: systems\n---\n\nA hand-written introduction.\n";
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["Systems"] },
        }),
        entity({
          id: "systems",
          entityType: "series",
          content: ownerContent,
          metadata: { title: "Systems", slug: "systems" },
        }),
      ]),
      signal,
    );
    const { context, generate } = executionContext();

    const intents = await rule.derive(selected, context, signal);

    expect(intents).toEqual([
      expect.objectContaining({
        operation: "upsert",
        entity: expect.objectContaining({ content: ownerContent }),
      }),
    ]);
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("series projection rule on a renamed series", () => {
  // The brain described it first: the hash is that of what it wrote.
  const ownerBody = "## Description\n\nWhat the owner wrote.\n";
  const stored = `---\ntitle: Systems\nslug: systems\ncoverImageId: systems-cover\ngeneratedDescriptionHash: what-the-brain-wrote\n---\n${ownerBody}`;

  function renamedSeries(): BaseEntity {
    return {
      ...entity({
        id: "systems",
        entityType: "series",
        content: stored,
        metadata: {
          title: "Systems",
          slug: "systems",
          coverImageId: "systems-cover",
        },
      }),
      visibility: "shared",
    };
  }

  it("carries the old series' body, cover and visibility to its new name before deleting it", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["System Notes"] },
        }),
        entity({
          id: "post-2",
          entityType: "post",
          metadata: { title: "Post two", series: ["System Notes"] },
        }),
        renamedSeries(),
      ]),
      signal,
    );
    const { context, generate } = executionContext();

    const intents = await rule.derive(selected, context, signal);

    expect(intents).toEqual([
      {
        operation: "upsert",
        entity: {
          id: "system-notes",
          entityType: "series",
          content: `---\ntitle: System Notes\nslug: system-notes\ncoverImageId: systems-cover\ngeneratedDescriptionHash: what-the-brain-wrote\n---\n${ownerBody}`,
          metadata: {
            title: "System Notes",
            slug: "system-notes",
            coverImageId: "systems-cover",
            generatedDescriptionHash: "what-the-brain-wrote",
          },
          visibility: "shared",
        },
      },
      {
        operation: "delete",
        entityType: "series",
        id: "systems",
        readContentHash: "hash:systems",
      },
    ]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("carries nothing when it cannot tell which series was renamed to which", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["System Notes"] },
        }),
        entity({
          id: "post-2",
          entityType: "post",
          metadata: { title: "Post two", series: ["Field Work"] },
        }),
        renamedSeries(),
      ]),
      signal,
    );
    const { context, generate } = executionContext();

    const intents = await rule.derive(selected, context, signal);

    expect(intents).toContainEqual({
      operation: "delete",
      entityType: "series",
      id: "systems",
      readContentHash: "hash:systems",
    });
    expect(
      intents.filter(
        (intent) =>
          intent.operation === "upsert" &&
          intent.entity.content.includes("What the owner wrote."),
      ),
    ).toEqual([]);
    expect(generate).toHaveBeenCalledTimes(2);
  });
});

describe("series projection rule on a series renamed one post at a time", () => {
  const ownerText = "What the owner wrote.";
  const oldSeries: BaseEntity = {
    ...entity({
      id: "systems",
      entityType: "series",
      content: `---\ntitle: Systems\nslug: systems\ncoverImageId: systems-cover\ngeneratedDescriptionHash: what-the-brain-wrote\n---\n## Description\n\n${ownerText}\n`,
      metadata: {
        title: "Systems",
        slug: "systems",
        coverImageId: "systems-cover",
      },
    }),
    visibility: "shared",
  };

  function post(id: string, series: string): BaseEntity {
    return entity({
      id,
      entityType: "post",
      metadata: { title: id, series: [series] },
    });
  }

  /** What the rule writes when these posts changed since it last ran. */
  async function derived(
    entities: BaseEntity[],
    changed: string[],
  ): Promise<readonly ProjectionWriteIntent[]> {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      {
        waveId: "wave-1",
        inputs: changed.map((sourceId) => ({
          sourceType: "post",
          sourceId,
          revision: "1",
          operation: "upsert",
        })),
      },
      inputContext(entities),
      signal,
    );
    return rule.derive(selected, executionContext().context, signal);
  }

  /** The series as stored once the rule has written it, after the old one. */
  function stored(
    intents: readonly ProjectionWriteIntent[],
    id: string,
    change: (content: string) => string = (content) => content,
  ): BaseEntity {
    const written = intents.find(
      (intent) => intent.operation === "upsert" && intent.entity.id === id,
    );
    if (written?.operation !== "upsert") throw new Error(`${id} not written`);
    return {
      ...entity({
        id,
        entityType: "series",
        content: change(written.entity.content),
        metadata: { ...written.entity.metadata },
      }),
      visibility: written.entity.visibility,
      created: "2025-02-01T00:00:00.000Z",
    };
  }

  function upsertOf(
    intents: readonly ProjectionWriteIntent[],
    id: string,
  ): ProjectionWriteIntent | undefined {
    return intents.find(
      (intent) => intent.operation === "upsert" && intent.entity.id === id,
    );
  }

  /** The new series, after the first of the two posts moved to it. */
  async function newSeries(
    change?: (content: string) => string,
  ): Promise<BaseEntity> {
    const intents = await derived(
      [post("one", "System Notes"), post("two", "Systems"), oldSeries],
      ["one"],
    );
    return stored(intents, "system-notes", change);
  }

  it("hands the owner's text, cover and visibility over when the last post leaves", async () => {
    const intents = await derived(
      [
        post("one", "System Notes"),
        post("two", "System Notes"),
        oldSeries,
        await newSeries(),
      ],
      ["two"],
    );

    expect(intents).toEqual([
      {
        operation: "upsert",
        entity: {
          id: "system-notes",
          entityType: "series",
          content: `---\ntitle: System Notes\nslug: system-notes\ncoverImageId: systems-cover\ngeneratedDescriptionHash: what-the-brain-wrote\n---\n## Description\n\n${ownerText}\n`,
          metadata: {
            title: "System Notes",
            slug: "system-notes",
            coverImageId: "systems-cover",
            generatedDescriptionHash: "what-the-brain-wrote",
          },
          visibility: "shared",
        },
        readContentHash: "hash:system-notes",
      },
      {
        operation: "delete",
        entityType: "series",
        id: "systems",
        readContentHash: "hash:systems",
      },
    ]);
  });

  it("never replaces what somebody wrote for the new series", async () => {
    const rewritten = await newSeries((content) =>
      content.replace("A connected body of work.", "Their own words."),
    );
    const intents = await derived(
      [
        post("one", "System Notes"),
        post("two", "System Notes"),
        oldSeries,
        rewritten,
      ],
      ["two"],
    );

    expect(upsertOf(intents, "system-notes")).toMatchObject({
      entity: { content: rewritten.content, visibility: "public" },
    });
  });

  it("never replaces a description it cannot tell the brain wrote", async () => {
    const unmarked = entity({
      id: "system-notes",
      entityType: "series",
      content:
        "---\ntitle: System Notes\nslug: system-notes\n---\n## Description\n\nFrom before.\n",
      metadata: { title: "System Notes", slug: "system-notes" },
    });
    const intents = await derived(
      [
        post("one", "System Notes"),
        post("two", "System Notes"),
        oldSeries,
        unmarked,
      ],
      ["two"],
    );

    expect(upsertOf(intents, "system-notes")).toMatchObject({
      entity: { content: unmarked.content },
    });
  });

  it("keeps the cover chosen for the new series", async () => {
    const covered = await newSeries((content) =>
      content.replace(
        "slug: system-notes\n",
        "slug: system-notes\ncoverImageId: notes-cover\n",
      ),
    );
    const intents = await derived(
      [
        post("one", "System Notes"),
        post("two", "System Notes"),
        oldSeries,
        covered,
      ],
      ["two"],
    );

    expect(upsertOf(intents, "system-notes")).toMatchObject({
      entity: {
        content: expect.stringContaining(ownerText),
        metadata: { coverImageId: "notes-cover" },
      },
    });
  });

  it("leaves a series that was there before the old one as it is", async () => {
    const older = {
      ...(await newSeries()),
      created: "2024-01-01T00:00:00.000Z",
    };
    const intents = await derived(
      [
        post("one", "System Notes"),
        post("two", "System Notes"),
        oldSeries,
        older,
      ],
      ["two"],
    );

    expect(upsertOf(intents, "system-notes")).toMatchObject({
      entity: { content: older.content, visibility: "public" },
    });
  });

  it("hands nothing over when the last posts left for different series", async () => {
    const notes = await newSeries();
    const work = {
      ...notes,
      id: "field-work",
      content: notes.content
        .replaceAll("System Notes", "Field Work")
        .replaceAll("system-notes", "field-work"),
      metadata: { ...notes.metadata, title: "Field Work", slug: "field-work" },
    };
    const intents = await derived(
      [
        post("one", "System Notes"),
        post("two", "Field Work"),
        oldSeries,
        notes,
        work,
      ],
      ["one", "two"],
    );

    expect(upsertOf(intents, "system-notes")).toMatchObject({
      entity: { content: notes.content },
    });
    expect(upsertOf(intents, "field-work")).toMatchObject({
      entity: { content: work.content },
    });
  });

  it("writes a series it described the same again when nothing changed", async () => {
    const described = await newSeries();
    const intents = await derived([post("one", "System Notes"), described], []);

    expect(intents).toHaveLength(1);
    expect(upsertOf(intents, "system-notes")).toMatchObject({
      entity: { content: described.content, visibility: "public" },
    });
    expect(stored(intents, "system-notes").metadata).toEqual(
      described.metadata,
    );
  });

  it("keeps the cover in the document of a series it describes", async () => {
    const intents = await derived(
      [
        post("one", "Systems"),
        {
          ...oldSeries,
          content:
            "---\ntitle: Systems\nslug: systems\ncoverImageId: systems-cover\n---\n",
        },
      ],
      ["one"],
    );

    expect(upsertOf(intents, "systems")).toMatchObject({
      entity: {
        content: expect.stringContaining("coverImageId: systems-cover"),
        metadata: { coverImageId: "systems-cover" },
      },
    });
  });
});

describe("series projection rule on a series made private", () => {
  const described =
    "---\ntitle: Systems\nslug: systems\ngeneratedDescriptionHash: what-the-brain-wrote\n---\n## Description\n\nNot for everyone.\n";

  const hidden = (content = described): BaseEntity => ({
    ...entity({
      id: "systems",
      entityType: "series",
      content,
      metadata: { title: "Systems", slug: "systems" },
    }),
    visibility: "restricted",
  });

  const post = (
    id: string,
    series: string,
    visibility: BaseEntity["visibility"] = "public",
  ): BaseEntity => ({
    ...entity({
      id,
      entityType: "post",
      metadata: { title: id, series: [series] },
    }),
    visibility,
  });

  async function derived(entities: BaseEntity[]): Promise<{
    intents: readonly ProjectionWriteIntent[];
    generate: ProjectionExecutionContext["ai"]["generate"];
  }> {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext(entities),
      signal,
    );
    const { context, generate } = executionContext();
    return { intents: await rule.derive(selected, context, signal), generate };
  }

  it("writes nothing over it while public posts are in it", async () => {
    const { intents, generate } = await derived([
      post("one", "Systems"),
      hidden(),
    ]);

    expect(intents).toEqual([]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("describes one without words for the readers it has", async () => {
    const { intents } = await derived([
      post("one", "Systems"),
      hidden("---\ntitle: Systems\nslug: systems\n---\n"),
    ]);

    expect(intents).toMatchObject([
      {
        operation: "upsert",
        entity: { id: "systems", visibility: "restricted" },
        readContentHash: "hash:systems",
      },
    ]);
  });

  it("keeps it, and hands nothing of it over, while private posts are in it", async () => {
    const { intents } = await derived([
      post("one", "Systems", "restricted"),
      post("two", "Practice"),
      hidden(),
    ]);

    expect(intents).toMatchObject([
      { entity: { id: "practice", visibility: "public" } },
    ]);
    expect(JSON.stringify(intents)).not.toContain("Not for everyone.");
  });

  it("keeps one made by hand that no post is in", async () => {
    const { intents } = await derived([
      post("two", "Practice"),
      hidden(
        "---\ntitle: Systems\nslug: systems\n---\n## Description\n\nBy hand.\n",
      ),
    ]);

    expect(intents).toMatchObject([
      { entity: { id: "practice", visibility: "public" } },
    ]);
    expect(JSON.stringify(intents)).not.toContain("By hand.");
  });

  it("removes one the brain described once no post is in it", async () => {
    const { intents } = await derived([
      post("one", "Practice"),
      hidden(),
      {
        ...hidden(),
        id: "other",
      },
    ]);

    expect(
      intents.filter(({ operation }) => operation === "delete"),
    ).toMatchObject([{ id: "other" }, { id: "systems" }]);
  });
});

describe("series projection rule on declared series reads", () => {
  // A declared series reads back its body alone; its stored record keeps
  // the frontmatter, as the series plugin class stored and read it.
  const stored =
    "---\ntitle: Systems\nslug: systems\ncoverImageId: systems-cover\n---\n# Systems\n\n## Description\nExisting description.\n";
  const body = "# Systems\n\n## Description\nExisting description.\n";

  function declaredContext(): {
    context: ProjectionInputContext;
    reads: ListEntitiesRequest[];
  } {
    const members = [
      entity({
        id: "post-1",
        entityType: "post",
        metadata: { title: "Post one", series: ["Systems"] },
      }),
    ];
    const reads: ListEntitiesRequest[] = [];
    const service = createMockEntityService({
      entityTypes: ["post", "series"],
      listEntitiesImpl: async (request) => {
        reads.push(request);
        if (request.entityType !== "series") return members;
        return [
          entity({
            id: "systems",
            entityType: "series",
            content: request.options?.source === true ? stored : body,
            metadata: {
              title: "Systems",
              slug: "systems",
              coverImageId: "systems-cover",
            },
          }),
        ];
      },
      getEntityImpl: async () => null,
    });
    return {
      reads,
      context: {
        entities: service,
        resolvePrompt: async (_reference, fallback) => fallback,
        appInfo: async (): Promise<never> => {
          throw new Error("not used");
        },
        identityInput: () => ({}),
      },
    };
  }

  it("selects an existing series as stored", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const { context } = declaredContext();

    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      context,
      new AbortController().signal,
    );

    expect(selected).toEqual({
      members: [
        {
          id: "post-1",
          seriesName: "Systems",
          title: "Post one",
          excerpt: null,
        },
      ],
      existingSeries: [
        {
          id: "systems",
          content: stored,
          contentHash: "hash:systems",
          title: "Systems",
          slug: "systems",
          visibility: "public",
          created: "2025-01-01T00:00:00.000Z",
          writtenBy: "person",
        },
      ],
      joinedSeries: [],
      voiceGuidance: "",
    });
  });

  it("keeps a projected series' frontmatter and cover", async () => {
    const rule = createSeriesProjectionRule("series:description");
    const signal = new AbortController().signal;
    const { context } = declaredContext();
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      context,
      signal,
    );
    const { context: execution, generate } = executionContext();

    const intents = await rule.derive(selected, execution, signal);

    expect(intents).toEqual([
      {
        operation: "upsert",
        entity: {
          id: "systems",
          entityType: "series",
          content: stored,
          metadata: {
            title: "Systems",
            slug: "systems",
            coverImageId: "systems-cover",
          },
          visibility: "public",
        },
        readContentHash: "hash:systems",
      },
    ]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("describes through the description template under its registered name", async () => {
    const rule = createSeriesProjectionRule("another:description");
    const signal = new AbortController().signal;
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        entity({
          id: "post-1",
          entityType: "post",
          metadata: { title: "Post one", series: ["Systems"] },
        }),
      ]),
      signal,
    );
    const { context, generate } = executionContext();

    await rule.derive(selected, context, signal);

    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({ templateName: "another:description" }),
      expect.anything(),
    );
  });
});
