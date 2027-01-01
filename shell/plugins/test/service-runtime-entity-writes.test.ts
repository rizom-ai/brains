import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { createMockEntityService } from "@brains/entity-service/test";
import type {
  CreateEntityRequest,
  UpdateEntityRequest,
  UpsertEntityRequest,
  IEntityService,
} from "@brains/entity-service";

type DeleteEntityRequest = Parameters<IEntityService["deleteEntity"]>[0];
type AddFileOriginRequest = Parameters<IEntityService["addFileOrigin"]>[0];
type RenameEntityRequest = Parameters<IEntityService["renameEntity"]>[0];
import { createMockShell } from "../src/test/mock-shell";
import {
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  serviceRuntime,
  withTools,
  type BaseEntity,
  type EntityMutationResult,
  type ServiceRuntime,
} from "../src";

/**
 * A first-party service converted from a class writes another package's
 * types as its class wrote them through context.entityService: the request
 * handed to the entity service as written, with the attribution and options
 * it names and none it does not, and no action policy beyond the store's.
 */

const post: BaseEntity = {
  id: "my-post",
  entityType: "post",
  content: "A post",
  contentHash: "hash",
  visibility: "public",
  metadata: { title: "My Post" },
  created: "2026-01-01T00:00:00.000Z",
  updated: "2026-01-01T00:00:00.000Z",
};

describe("a first-party service writing as its class wrote", () => {
  it("hands each write to the entity service as written", async () => {
    const created: CreateEntityRequest<BaseEntity>[] = [];
    const updated: UpdateEntityRequest<BaseEntity>[] = [];
    const upserted: UpsertEntityRequest<BaseEntity>[] = [];
    const deleted: DeleteEntityRequest[] = [];
    const renamed: RenameEntityRequest[] = [];
    const origins: AddFileOriginRequest[] = [];
    const shell = createMockShell({
      entityService: {
        ...createMockEntityService(),
        createEntity: async <T extends BaseEntity>(
          request: CreateEntityRequest<T>,
        ): Promise<EntityMutationResult> => {
          created.push(request);
          return {
            entityId: request.entity.id ?? "",
            jobId: "",
            skipped: false,
          };
        },
        updateEntity: async <T extends BaseEntity>(
          request: UpdateEntityRequest<T>,
        ): Promise<EntityMutationResult> => {
          updated.push(request);
          return { entityId: request.entity.id, jobId: "", skipped: false };
        },
        deleteEntity: async (
          request: DeleteEntityRequest,
        ): Promise<boolean> => {
          deleted.push(request);
          return true;
        },
        renameEntity: async (
          request: RenameEntityRequest,
        ): Promise<{ renamed: boolean }> => {
          renamed.push(request);
          return { renamed: true };
        },
        addFileOrigin: async (request: AddFileOriginRequest): Promise<void> => {
          origins.push(request);
        },
        upsertEntity: async <T extends BaseEntity>(
          request: UpsertEntityRequest<T>,
        ): Promise<EntityMutationResult & { created: boolean }> => {
          upserted.push(request);
          return {
            entityId: request.entity.id,
            jobId: "",
            skipped: false,
            created: true,
          };
        },
      },
    });
    let runtime: ServiceRuntime | undefined;
    const [plugin] = instantiatePluginPackageDefinition(
      withTools(
        defineServicePlugin({ id: "probe", config: z.object({}) }),
        (context) => {
          runtime = serviceRuntime(context);
          return [];
        },
      ),
      {},
      { name: "@brains/probe", version: "0.1.0" },
      { pluginId: "probe" },
    );
    await plugin?.register(shell);
    if (!runtime) throw new Error("The tools slot did not run");

    // A type the package does not own, with nobody attributed.
    expect(
      await runtime.entityWrites.createEntity({
        entity: {
          id: "abc",
          entityType: "image",
          content: "data:image/png;base64,AA==",
          metadata: { title: "Photo" },
        },
      }),
    ).toEqual({ entityId: "abc", jobId: "", skipped: false });
    await runtime.entityWrites.updateEntity({
      entity: { ...post, metadata: { ...post.metadata, coverImageId: "abc" } },
      options: {
        eventContext: { actor: { kind: "user", userId: "operator" } },
      },
    });

    // A record written whether or not it is stored yet, as the class wrote
    // its traffic snapshots.
    expect(
      await runtime.entityWrites.upsertEntity({
        entity: { ...post, id: "week", entityType: "traffic-snapshot" },
      }),
    ).toEqual({ entityId: "week", jobId: "", skipped: false, created: true });

    expect(created).toEqual([
      {
        entity: {
          id: "abc",
          entityType: "image",
          content: "data:image/png;base64,AA==",
          metadata: { title: "Photo" },
        },
      },
    ]);
    expect(updated).toEqual([
      {
        entity: {
          ...post,
          metadata: { ...post.metadata, coverImageId: "abc" },
        },
        options: {
          eventContext: { actor: { kind: "user", userId: "operator" } },
        },
      },
    ]);
    // A record an operator deletes, after the package's own policy check.
    expect(
      await runtime.entityWrites.deleteEntity({
        entityType: "post",
        id: "my-post",
      }),
    ).toBe(true);
    expect(deleted).toEqual([{ entityType: "post", id: "my-post" }]);
    // A note a person renames from a mounted drive.
    expect(
      await runtime.entityWrites.renameEntity({
        entityType: "note",
        id: "draft",
        newId: "final",
      }),
    ).toEqual({ renamed: true });
    expect(renamed).toEqual([
      { entityType: "note", id: "draft", newId: "final" },
    ]);

    // A stored photo chosen again, for another entry.
    const origin = {
      file: { entityType: "image", id: "abc" },
      entry: { entityType: "post", id: "my-post" },
    };
    await runtime.entityWrites.addFileOrigin(origin);
    expect(origins).toEqual([origin]);

    expect(upserted).toEqual([
      { entity: { ...post, id: "week", entityType: "traffic-snapshot" } },
    ]);
    expect(Object.keys(runtime.entityWrites).sort()).toEqual([
      "addFileOrigin",
      "createEntity",
      "deleteEntity",
      "discardStagedAsset",
      "renameEntity",
      "stageAsset",
      "updateEntity",
      "upsertEntity",
    ]);
  });
});
