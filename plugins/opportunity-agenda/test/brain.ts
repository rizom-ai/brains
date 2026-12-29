import type { z } from "@brains/utils/zod";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { baseEntitySchema } from "@brains/entity-service";
import {
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
  type Tool,
} from "@brains/plugins";
import {
  createMockShell,
  createServicePluginContext,
  recordStudioWorkspaces,
  registerAll,
} from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import {
  OPPORTUNITY_ENTITY_TYPE,
  opportunityMetadataSchema,
  type OpportunityMetadataInput,
} from "@brains/opportunity-pipeline";
import { registerOpportunityAgenda } from "../src/agenda-workspace";
import {
  agendaContextFor,
  createOpportunityAgendaPlugins,
} from "./agenda-plugins";

export const NOW: Date = new Date("2026-12-11T12:00:00.000Z");

/** An admin in Studio: the only people who see restricted records. */
export const ada: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "u-ada",
  displayName: "Ada Lind",
  actor: { kind: "user", userId: "u-ada" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: false,
};

export const sam: StudioWorkspaceActor = {
  ...ada,
  userId: "u-sam",
  displayName: "Sam Rivera",
  actor: { kind: "user", userId: "u-sam" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
};

export interface Record_ {
  id: string;
  body?: string;
  /** When it was added, which orders what to decide, newest first. */
  created?: string;
  metadata: Omit<OpportunityMetadataInput, "applicant" | "kind"> &
    Partial<Pick<OpportunityMetadataInput, "applicant" | "kind">>;
}

export interface Mail {
  id: string;
  title: string;
}

export interface Brain {
  service: EntityService;
  registration: StudioWorkspaceRegistration;
  /** The agenda's agent tools, as the installed plugin registers them. */
  tools(): Promise<{ list: Tool; act: Tool }>;
  close(): Promise<void>;
}

/** A real entity database with the opportunity type, so the record rules run on every write. */
export async function brain(
  records: Record_[],
  mails: Mail[] = [],
  projects = false,
): Promise<Brain> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const shell = createMockShell();
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: shell.getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  shell.getEntityService = (): EntityService => service;
  shell.getEntityRegistry = (): EntityRegistry => registry;
  // The opportunity type as its own package registers it: its metadata
  // schema, rules included, checks every write.
  registry.registerEntityType(
    OPPORTUNITY_ENTITY_TYPE,
    baseEntitySchema.extend({ metadata: opportunityMetadataSchema }),
    createTestEntityAdapter(OPPORTUNITY_ENTITY_TYPE),
  );
  for (const type of ["mail-item", "note"]) {
    registry.registerEntityType(
      type,
      baseEntitySchema,
      createTestEntityAdapter(type),
    );
  }
  if (projects) {
    for (const type of ["project", "action-item"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        createTestEntityAdapter(type),
      );
    registry.registerGrouping({
      key: "initiatives",
      field: "initiatives",
      label: "Initiatives",
      types: ["opportunity", "action-item"],
      multiple: true,
    });
  }
  await service.initialize();
  for (const mail of mails) {
    await service.createEntity({
      entity: {
        id: mail.id,
        entityType: "mail-item",
        visibility: "restricted",
        content: mail.title,
        metadata: { title: mail.title },
      },
    });
  }
  for (const record of records) {
    await service.createEntity({
      entity: {
        id: record.id,
        entityType: "opportunity",
        visibility: "restricted",
        content: record.body ?? "",
        ...(record.created
          ? { created: record.created, updated: record.created }
          : {}),
        metadata: {
          kind: "grant",
          applicant: "foundation",
          ...record.metadata,
        },
      },
    });
  }

  const { registered } = recordStudioWorkspaces(shell);
  const context = createServicePluginContext(shell, "opportunity-agenda");
  const projectReads: NonNullable<
    ReturnType<typeof agendaContextFor>["projects"]
  > = {
    key: async () => "initiatives",
    board: true,
    groupingReads: {
      ensureGroupingsCurrent: () => context.entities.ensureGroupingsCurrent(),
      getGroupings: () => context.entities.getGroupings(),
      queryGroupingCatalog: (request) => service.queryGroupingCatalog(request),
      queryGroupingMembers: (request) => service.queryGroupingMembers(request),
    },
  };
  await registerOpportunityAgenda(
    {
      ...agendaContextFor(context),
      ai: {
        generateObject: async <T>(
          prompt: string,
          schema: z.ZodType<T>,
        ): Promise<{ object: T }> => ({
          object: schema.parse({
            goal: "Prepare a bid",
            // One that repeats the next step, as a model may.
            cards: [
              ...(prompt.includes("building open tools")
                ? ["Review eligibility"]
                : []),
              ...(prompt.includes("Read the terms") ? ["read the terms."] : []),
            ],
          }),
        }),
      },
      ...(projects && { projects: projectReads }),
    },
    {
      now: () => NOW,
    },
  );
  const registration = registered.at(-1);
  if (!registration) throw new Error("The agenda was not registered");
  return {
    service,
    registration,
    tools: async (): Promise<{ list: Tool; act: Tool }> => {
      const capabilities = await registerAll(
        shell,
        createOpportunityAgendaPlugins(),
      );
      const offered = capabilities.flatMap((entry) => entry.tools);
      const named = (name: string): Tool => {
        const tool = offered.find((entry) => entry.name === name);
        if (!tool) throw new Error(`No ${name}`);
        return tool;
      };
      return {
        list: named("opportunity-agenda_list"),
        act: named("opportunity-agenda_act"),
      };
    },
    close: async (): Promise<void> => {
      service.close();
      await directory.cleanup();
    },
  };
}
