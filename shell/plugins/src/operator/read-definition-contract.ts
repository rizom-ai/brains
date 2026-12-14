import type { UserPermissionLevel } from "@brains/templates";
import type { z } from "@brains/utils/zod";
import { assertIdentifier } from "../package-definition";
import type { AnyAccountSettingsDefinition } from "./account-settings-definition-contract";
import { assertPermission, assertText } from "./contract-assertions";
import type {
  OperatorBaseContext,
  OperatorBindingBrand,
  OperatorBindingContext,
  OperatorSchema,
} from "./operator-context-contract";

/** A read's input: an object, so its fields are the tool's parameters. */
export type ReadInputSchema = z.ZodObject;

/**
 * What a package lets its callers read, in its own terms: the brain's agent
 * gets it as the tool `<package id>_<name>`, run as the caller. Its output is
 * the package's data, not a view's.
 */
export interface ReadDefinition<
  TName extends string = string,
  TInputSchema extends ReadInputSchema = ReadInputSchema,
  TOutputSchema extends OperatorSchema = OperatorSchema,
> {
  readonly kind: "rizom-read";
  readonly name: TName;
  /** What the agent is told the read answers, and when to use it. */
  readonly description: string;
  readonly permission: UserPermissionLevel;
  readonly input: TInputSchema;
  readonly output: TOutputSchema;
  bind<
    TConfig,
    TState extends object,
    TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  >(
    context: OperatorBindingContext<TConfig, TState, TAccountSettings>,
    load: (
      context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
        readonly input: z.output<TInputSchema>;
      },
    ) => z.input<TOutputSchema> | Promise<z.input<TOutputSchema>>,
  ): BoundRead<
    ReadDefinition<TName, TInputSchema, TOutputSchema>,
    TConfig,
    TState,
    TAccountSettings
  >;
}

export type AnyReadDefinition = ReadDefinition<
  string,
  ReadInputSchema,
  OperatorSchema
>;

const readLoader: unique symbol = Symbol("rizom.read-loader");

type ReadLoader<
  TDefinition extends AnyReadDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
> = (
  context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
    readonly input: z.output<TDefinition["input"]>;
  },
) => z.input<TDefinition["output"]> | Promise<z.input<TDefinition["output"]>>;

export type BoundRead<
  TDefinition extends AnyReadDefinition = AnyReadDefinition,
  TConfig = unknown,
  TState extends object = object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined =
    AnyAccountSettingsDefinition | undefined,
> = {
  readonly kind: "rizom-read-binding";
  readonly definition: TDefinition;
  readonly [readLoader]?:
    ReadLoader<TDefinition, TConfig, TState, TAccountSettings> | undefined;
} & OperatorBindingBrand<TConfig, TState, TAccountSettings>;

export function getReadLoader<
  TDefinition extends AnyReadDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
>(
  binding: BoundRead<TDefinition, TConfig, TState, TAccountSettings>,
): ReadLoader<TDefinition, TConfig, TState, TAccountSettings> {
  const load = binding[readLoader];
  if (!load) {
    throw new Error(
      `Read "${binding.definition.name}" was not bound by defineRead().bind()`,
    );
  }
  return load;
}

export function defineRead<
  const TName extends string,
  TInputSchema extends ReadInputSchema,
  TOutputSchema extends OperatorSchema,
>(definition: {
  readonly name: TName;
  readonly description: string;
  readonly permission: UserPermissionLevel;
  readonly input: TInputSchema;
  readonly output: TOutputSchema;
}): ReadDefinition<TName, TInputSchema, TOutputSchema> {
  assertIdentifier(definition.name, "Read name");
  assertText(definition.description, `Read "${definition.name}" description`);
  assertPermission(definition.permission, `Read "${definition.name}"`);
  const read: ReadDefinition<TName, TInputSchema, TOutputSchema> = {
    kind: "rizom-read",
    ...definition,
    bind(_context, load) {
      return Object.freeze({
        kind: "rizom-read-binding",
        definition: read,
        [readLoader]: load,
      });
    },
  };
  return Object.freeze(read);
}
