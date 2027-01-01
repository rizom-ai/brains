import {
  SdkError,
  a2aTurnContract,
  askBoxAvailabilityState,
  type A2APeerAnswer,
} from "@brains/contracts";
import { homepageChatAvailable } from "@brains/site-atlas";
import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  internalFullScope,
  outsidePeerContent,
  serviceRuntime,
  withJobHandlers,
  withTools,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  seminarHoldJob,
  type SeminarHoldDeps,
  type SeminarPeer,
  type SeminarTurnDeps,
} from "./handlers/seminar-hold-handler";
import {
  seminarRedoJob,
  type SeminarRedoDeps,
  type StoredSeminar,
} from "./handlers/seminar-redo-handler";
import { seminarAskDataSource } from "./datasources/seminar-ask-datasource";
import { seminarDataSource } from "./datasources/seminar-datasource";
import { seminarNotesDataSource } from "./datasources/seminar-notes-datasource";
import { modelChair, type ChairNote } from "./lib/chair";
import {
  CHAIR_NOTE_LIMIT,
  NOTE_ENTITY_TYPE,
  chairNoteOf,
} from "./lib/chair-notes";
import { SEMINAR_INSTRUCTIONS } from "./lib/instructions";
import { inOrder, peerOf } from "./lib/peers";
import { getTemplates } from "./lib/register-templates";
import { seminarSchema } from "./schemas/seminar";
import { seminar } from "./seminar-entity";
import { getErrorMessage } from "@brains/utils/error";
import { createSeminarHoldTool } from "./tools/seminar-hold";

export const seminarConfigSchema: z.ZodObject<{
  guidance: z.ZodOptional<z.ZodString>;
  peers: z.ZodDefault<z.ZodArray<z.ZodString>>;
}> = z.object({
  /**
   * What the chair knows of its peers that their openings do not say, such
   * as the works a peer's brain does not hold, so it never points him there.
   */
  guidance: z.string().trim().min(1).optional(),
  /**
   * The order the brain's pages show its peers in, by agent id; a peer not
   * listed follows the listed ones. The name a peer is shown under is the
   * directory's: the agent's `shownAs`, or the name it gives itself.
   */
  peers: z.array(z.string().trim().min(1)).default([]),
});

export type SeminarConfig = z.output<typeof seminarConfigSchema>;

const AGENT_ENTITY_TYPE = "agent";

/** One another brain's words went into is not public to read, but it is there. */
const heldSeminars = internalFullScope(
  "the brain's own seminars, redone and named apart whoever may read them",
);

/** The approved peers of the directory, as a seminar names them. */
async function approvedPeers(runtime: ServiceRuntime): Promise<SeminarPeer[]> {
  if (!runtime.entityReads.hasEntityType(AGENT_ENTITY_TYPE)) return [];
  const agents = await runtime.entityReads.listEntities({
    entityType: AGENT_ENTITY_TYPE,
    options: { filter: { metadata: { status: "approved" } } },
  });
  return agents.map(peerOf);
}

/** What taking a turn needs, over the package's runtime. */
function turnDeps(
  runtime: ServiceRuntime,
  config: SeminarConfig,
): SeminarTurnDeps {
  return {
    chair: modelChair(runtime.ai, config.guidance),
    warn: (message, error): void => {
      runtime.logger.warn(message, { error: getErrorMessage(error) });
    },
    // The public notes nearest the question: a seminar is published, so its
    // chair draws on nothing the brain keeps to itself.
    notes: async (question): Promise<ChairNote[]> => {
      if (!runtime.entityReads.hasEntityType(NOTE_ENTITY_TYPE)) return [];
      const found = await runtime.entityReads.search({
        query: question,
        options: { types: [NOTE_ENTITY_TYPE], limit: CHAIR_NOTE_LIMIT },
      });
      const form = runtime.entityReads.getEntityReadForm(NOTE_ENTITY_TYPE);
      return found.map(({ entity }) => chairNoteOf(entity, form));
    },
    // A turn goes out through the A2A interface, which owns the contract:
    // saved, approved peers only, one attempt, within the turn budget.
    askTurn: async (agent, message): Promise<A2APeerAnswer> => {
      const reply = await runtime.messaging.request(a2aTurnContract, {
        agent,
        message,
      });
      if (reply.status === "answered") return reply.data;
      if (reply.status === "failed") {
        throw new SdkError(reply.error.code, {
          publicMessage: reply.error.message,
        });
      }
      throw new SdkError("handler_failed", {
        publicMessage: "This brain cannot reach other brains",
      });
    },
  };
}

