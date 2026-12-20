import type { BaseEntity, EntitySchema } from "@brains/entity-service";
import { definedFields } from "@brains/utils/strip-undefined";
import type { EntityPluginContext } from "./context";
import type {
  MediaAttachmentContext,
  MediaEntityListRequest,
  MediaEntityReads,
  MediaEntityRequest,
} from "./entity-definition-contract";
import { createEntityReader } from "./entity-reader";
import { withEntityRuntime } from "./entity-runtime";
import { createScopedAssetReads } from "./owned-entity-writer-runtime";

/**
 * Public reads for a media provider. Each request is rebuilt from the fields
 * the contract names, so nothing a provider passes can widen visibility.
 */
function mediaEntityReads(
  entityService: EntityPluginContext["entityService"],
): MediaEntityReads {
  function getEntity(request: MediaEntityRequest): Promise<BaseEntity | null>;
  function getEntity<T extends BaseEntity>(
    request: MediaEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  function getEntity<T extends BaseEntity>(
    request: MediaEntityRequest,
    schema?: EntitySchema<T>,
  ): Promise<BaseEntity | T | null> {
    const read = {
      entityType: request.entityType,
      id: request.id,
      ...definedFields({ source: request.source }),
    };
    return schema
      ? entityService.getEntity(read, schema)
      : entityService.getEntity(read);
  }
  function listEntities(request: MediaEntityListRequest): Promise<BaseEntity[]>;
  function listEntities<T extends BaseEntity>(
    request: MediaEntityListRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
  function listEntities<T extends BaseEntity>(
    request: MediaEntityListRequest,
    schema?: EntitySchema<T>,
  ): Promise<BaseEntity[] | T[]> {
    const read = {
      entityType: request.entityType,
      options: definedFields({
        limit: request.options?.limit,
        source: request.options?.source,
        sortFields: request.options?.sortFields?.map(
          ({ field, direction }) => ({ field, direction }),
        ),
        filter: request.options?.metadataPrefix && {
          metadataPrefix: { ...request.options.metadataPrefix },
        },
      }),
    };
    return schema
      ? entityService.listEntities(read, schema)
      : entityService.listEntities(read);
  }
  return Object.freeze({ getEntity, listEntities });
}

/** The media members an attachment provider is built with, frozen and bound. */
export function mediaAttachmentContext(
  context: EntityPluginContext,
): MediaAttachmentContext {
  const { identity, views } = context;
  const where = "a media attachment";
  const reader = createEntityReader(context.entityService, "public");
  // Media reads public records only; an asset-backed record's bytes are read
  // through one visible at that scope, never a bare reference.
  return withEntityRuntime(
    {
      domain: context.domain,
      themeCSS: context.themeCSS,
      identity: Object.freeze({ getProfile: () => identity.getProfile() }),
      entityService: mediaEntityReads(context.entityService),
      views: Object.freeze({ get: (name: string) => views.get(name) }),
    },
    {
      where,
      reader,
      packageReader: reader,
      ownsType: () => false,
      searchWithDistances: async (): Promise<never> => {
        throw new Error(`searchWithDistances is not available in ${where}`);
      },
      generateObject: async (): Promise<never> => {
        throw new Error(`generateObject is not available in ${where}`);
      },
      assets: createScopedAssetReads(context.entityService, "public", where),
    },
  );
}
