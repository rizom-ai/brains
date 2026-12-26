import {
  defineServicePlugin,
  transition,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  SYSTEM_CHANNELS,
  entityCreatedChannel,
  entityUpdatedChannel,
  internalFullScope,
  serviceRuntime,
  withJobHandlers,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { OPPORTUNITY_ENTITY_TYPE } from "@brains/opportunity-pipeline";
import { agendaContextOf, type AgendaContext } from "./agenda-context";
import {
  agendaBack,
  agendaDecideBy,
  agendaDone,
  agendaDraft,
  agendaLose,
  agendaPass,
  agendaPursue,
  agendaRead,
  agendaReword,
  agendaSubmit,
  agendaWin,
  type AgendaHandlers,
} from "./agenda-actions";
import {
  OPPORTUNITY_AGENDA_WORKSPACE_ID,
  createAgendaHandlers,
  registerOpportunityAgenda,
} from "./agenda-workspace";
import {
  ASSIGN_PASS_THEME_JOB,
  PREPARE_SUGGESTION_JOB,
  suggestionJobs,
  type SuggestionJobDeps,
} from "./suggestion-jobs";
import {
  handleOpportunityChange,
  queueSuggestionBackfill,
  type SuggestionListenerDeps,
} from "./suggestion-listener";

/** What the agenda holds once set up. */
export interface OpportunityAgendaState {
  readonly agenda: AgendaContext;
  /** What the agenda does, for its page and the agent alike. */
  readonly handlers: AgendaHandlers;
}

/** Where the agent reads and moves opportunities: the agenda's own tools. */
const AGENDA_INSTRUCTIONS =
  "Read the opportunity agenda for ids, statuses and suggested calls. On each follow-up, look up the record again and copy its exact id for reads and moves; never derive it from the title. Move records through their lifecycle, not a generic update. To pass, ask why if the user hasn't given a reason. To verify a decision, read the saved record: only passedReason records why they passed, never a suggestion. Recording a next step or decision date does not move a record. To change a record's title or text, read it by id for open.wordsRevision, then reword it.";

const opportunityAgendaConfigSchema: z.ZodObject<Record<never, never>> =
  z.object({});

/** The service the suggestions are written and queued as. */
const SERVICE = { kind: "service" as const, serviceId: "opportunity-agenda" };

/** Every opportunity is restricted; the background work reads them all. */
const everyOpportunity = internalFullScope(
  "opportunity suggestions and pass themes read every record",
);

/** The records' reads, as stored, over the package's runtime. */
function reads(
  runtime: ServiceRuntime,
): Pick<SuggestionListenerDeps, "readStored" | "listByStatus" | "readForm"> {
  return {
    readStored: (id): Promise<BaseEntity | null> =>
      runtime.entityReads.getEntity({
        entityType: OPPORTUNITY_ENTITY_TYPE,
        id,
        visibilityScope: everyOpportunity,
      }),
    listByStatus: (status): Promise<BaseEntity[]> =>
      runtime.entityReads.listEntities({
        entityType: OPPORTUNITY_ENTITY_TYPE,
        options: {
          filter: { metadata: { status }, visibilityScope: everyOpportunity },
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: 500,
        },
      }),
    readForm: () =>
      runtime.entityReads.getEntityReadForm(OPPORTUNITY_ENTITY_TYPE),
  };
}

/** Queue one of the package's jobs for a record; one waits per record and job. */
function enqueuer(
  runtime: ServiceRuntime,
  type: string,
): (id: string) => Promise<unknown> {
  return (opportunityId) =>
    runtime.retries.run(
      () =>
        runtime.jobs.enqueue({
          type,
          data: { opportunityId },
          toolContext: { interfaceType: "job", actor: SERVICE },
          options: {
            source: "opportunity-agenda",
            metadata: { operationType: "data_processing", silent: true },
            deduplication: "skip",
            deduplicationKey: `${type}:${opportunityId}`,
            // A failed answer is logged and left; the next change asks again.
            maxRetries: 0,
            detached: true,
          },
        }),
      `queue ${type}`,
      `${type}:${opportunityId}`,
    );
}

function listenerDeps(runtime: ServiceRuntime): SuggestionListenerDeps {
  return {
    ...reads(runtime),
    enqueuePrepare: enqueuer(runtime, PREPARE_SUGGESTION_JOB),
    enqueueTheme: enqueuer(runtime, ASSIGN_PASS_THEME_JOB),
  };
}

/** Who the brain is and what it does, as its identity says. */
function about(runtime: ServiceRuntime): string {
  const character = runtime.identity.get();
  const profile = runtime.identity.getProfile();
  return [
    `${character.name}: ${character.role}. ${character.purpose}`,
    character.values.length > 0
      ? `Values: ${character.values.join(", ")}.`
      : "",
    `On behalf of ${profile.name}${profile.organization ? ` (${profile.organization})` : ""}${profile.description ? `: ${profile.description}` : "."}`,
  ]
    .filter((part) => part.length > 0)
    .join("\n");
}

function jobDeps(runtime: ServiceRuntime): SuggestionJobDeps {
  return {
    ...reads(runtime),
    // Signed as the service and refused when the record moved on.
    update: async (
      entity,
      expectedContentHash,
    ): Promise<"written" | "changed"> => {
      const result = await runtime.entityWrites.updateEntity({
        entity,
        options: {
          expectedContentHash,
          eventContext: { actor: SERVICE, interfaceType: "job" },
        },
      });
      return result.skipReason === "content-conflict" ? "changed" : "written";
    },
    generateObject: (prompt, schema) =>
      runtime.ai.generateObject(prompt, schema),
    about: () => about(runtime),
    now: () => new Date(),
    logger: runtime.logger,
  };
}

/**
 * The opportunity agenda: the brain's opportunities in Studio in the order
 * of acting — what is late or due, the next steps, what to decide, and what
 * waits on others — with an overview beside them. In the background it
 * prepares a suggested call for each watch record when it is added or
 * changes, and groups pass reasons under themes; it never moves a record.
 * It comes with the opportunity type, which owns the records and their rules.
 */
export const opportunityAgendaPackage: ServicePackageDefinition<
  typeof opportunityAgendaConfigSchema
> = withJobHandlers(
  defineServicePlugin<
    typeof opportunityAgendaConfigSchema,
    OpportunityAgendaState
  >(
    {
      id: "opportunity-agenda",
      config: opportunityAgendaConfigSchema,
      setup: (context): OpportunityAgendaState => {
        const runtime = serviceRuntime(context);
        const agenda = agendaContextOf(runtime);
        const suggestions = listenerDeps(runtime);
        for (const channel of [entityCreatedChannel, entityUpdatedChannel]) {
          // Execution listeners run once, in the process that made the change.
          runtime.listen(
            channel,
            async ({ payload }) =>
              handleOpportunityChange(suggestions, payload),
            { mode: "execution" },
          );
        }
        runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () =>
          queueSuggestionBackfill(suggestions),
        );
        let agendaUrl: string | undefined;
        // Studio runs in the web process, which alone has a ready phase.
        runtime.ready(async () => {
          agendaUrl = await registerOpportunityAgenda(agenda, {});
        });
        context.lifecycle.onCleanup(async () => {
          if (agendaUrl === undefined) return;
          agendaUrl = undefined;
          await agenda.studio.unregister(OPPORTUNITY_AGENDA_WORKSPACE_ID);
        });
        return { agenda, handlers: createAgendaHandlers(agenda, {}) };
      },
    },
    {
      instructions: () => AGENDA_INSTRUCTIONS,
      // The agent's agenda: its sections to read, and the records' moves.
      operations: (context) => {
        const { handlers } = context.state;
        return [
          agendaRead.bind(context, ({ caller, input }) =>
            handlers.read(caller, input),
          ),
          ...[agendaPursue, agendaDraft, agendaBack, agendaWin, agendaLose].map(
            (action) =>
              transition(
                action.bind(context, ({ caller, input }) =>
                  handlers.move(caller, action.name, input),
                ),
              ),
          ),
          transition(
            agendaSubmit.bind(context, ({ caller, input }) =>
              handlers.move(caller, agendaSubmit.name, input),
            ),
          ),
          transition(
            agendaPass.bind(context, ({ caller, input }) =>
              handlers.move(caller, agendaPass.name, input),
            ),
          ),
          agendaDone.bind(context, ({ caller, input }) =>
            handlers.done(caller, input),
          ),
          agendaDecideBy.bind(context, ({ caller, input }) =>
            handlers.decideBy(caller, input),
          ),
          agendaReword.bind(context, ({ caller, input }) =>
            handlers.reword(caller, input),
          ),
        ];
      },
    },
  ),
  (slotContext) => suggestionJobs(jobDeps(serviceRuntime(slotContext))),
);
