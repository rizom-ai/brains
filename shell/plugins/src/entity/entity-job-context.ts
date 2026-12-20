import { fetchVoiceGuidance } from "@brains/contracts";
import { parseWithSchema } from "@brains/utils/parse-schema";
import type { ProgressReporter } from "@brains/utils/progress";
import { definedFields } from "@brains/utils/strip-undefined";
import { z } from "@brains/utils/zod";
import type { EntityPluginContext } from "./context";
import type {
  EntityGenerationAI,
  EntityJobContext,
  EntityJobMessaging,
  EntityJobProgress,
  EntityReader,
} from "./entity-definition-contract";

/** What every declared job and generation is handed: its context and its AI. */

/**
 * Template generation through main's AI path: a template this type declares,
 * named locally, with the style guide governing voice when asked.
 */
export function createGenerationAI(
  context: EntityPluginContext,
  template: (localName: string) => string,
  signal?: AbortSignal,
): EntityGenerationAI {
  return Object.freeze({
    async generate<TSchema extends z.ZodType>(
      request: Parameters<EntityGenerationAI["generate"]>[0],
      schema: TSchema,
    ): Promise<z.output<TSchema>> {
      const templateName = template(request.template);
      const voice = request.voice
        ? await fetchVoiceGuidance(context.entityService)
        : "";
      const raw = await context.ai.generate(
        {
          prompt: request.prompt,
          templateName,
          ...(request.data && { data: { ...request.data } }),
          ...definedFields({
            representedIdentity: request.representedIdentity,
          }),
          ...(voice && { styleGuide: { voice } }),
        },
        z.unknown(),
        signal,
      );
      return parseWithSchema<TSchema>(schema, raw);
    },
  });
}

/** The parts of a job's context every declared job shares, frozen. */
export function jobContext<TInput>(
  context: EntityPluginContext,
  input: TInput,
  progress: ProgressReporter,
  signal: AbortSignal,
  entities: EntityReader,
): EntityJobContext<TInput> {
  const announcer: EntityJobMessaging = {
    // A published message is an event: every subscriber hears it.
    publish: (channel, payload) =>
      context.messaging.broadcast(channel, payload),
  };
  const messaging = Object.freeze(announcer);
  const reporter: EntityJobProgress = Object.freeze({
    report: (update: {
      readonly progress: number;
      readonly total?: number | undefined;
      readonly message?: string | undefined;
    }): Promise<void> =>
      progress.report({
        progress: update.progress,
        ...definedFields({ total: update.total, message: update.message }),
      }),
  });
  return Object.freeze({
    input,
    entities,
    messaging,
    progress: reporter,
    signal,
  });
}
