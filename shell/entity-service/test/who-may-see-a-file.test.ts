import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { BaseEntity } from "../src/types";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

const TYPE = "test";
type Audience = Pick<BaseEntity, "visibility" | "groups">;

/**
 * The content hash of an image or a PDF covers its bytes. Who may see it is
 * kept beside them, so a write that names only the hash has not said that it
 * read who may see it now.
 */
describe("a write on an older reading of a stored file", () => {
  let context: EntityServiceTestContext;
  /** What someone else does once this write is planned. */
  let meanwhile: (() => Promise<unknown>) | undefined;

  const stored = async (): Promise<BaseEntity> => {
    const entity = await context.entityService.getEntityRaw({
      entityType: TYPE,
      id: "photo",
      visibilityScope: "restricted",
      source: true,
    });
    if (!entity) throw new Error("The photo is not stored");
    return entity;
  };
  const save = async (audience: Audience): Promise<BaseEntity> => {
    const asset = await context.entityService.stageAsset(Buffer.from("bytes"));
    await context.entityService.createEntity({
      entity: {
        id: "photo",
        entityType: TYPE,
        content: asset.ref,
        metadata: { alt: "Photo" },
        ...audience,
      },
      stagedAsset: asset,
    });
    return stored();
  };
  const keepFor = async (audience: Audience): Promise<void> => {
    await context.entityService.updateEntity({
      entity: { ...(await stored()), groups: [], ...audience },
    });
  };
  /** Describe the photo as it was read, as a job or another client does. */
  const describeIt = (
    read: BaseEntity,
  ): ReturnType<typeof context.entityService.updateEntity> =>
    context.entityService.updateEntity({
      entity: {
        ...read,
        metadata: { ...read.metadata, alt: "A described dot" },
      },
      options: { expectedContentHash: read.contentHash },
    });

  beforeEach(async () => {
    meanwhile = undefined;
    context = await setupEntityService(
      [
        {
          name: TYPE,
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
          config: {
            embeddable: false,
            fullTextSearchable: false,
            binaryStorage: "asset",
          },
        },
      ],
      {
        mutationAdmission: {
          assertMutationAdmission: async ({ operation }): Promise<void> => {
            if (operation !== "update") return;
            const other = meanwhile;
            meanwhile = undefined;
            await other?.();
          },
        },
      },
    );
  });
  afterEach(() => context.cleanup());

  const narrowed: { name: string; before: Audience; after: Audience }[] = [
    {
      name: "made private",
      before: { visibility: "public" },
      after: { visibility: "restricted" },
    },
    {
      name: "made private after it was shared",
      before: { visibility: "shared" },
      after: { visibility: "restricted" },
    },
    {
      name: "no longer kept for one of its groups",
      before: { visibility: "restricted", groups: ["Board", "Editors"] },
      after: { visibility: "restricted", groups: ["Board"] },
    },
  ];

  it.each(narrowed)("does not open what was $name", async (change) => {
    const read = await save(change.before);
    await keepFor(change.after);

    expect(await describeIt(read)).toMatchObject({
      skipped: true,
      skipReason: "content-conflict",
    });
    expect(await stored()).toMatchObject({
      ...change.after,
      metadata: { alt: "Photo" },
    });
  });

  it.each(narrowed)(
    "does not open what was $name while the write was under way",
    async (change) => {
      const read = await save(change.before);
      meanwhile = (): Promise<void> => keepFor(change.after);

      expect(await describeIt(read)).toMatchObject({
        skipReason: "content-conflict",
      });
      expect(await stored()).toMatchObject(change.after);
    },
  );

  it("writes over the reading it was made on", async () => {
    await save({ visibility: "restricted", groups: ["Board"] });

    await describeIt(await stored());

    expect(await stored()).toMatchObject({
      visibility: "restricted",
      groups: ["Board"],
      metadata: { alt: "A described dot" },
    });
  });

  it("opens it for someone who read who may see it now", async () => {
    const read = await save({ visibility: "restricted" });

    await context.entityService.updateEntity({
      entity: { ...read, visibility: "public" },
      options: { expectedContentHash: read.contentHash, readAudience: read },
    });

    expect((await stored()).visibility).toBe("public");
  });

  it("does not open it for someone whose reading is older", async () => {
    const read = await save({ visibility: "shared" });
    await keepFor({ visibility: "restricted" });

    expect(
      await context.entityService.updateEntity({
        entity: { ...read, visibility: "public" },
        options: { expectedContentHash: read.contentHash, readAudience: read },
      }),
    ).toMatchObject({ skipReason: "content-conflict" });
    expect((await stored()).visibility).toBe("restricted");
  });
});