/** What redoing a seminar needs: the stored draft, read and written as the package. */
function redoDeps(
  runtime: ServiceRuntime,
  config: SeminarConfig,
): SeminarRedoDeps {
  const stored = (
    id: string,
  ): ReturnType<ServiceRuntime["entityReads"]["getEntity"]> =>
    runtime.entityReads.getEntity({
      entityType: seminar.type,
      id,
      visibilityScope: heldSeminars,
    });
  return {
    ...turnDeps(runtime, config),
    load: async (id): Promise<StoredSeminar | null> => {
      const entity = await stored(id);
      if (!entity) return null;
      const { contentHash, content, metadata } = seminarSchema.parse(entity);
      return {
        id: entity.id,
        entityType: seminar.type,
        contentHash,
        content,
        metadata,
      };
    },
    save: async ({ id, contentHash, content, metadata }): Promise<boolean> => {
      const entity = await stored(id);
      if (!entity) throw new Error(`No seminar ${id}`);
      const { skipReason } = await runtime.entityWrites.updateEntity({
        entity: { ...entity, content, metadata },
        options: { expectedContentHash: contentHash, bodyWrittenBy: "brain" },
      });
      return skipReason !== "content-conflict";
    },
  };
}

/** What holding a seminar needs, over the package's runtime. */
function holdDeps(
  runtime: ServiceRuntime,
  config: SeminarConfig,
): SeminarHoldDeps {
  return {
    ...turnDeps(runtime, config),
    peers: () => approvedPeers(runtime),
    // Only whether the id is taken: nothing of that seminar is read.
    exists: (id) =>
      outsidePeerContent(
        async () =>
          (await runtime.entityReads.getEntity({
            entityType: seminar.type,
            id,
            visibilityScope: heldSeminars,
          })) !== null,
      ),
    create: async (entity) =>
      (
        await runtime.entityWrites.createEntity({
          entity,
          options: { bodyWrittenBy: "brain" },
        })
      ).entityId,
    today: () => new Date().toISOString().slice(0, 10),
  };
}

/**
 * Seminars: the owner puts one question to every approved peer; the chair
 * reads their openings and decides who stands, the others answer him and he
 * answers them. Every peer's turn is kept verbatim, with its sources, as a
 * draft the owner reads and publishes; a draft is redone from the chair's
 * turn or from its closing. Installed under seminar, so its tool is
 * seminar_hold and its job seminar:hold; its type installs apart.
 */
export const seminarPackage: ServicePackageDefinition<
  typeof seminarConfigSchema
> = withTools(
  withJobHandlers(
    defineServicePlugin(
      {
        id: "seminars",
        config: seminarConfigSchema,
        entities: [seminar],
        setup: (context): Record<never, never> => {
          const runtime = serviceRuntime(context);
          for (const [name, template] of Object.entries(getTemplates())) {
            runtime.template(name, template);
          }
          runtime.dataSource(
            seminarAskDataSource({
              // The box is named for whom the site speaks.
              name: (): string => runtime.identity.getProfile().name,
              // The record Web Chat shares, read in the build's process.
              chatAvailable: (build): Promise<boolean> =>
                homepageChatAvailable(
                  build,
                  build.sharedState(askBoxAvailabilityState),
                ),
              // The approved peers by their shown names, in the brain's order.
              peers: async (): Promise<string[]> =>
                inOrder(await approvedPeers(runtime), context.config.peers).map(
                  ({ name }) => name,
                ),
            }),
          );
          // What those pages read, as seminar:entities.
          runtime.dataSource(
            seminarDataSource(
              seminar,
              context.config.peers,
              // The claim is the anchor's own line about itself.
              () => runtime.identity.getProfile().description ?? null,
            ),
          );
          // The brain's notes beside its seminars, as seminar:notes.
          runtime.dataSource(seminarNotesDataSource());
          return {};
        },
      },
      {
        instructions: (): string => SEMINAR_INSTRUCTIONS,
      },
    ),
    (context) => [
      seminarHoldJob(holdDeps(serviceRuntime(context), context.config)),
      seminarRedoJob(redoDeps(serviceRuntime(context), context.config)),
    ],
  ),
  (context) => [
    createSeminarHoldTool("seminar", { jobs: serviceRuntime(context).jobs }),
  ],
);

export default seminarPackage;
