import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { generateFromSourcesContract } from "@brains/contracts";
import type { BaseEntity, EntityTypeConfig } from "@brains/entity-service";
import { createMockMCPService } from "@brains/mcp-service/test";
import { MessageBus } from "@brains/messaging-service";
import { PermissionService } from "@brains/templates";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { registerSystemCapabilities } from "../../src/system/register";
import { createMockSystemServices } from "./mock-services";

/**
 * A package without the agent's tools, such as Studio, asks for a
 * generation written from existing entries through this contract. It is
 * answered by system_generate itself, as the caller named in the request,
 * so the refusals, the confirmation and the queued job are the tool's.
 */

const note = (id: string, title: string): BaseEntity => ({
  id,
  entityType: "note",
  content: `About ${title}`,
  contentHash: id,
  visibility: "public",
  metadata: { title },
  created: "2026-11-15T00:00:00.000Z",
  updated: "2026-11-15T00:00:00.000Z",
});

const reply = z.object({
  success: z.literal(true),
  data: generateFromSourcesContract.response,
});

describe("the generate-from-sources contract", () => {
  let messageBus: MessageBus;
  let services: ReturnType<typeof createMockSystemServices>;
  let unsubscribe: () => void;

  function start(permissions = new PermissionService({})): void {
    const logger = createSilentLogger("generate-from-sources");
    messageBus = MessageBus.createFresh(logger);
    services = createMockSystemServices({ permissionService: permissions });
    services.registerEntityTypes(["note", "refined-note"]);
    services.addEntities([
      note("loose-thought", "Loose thought"),
      note("second-thought", "Second thought"),
    ]);
    services.entityRegistry.getEntityTypeConfig = (
      type: string,
    ): EntityTypeConfig =>
      type === "refined-note" ? { supersedesSources: ["note"] } : {};
    unsubscribe = registerSystemCapabilities(
      services,
      createMockMCPService(),
      messageBus,
      logger,
    );
  }

  beforeEach(() => start());
  afterEach(() => unsubscribe());

  async function ask(
    request: Record<string, unknown>,
    userPermissionLevel: "admin" | "trusted" | "public" = "admin",
  ): Promise<z.output<typeof generateFromSourcesContract.response>> {
    const response = await messageBus.send({
      type: generateFromSourcesContract.name,
      payload: {
        entityType: "refined-note",
        source: {
          entityType: "note",
          entityIds: ["loose-thought", "second-thought"],
        },
        actor: { kind: "user", userId: "tester" },
        interfaceType: "studio",
        userPermissionLevel,
        ...request,
      },
      sender: "studio",
    });
    return reply.parse(response).data;
  }

  it("answers an unapproved request with the tool's confirmation", async () => {
    const answer = await ask({});

    expect(answer).toMatchObject({
      status: "confirm",
      summary:
        'Generate refined-note from "Loose thought" and "Second thought"? They will be kept as history and hidden from normal search.',
      preview: expect.stringContaining("Keeps as history: note/second-thought"),
    });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("refuses to refine a frozen source before allocating a stub", async () => {
    services.addEntities([{ ...note("sent", "Sent"), frozen: true }]);
    expect(
      await ask({ source: { entityType: "note", entityIds: ["sent"] } }),
    ).toMatchObject({
      status: "refused",
      error: expect.stringContaining("is frozen"),
    });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("refuses a historical source before allocating a stub", async () => {
    services.addEntities([
      { ...note("old", "Old"), metadata: { title: "Old", superseded: true } },
    ]);
    expect(
      await ask({ source: { entityType: "note", entityIds: ["old"] } }),
    ).toMatchObject({
      status: "refused",
      error: expect.stringContaining("already superseded"),
    });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("does not let a Studio retry replace a failed entry without the store's private proof", async () => {
    const existing = {
      ...note("loose-thought", "Old"),
      entityType: "refined-note",
      metadata: { status: "failed" },
    };
    const get = services.entityService.getEntity.bind(services.entityService);
    const request = { prompt: "Shorter" };
    const asked = await ask(request);
    if (asked.status !== "confirm") throw new Error("No confirmation");
    Object.assign(services.entityService, {
      getEntity: async (query: { entityType: string; id: string }) =>
        query.entityType === "refined-note" ? existing : get(query),
    });
    const result = await ask({ ...request, approval: asked.approval });
    expect(result.status).toBe("refused");
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it.each(["current", "stale", "missing"] as const)(
    "only queues a retry against the exact reviewed allocation (%s)",
    async (state) => {
      const id = "loose-thought";
      const failed = {
        ...note(id, "Attempt"),
        entityType: "refined-note",
        metadata: { status: "failed" },
      };
      const get = services.entityService.getEntity.bind(services.entityService);
      const deletes: unknown[] = [];
      Object.assign(services.entityService, {
        getEntity: async (query: Parameters<typeof get>[0]) =>
          query.entityType === "refined-note"
            ? state === "missing"
              ? null
              : failed
            : get(query),
        replaceableFailure: async () => "untouched",
        reviewArtifact: async () => ({
          kind: "failed",
          entity: failed,
          failedAt: 100,
          proof: "current",
          revision: "revision",
        }),
        deleteEntity: async (request: unknown) => {
          deletes.push(request);
          return true;
        },
      });
      const request = {
        prompt: "Shorter",
        reviewedFailure: { id, proof: state },
      };
      const asked = await ask(request);
      if (asked.status !== "confirm") throw new Error("No confirmation");
      expect(deletes).toEqual([]);
      const result = await ask({ ...request, approval: asked.approval });
      if (state === "current") {
        expect(result.status).toBe("queued");
        expect(deletes).toMatchObject([
          {
            entityType: "refined-note",
            id,
            options: { reviewedStub: "current" },
          },
        ]);
      } else {
        expect(result.status).toBe("refused");
        expect(deletes).toEqual([]);
        expect(services.getLastEnqueuedJob()).toBeUndefined();
      }
    },
  );

  it("queues the generation once the approval is sent back", async () => {
    const asked = await ask({ prompt: "Focus on the budget" });
    if (asked.status !== "confirm") throw new Error("No confirmation");

    const answer = await ask({
      prompt: "Focus on the budget",
      approval: asked.approval,
    });

    expect(answer).toMatchObject({
      status: "queued",
      entityId: expect.any(String),
    });
    const job = services.getLastEnqueuedJob();
    expect(job?.type).toBe("refined-note:generation");
    expect(job?.data).toMatchObject({
      prompt: "Focus on the budget",
      sourceEntityType: "note",
      sourceEntityIds: ["loose-thought", "second-thought"],
    });
  });

  it("refuses an approval given before the direction it is sent back with", async () => {
    const asked = await ask({});
    if (asked.status !== "confirm") throw new Error("No confirmation");

    const answer = await ask({
      prompt: "Focus on the budget",
      approval: asked.approval,
    });

    // Run as approved, the direction would be dropped without a word.
    expect(answer).toEqual({
      status: "refused",
      error: "The approval is not for this generation.",
    });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("refuses an approval given for other entries than the ones it is sent back with", async () => {
    const asked = await ask({});
    if (asked.status !== "confirm") throw new Error("No confirmation");

    const answer = await ask({
      source: { entityType: "note", entityIds: ["loose-thought"] },
      approval: asked.approval,
    });

    expect(answer).toEqual({
      status: "refused",
      error: "The approval is not for this generation.",
    });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("refuses an approval the tool did not give", async () => {
    const asked = await ask({});
    if (asked.status !== "confirm") throw new Error("No confirmation");

    const answer = await ask({
      approval: { ...asked.approval, confirmationToken: "made-up" },
    });

    expect(answer).toMatchObject({ status: "refused" });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("refuses an approval for another generation than the one asked for", async () => {
    const answer = await ask({
      approval: {
        operation: {
          kind: "prompt",
          entityType: "note",
          prompt: "Something else entirely",
        },
        confirmed: true,
        confirmationToken: "any",
      },
    });

    expect(answer).toEqual({
      status: "refused",
      error: "The approval is not for this generation.",
    });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("answers the tool's refusal as the caller named in the request", async () => {
    unsubscribe();
    start(
      new PermissionService({ entityActions: { note: { update: "admin" } } }),
    );

    expect(await ask({}, "trusted")).toEqual({
      status: "refused",
      error:
        "Updating `note` requires Admin permission; your current permission is Trusted.",
    });
  });

  it("carries the tool's code for an entry that is not there", async () => {
    expect(
      await ask({ source: { entityType: "note", entityIds: ["nowhere"] } }),
    ).toMatchObject({ status: "refused", code: "source-not-found" });
  });
});
