import type { BasePluginContext } from "../base/context";
import { type StudioWorkspaceRegistration } from "../types/studio-workspace";
import type { OperatorBindingContext } from "./operator-context-contract";
import {
  type AnyStudioWorkspaceDefinition,
  type BoundStudioWorkspace,
} from "./operator-definition-contract";
import {
  createDeclarativeStudioWorkspaceRegistration,
  type ReadStepEntry,
} from "./studio-workspace-runtime";

/** First-party Studio workspaces, bound and registered through a plugin context. */

const builtInBindingContext = Object.freeze({
  config: Object.freeze({}),
  state: Object.freeze({}),
  accountSettings: undefined,
});

type BuiltInBindingContext = OperatorBindingContext<
  Readonly<Record<string, never>>,
  Readonly<Record<string, never>>,
  undefined
>;

interface BuiltInStudioWorkspaceInput<
  TDefinition extends AnyStudioWorkspaceDefinition,
> {
  readonly context: BasePluginContext;
  readonly definition: TDefinition;
  readonly aliases?:
    | readonly {
        readonly id: string;
        readonly query: Readonly<Record<string, string>>;
      }[]
    | undefined;
  readonly bind: (
    context: BuiltInBindingContext,
  ) => BoundStudioWorkspace<
    TDefinition,
    Readonly<Record<string, never>>,
    Readonly<Record<string, never>>,
    undefined
  >;
  readonly runtimeSignal?: AbortSignal | undefined;
  readonly stepEntry?: ReadStepEntry | undefined;
}

/**
 * A first-party workspace a service builds through its runtime: the
 * definition and its binding, without the plugin context the runtime
 * supplies.
 */
export type BuiltInStudioWorkspaceSource<
  TDefinition extends AnyStudioWorkspaceDefinition,
> = Omit<BuiltInStudioWorkspaceInput<TDefinition>, "context" | "runtimeSignal">;

/** Bind a first-party definition without exposing its executor to providers. */
export function createBuiltInStudioWorkspaceRegistration<
  TDefinition extends AnyStudioWorkspaceDefinition,
>(
  input: BuiltInStudioWorkspaceInput<TDefinition>,
): Omit<StudioWorkspaceRegistration, "pluginId"> {
  const binding = input.bind(builtInBindingContext);
  if (binding.definition !== input.definition) {
    throw new Error(
      `Built-in Studio binding for "${input.definition.id}" returned a different definition`,
    );
  }
  const runtimeWorkspaceId = `${input.context.pluginId}:${input.definition.id}`;
  const registration = createDeclarativeStudioWorkspaceRegistration({
    publicServiceId: input.context.pluginId,
    packageName: input.context.pluginId,
    runtimeWorkspaceId,
    ...(input.aliases
      ? {
          aliases: input.aliases.map((alias) => ({
            id: `${input.context.pluginId}:${alias.id}`,
            query: alias.query,
          })),
        }
      : {}),
    config: builtInBindingContext.config,
    state: builtInBindingContext.state,
    binding,
    stepEntry: input.stepEntry,
    context: input.context,
    runtimeSignal: input.runtimeSignal ?? new AbortController().signal,
  });
  return registration;
}

/**
 * The Studio a first-party package composes workspaces for, as its class
 * registered them: a declared workspace built under the plugin's id as a
 * source, and a composed one registered once, never from a worker.
 */
export interface FirstPartyStudio {
  /**
   * Whether workspaces register in this process: in every serving process,
   * Studio or not, and never in a worker.
   */
  isAvailable(): boolean;
  source<TDefinition extends AnyStudioWorkspaceDefinition>(
    input: BuiltInStudioWorkspaceSource<TDefinition>,
  ): Omit<StudioWorkspaceRegistration, "pluginId">;
  /**
   * Register it for Studio and the agent: the URL a mounted Studio serves it
   * at, or none without a Studio or in a worker.
   */
  register(
    registration: Omit<StudioWorkspaceRegistration, "pluginId">,
  ): Promise<string | undefined>;
  /**
   * Withdraw a workspace this plugin registered, as a class did when it shut
   * down: whether it was registered.
   */
  unregister(workspaceId: string): Promise<boolean>;
}

/** The Studio a plugin context reaches, for a first-party runtime. */
export function firstPartyStudioOf(
  context: BasePluginContext,
): FirstPartyStudio {
  return Object.freeze<FirstPartyStudio>({
    isAvailable: (): boolean =>
      !context.executionOnly && context.studio.isAvailable(),
    source: (input) =>
      createBuiltInStudioWorkspaceRegistration({ ...input, context }),
    register: async (registration): Promise<string | undefined> => {
      const result = await context.studio.registerWorkspace(registration);
      return result === false ? undefined : result.workspaceUrl;
    },
    unregister: (workspaceId): Promise<boolean> =>
      context.studio.unregisterWorkspace(workspaceId),
  });
}
