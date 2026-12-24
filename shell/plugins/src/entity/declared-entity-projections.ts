import {
  applyVisibilityToMarkdown,
  internalFullScope,
  ProjectionJsonObjectSchema,
  type ProjectionJsonObject,
  type ProjectionWriteIntent,
} from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { encodeEntityMarkdown } from "./declared-entity-adapter";
import type { ProjectionDefinition } from "./projection-definition-contract";
import { entitySchema } from "./entity-schema";
import {
  defineProjectionRule,
  type ProjectionExecutionContext,
  type ProjectionInputContext,
  type ProjectionRule,
} from "./projection-rule";

/**
 * How a declared projection derives one type's entries from another's: the
 * rule the projection registry runs, and the bound contexts it runs with.
 */

const projectionEnvelopeSchema = z.object({
  items: z.array(
    z.object({
      operation: z.enum(["upsert", "delete"]),
      id: z.string(),
      source: ProjectionJsonObjectSchema.optional(),
    }),
  ),
});

export async function deriveProjectionUpserts(
  projection: ProjectionDefinition,
  rawSource: ProjectionJsonObject,
  signal: AbortSignal,
): Promise<ProjectionWriteIntent[]> {
  const source = entitySchema(projection.source).parse(rawSource);
  const intents: ProjectionWriteIntent[] = [];
  await projection.project({
    source,
    signal,
    target: {
      async upsert(entity): Promise<void> {
        const metadata = ProjectionJsonObjectSchema.parse(
          projection.target.metadata.parse(entity.metadata),
        );
        // A derived entry is as private as what it was derived from, unless
        // the projection says otherwise.
        const visibility = entity.visibility ?? source.visibility;
        intents.push({
          operation: "upsert",
          entity: {
            id: entity.id,
            entityType: projection.target.type,
            content: applyVisibilityToMarkdown(
              encodeEntityMarkdown(projection.target, {
                content: entity.content,
                metadata,
              }),
              visibility,
            ),
            metadata,
            visibility,
          },
        });
      },
    },
  });
  return intents;
}

export function boundProjectionInput(
  context: ProjectionInputContext,
): ProjectionInputContext {
  const entities = context.entities;
  return Object.freeze({
    entities: Object.freeze({
      getEntity: entities.getEntity.bind(entities),
      listEntities: entities.listEntities.bind(entities),
      getEntityTypes: entities.getEntityTypes.bind(entities),
      hasEntityType: entities.hasEntityType.bind(entities),
      getEntityTypeConfig: entities.getEntityTypeConfig.bind(entities),
      getEntityReadForm: entities.getEntityReadForm.bind(entities),
      isProjectionOwnedEntity: entities.isProjectionOwnedEntity.bind(entities),
    }),
    resolvePrompt: context.resolvePrompt.bind(context),
    appInfo: context.appInfo.bind(context),
    identityInput: context.identityInput.bind(context),
  });
}

/** A rule may shorten its own request, but cannot outlive the worker attempt. */
export function boundProjectionExecution(
  context: ProjectionExecutionContext,
  attempt: AbortSignal,
): ProjectionExecutionContext {
  const signalFor = (request?: AbortSignal): AbortSignal =>
    request && request !== attempt
      ? AbortSignal.any([attempt, request])
      : attempt;
  const ai: ProjectionExecutionContext["ai"] = {
    generate: (config, schema, signal) =>
      context.ai.generate(config, schema, signalFor(signal)),
    generateObject: (prompt, schema, signal) =>
      context.ai.generateObject(prompt, schema, signalFor(signal)),
  };
  return Object.freeze({
    ai: Object.freeze(ai),
    logger: context.logger,
  });
}

export function projectionRule(
  projection: ProjectionDefinition,
  version: string,
  scope: (localId: string) => string,
): ProjectionRule {
  return defineProjectionRule({
    id: scope(projection.id),
    version,
    sources: [{ kind: "entity", types: [projection.source.type] }],
    targetType: projection.target.type,
    inputSchema: ProjectionJsonObjectSchema,
    async selectInput(trigger, context) {
      const selected = trigger.inputs.filter(
        ({ sourceType }) => sourceType === projection.source.type,
      );
      const items = await Promise.all(
        selected.map(async (input): Promise<unknown> => {
          if (input.operation === "delete") {
            return { operation: "delete", id: input.sourceId };
          }
          // The source is a type of the projection's own package, read as
          // the package reads its own types; what it derives keeps the
          // source's visibility.
          const source = await context.entities.getEntity({
            entityType: input.sourceType,
            id: input.sourceId,
            visibilityScope: internalFullScope(
              "projection rule loads source entity",
            ),
          });
          if (!source) {
            throw new Error(
              `Projection "${projection.id}" could not load ${input.sourceType}:${input.sourceId}`,
            );
          }
          return { operation: "upsert", id: input.sourceId, source };
        }),
      );
      // One recursive validation of the whole envelope; per-item sources are
      // covered by this pass, so they are not parsed individually above.
      return ProjectionJsonObjectSchema.parse({ items });
    },
    async derive(input, _context, signal) {
      const envelope = projectionEnvelopeSchema.parse(input);
      const intents: ProjectionWriteIntent[] = [];
      for (const item of envelope.items) {
        signal.throwIfAborted();
        if (item.operation === "delete") {
          intents.push({
            operation: "delete",
            entityType: projection.target.type,
            id: item.id,
          });
          continue;
        }
        if (!item.source) {
          throw new Error(
            `Projection "${projection.id}" upsert item ${item.id} is missing its source`,
          );
        }
        intents.push(
          ...(await deriveProjectionUpserts(projection, item.source, signal)),
        );
      }
      return intents;
    },
  });
}
