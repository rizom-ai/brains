import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { BaseEntity } from "../src/types";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";

const TYPE = "test";

/**
 * A writer that names no version replaces whatever is stored. When the entry
 * was deleted or renamed while it prepared its text, there is nothing to
 * replace, and it has to hear so.
 */
describe("an update whose entry goes before it is written", () => {
  let context: EntityServiceTestContext;
  /** What another writer does once this one has read the entry. */
  let meanwhile: (() => Promise<unknown>) | undefined;

  const create = async (id: string, content: string): Promise<BaseEntity> => {
    await context.entityService.createEntity({
      entity: { id, entityType: TYPE, content, metadata: {} },
    });
    const entity = await stored(id);
    if (!entity) throw new Error(`${id} was not stored`);
    return entity;
  };
  const stored = (id: string): Promise<BaseEntity | null> =>
    context.entityService.getEntity({
      entityType: TYPE,
      id,
      visibilityScope: "restricted",
    });
  const exportsOf = async (id: string): Promise<string[]> =>
    (await context.entityService.listPendingEntityExports())
      .filter(({ entityId }) => entityId === id)
      .map(({ operation }) => operation);
  const remove = (id: string): Promise<boolean> =>
    context.entityService.deleteEntity({ entityType: TYPE, id });

  beforeEach(async () => {
    meanwhile = undefined;
    context = await setupEntityService(
      [
        {
          name: TYPE,
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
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

  it("fails when it was deleted, and asks for no file of it", async () => {
    const entity = await create("home", "Before");
    meanwhile = (): Promise<unknown> => remove("home");

    await expect(
      context.entityService.updateEntity({
        entity: { ...entity, content: "An important edit" },
      }),
    ).rejects.toThrow("Entity not found: test:home");

    expect(await stored("home")).toBeNull();
    expect(await exportsOf("home")).toEqual(["delete"]);
  });

  it("fails when it was renamed, and leaves the renamed entry alone", async () => {
    const entity = await create("home", "Before");
    meanwhile = (): Promise<unknown> =>
      context.entityService.renameEntity({
        entityType: TYPE,
        id: "home",
        newId: "start",
      });

    await expect(
      context.entityService.updateEntity({
        entity: { ...entity, content: "An important edit" },
      }),
    ).rejects.toThrow("Entity not found: test:home");

    expect((await stored("start"))?.content.trim()).toBe("Before");
    expect(await exportsOf("home")).toEqual(["delete"]);
  });

  it("still answers a conflict to a writer that named its version", async () => {
    const entity = await create("home", "Before");
    meanwhile = (): Promise<unknown> => remove("home");

    expect(
      await context.entityService.updateEntity({
        entity: { ...entity, content: "An edit" },
        options: { expectedContentHash: entity.contentHash },
      }),
    ).toMatchObject({ skipped: true, skipReason: "content-conflict" });
  });

  it("stores the text of a writer that creates what is not there", async () => {
    const entity = await create("home", "Before");
    meanwhile = (): Promise<unknown> => remove("home");

    const result = await context.entityService.upsertEntity({
      entity: { ...entity, content: "An important edit" },
    });

    expect(result).toMatchObject({ created: true, skipped: false });
    expect((await stored("home"))?.content.trim()).toBe("An important edit");
    expect(await exportsOf("home")).toEqual(["upsert"]);
  });

  it("asks for no file of a gone entry when nothing in it changed", async () => {
    // No step of this write can be held, so the two start a little apart.
    const pending = await Promise.all(
      Array.from({ length: 24 }, async (_, ticks) => {
        const id = `same-${ticks}`;
        const entity = await create(id, "Same");
        const update = context.entityService
          .updateEntity({ entity })
          .catch(() => undefined);
        await Array.from({ length: ticks }).reduce<Promise<void>>(
          (previous) => previous.then(() => undefined),
          Promise.resolve(),
        );
        await Promise.all([update, remove(id)]);
        return exportsOf(id);
      }),
    );

    expect(pending).toEqual(pending.map(() => ["delete"]));
  });
});
