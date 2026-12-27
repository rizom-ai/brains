import type { OperatorCaller } from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import type { AgendaContext } from "./agenda-context";
import {
  PLAIN_ACTIONS,
  decideByAction,
  doneAction,
  passAction,
  rewordAction,
  submitAction,
  type AgendaHandlers,
} from "./agenda-actions";
import { permissionToVisibilityScope } from "@brains/sdk/internal/service-runtime";
import { OPPORTUNITY } from "./agenda-schemas";
import { agendaLoaderOf } from "./agenda-load";
import { withAgendaProjects } from "./agenda-projects";
import {
  agendaQuerySchema,
  type AgendaData,
  type readInput,
  type readOutput,
} from "./agenda-schemas";
import { opportunityAgenda } from "./agenda-view";
import { agendaWritesOf } from "./agenda-writes";
import { proposal, proposeProject } from "./project-proposal";

export const OPPORTUNITY_AGENDA_WORKSPACE_ID =
  "opportunity-agenda:opportunities";

export interface OpportunityAgendaDeps {
  now?: () => Date;
}

/** The agenda's reads and writes over the brain's records. */
export function createAgendaHandlers(
  context: AgendaContext,
  deps: OpportunityAgendaDeps,
): AgendaHandlers {
  const { read, move, done, decideBy, reword } = agendaOf(context, deps);
  return { read, move, done, decideBy, reword };
}

/** Registers the agenda in Studio; a no-op where Studio does not run. */
export async function registerOpportunityAgenda(
  context: AgendaContext,
  deps: OpportunityAgendaDeps,
): Promise<string | undefined> {
  const { load, move, done, decideBy, reword } = agendaOf(context, deps);
  const service = context.entityService;
  if (!context.studio.isAvailable()) return undefined;
  return context.studio.register(
    context.studio.source({
      definition: opportunityAgenda,
      bind: (bindingContext) =>
        opportunityAgenda.bind(bindingContext, {
          // A record links to its mail, notes and documents, whatever their type.
          listEntityTypes: () => service.getEntityTypes(),
          loadLibrary: async ({ caller, read }) => {
            if (!caller)
              throw new Error("The agenda requires a signed-in member");
            await read(OPPORTUNITY, {
              visibilityScope: permissionToVisibilityScope(caller.permission),
            });
          },
          load: async ({ caller, query }) =>
            withAgendaProjects(
              context,
              caller,
              await load(caller, query.get(agendaQuerySchema)),
            ),
          actions: [
            proposeProject.bind(bindingContext, ({ caller, input }) =>
              proposal(context, caller, input),
            ),
            ...PLAIN_ACTIONS.map((action) =>
              action.bind(bindingContext, ({ caller, input }) =>
                move(caller, action.name, input),
              ),
            ),
            submitAction.bind(bindingContext, ({ caller, input }) =>
              move(caller, submitAction.name, input),
            ),
            passAction.bind(bindingContext, ({ caller, input }) =>
              move(caller, passAction.name, input),
            ),
            doneAction.bind(bindingContext, ({ caller, input }) =>
              done(caller, input),
            ),
            decideByAction.bind(bindingContext, ({ caller, input }) =>
              decideBy(caller, input),
            ),
            rewordAction.bind(bindingContext, ({ caller, input }) =>
              reword(caller, input),
            ),
          ],
        }),
    }),
  );
}

function agendaOf(
  context: AgendaContext,
  deps: OpportunityAgendaDeps,
): AgendaHandlers & {
  load(
    caller: OperatorCaller | null,
    asked: z.output<typeof agendaQuerySchema>,
  ): Promise<AgendaData>;
} {
  const now = (): Date => deps.now?.() ?? new Date();
  const service = context.entityService;
  const load = agendaLoaderOf(service, now);
  const { move, done, decideBy, reword } = agendaWritesOf(service, now);

  /** The agenda as the agent reads it: its sections, without the triage walk. */
  const read = async (
    caller: OperatorCaller | null,
    input: z.output<typeof readInput>,
  ): Promise<z.input<typeof readOutput>> => {
    const data = await load(caller, input);
    return {
      today: data.today,
      actNow: data.actNow,
      next: data.next,
      decide: { total: data.decide.total, rows: data.decide.rows },
      waiting: { total: data.waiting.total, rows: data.waiting.rows },
      passed: data.passed,
      ...(data.open?.state === "record" ? { open: data.open.record } : {}),
      themes: data.themes,
    };
  };

  return { load, read, move, done, decideBy, reword };
}
