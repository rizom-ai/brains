import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import {
  baseEntitySchema,
  type BaseEntity,
  type ContentVisibility,
  type EntityTypeConfig,
  type UpdateEntityOptions,
} from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

/** A type whose file is its whole content, with this status in its header. */
class StatusAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string, status: z.ZodType) {
    super({
      entityType,
      purpose: "A type whose entries the brain can write.",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({
        title: z.string(),
        status,
        error: z.string().optional(),
      }),
    });
  }

  public fromMarkdown(content: string): Partial<BaseEntity> {
    return { content, metadata: this.parseFrontMatter(content, this.header) };
  }

  private readonly header = z.record(z.string(), z.unknown());
}

const types: Record<string, { status: z.ZodType; config?: EntityTypeConfig }> =
  {
    // Its status only ever says where a generation is.
    memo: { status: z.enum(["generating", "failed"]).optional() },
    article: {
      status: z.enum(["generating", "draft", "queued", "published", "failed"]),
      config: { publish: { publishStatuses: ["queued", "published"] } },
    },
    // Fitted to its page: what it was given stays in it when that fails.
    leaflet: { status: z.enum(["generating", "ready", "failed"]).optional() },
    // Neither a draft nor a status of its own to go back to.
    ticket: { status: z.enum(["generating", "open", "failed"]) },
    // Published unless it says otherwise.
    page: {
      status: z
        .enum(["generating", "published", "failed"])
        .default("published"),
    },
  };

