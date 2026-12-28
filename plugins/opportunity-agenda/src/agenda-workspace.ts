import { SdkError, type OperatorCaller } from "@brains/sdk/services";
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
  const load = agendaLoaderOf(service, now, context);
  const { move, done, decideBy, reword } = agendaWritesOf(service, now);

  /**
   * The agenda as the agent reads it: its sections, without the triage walk,
   * and the records of any status found by words or status.
   */
  const read = async (
    caller: OperatorCaller | null,
    input: z.output<typeof readInput>,
  ): Promise<z.input<typeof readOutput>> => {
    const { present, ...asked } = input;
    const listOnly = Boolean(input.q ?? input.status ?? input.sort);
    // Only the list searches, so words, a status or an order mean the list. The
    // board is asked for by name, so there it says that they do not go together.
    const view =
      listOnly && input.view !== "board" ? "list" : (input.view ?? "agenda");
    if ((listOnly && view === "board") || (present && input.opportunity))
      throw new SdkError("invalid_input", {
        publicMessage:
          "The board takes no q, status or sort: leave them out, or read the list. A record is not opened with present.",
      });
    const data = await load(caller, { ...asked, view, offset: 0 });
    const { shown } = data;
    return {
      today: data.today,
      ...(data.projectChoices && { projectChoices: data.projectChoices }),
      ...(present && {
        pageView: {
          query: Object.fromEntries(
            Object.entries({ ...asked, view }).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          ),
          total:
            shown?.list?.total ??
            shown?.counts.reduce((a, b) => a + b, 0) ??
            data.actNow.rows.length +
              data.next.total +
              data.decide.total +
              data.waiting.total,
        },
      }),
      actNow: data.actNow,
      next: data.next,
      decide: { total: data.decide.total, rows: data.decide.rows },
      waiting: { total: data.waiting.total, rows: data.waiting.rows },
      ...(shown?.list
        ? { found: { total: shown.list.total, rows: shown.rows } }
        : {}),
      ...(data.open?.state === "record" ? { open: data.open.record } : {}),
      themes: data.themes,
    };
  };

  return { load, read, move, done, decideBy, reword };
}
