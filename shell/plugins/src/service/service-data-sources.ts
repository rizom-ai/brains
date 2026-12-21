import type {
  BaseDataSourceContext,
  BaseEntity,
  CountEntitiesRequest,
  DataSource,
  DataSourceSchema,
  EntitySchema,
  GetEntityRequest,
  ListEntitiesRequest,
  NearestEntity,
  NearestToEntityRequest,
  ProjectSemanticSpaceRequest,
  SemanticSpaceProjection,
} from "@brains/entity-service";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import type { DataSourceReadContext } from "../entity/entity-data-source-contract";
import {
  createDeclaredDataSource,
  sharedStateReader,
} from "../public/entity-data-source";
import type { ServicePluginContext } from "./context";
import type { CapabilityHolder } from "./first-party-capabilities";
import type {
  ServiceCorpusReads,
  ServiceDataSourceDeclaration,
  ServiceDataSourceOptions,
} from "./service-runtime-namespaces";
import type { ServiceRuntimeBinding } from "./service-runtime";

/** The data sources a service package serves, and the corpus reads they draw from. */

/**
 * Serve a data source under `<plugin id>:<id>`, or its id as written: one
 * declared over a type the package declares with the runtime's own
 * reads, any other through the fetch it declares.
 */
export function serveServiceDataSource(
  service: CapabilityHolder,
  declaredEntities: readonly AnyEntityDefinition[],
  declaration: Parameters<ServiceRuntimeBinding["dataSource"]>[0],
  options: ServiceDataSourceOptions,
): void {
  const context = service.context;
  const id =
    options.asWritten === true
      ? declaration.id
      : `${service.pluginId}:${declaration.id}`;
  if ("kind" in declaration) {
    const type = declaration.entity.type;
    if (!declaredEntities.some((entity) => entity.type === type))
      throw new Error(
        `Data source "${declaration.id}" reads "${type}", which the package does not declare`,
      );
    context.entities.registerDataSource(
      createDeclaredDataSource(declaration, id, {
        publicId: `${service.packageName}:${declaration.id}`,
        runtimeState: context.runtimeState,
        dataSources: service.shell().getDataSourceRegistry(),
      }),
    );
    return;
  }
  context.entities.registerDataSource(
    firstPartyDataSource(
      id,
      `${service.packageName}:${declaration.id}`,
      declaration,
      sharedStateReader(context.runtimeState),
    ),
  );
}

/** The corpus reads a map draws from, each bound on its own so no write rides along. */
export function corpusReadsOf(
  entityService: ServicePluginContext["entityService"],
): ServiceCorpusReads {
  function listEntities(request: ListEntitiesRequest): Promise<BaseEntity[]>;
  function listEntities<T extends BaseEntity>(
    request: ListEntitiesRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
  function listEntities(
    request: ListEntitiesRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity[]> {
    return schema
      ? entityService.listEntities(request, schema)
      : entityService.listEntities(request);
  }
  function getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  function getEntity<T extends BaseEntity>(
    request: GetEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  function getEntity(
    request: GetEntityRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    return schema
      ? entityService.getEntity(request, schema)
      : entityService.getEntity(request);
  }
  return Object.freeze({
    listEntities,
    getEntity,
    countEntities: (request: CountEntitiesRequest): Promise<number> =>
      entityService.countEntities(request),
    nearestToEntity: (
      request: NearestToEntityRequest,
    ): Promise<NearestEntity[]> => entityService.nearestToEntity(request),
    projectSemanticSpace: (
      request: ProjectSemanticSpaceRequest,
    ): Promise<SemanticSpaceProjection> =>
      entityService.projectSemanticSpace(request),
    getEntityReadForm: (type: string) => entityService.getEntityReadForm(type),
  });
}

/**
 * A first-party data source as the registry serves it: reading the corpus
 * through the entity service the build hands it, validated against the
 * caller's schema.
 */
function firstPartyDataSource(
  id: string,
  publicId: string,
  declaration: ServiceDataSourceDeclaration,
  sharedState: DataSourceReadContext["sharedState"],
): DataSource {
  return {
    id,
    publicId,
    name: declaration.name,
    description: declaration.description,
    fetch: async <T>(
      query: unknown,
      outputSchema: DataSourceSchema<T>,
      context: BaseDataSourceContext,
    ): Promise<T> =>
      outputSchema.parse(
        await declaration.fetch(query, {
          corpus: corpusReadsOf(context.entityService),
          publishedOnly: context.publishedOnly === true,
          sharedState,
        }),
      ),
  };
}
