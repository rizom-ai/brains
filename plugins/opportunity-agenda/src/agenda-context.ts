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
  });
}
