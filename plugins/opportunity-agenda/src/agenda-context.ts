import type { SuggestionJobDeps } from "./suggestion-jobs";
import {
  DEFAULT_PROJECT_GROUPING,
  projectGroupingContract,
} from "@brains/contracts";
import {
  classEntityServiceOf,
  type ServiceClassEntityService,
  type ServiceEntityReads,
  type ServiceRuntime,
  type ServiceStudio,
} from "@brains/sdk/internal/service-runtime";

/** The entity service the agenda reads and moves opportunities through, and the types the brain holds. */
export type AgendaEntityService = Pick<
  ServiceClassEntityService,
  "getEntity" | "listEntities" | "countEntities" | "updateEntity"
> &
  Pick<ServiceEntityReads, "getEntityTypes" | "getEntityReadForm">;

/** What the agenda reaches. */
export interface AgendaContext {
  readonly entityService: AgendaEntityService;
  readonly studio: ServiceStudio;
  readonly ai?: Pick<SuggestionJobDeps, "generateObject">;
  readonly projects?: {
    groupingReads: ServiceRuntime["groupingReads"];
    board: boolean;
    key(): Promise<string | null>;
  };
}

/** The agenda's context over the package's runtime. */
export function agendaContextOf(runtime: ServiceRuntime): AgendaContext {
  return Object.freeze({
    entityService: Object.freeze({
      ...classEntityServiceOf(runtime),
      getEntityTypes: () => runtime.entityReads.getEntityTypes(),
      getEntityReadForm: (type: string) =>
        runtime.entityReads.getEntityReadForm(type),
    } satisfies AgendaEntityService),
    studio: runtime.studio,
    ai: runtime.ai,
    ...(runtime.hasPlugin("web-chat") && {
      projects: {
        groupingReads: runtime.groupingReads,
        board: runtime.hasPlugin("action-board"),
        async key(): Promise<string | null> {
          if (!runtime.hasPlugin("action-board"))
            return DEFAULT_PROJECT_GROUPING;
          const reply = await runtime.messaging.request(
            projectGroupingContract,
            {},
          );
          return reply.status === "answered" ? reply.data : null;
        },
      },
    }),
  });
}
