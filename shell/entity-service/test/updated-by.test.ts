import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { ActorRef } from "@brains/contracts";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";
import { readAsPeerBrain } from "../src/reader-conditions";
import type { BaseEntity } from "../src/types";

const niels: ActorRef = { kind: "user", userId: "usr_niels" };
const jo: ActorRef = { kind: "user", userId: "usr_jo" };
const upkeep: ActorRef = { kind: "service", serviceId: "topics" };

describe("who last changed a record (real SQLite)", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
      ],
      { embeddingsEnabled: false },
    );
    await ctx.entityService.initialize();
    await ctx.entityService.createEntity({
      entity: {
        id: "decision",
        entityType: "test",
        visibility: "shared",
        content: "Niels takes the intergov round",
        metadata: {},
      },
      options: { eventContext: { actor: niels } },
    });
  });
  afterEach(async () => {
    ctx.entityService.close();
    await ctx.cleanup();
  });

  async function stored(id = "decision"): Promise<BaseEntity> {
    const entity = await ctx.entityService.getEntity({
      entityType: "test",
      id,
      visibilityScope: "shared",
    });
    if (!entity) throw new Error(`Missing test entity ${id}`);
    return entity;
  }

  async function change(
    content: string,
    actor?: ActorRef,
    claimed?: ActorRef,
  ): Promise<void> {
    await ctx.entityService.updateEntity({
      entity: {
        ...(await stored()),
        content,
        ...(claimed && { updatedBy: claimed }),
      },
      ...(actor && { options: { eventContext: { actor } } }),
    });
  }

  test("a record nobody changed names no changer", async () => {
    expect((await stored()).updatedBy).toBeUndefined();
  });

  test("a changed record names who changed it, and keeps its maker", async () => {
    await change("Jo takes the intergov round", jo);

    const changed = await stored();
    expect(changed.content).toContain("Jo takes");
    expect(changed.updatedBy).toEqual(jo);
    expect(changed.createdBy).toEqual(niels);
  });

  test("the brain's own upkeep leaves the changer alone", async () => {
    await change("Jo takes the intergov round", jo);

    await change("Jo takes the intergov round.", upkeep);
    await change("Jo takes the intergov round!");

    const changed = await stored();
    expect(changed.content).toContain("round!");
    expect(changed.updatedBy).toEqual(jo);
  });

  test("a writer cannot name somebody else as the changer", async () => {
    await change("Second wording", niels, jo);
    expect((await stored()).updatedBy).toEqual(niels);

    await change("Third wording", undefined, jo);
    expect((await stored()).updatedBy).toEqual(niels);
  });

  test("a write that changes nothing leaves the changer alone", async () => {
    await change("Jo takes the intergov round", jo);

    await change("Jo takes the intergov round", niels);

    expect((await stored()).updatedBy).toEqual(jo);
  });

  test("a renamed record keeps who changed it", async () => {
    await change("Jo takes the intergov round", jo);

    await ctx.entityService.renameEntity({
      entityType: "test",
      id: "decision",
      newId: "intergov-decision",
    });

    expect((await stored("intergov-decision")).updatedBy).toEqual(jo);
  });

  test("lists, searches and typed reads name who changed a record", async () => {
    await change("Jo takes the intergov round", jo);
    const visibilityScope = "shared";
    const changer = (entity: BaseEntity | null): unknown => entity?.updatedBy;

    const read = await ctx.entityService.getEntity(
      { entityType: "test", id: "decision", visibilityScope },
      minimalTestSchema,
    );
    const listed = await ctx.entityService.listEntities(
      { entityType: "test", options: { filter: { visibilityScope } } },
      minimalTestSchema,
    );
    const found = await ctx.entityService.search(
      { query: "intergov", options: { visibilityScope } },
      minimalTestSchema,
    );

    expect(changer(read)).toEqual(jo);
    expect(listed.map(changer)).toEqual([jo]);
    expect(found.map((hit) => changer(hit.entity))).toEqual([jo]);
  });

  test("a visitor and another brain are not told who changed a record", async () => {
    await ctx.entityService.updateEntity({
      entity: { ...(await stored()), visibility: "public" },
      options: { eventContext: { actor: jo } },
    });
    const address = { entityType: "test", id: "decision" };

    const visitor = await ctx.entityService.getEntity(address);
    const listed = await ctx.entityService.listEntities({ entityType: "test" });
    const found = await ctx.entityService.search({ query: "intergov" });
    const peer = await readAsPeerBrain(() =>
      ctx.entityService.getEntity({ ...address, visibilityScope: "shared" }),
    );

    expect(visitor?.id).toBe("decision");
    expect(visitor?.updatedBy).toBeUndefined();
    expect(listed.map((entity) => entity.updatedBy)).toEqual([undefined]);
    expect(found.map((hit) => hit.entity.updatedBy)).toEqual([undefined]);
    expect(peer?.id).toBe("decision");
    expect(peer?.updatedBy).toBeUndefined();
  });
});
