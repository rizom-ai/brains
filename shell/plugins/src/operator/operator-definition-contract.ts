import type { UserPermissionLevel } from "@brains/templates";
import type { z } from "@brains/utils/zod";
import { freeze } from "@brains/utils/freeze";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import { assertIdentifier } from "../package-definition";
import {
  STUDIO_SECTIONS,
  studioWorkspaceKeywordsSchema,
  type StudioAttentionItem,
  type StudioSection,
} from "../contracts/studio-workspace-contracts";
import type { AnyAccountSettingsDefinition } from "./account-settings-definition-contract";
import {
  assertOptionalText,
  assertPermission,
  assertPriority,
  assertText,
  meetsPermission,
} from "./contract-assertions";
import type {
  OperatorBaseContext,
  OperatorBindingBrand,
  OperatorBindingContext,
  OperatorQueryReader,
  OperatorReading,
  OperatorSchema,
} from "./operator-context-contract";
import type { StudioWorkspaceView } from "./operator-view-contract";
import type {
  LibrarySelectionRead,
  StudioWorkspaceOpens,
} from "../contracts/studio-workspace-contracts";
import type { AnyReadDefinition } from "./read-definition-contract";
import type {
  DashboardDigest,
  DashboardOperatorView,
} from "./dashboard-operator-view-contract";
import type { OperatorEntityCatalogDefinition } from "./operator-link-contract";
import type {
  AnyWorkspaceActionDefinition,
  BoundWorkspaceAction,
} from "./workspace-action-definition-contract";
import {
  assertEntityLifecycle,
  entityLifecycleSchema,
  type EntityLifecycleInput,
} from "./entity-lifecycle";

export interface DashboardWidgetDefinition<
  TId extends string = string,
  TDataSchema extends OperatorSchema = OperatorSchema,
> {
  readonly kind: "rizom-dashboard-widget";
  readonly id: TId;
  readonly title: string;
  readonly description?: string | undefined;
  readonly group: string;
  readonly placement: "primary" | "secondary" | "sidebar";
  readonly priority?: number | undefined;
  readonly permission: UserPermissionLevel;
  readonly data: TDataSchema;
  readonly digest?:
    | ((context: { readonly data: z.output<TDataSchema> }) => DashboardDigest)
    | undefined;
  view(context: {
    readonly data: z.output<TDataSchema>;
  }): DashboardOperatorView;
  bind<
    TConfig,
    TState extends object,
    TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  >(
    context: OperatorBindingContext<TConfig, TState, TAccountSettings>,
    load: (
      context: OperatorBaseContext<TConfig, TState, TAccountSettings>,
    ) => z.input<TDataSchema> | Promise<z.input<TDataSchema>>,
  ): BoundDashboardWidget<
    DashboardWidgetDefinition<TId, TDataSchema>,
    TConfig,
    TState,
    TAccountSettings
  >;
}

export type AnyDashboardWidgetDefinition = DashboardWidgetDefinition<
  string,
  OperatorSchema
>;

export interface DashboardWidgetBinding<
  TDefinition extends AnyDashboardWidgetDefinition =
    AnyDashboardWidgetDefinition,
> {
  readonly kind: "rizom-dashboard-widget-binding";
  readonly definition: TDefinition;
}

export type BoundDashboardWidget<
  TDefinition extends AnyDashboardWidgetDefinition =
    AnyDashboardWidgetDefinition,
  TConfig = unknown,
  TState extends object = object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined =
    AnyAccountSettingsDefinition | undefined,
> = DashboardWidgetBinding<TDefinition> &
  OperatorBindingBrand<TConfig, TState, TAccountSettings> & {
    /**
     * The widget's data loader.
     *
     * Held on the binding rather than in a side table keyed by binding
     * identity. A WeakMap cannot express that its value type depends on its
     * key, so storing and reading the loader each needed an assertion — and
     * the read one was a real claim, since the erased loader takes a context
     * this binding's TConfig/TState/TAccountSettings do not match.
     */
    readonly load: (
      context: OperatorBaseContext<TConfig, TState, TAccountSettings>,
    ) => z.input<TDefinition["data"]> | Promise<z.input<TDefinition["data"]>>;
  };

