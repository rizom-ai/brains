import type {
  AtprotoBlobRef,
  AtprotoProjection,
  AtprotoProjectionBuildInput,
} from "@brains/atproto-contracts";
import type { BaseEntity } from "@brains/entity-service";
import { definedFields } from "@brains/utils/strip-undefined";
import type { EntityPluginContext } from "./context";
import type {
  AnyEntityDefinition,
  EntityAtprotoProjection,
  EntityOf,
  EntityReader,
} from "./entity-definition-contract";
import { createEntityReader } from "./entity-reader";
import { withEntityRuntime, type EntityRuntimeBinding } from "./entity-runtime";
import { entitySchema, parseDefinitionEntity } from "./entity-schema";
import { createScopedAssetReads } from "./owned-entity-writer-runtime";

/**
 * The declared projection in the shape the AT Protocol service reads. It
 * reads through its own reader rather than the context the service passes,
 * and it is given the validated record.
 */
export function declaredAtprotoProjection(
  declared: EntityAtprotoProjection<EntityOf<AnyEntityDefinition>>,
  definition: AnyEntityDefinition,
  context: EntityPluginContext,
): AtprotoProjection {
  // The record is published to a public PDS, so it is built from public
  // entries only, as the class-based blog projection builds its own.
  const entities = createEntityReader(context.entityService, "public");
  const isPublishable = declared.isPublishable?.bind(declared);
  return {
    entityType: definition.type,
    collection: declared.lexicon.id,
    lexicon: declared.lexicon,
    ...definedFields({ validate: declared.validate }),
    ...(isPublishable && {
      // An invalid record stays publishable so its build fails and is
      // reported, instead of the published record being withdrawn.
      isPublishable: (entity: BaseEntity): boolean => {
        const parsed = entitySchema(definition).safeParse(entity);
        return parsed.success ? isPublishable(parsed.data) : true;
      },
    }),
    // Async, so a record that does not validate rejects rather than throws.
    buildRecord: async ({
      entity,
      config,
      client,
      pageUrl,
      topics,
      dryRun,
    }: AtprotoProjectionBuildInput): Promise<Record<string, unknown>> =>
      declared.buildRecord(
        withEntityRuntime(
          {
            entity: parseDefinitionEntity(definition, entity),
            config: Object.freeze(
              definedFields({
                brainDid: config.brainDid,
                anchorDid: config.anchorDid,
              }),
            ),
            ...definedFields({
              pageUrl,
              topics: topics && Object.freeze([...topics]),
            }),
            dryRun: dryRun === true,
            storedDocument: async (): Promise<string> => {
              // Public only, like every read a record is built from.
              const stored = await context.entityService.getEntity({
                entityType: entity.entityType,
                id: entity.id,
                source: true,
              });
              return stored?.content ?? entity.content;
            },
            entities,
            uploadBlob: async ({
              data,
              mimeType,
            }: {
              readonly data: Uint8Array;
              readonly mimeType: string;
            }): Promise<AtprotoBlobRef> => {
              if (dryRun) {
                return {
                  $type: "blob",
                  ref: { $link: "dry-run" },
                  mimeType,
                  size: data.byteLength,
                };
              }
              if (!client?.uploadBlob) {
                throw new Error(
                  "AT Protocol PDS client does not support blob uploads",
                );
              }
              return (await client.uploadBlob({ data, mimeType })).blob;
            },
          },
          atprotoRecordRuntime(context, definition.type, entities),
        ),
      ),
  };
}

/**
 * The runtime an AT Protocol record is built with: public reads only, the
 * record being published to a public PDS, and the bytes of an asset-backed
 * record read through one visible at that scope.
 */
function atprotoRecordRuntime(
  context: EntityPluginContext,
  entityType: string,
  entities: EntityReader,
): EntityRuntimeBinding {
  const where = "an AT Protocol record";
  return {
    where,
    reader: entities,
    packageReader: entities,
    ownsType: (type) => type === entityType,
    searchWithDistances: async (): Promise<never> => {
      throw new Error(`searchWithDistances is not available in ${where}`);
    },
    generateObject: async (): Promise<never> => {
      throw new Error(`generateObject is not available in ${where}`);
    },
    assets: createScopedAssetReads(context.entityService, "public", where),
  };
}
