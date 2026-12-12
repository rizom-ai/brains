import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import { agendaContextOf, type AgendaContext } from "./agenda-context";
import {
  OPPORTUNITY_AGENDA_WORKSPACE_ID,
  registerOpportunityAgenda,
} from "./agenda-workspace";

/** What the agenda holds once set up. */
export interface OpportunityAgendaState {
  readonly agenda: AgendaContext;
}

const opportunityAgendaConfigSchema: z.ZodObject<Record<never, never>> =
  z.object({});

/**
 * The opportunity agenda: the brain's opportunities in Studio in the order
 * of acting — what is late or due, the next steps, what to decide, and what
 * waits on others — with an overview beside them. It comes with the
 * opportunity type, which owns the records and their rules.
 */
export const opportunityAgendaPackage: ServicePackageDefinition<
  typeof opportunityAgendaConfigSchema
> = defineServicePlugin<
  typeof opportunityAgendaConfigSchema,
  OpportunityAgendaState
>({
  id: "opportunity-agenda",
  config: opportunityAgendaConfigSchema,
  setup: (context): OpportunityAgendaState => {
    const runtime = serviceRuntime(context);
    const agenda = agendaContextOf(runtime);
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
    return { agenda };
  },
});