export function getDashboardWidgetLoader<
  TDefinition extends AnyDashboardWidgetDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
>(
  binding: BoundDashboardWidget<TDefinition, TConfig, TState, TAccountSettings>,
): (
  context: OperatorBaseContext<TConfig, TState, TAccountSettings>,
) => z.input<TDefinition["data"]> | Promise<z.input<TDefinition["data"]>> {
  // The type says `load` is present, but a hand-written object claiming to be
  // a binding will not have it. The check is what rejects those.
  const load: unknown = binding.load;
  if (typeof load !== "function") {
    throw new Error(
      `Dashboard widget "${binding.definition.id}" was not bound by defineDashboardWidget().bind()`,
    );
  }
  return binding.load;
}

export function defineDashboardWidget<
  const TId extends string,
  TDataSchema extends OperatorSchema,
>(
  definition: Omit<
    DashboardWidgetDefinition<TId, TDataSchema>,
    "kind" | "bind"
  >,
): DashboardWidgetDefinition<TId, TDataSchema> {
  assertIdentifier(definition.id, "Dashboard widget id");
  assertText(definition.title, `Dashboard widget "${definition.id}" title`);
  assertText(definition.group, `Dashboard widget "${definition.id}" group`);
  assertOptionalText(
    definition.description,
    `Dashboard widget "${definition.id}" description`,
  );
  assertPriority(definition.priority, `Dashboard widget "${definition.id}"`);
  assertPermission(
    definition.permission,
    `Dashboard widget "${definition.id}"`,
  );
  if (!["primary", "secondary", "sidebar"].includes(definition.placement)) {
    throw new Error(
      `Dashboard widget "${definition.id}" placement "${String(definition.placement)}" is unsupported`,
    );
  }

  const widget: DashboardWidgetDefinition<TId, TDataSchema> = {
    kind: "rizom-dashboard-widget",
    ...definition,
    bind(_context, load) {
      return freeze({
        kind: "rizom-dashboard-widget-binding" as const,
        definition: widget,
        load,
      });
    },
  };
  return Object.freeze(widget);
}

/**
 * What the brain reads to answer about a page: one of the package's own
 * reads, and the input for what the page shows at its URL state.
 */
export interface StudioWorkspaceAsk {
  /** This read can return a validated pageView for explicit present requests. */
  readonly presents?: true;
  readonly read: AnyReadDefinition;
  input(query: OperatorQueryReader): Readonly<Record<string, unknown>>;
}

/** A page's {@link StudioWorkspaceAsk}, its input held to what the read takes. */
export function workspaceAskOf<TRead extends AnyReadDefinition>(
  read: TRead,
  input: (query: OperatorQueryReader) => z.input<TRead["input"]>,
  options?: { presents: true },
): StudioWorkspaceAsk {
  return Object.freeze({ read, input, ...options });
}

export interface StudioWorkspaceDefinition<
  TId extends string = string,
  TDataSchema extends OperatorSchema = OperatorSchema,
  TActions extends readonly AnyWorkspaceActionDefinition[] =
    readonly AnyWorkspaceActionDefinition[],
  TQuerySchema extends OperatorSchema | undefined = OperatorSchema | undefined,
