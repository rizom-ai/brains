import {
  classEntityServiceOf,
  type ServiceClassEntityService,
  type ServiceEntityReads,
  type ServiceRuntime,
  type ServiceStudio,
} from "@brains/sdk/internal/service-runtime";

/** The entity service the board reads and moves opportunities through, and the types the brain holds. */
export type BoardEntityService = Pick<
  ServiceClassEntityService,
  "getEntity" | "listEntities" | "countEntities" | "updateEntity"
> &
  Pick<ServiceEntityReads, "getEntityTypes">;

/** What the board reaches. */
export interface BoardContext {
  readonly entityService: BoardEntityService;
  readonly studio: ServiceStudio;
}

/** The board's context over the package's runtime. */
export function boardContextOf(runtime: ServiceRuntime): BoardContext {
  return Object.freeze({
    entityService: Object.freeze({
      ...classEntityServiceOf(runtime),
      getEntityTypes: () => runtime.entityReads.getEntityTypes(),
    } satisfies BoardEntityService),
    studio: runtime.studio,
  });
}