describe("a person's text in what a generation was to write", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService(
      Object.entries(types).map(([name, { status, config }]) => ({
        name,
        schema: baseEntitySchema,
        adapter: new StatusAdapter(name, status),
        ...(config && { config }),
      })),
      { embeddingsEnabled: false },
    );
  });
  afterEach(() => ctx.cleanup());

  const document = (
    fields: Record<string, unknown>,
    body: string,
  ): Pick<BaseEntity, "content" | "metadata"> => ({
    content: generateMarkdown(fields, body),
    metadata: fields,
  });

  async function read(entityType: string): Promise<BaseEntity> {
    const entity = await ctx.entityService.getEntity({
      entityType,
      id: "harvest",
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error("The entry is gone");
    return entity;
  }

  /** Save the entry as it is stored, with these changes. */
  async function save(
    entityType: string,
    changes: Partial<BaseEntity>,
    options: UpdateEntityOptions = {},
  ): Promise<BaseEntity> {
    const stored = await read(entityType);
    await ctx.entityService.updateEntity({
      entity: { ...stored, ...changes },
      options,
    });
    return read(entityType);
  }

  /** The brain's own placeholder, waiting for its job or failed. */
  async function placeholder(
    entityType: string,
    visibility: ContentVisibility,
    state: "waiting" | "failed" = "failed",
  ): Promise<void> {
    await ctx.entityService.createEntity({
      entity: {
        entityType,
        id: "harvest",
        visibility,
        ...document({ title: "Harvest", status: "generating" }, ""),
      },
      options: { generationStub: "generation" },
    });
    if (state === "failed")
      await save(
        entityType,
        document({ title: "Harvest", status: "failed", error: "No reply" }, ""),
        { generationFailure: true },
      );
  }

  /** The entry with its header as stored, and this text under it. */
  async function written(
    entityType: string,
    body: string,
  ): Promise<Partial<BaseEntity>> {
    const { metadata } = await read(entityType);
    return document(metadata, body);
  }

  const shown = async (entityType: string): Promise<string[]> =>
    (
      await ctx.entityService.listEntities({
        entityType,
        options: { publishedOnly: true, filter: { visibilityScope: "public" } },
      })
    ).map(({ id }) => id);

  test.each(["waiting", "failed"] as const)(
    "makes a %s entry a draft, and drops why it failed",
    async (state) => {
      await placeholder("article", "public", state);

      const saved = await save(
        "article",
        await written("article", "The apples are in."),
      );

      expect(saved.metadata).toEqual({ title: "Harvest", status: "draft" });
      expect(saved.content).toBe(
        "---\ntitle: Harvest\nstatus: draft\n---\nThe apples are in.\n",
      );
      expect(await shown("article")).toEqual([]);
    },
  );

  test("makes a failed entry a draft whose title was changed before", async () => {
    await placeholder("article", "public");
    const renamed = await save(
      "article",
      document({ ...(await read("article")).metadata, title: "Autumn" }, ""),
    );
    expect(renamed.metadata["status"]).toBe("failed");

    const saved = await save(
      "article",
      await written("article", "The apples are in."),
    );

    expect(saved.metadata).toEqual({ title: "Autumn", status: "draft" });
    expect(await shown("article")).toEqual([]);
  });

  test("makes an empty failed entry a draft that never was marked as the brain's", async () => {
    await ctx.entityService.createEntity({
      entity: {
        entityType: "article",
        id: "harvest",
        ...document(
          { title: "Harvest", status: "failed", error: "No reply" },
          "",
        ),
      },
    });

    const saved = await save(
      "article",
      await written("article", "The apples are in."),
    );

    expect(saved.metadata).toEqual({ title: "Harvest", status: "draft" });
  });

  test("leaves no status on a type that has none of its own", async () => {
    await placeholder("memo", "shared");

    const saved = await save(
      "memo",
      await written("memo", "The apples are in."),
    );

    expect(saved.metadata).toEqual({ title: "Harvest" });
    expect(saved.content).toBe(
      "---\ntitle: Harvest\nvisibility: shared\n---\nThe apples are in.\n",
    );
  });

  test("never puts on the site what was not there, until its author does", async () => {
    await placeholder("memo", "public");

    const saved = await save(
      "memo",
      await written("memo", "The apples are in."),
    );
    expect(saved.content).toContain("The apples are in.");
    expect(saved.metadata["status"]).toBe("failed");
    expect(await shown("memo")).toEqual([]);

    // Saved for fewer readers, it is an entry like any other.
    const shared = await save("memo", { visibility: "shared" });
    expect(shared.metadata).toEqual({ title: "Harvest" });
    expect(await shown("memo")).toEqual([]);

    const made = await save("memo", { visibility: "public" });
    expect(made.metadata).toEqual({ title: "Harvest" });
    expect(await shown("memo")).toEqual(["harvest"]);
  });

  test("goes by who may read it once saved, not by who could before", async () => {
    await placeholder("memo", "shared");
    const widened = await save("memo", {
      ...(await written("memo", "The apples are in.")),
      visibility: "public",
    });
    expect(widened.metadata["status"]).toBe("failed");
    expect(await shown("memo")).toEqual([]);

    const narrowed = await save("memo", { visibility: "restricted" });
    expect(narrowed.metadata).toEqual({ title: "Harvest" });
  });

  test("is no draft of a post whose publication failed", async () => {
    await ctx.entityService.createEntity({
      entity: {
        entityType: "article",
        id: "harvest",
        ...document(
          { title: "Harvest", status: "failed", error: "LinkedIn is down" },
          "Written.",
        ),
      },
    });

    const saved = await save(
      "article",
      await written("article", "Written, and corrected."),
    );

    expect(saved.metadata).toMatchObject({
      status: "failed",
      error: "LinkedIn is down",
    });
  });

  test("leaves alone a text that did not fit, which was somebody's from the start", async () => {
    await ctx.entityService.createEntity({
      entity: {
        entityType: "leaflet",
        id: "harvest",
        ...document({ title: "Harvest", status: "generating" }, "Too long."),
      },
      options: { generationStub: "generation" },
    });
    await save(
      "leaflet",
      document(
        { title: "Harvest", status: "failed", error: "80 words over" },
        "Too long.",
      ),
      { generationFailure: true },
    );

    const saved = await save(
      "leaflet",
      await written("leaflet", "Still too long."),
    );

    expect(saved.metadata).toMatchObject({
      status: "failed",
      error: "80 words over",
    });
  });

  test.each(["ticket", "page"])(
    "leaves a %s as it is: no status of its own is safe to give it",
    async (entityType) => {
      await placeholder(entityType, "restricted");

      const saved = await save(
        entityType,
        await written(entityType, "The apples are in."),
      );

      expect(saved.metadata["status"]).toBe("failed");
      expect(saved.content).toContain("The apples are in.");
    },
  );

  test("is not what a job writes, nor a change without text", async () => {
    await placeholder("memo", "shared", "waiting");

    // A job that failed over the text it was given, and says so.
    const failed = await save(
      "memo",
      document(
        { title: "Harvest", status: "failed", error: "No reply" },
        "What was found.",
      ),
      { generationFailure: true },
    );
    expect(failed.metadata["status"]).toBe("failed");

    await ctx.entityService.deleteEntity({ entityType: "memo", id: "harvest" });
    await placeholder("memo", "shared");
    const renamed = await save(
      "memo",
      document({ ...(await read("memo")).metadata, title: "Autumn" }, ""),
    );
    expect(renamed.metadata).toMatchObject({
      title: "Autumn",
      status: "failed",
      error: "No reply",
    });
  });

  test("writes the file of an import back, which still says that it failed", async () => {
    await placeholder("memo", "shared");
    const [before] = await ctx.entityService.listPendingEntityExports();
    if (before)
      await save(
        "memo",
        document({ ...(await read("memo")).metadata, title: "Autumn" }, ""),
        { persistenceOrigin: "directory-sync" },
      );
    expect(await ctx.entityService.listPendingEntityExports()).toEqual([]);

    await save("memo", await written("memo", "Typed into the file."), {
      persistenceOrigin: "directory-sync",
    });

    expect(await ctx.entityService.listPendingEntityExports()).toMatchObject([
      { entityType: "memo", entityId: "harvest", operation: "upsert" },
    ]);
  });
});