> {
  readonly kind: "rizom-studio-workspace";
  readonly id: TId;
  readonly label: string;
  /** Public search terms shown alongside the label, never private workspace data. */
  readonly keywords?: readonly string[] | undefined;
  readonly description?: string | undefined;
  readonly priority?: number | undefined;
  readonly permission: UserPermissionLevel;
  readonly entities?: readonly AnyEntityDefinition[] | undefined;
  readonly entityCatalog?: OperatorEntityCatalogDefinition | undefined;
  /**
   * The covered entity types' lifecycle: their states and the steps this
   * workspace's actions take between them. Studio draws the path and the
   * steps on an entry from it, and the shell refuses a step the entry's
   * state does not allow. Each step's action takes `{ entityType, entityId }`.
   */
  readonly lifecycle?: EntityLifecycleInput | undefined;
  /**
   * The kind of entry this workspace is the page for, and the query field that
   * names the open one. Studio then opens such an entry here wherever it is
   * opened from, so it has one page; its text is still edited in the editor.
   */
  readonly opens?: StudioWorkspaceOpens | undefined;
  /**
   * What the brain reads for a question about this page. Studio then offers
   * Ask on it, about everything it shows and at the filters it stands on.
   */
  readonly ask?: StudioWorkspaceAsk | undefined;
  /**
   * The Studio section the workspace belongs to; Brain when none is named.
   * Studio fixes the sections, so a plugin places its page in one of them.
   */
  readonly section?: StudioSection | undefined;
  /**
   * Kept from `workspace_read` and `workspace_run`: set on a page whose
   * package offers the agent its reads and actions as its own tools.
   */
  readonly agent?: false | undefined;
  /**
   * The workspace's URL state, read through `query.get(schema)`; a route
   * that returns the browser here answers with this schema's input.
   */
  readonly query?: TQuerySchema | undefined;
  readonly data: TDataSchema;
  readonly actions: TActions;
  readonly badge?:
    ((context: { readonly data: z.output<TDataSchema> }) => number) | undefined;
  /** What needs the person now, from the workspace's data; Home lists it. */
  readonly attention?:
    | ((context: {
        readonly data: z.output<TDataSchema>;
      }) => readonly StudioAttentionItem[])
    | undefined;
  readonly refresh?:
    | ((context: {
        readonly data: z.output<TDataSchema>;
      }) => number | undefined)
    | undefined;
  view(context: {
    readonly data: z.output<TDataSchema>;
  }): StudioWorkspaceView<TActions[number]>;
  bind<
    TConfig,
    TState extends object,
    TAccountSettings extends AnyAccountSettingsDefinition | undefined,
    TOwned extends AnyEntityDefinition = never,
  >(
    context: OperatorBindingContext<TConfig, TState, TAccountSettings, TOwned>,
    input: {
      readonly authorize?:
        | ((
            context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
              readonly query: OperatorQueryReader;
            },
          ) => boolean | Promise<boolean>)
        | undefined;
      readonly load: (
        context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
          readonly query: OperatorQueryReader;
          readonly reading: OperatorReading;
        },
      ) => z.input<TDataSchema> | Promise<z.input<TDataSchema>>;
      readonly loadLibrary?: (
        context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
          readonly read: LibrarySelectionRead;
        },
      ) => Promise<void>;
      readonly listEntityTypes?:
        | ((
            context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
              readonly query: OperatorQueryReader;
            },
          ) => readonly string[] | Promise<readonly string[]>)
        | undefined;
      readonly actions: readonly BoundWorkspaceAction<
        TActions[number],
        TConfig,
        TState,
        TAccountSettings,
        TOwned
      >[];
    },
  ): BoundStudioWorkspace<
    StudioWorkspaceDefinition<TId, TDataSchema, TActions, TQuerySchema>,
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >;
}

export type AnyStudioWorkspaceDefinition = StudioWorkspaceDefinition<
  string,
  OperatorSchema,
  readonly AnyWorkspaceActionDefinition[],
  OperatorSchema | undefined
>;

const studioWorkspaceExecutor: unique symbol = Symbol(
  "rizom.studio-workspace-executor",
);

interface StudioWorkspaceExecutor<
  TDefinition extends AnyStudioWorkspaceDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
