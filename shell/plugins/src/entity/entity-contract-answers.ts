import type { BusContract, JobContract } from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import type {
  AnyEntityDefinition,
  EntityJobDeclaration,
  EntityJobHandleContext,
  EntityReader,
  OwnedEntityWriter,
} from "./entity-definition-contract";
import type { SchemaValue } from "../internal/schema-value";

/**
 * The first-party contracts an entity type takes part in: jobs another
 * package queues through a contract, and contracts the type answers.
 */

const contractJobKey = Symbol("rizom.contract-job");

/**
 * A first-party job another package queues through its contract: the
 * queued data is the contract's input, as written, with no requester
 * beside it, and the job runs as the package, as the entity plugin
 * classes' job handlers did. Declared in a type's `jobs` under the local
 * name its contract's type scopes to; the runtime refuses any other.
 */
export function contractJob<TInputSchema extends z.ZodType>(
  contract: JobContract<TInputSchema>,
  declaration: {
    /** Slots of its own, beside the shared ones; see EntityJobDeclaration. */
    readonly slots?: number | undefined;
    handle(
      context: EntityJobHandleContext<z.output<TInputSchema>>,
    ): Promise<unknown>;
  },
): EntityJobDeclaration<TInputSchema> {
  const job = {
    input: contract.input,
    ...(declaration.slots !== undefined && { slots: declaration.slots }),
    handle: declaration.handle,
  };
  Object.defineProperty(job, contractJobKey, {
    value: Object.freeze({ type: contract.type }),
    enumerable: false,
  });
  return Object.freeze(job);
}

/** The contract a declared job answers, when it is a contract job. */
export function contractJobOf(
  declaration: object,
): { readonly type: string } | undefined {
  const found: unknown = Reflect.get(declaration, contractJobKey);
  if (typeof found !== "object" || found === null) return undefined;
  const type: unknown = Reflect.get(found, "type");
  return typeof type === "string" ? { type } : undefined;
}

/** What a first-party entity type's answer is handed with its request. */
export interface EntityAnswerContext<TRequest> {
  readonly request: TRequest;
  /** The package that asked, as the bus stamps it. */
  readonly sender: string;
  /** The declaring type's reads and writes, as the package acting as itself. */
  readonly entities: EntityReader & OwnedEntityWriter<AnyEntityDefinition>;
}

/** A first-party contract a type answers, declared with `entityAnswer`. */
export interface EntityAnswerDeclaration {
  readonly contract: BusContract<z.ZodType, z.ZodType>;
  handle(context: EntityAnswerContext<unknown>): Promise<unknown>;
  readonly everyProcess?: boolean | undefined;
}

/**
 * Answer a first-party contract under the channel it already has, such as
 * `note:capture`, as an entity plugin class answered it: as the package,
 * in the main process, or in every process with `everyProcess`. The
 * request reaches the handler parsed, and the answer reaches the asker
 * only when the contract accepts it; a failure crosses in its public form.
 */
export function entityAnswer<
  const TRequest extends z.ZodType,
  const TResponse extends z.ZodType,
>(
  contract: BusContract<TRequest, TResponse>,
  handle: (
    context: EntityAnswerContext<z.output<TRequest>>,
  ) => Promise<SchemaValue<TResponse>>,
  options: { readonly everyProcess?: boolean | undefined } = {},
): EntityAnswerDeclaration {
  const erased: BusContract<z.ZodType, z.ZodType> = contract;
  return Object.freeze({
    contract: erased,
    handle: (context: EntityAnswerContext<unknown>): Promise<unknown> =>
      handle({ ...context, request: contract.schema.parse(context.request) }),
    ...(options.everyProcess === true && { everyProcess: true }),
  });
}

const entityAnswersKey = Symbol("rizom.entity-answers");

/**
 * A first-party definition that also answers first-party contracts: the
 * definition, carrying its answers under a key no public type names, which
 * the runtime registers with the type and releases when it shuts down.
 */
export function answering<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  answers: readonly EntityAnswerDeclaration[],
): TDefinition {
  return Object.freeze({
    ...definition,
    [entityAnswersKey]: Object.freeze([...answers]),
  });
}

/** The first-party answers a definition carries, when it carries any. */
export function entityAnswersOf(
  definition: object,
): readonly EntityAnswerDeclaration[] {
  const found: unknown = Reflect.get(definition, entityAnswersKey);
  return Array.isArray(found) ? found : [];
}
