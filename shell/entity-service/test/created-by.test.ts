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

function entityInput(
  id: string,
  content = "Niels takes the intergov round",
): {
  id: string;
  entityType: "test";
  visibility: "restricted";
  content: string;
  metadata: Record<string, unknown>;
} {
  return {
    id,
    entityType: "test",
    visibility: "restricted",
    content,
    metadata: {},
  };
}

describe("who made a record (real SQLite)", () => {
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
  });
  afterEach(async () => {
    ctx.entityService.close();
    await ctx.cleanup();
  });

  async function stored(id: string): Promise<BaseEntity> {
    const entity = await ctx.entityService.getEntity({
      entityType: "test",
      id,
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error(`Missing test entity ${id}`);
    return entity;
  }

  test("a record keeps who made it", async () => {
    await ctx.entityService.createEntity({
      entity: entityInput("decision"),
      options: { eventContext: { actor: niels, interfaceType: "studio" } },
    });

    expect((await stored("decision")).createdBy).toEqual(niels);
  });

  test("a record made by nobody the brain knows names nobody", async () => {
    await ctx.entityService.createEntity({ entity: entityInput("decision") });

    expect((await stored("decision")).createdBy).toBeUndefined();
  });

  test("a writer cannot name somebody else as the maker", async () => {
    await ctx.entityService.createEntity({
      entity: { ...entityInput("claimed"), createdBy: jo },
      options: { eventContext: { actor: niels } },
    });
    await ctx.entityService.createEntity({
      entity: { ...entityInput("unsigned"), createdBy: jo },
    });

    expect((await stored("claimed")).createdBy).toEqual(niels);
    expect((await stored("unsigned")).createdBy).toBeUndefined();
  });

  test("a change by someone else leaves the maker alone", async () => {
    await ctx.entityService.createEntity({
      entity: entityInput("decision"),
      options: { eventContext: { actor: niels } },
    });

    await ctx.entityService.updateEntity({
      entity: {
        ...(await stored("decision")),
        content: "Jo takes the intergov round",
        createdBy: jo,
      },
      options: { eventContext: { actor: jo } },
    });

    const changed = await stored("decision");
    expect(changed.content).toContain("Jo takes the intergov round");
    expect(changed.createdBy).toEqual(niels);
  });

  test("a renamed record keeps who made it", async () => {
    await ctx.entityService.createEntity({
      entity: entityInput("decision"),
      options: { eventContext: { actor: niels } },
    });

    await ctx.entityService.renameEntity({
      entityType: "test",
      id: "decision",
      newId: "intergov-decision",
    });

    expect((await stored("intergov-decision")).createdBy).toEqual(niels);
  });

  test("a list of records names who made each", async () => {
    await ctx.entityService.createEntity({
      entity: entityInput("decision"),
      options: { eventContext: { actor: niels } },
    });

    const listed = await ctx.entityService.listEntities({
      entityType: "test",
      options: { filter: { visibilityScope: "restricted" } },
    });

    expect(listed.map((entity) => entity.createdBy)).toEqual([niels]);
  });

  test("a found record names who made it", async () => {
    await ctx.entityService.createEntity({
      entity: { ...entityInput("decision"), visibility: "public" },
      options: { eventContext: { actor: niels } },
    });

    const found = await ctx.entityService.search({
      query: "intergov",
      options: { visibilityScope: "restricted" },
    });

    expect(found.map((hit) => hit.entity.createdBy)).toEqual([niels]);
  });

  test("a read through the type's own schema names who made it", async () => {
    await ctx.entityService.createEntity({
      entity: entityInput("decision"),
      options: { eventContext: { actor: niels } },
    });
    const visibilityScope = "restricted";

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

    // A type's own schema does not name the maker; the record still has it.
    const maker = (entity: BaseEntity | null): unknown => entity?.createdBy;
    expect(maker(read)).toEqual(niels);
    expect(listed.map(maker)).toEqual([niels]);
    expect(found.map((hit) => maker(hit.entity))).toEqual([niels]);
  });

  test("a visitor is not told who made a public record", async () => {
    await ctx.entityService.createEntity({
      entity: { ...entityInput("decision"), visibility: "public" },
      options: { eventContext: { actor: niels } },
    });
    const address = { entityType: "test", id: "decision" };

    const read = await ctx.entityService.getEntity(address);
    const listed = await ctx.entityService.listEntities({ entityType: "test" });
    const found = await ctx.entityService.search({ query: "intergov" });

    expect(read?.id).toBe("decision");
    expect(read?.createdBy).toBeUndefined();
    expect(listed.map((entity) => entity.createdBy)).toEqual([undefined]);
    expect(found.map((hit) => hit.entity.createdBy)).toEqual([undefined]);
  });

  test("another brain is not told who made a record", async () => {
    await ctx.entityService.createEntity({
      entity: { ...entityInput("decision"), visibility: "shared" },
      options: { eventContext: { actor: niels } },
    });

    const read = await readAsPeerBrain(() =>
      ctx.entityService.getEntity({
        entityType: "test",
        id: "decision",
        visibilityScope: "shared",
      }),
    );

    expect(read?.id).toBe("decision");
    expect(read?.createdBy).toBeUndefined();
  });
});
