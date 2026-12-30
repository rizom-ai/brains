import type { z } from "@brains/utils/zod";
import type { EntityPluginContext } from "./context";
import type {
  AnyEntityDefinition,
  EntityGenerationDeclaration,
} from "./entity-definition-contract";

/** How a first-party generation came out: the record it wrote, or why it failed. */
export type GenerationOutcome =
  | {
      readonly written: {
        readonly entityId: string;
        /** The job that wrote it, the same when the queue runs it again. */
        readonly jobId: string;
        /** The title the record was written with, when it has one. */
        readonly title?: string | undefined;
      };
    }
  | { readonly failed: string };

/**
 * What a first-party generation's step after it runs is given: its parsed
 * input (none when the input itself was refused), how it came out, and the
 * package's messaging and jobs. A step that throws fails the job, and the
 * queue runs the job again: the record stays as written and every step after
 * it runs once more, so a job a step queues is queued `once`, under a key
 * naming `written.jobId`.
 */
export interface GenerationOutcomeContext<TInput> {
  readonly input: TInput | undefined;
  readonly outcome: GenerationOutcome;
  readonly messaging: EntityPluginContext["messaging"];
  readonly jobs: EntityPluginContext["jobs"];
}

export type GenerationStep<TInput> = (
  context: GenerationOutcomeContext<TInput>,
) => Promise<void>;

const afterGenerationKey = Symbol("rizom.after-generation");

/**
 * A first-party generation with a step after it runs: once its record is
 * written, told the id written (the next free one when its own was taken)
 * and the title it was written with;
 * when it fails, told why. The step rides on the declaration under a key no
 * public type names.
 */
export function afterGeneration<
  TInputSchema extends z.ZodType,
  TMetadataSchema extends AnyEntityDefinition["metadata"],
>(
  generation: EntityGenerationDeclaration<TInputSchema, TMetadataSchema>,
  step: GenerationStep<z.output<TInputSchema>>,
): EntityGenerationDeclaration<TInputSchema, TMetadataSchema> {
  return Object.freeze({ ...generation, [afterGenerationKey]: step });
}

/** The step a generation carries after it runs, when it carries one. */
export function afterGenerationOf(
  declaration: object,
): GenerationStep<unknown> | undefined {
  const found: unknown = Reflect.get(declaration, afterGenerationKey);
  return typeof found === "function"
    ? (context): Promise<void> =>
        Promise.resolve(Reflect.apply(found, undefined, [context]))
    : undefined;
}