> {
  readonly authorize?:
    | ((
        context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
          readonly query: OperatorQueryReader;
        },
      ) => boolean | Promise<boolean>)
    | undefined;
  readonly load: (
    context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
      readonly query: OperatorQueryReader;
      readonly reading: OperatorReading;
    },
  ) => z.input<TDefinition["data"]> | Promise<z.input<TDefinition["data"]>>;
  readonly loadLibrary?: (
    context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
      readonly read: LibrarySelectionRead;
    },
  ) => Promise<void>;
  readonly listEntityTypes?:
    | ((
        context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
          readonly query: OperatorQueryReader;
        },
      ) => readonly string[] | Promise<readonly string[]>)
    | undefined;
}

export interface StudioWorkspaceBinding<
  TDefinition extends AnyStudioWorkspaceDefinition =
    AnyStudioWorkspaceDefinition,
  TConfig = unknown,
  TState extends object = object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined =
    AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition = never,
> {
  readonly kind: "rizom-studio-workspace-binding";
  readonly definition: TDefinition;
  readonly actions: readonly BoundWorkspaceAction<
    TDefinition["actions"][number],
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >[];
  readonly [studioWorkspaceExecutor]?:
    | StudioWorkspaceExecutor<TDefinition, TConfig, TState, TAccountSettings>
    | undefined;
}

export type BoundStudioWorkspace<
  TDefinition extends AnyStudioWorkspaceDefinition =
    AnyStudioWorkspaceDefinition,
  TConfig = unknown,
  TState extends object = object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined =
    AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition = never,
> = StudioWorkspaceBinding<
  TDefinition,
  TConfig,
  TState,
  TAccountSettings,
  TOwned
> &
  OperatorBindingBrand<TConfig, TState, TAccountSettings>;

export function getStudioWorkspaceExecutor<
  TDefinition extends AnyStudioWorkspaceDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition,
>(
  binding: BoundStudioWorkspace<
    TDefinition,
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >,
): StudioWorkspaceExecutor<TDefinition, TConfig, TState, TAccountSettings> {
  const executor = binding[studioWorkspaceExecutor];
  if (!executor) {
    throw new Error(
      `Studio workspace "${binding.definition.id}" was not bound by defineStudioWorkspace().bind()`,
    );
  }
  return executor;
}

/** A lifecycle that can run: its steps' actions take an entry as their target. */
function assertLifecycleWorkspace(
  definition: Pick<
    StudioWorkspaceDefinition,
    "id" | "entities" | "entityCatalog" | "actions"
  >,
  lifecycle: EntityLifecycleInput,
  actionNames: ReadonlySet<string>,
): void {
  if (!definition.entities?.length && !definition.entityCatalog) {
    throw new Error(
      `Studio workspace "${definition.id}" declares a lifecycle but neither entities nor an entity catalog`,
    );
  }
  const parsed = entityLifecycleSchema.safeParse(lifecycle);
  if (!parsed.success) {
    throw new Error(
      `Studio workspace "${definition.id}" declares an invalid lifecycle: ${parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ")}`,
    );
  }
  assertEntityLifecycle(definition.id, parsed.data, actionNames);
  for (const step of parsed.data.steps) {
    const action = definition.actions.find(
      (candidate) => candidate.name === step.action,
    );
    if (
      action &&
      !action.input.safeParse({ entityType: "entry", entityId: "entry" })
        .success
    ) {
      throw new Error(
        `Studio workspace "${definition.id}" lifecycle step "${step.label}" runs action "${step.action}", which does not take an entry's entityType and entityId`,
      );
    }
  }
}

export function defineStudioWorkspace<
  const TId extends string,
  TDataSchema extends OperatorSchema,
  const TActions extends readonly AnyWorkspaceActionDefinition[],
  TQuerySchema extends OperatorSchema | undefined = undefined,
>(
  definition: Omit<
    StudioWorkspaceDefinition<TId, TDataSchema, TActions, TQuerySchema>,
    "kind" | "bind"
  >,
): StudioWorkspaceDefinition<TId, TDataSchema, TActions, TQuerySchema> {
  assertIdentifier(definition.id, "Studio workspace id");
  assertText(definition.label, `Studio workspace "${definition.id}" label`);
  assertOptionalText(
    definition.description,
    `Studio workspace "${definition.id}" description`,
  );
  assertPriority(definition.priority, `Studio workspace "${definition.id}"`);
  assertPermission(
    definition.permission,
    `Studio workspace "${definition.id}"`,
  );
  const actionNames = new Set<string>();
  for (const action of definition.actions) {
    if (actionNames.has(action.name)) {
      throw new Error(
        `Studio workspace "${definition.id}" declares action "${action.name}" more than once`,
      );
    }
    actionNames.add(action.name);
    if (
      action.permission !== undefined &&
      !meetsPermission(action.permission, definition.permission)
    ) {
      throw new Error(
        `Studio workspace "${definition.id}" action "${action.name}" permission cannot be lower than the workspace permission`,
      );
    }
  }
  if (definition.lifecycle) {
    assertLifecycleWorkspace(definition, definition.lifecycle, actionNames);
  }
  if (
    definition.section !== undefined &&
    !STUDIO_SECTIONS.includes(definition.section)
  ) {
    throw new Error(
      `Studio workspace "${definition.id}" names an unknown section "${String(definition.section)}"`,
    );
  }

  const workspace: StudioWorkspaceDefinition<
    TId,
    TDataSchema,
    TActions,
    TQuerySchema
  > = {
    kind: "rizom-studio-workspace",
    ...definition,
    ...(definition.keywords !== undefined
      ? { keywords: studioWorkspaceKeywordsSchema.parse(definition.keywords) }
      : {}),
    ...(definition.entities
      ? { entities: Object.freeze([...definition.entities]) }
      : {}),
    // TActions is a const type parameter constrained to a readonly array, so
    // the contract already treats this as immutable; freezing in place keeps
    // the tuple type instead of asserting a copy back to it.
    actions: freeze(definition.actions),
    bind(_context, input) {
      if (
        Boolean(workspace.lifecycle?.libraryViews) !==
        Boolean(input.loadLibrary)
      )
        throw new Error(
          `Studio workspace "${workspace.id}" must bind its declared Library views`,
        );
      if (
        (workspace.entityCatalog !== undefined) !==
        (input.listEntityTypes !== undefined)
      ) {
        throw new Error(
          `Studio workspace "${workspace.id}" must bind one entity-type catalog callback exactly when it declares entityCatalog`,
        );
      }
      const boundActions = new Set<AnyWorkspaceActionDefinition>();
      for (const action of input.actions) {
        if (!workspace.actions.includes(action.definition)) {
          throw new Error(
            `Studio workspace "${workspace.id}" cannot bind undeclared action "${action.definition.name}"`,
          );
        }
        if (boundActions.has(action.definition)) {
          throw new Error(
            `Studio workspace "${workspace.id}" binds action "${action.definition.name}" more than once`,
          );
        }
        boundActions.add(action.definition);
      }
      for (const action of workspace.actions) {
        if (!boundActions.has(action)) {
          throw new Error(
            `Studio workspace "${workspace.id}" has no executor for action "${action.name}"`,
          );
        }
      }

      return Object.freeze({
        kind: "rizom-studio-workspace-binding",
        definition: workspace,
        actions: Object.freeze([...input.actions]),
        [studioWorkspaceExecutor]: Object.freeze({
          ...(input.authorize ? { authorize: input.authorize } : {}),
          load: input.load,
          ...(input.loadLibrary && { loadLibrary: input.loadLibrary }),
          ...(input.listEntityTypes
            ? { listEntityTypes: input.listEntityTypes }
            : {}),
        }),
      });
    },
  };
  return Object.freeze(workspace);
}
