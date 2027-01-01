import type { JsonValue } from "@brains/contracts";
import type { BaseEntity } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import type { BasePluginContext } from "../base/context";
import {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  type StudioAttentionItem,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "../types/studio-workspace";
import {
  studioAttentionItemSchema,
  type StudioWorkspaceAskSurface,
  type StudioWorkspaceReading,
} from "../contracts/studio-workspace-contracts";
import type {
  AnyAccountSettingsDefinition,
  ServiceAccountSettings,
} from "./account-settings-definition-contract";
import type { AccountSettingsRegistration } from "./account-settings-registry";
import { meetsPermission } from "./contract-assertions";
import type {
  AnyEntityDefinition,
  EntityReader,
} from "../entity/entity-definition-contract";
import type { OwnedEntityWriter } from "../entity/owned-entity-writer";
import {
  accessWithin,
  callerVisibilityScope,
  createOperatorContext,
  noAccountSettings,
  noOwnedWrites,
  type OperatorRunAs,
} from "./operator-context-runtime";
import {
  entityLifecycleSchema,
  lifecycleStepRefusal,
} from "./entity-lifecycle";
import type {
  OperatorBaseContext,
  OperatorCaller,
  OperatorQueryReader,
} from "./operator-context-contract";
import {
  getStudioWorkspaceExecutor,
  type AnyStudioWorkspaceDefinition,
  type BoundStudioWorkspace,
  type StudioWorkspaceAsk,
} from "./operator-definition-contract";
import {
  safeParseRuntimeStudioOperatorView,
  type RuntimeStudioWorkspaceData,
} from "./operator-view-runtime";
import { createPreparedConfirmationStore } from "./prepared-confirmation-store";
import {
  callbackFailure,
  parseOperatorData,
  refusedInput,
  reportedFailure,
  runtimeError,
  shorteningReport,
  validationDetail,
  type OperatorRuntimeIdentity,
} from "./operator-runtime-errors";
import {
  getWorkspaceActionExecutor,
  isLaunchDestination,
  type WorkspaceActionLaunch,
} from "./workspace-action-definition-contract";
import {
  jsonValueSchema,
  createOperatorQueryReader,
  operatorCaller,
  requestSignal,
} from "./studio-workspace-request";
import {
  executeActionBinding,
  prepareActionBinding,
  redeemsPreparedConfirmation,
} from "./studio-workspace-action-calls";
import {
  offeredToAgent,
  agentActionOf,
  agentJsonSchema,
  paletteActionsOf,
} from "./studio-workspace-agent-catalog";

/** The most items one workspace lists under Home's "Needs you". */
const MAX_ATTENTION_ITEMS = 10;

const actionRequestSchema = z
  .object({
    actionId: z.string().trim().min(1).max(120),
    input: z.unknown(),
    mode: z.enum(["check", "prepare", "execute"]).default("execute"),
    confirmationToken: z.string().uuid().optional(),
  })
  .strict();
const entityTypeCatalogSchema = z
  .array(z.string().trim().min(1).max(120))
  .max(200)
  .transform((types) => [...new Set(types)]);
const preparedConfirmationSchema = z.object({
  summary: z.string().trim().min(1).max(1_000),
  revision: z.string().trim().min(1).max(500),
});
const launchOutputSchema = z.object({ url: z.string() });

/**
 * The entry a lifecycle step is asked for, as the workspace itself reads it
 * for the caller: for one that shows more than the caller's level reads, such
 * as what is kept for their groups. Without it the level decides.
 */
export type ReadStepEntry = (
  caller: OperatorCaller,
  address: Pick<BaseEntity, "entityType" | "id">,
) => Promise<BaseEntity | null>;

export function createDeclarativeStudioWorkspaceRegistration<
  TDefinition extends AnyStudioWorkspaceDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition = never,
>(input: {
  readonly publicServiceId: string;
  readonly packageName: string;
  readonly runtimeWorkspaceId: string;
  readonly aliases?: StudioWorkspaceRegistration["aliases"] | undefined;
  readonly config: TConfig;
  readonly state: TState;
  readonly accountSettingsRegistration?: AccountSettingsRegistration<
    NonNullable<TAccountSettings>
  >;
  readonly binding: BoundStudioWorkspace<
    TDefinition,
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >;
  readonly context: BasePluginContext;
  readonly runtimeSignal: AbortSignal;
  /**
   * A service's own `entities`, which act as the current caller: callbacks
   * read with it, and a workspace action writes the package's types with it.
   * Without one, callbacks read at the caller's visibility and write nothing.
   */
  readonly entities?: (EntityReader & OwnedEntityWriter<TOwned>) | undefined;
  /**
   * A service's own account settings writes, which act for the current
   * caller's account; without them, an action writes no settings.
   */
  readonly accountSettings?:
    ServiceAccountSettings<NonNullable<TAccountSettings>> | undefined;
  /** Runs each callback as its caller, in the declaring package's context. */
  readonly runAs?: OperatorRunAs | undefined;
  readonly stepEntry?: ReadStepEntry | undefined;
}): Omit<StudioWorkspaceRegistration, "pluginId"> {
  const definition = input.binding.definition;
  const executor = getStudioWorkspaceExecutor(input.binding);
  const identity: OperatorRuntimeIdentity = {
    publicServiceId: input.publicServiceId,
    packageName: input.packageName,
    surface: "Studio workspace",
    id: definition.id,
  };
  if (definition.query) {
    const initialQuery = definition.query.safeParse({});
    if (!initialQuery.success) {
      throw runtimeError(
        identity,
        "declares a query schema without a valid empty/default state",
        validationDetail(initialQuery.error.issues),
      );
    }
    if (!jsonValueSchema.safeParse(initialQuery.data).success) {
      throw runtimeError(identity, "query state must be JSON-native");
    }
  }
  const preparedConfirmations = createPreparedConfirmationStore();
  const reportShortened = shorteningReport(input.context.logger, identity);
  const declaredLifecycle = definition.lifecycle
    ? entityLifecycleSchema.parse(definition.lifecycle)
    : undefined;
  // Which steps ask for a confirmation comes from their actions, not the
  // declaration, so Studio prepares exactly the ones that need it.
  const lifecycle = declaredLifecycle && {
    ...declaredLifecycle,
    steps: declaredLifecycle.steps.map((step) => {
      const { confirms: _declared, asks: _asked, ...rest } = step;
      const confirmation = definition.actions.find(
        (candidate) => candidate.name === step.action,
      )?.confirmation;
      if (confirmation?.kind === "prepared") {
        return { ...rest, confirms: true as const };
      }
      return confirmation?.kind === "static"
        ? { ...rest, asks: confirmation.message }
        : rest;
    }),
  };

  /**
   * A lifecycle step runs only from the states it leaves: the entry's
   * current state, read as the caller, decides before the action runs.
   */
  async function assertStepAllowed(
    request: ParsedActionRequest,
    actor: StudioWorkspaceActor,
  ): Promise<void> {
    if (!lifecycle) return;
    const caller = operatorCaller(actor);
    const refusal = await lifecycleStepRefusal(
      lifecycle,
      request.binding.definition.name,
      request.input,
      (entityType, id) =>
        input.stepEntry
          ? input.stepEntry(caller, { entityType, id })
          : input.context.entityService.getEntity({
              entityType,
              id,
              visibilityScope: callerVisibilityScope(caller),
            }),
    );
    if (!refusal) return;
    throw runtimeError(identity, refusal.detail, undefined, {
      code: refusal.code,
      publicMessage: refusal.publicMessage,
    });
  }

  async function contextFor(
    actor: StudioWorkspaceActor,
    signal: AbortSignal,
    rawQuery: unknown,
  ): Promise<
    OperatorBaseContext<TConfig, TState, TAccountSettings> & {
      readonly query: OperatorQueryReader;
    }
  > {
    const base = await createOperatorContext({
      config: input.config,
      state: input.state,
      ...(input.accountSettingsRegistration
        ? { accountSettingsRegistration: input.accountSettingsRegistration }
        : {}),
      provider: { caller: operatorCaller(actor), signal },
      context: input.context,
      entities: input.entities,
      accountSettings: input.accountSettings,
    });
    return Object.freeze({
      ...base,
      query: createOperatorQueryReader(definition.query, rawQuery, identity),
    });
  }

  /** The operator's request, run as them in the declaring package. */
  function asOperator<T>(
    actor: StudioWorkspaceActor,
    run: () => Promise<T>,
  ): Promise<T> {
    return input.runAs
      ? input.runAs(
          {
            caller: operatorCaller(actor),
            actor: actor.actor,
            interfaceType: actor.interfaceType,
            // Studio resolves every request's caller from its browser session;
            // the agent acts in a conversation, with no session to bind.
            ...(actor.interfaceType === "studio"
              ? { browserSession: true as const }
              : {}),
          },
          run,
        )
      : run();
  }

  /** What an action writes with: the package's own types, as the operator. */
  function actionEntities(
    runtimeContext: OperatorBaseContext<TConfig, TState, TAccountSettings>,
  ): EntityReader & OwnedEntityWriter<TOwned> {
    return input.entities
      ? accessWithin(input.entities, runtimeContext.signal)
      : Object.freeze({
          ...runtimeContext.entities,
          ...noOwnedWrites<TOwned>(),
        });
  }

  async function admitted(
    actor: StudioWorkspaceActor,
    signal: AbortSignal,
  ): Promise<boolean> {
    if (!meetsPermission(actor.userPermissionLevel, definition.permission)) {
      return false;
    }
    if (!executor.authorize) return true;
    const context = await contextFor(actor, signal, undefined);
    let allowed: unknown;
    try {
      allowed = await executor.authorize(context);
    } catch (error) {
      if (signal.aborted) throw signal.reason ?? error;
      throw callbackFailure(identity, "authorization policy failed", error);
    }
    if (typeof allowed !== "boolean") {
      throw runtimeError(
        identity,
        "authorization policy must return a boolean",
        undefined,
        { code: "invalid_response" },
      );
    }
    return allowed;
  }

  /**
   * A failure leaves in its public form; its diagnostic, and what caused it,
   * stay in the declaring package's log. A request that went is not logged.
   */
  function reported<T>(
    signal: AbortSignal | undefined,
    run: () => Promise<T>,
  ): Promise<T> {
    return reportedFailure(
      input.context.logger,
      [signal, input.runtimeSignal],
      run,
    );
  }

  type RuntimeContext = Awaited<ReturnType<typeof contextFor>>;
  interface ParsedActionRequest {
    readonly binding: (typeof input.binding.actions)[number];
    readonly mode: "check" | "prepare" | "execute";
    readonly confirmationToken: string | undefined;
    /** Parsed once, here: every callback is handed this value. */
    readonly input: z.output<TDefinition["actions"][number]["input"]>;
    readonly jsonInput: JsonValue;
  }

  function parseActionRequest(
    rawRequest: unknown,
    actor: StudioWorkspaceActor,
  ): ParsedActionRequest {
    const request = actionRequestSchema.safeParse(rawRequest);
    if (!request.success) {
      throw refusedInput(
        identity,
        "received an invalid action request",
        request.error,
      );
    }
    const binding = input.binding.actions.find(
      (candidate) =>
        candidate.definition.name === request.data.actionId &&
        // The agent sees only the actions offered to it.
        (actor.interfaceType !== "agent" ||
          offeredToAgent(candidate.definition)),
    );
    if (!binding) {
      throw runtimeError(
        identity,
        `does not declare action "${request.data.actionId}"`,
        undefined,
        {
          code: "not_found",
          publicMessage: "This workspace has no such action",
        },
      );
    }
    const action = binding.definition;
    if (
      action.permission !== undefined &&
      !meetsPermission(actor.userPermissionLevel, action.permission)
    ) {
      throw runtimeError(
        identity,
        `action "${action.name}" was requested below its minimum permission`,
        undefined,
        { code: "permission_denied" },
      );
    }
    const parsedInput = z.safeParse<TDefinition["actions"][number]["input"]>(
      action.input,
      request.data.input,
    );
    if (!parsedInput.success) {
      throw refusedInput(
        identity,
        `action "${action.name}" received invalid input`,
        parsedInput.error,
      );
    }
    const jsonInput = jsonValueSchema.safeParse(parsedInput.data);
    if (!jsonInput.success) {
      throw runtimeError(
        identity,
        `action "${action.name}" input must be JSON-native`,
        undefined,
        { code: "invalid_input" },
      );
    }
    return {
      binding,
      mode: request.data.mode,
      confirmationToken: request.data.confirmationToken,
      input: parsedInput.data,
      jsonInput: jsonInput.data,
    };
  }

  async function issuePreparedConfirmation(
    request: ParsedActionRequest,
    actor: StudioWorkspaceActor,
    runtimeContext: RuntimeContext,
  ): Promise<JsonValue> {
    const prepared = await prepareSummary(request, runtimeContext);
    // A request that went while the summary was written gets no token.
    runtimeContext.signal.throwIfAborted();
    const { token, expiresAt } = preparedConfirmations.issue({
      callerId: actor.userId,
      actionId: request.binding.definition.name,
      input: request.jsonInput,
      revision: prepared.revision,
    });
    return {
      kind: "prepared-confirmation",
      token,
      summary: prepared.summary,
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  /** The summary an action's `prepare` writes, held to its shape. */
  async function prepareSummary(
    request: ParsedActionRequest,
    runtimeContext: RuntimeContext,
  ): Promise<z.output<typeof preparedConfirmationSchema>> {
    const actionName = request.binding.definition.name;
    let raw: unknown;
    try {
      raw = await prepareActionBinding(
        request.binding,
        runtimeContext,
        request.input,
      );
    } catch (error) {
      if (runtimeContext.signal.aborted) {
        throw runtimeContext.signal.reason ?? error;
      }
      throw callbackFailure(
        identity,
        `action "${actionName}" prepare failed`,
        error,
      );
    }
    const prepared = preparedConfirmationSchema.safeParse(raw);
    if (!prepared.success) {
      throw runtimeError(
        identity,
        `action "${actionName}" prepared an invalid confirmation`,
        validationDetail(prepared.error.issues),
        { code: "invalid_response" },
      );
    }
    return prepared.data;
  }

  async function confirmPreparedConfirmation(
    request: ParsedActionRequest,
    actor: StudioWorkspaceActor,
    runtimeContext: RuntimeContext,
  ): Promise<void> {
    const actionName = request.binding.definition.name;
    const stale = (cause?: unknown): Error =>
      runtimeError(
        identity,
        `action "${actionName}" prepared confirmation is invalid or stale`,
        undefined,
        {
          code: "conflict",
          publicMessage: "The confirmation is no longer current; confirm again",
          cause,
        },
      );
    const redeemed = preparedConfirmations.redeem(request.confirmationToken, {
      callerId: actor.userId,
      actionId: actionName,
      input: request.jsonInput,
    });
    if (!redeemed) throw stale();
    const current = await prepareSummary(request, runtimeContext).catch(
      (error: unknown): never => {
        if (runtimeContext.signal.aborted) {
          throw runtimeContext.signal.reason ?? error;
        }
        // Whatever stopped prepare from answering again, what was confirmed
        // can no longer be compared: the operator confirms afresh.
        throw stale(error);
      },
    );
    runtimeContext.signal.throwIfAborted();
    if (current.revision !== redeemed.revision) throw stale();
  }

  /**
   * A request admitted, its input parsed and its step allowed, without
   * running it: what confirming it means, in the summary its source
   * prepares, and whether its run needs a prepared confirmation.
   */
  async function checkAction(
    request: ParsedActionRequest,
    runtimeContext: RuntimeContext,
    needsPreparedConfirmation: boolean,
  ): Promise<JsonValue> {
    const prepares =
      getWorkspaceActionExecutor(request.binding).prepare !== undefined;
    const summary = prepares
      ? (await prepareSummary(request, runtimeContext)).summary
      : undefined;
    runtimeContext.signal.throwIfAborted();
    return {
      kind: "checked",
      ...(summary === undefined ? {} : { summary }),
      ...(needsPreparedConfirmation ? { prepared: true } : {}),
    };
  }

  async function executeAction(
    request: ParsedActionRequest,
    runtimeContext: RuntimeContext,
    signal: AbortSignal,
    confirmed: boolean,
  ): Promise<JsonValue> {
    const action = request.binding.definition;
    let rawOutput: unknown;
    try {
      rawOutput = await executeActionBinding(
        request.binding,
        runtimeContext,
        {
          entities: actionEntities(runtimeContext),
          accountSettings:
            input.accountSettings ??
            noAccountSettings<NonNullable<TAccountSettings>>(),
          confirmed,
        },
        request.input,
      );
    } catch (error) {
      if (signal.aborted) {
        throw signal.reason ?? error;
      }
      throw callbackFailure(identity, `action "${action.name}" failed`, error);
    }
    // An action whose request went while it ran answers with the
    // cancellation, whatever its callback returned.
    signal.throwIfAborted();
    const parsedOutput = action.output.safeParse(rawOutput);
    if (!parsedOutput.success) {
      throw runtimeError(
        identity,
        `action "${action.name}" returned invalid output`,
        validationDetail(parsedOutput.error.issues),
        { code: "invalid_response", cause: parsedOutput.error },
      );
    }
    if (action.launch) return launchFor(action.name, action.launch, rawOutput);
    const jsonOutput = jsonValueSchema.safeParse(parsedOutput.data);
    if (!jsonOutput.success) {
      throw runtimeError(
        identity,
        `action "${action.name}" output must be JSON-native`,
        undefined,
        { code: "invalid_response" },
      );
    }
    return jsonOutput.data;
  }

  /**
   * Where a launch sends the browser, checked before it moves: an absolute
   * https URL on an origin the action declares, carrying no credentials.
   */
  function launchFor(
    actionName: string,
    launch: WorkspaceActionLaunch,
    output: unknown,
  ): JsonValue {
    const destination = launchOutputSchema.safeParse(output);
    if (
      !destination.success ||
      !isLaunchDestination(launch, destination.data.url)
    ) {
      throw runtimeError(
        identity,
        `action "${actionName}" launched outside its declared origins (${launch.origins.join(", ")})`,
        undefined,
        { code: "invalid_response" },
      );
    }
    return { kind: "launch", url: new URL(destination.data.url).href };
  }
  const listEntityTypes = executor.listEntityTypes;
  const loadLibrary = executor.loadLibrary;

  return {
    id: input.runtimeWorkspaceId,
    label: definition.label,
    ...(definition.description && { description: definition.description }),
    ...(definition.keywords && { keywords: definition.keywords }),
    rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
    priority: definition.priority ?? 50,
    permission: definition.permission,
    ...(definition.query ? { urlQuery: true } : {}),
    ...(input.aliases ? { aliases: input.aliases } : {}),
    ...(lifecycle ? { lifecycle } : {}),
    ...(definition.opens ? { opens: definition.opens } : {}),
    ...(definition.ask ? { ask: askSurface(definition.ask) } : {}),
    ...(definition.section ? { section: definition.section } : {}),
    ...paletteActionsOf(definition.actions),
    entityTypes: listEntityTypes
      ? (actor): Promise<string[]> =>
          asOperator(actor, () =>
            reported(undefined, async () => {
              if (!(await admitted(actor, input.runtimeSignal))) return [];
              const types = await listEntityTypes(
                await contextFor(actor, input.runtimeSignal, undefined),
              );
              const parsed = entityTypeCatalogSchema.safeParse(types);
              if (!parsed.success) {
                throw runtimeError(
                  identity,
                  "returned an invalid entity-type catalog",
                  validationDetail(parsed.error.issues),
                  { code: "invalid_response" },
                );
              }
              return parsed.data;
            }),
          )
      : [
          ...new Set([
            ...(definition.entities ?? []).map((entity) => entity.type),
            // The page of a kind of entry shows it, so follows its changes.
            ...(definition.opens ? [definition.opens.entityType] : []),
          ]),
        ],
    ...(loadLibrary && {
      libraryProvider: (actor, read, signal): Promise<void> =>
        asOperator(actor, () =>
          reported(signal, async () => {
            if (!(await admitted(actor, signal)))
              throw new Error("Library unavailable");
            await loadLibrary({
              ...(await contextFor(actor, signal, undefined)),
              read,
            });
          }),
        ),
    }),
    accessHandler: (actor) =>
      asOperator(actor, () =>
        reported(undefined, () => admitted(actor, input.runtimeSignal)),
      ),
    dataProvider: (actor, rawQuery, signal) =>
      asOperator(actor, () =>
        reported(signal, () => loadWorkspace(actor, rawQuery, signal)),
      ),
    actionHandler: (rawRequest, actor, signal) =>
      asOperator(actor, () =>
        reported(signal, () => handleAction(rawRequest, actor, signal)),
      ),
    ...(definition.agent === false
      ? {}
      : {
          agent: {
            ...(definition.query
              ? { querySchema: agentJsonSchema(definition.query) }
              : {}),
            actions: definition.actions
              .filter(offeredToAgent)
              .map(agentActionOf),
            dataProvider: (actor, rawQuery, signal): Promise<unknown> =>
              asOperator(actor, () =>
                reported(signal, () => loadAgentData(actor, rawQuery, signal)),
              ),
          },
        }),
    ...(definition.badge
      ? {
          badgeProvider: (actor: StudioWorkspaceActor): Promise<number> =>
            asOperator(actor, () =>
              reported(undefined, () => countBadge(actor)),
            ),
        }
      : {}),
    ...(definition.attention
      ? {
          attentionProvider: (
            actor: StudioWorkspaceActor,
          ): Promise<readonly StudioAttentionItem[]> =>
            asOperator(actor, () =>
              reported(undefined, () => listAttention(actor)),
            ),
        }
      : {}),
  };

  /** What the brain reads about the page, at the state it stands on. */
  function askSurface(ask: StudioWorkspaceAsk): StudioWorkspaceAskSurface {
    return {
      permission: ask.read.permission,
      ...(ask.presents && {
        presentTool: `${input.publicServiceId}_${ask.read.name}`,
      }),
      reading: (rawQuery): StudioWorkspaceReading => {
        const asked = ask.input(
          createOperatorQueryReader(definition.query, rawQuery, identity),
        );
        const checked = ask.read.input.safeParse(asked);
        if (!checked.success) {
          throw runtimeError(
            identity,
            `asks "${ask.read.name}" with invalid input`,
            validationDetail(checked.error.issues),
            { code: "invalid_response", cause: checked.error },
          );
        }
        return {
          tool: `${input.publicServiceId}_${ask.read.name}`,
          input: Object.fromEntries(
            Object.entries(asked).filter(([, value]) => value !== undefined),
          ),
        };
      },
    };
  }

  async function loadWorkspace(
    actor: StudioWorkspaceActor,
    rawQuery: unknown,
    signal: AbortSignal | undefined,
  ): Promise<RuntimeStudioWorkspaceData> {
    const combinedSignal = requestSignal(input.runtimeSignal, signal);
    combinedSignal.throwIfAborted();
    if (!(await admitted(actor, combinedSignal))) {
      throw runtimeError(
        identity,
        "was requested below its admission policy",
        undefined,
        { code: "permission_denied" },
      );
    }
    const runtimeContext = await contextFor(actor, combinedSignal, rawQuery);
    let rawData: unknown;
    try {
      rawData = await executor.load({ ...runtimeContext, reading: "page" });
    } catch (error) {
      if (combinedSignal.aborted) {
        throw combinedSignal.reason ?? error;
      }
      throw callbackFailure(identity, "data loader failed", error);
    }
    combinedSignal.throwIfAborted();
    const data = parseOperatorData(definition.data, rawData, identity);

    let rawView: unknown;
    try {
      rawView = definition.view({ data });
    } catch (error) {
      if (combinedSignal.aborted) {
        throw combinedSignal.reason ?? error;
      }
      throw callbackFailure(identity, "view derivation failed", error);
    }
    const parsedView = safeParseRuntimeStudioOperatorView(rawView, {
      actions: definition.actions,
      permission: actor.userPermissionLevel,
    });
    if (!parsedView.success) {
      throw runtimeError(
        identity,
        "returned an invalid view; use supported StudioWorkspaceView blocks and declared actions",
        validationDetail(parsedView.issues),
        { code: "invalid_response" },
      );
    }
    reportShortened(parsedView.shortened);
    const refreshAfterMs = definition.refresh?.({ data });
    if (
      refreshAfterMs !== undefined &&
      (!Number.isInteger(refreshAfterMs) ||
        refreshAfterMs < 500 ||
        refreshAfterMs > 60_000)
    ) {
      throw runtimeError(
        identity,
        "returned an invalid refresh interval; use 500-60000 milliseconds",
        undefined,
        { code: "invalid_response" },
      );
    }
    return Object.freeze({
      view: parsedView.data,
      ...(refreshAfterMs === undefined ? {} : { refreshAfterMs }),
    });
  }

  /**
   * The workspace's data as the agent reads it: through its own loader with
   * the agent's reading, parsed by its schema, never drawn into a view.
   */
  async function loadAgentData(
    actor: StudioWorkspaceActor,
    rawQuery: unknown,
    signal: AbortSignal | undefined,
  ): Promise<JsonValue> {
    const combinedSignal = requestSignal(input.runtimeSignal, signal);
    combinedSignal.throwIfAborted();
    if (!(await admitted(actor, combinedSignal))) {
      throw runtimeError(
        identity,
        "was read below its admission policy",
        undefined,
        { code: "permission_denied" },
      );
    }
    const runtimeContext = await contextFor(actor, combinedSignal, rawQuery);
    let rawData: unknown;
    try {
      rawData = await executor.load({ ...runtimeContext, reading: "agent" });
    } catch (error) {
      if (combinedSignal.aborted) {
        throw combinedSignal.reason ?? error;
      }
      throw callbackFailure(identity, "data loader failed", error);
    }
    combinedSignal.throwIfAborted();
    const data = parseOperatorData(definition.data, rawData, identity);
    const json = jsonValueSchema.safeParse(data);
    if (!json.success) {
      throw runtimeError(identity, "data must be JSON-native", undefined, {
        code: "invalid_response",
      });
    }
    return json.data;
  }

  async function handleAction(
    rawRequest: unknown,
    actor: StudioWorkspaceActor,
    signal: AbortSignal | undefined,
  ): Promise<JsonValue> {
    const combinedSignal = requestSignal(input.runtimeSignal, signal);
    combinedSignal.throwIfAborted();
    if (!(await admitted(actor, combinedSignal))) {
      throw runtimeError(
        identity,
        "action was requested below its admission policy",
        undefined,
        { code: "permission_denied" },
      );
    }
    const request = parseActionRequest(rawRequest, actor);
    await assertStepAllowed(request, actor);
    const runtimeContext = await contextFor(actor, combinedSignal, undefined);
    const needsPreparedConfirmation =
      request.binding.definition.confirmation?.kind === "prepared";
    if (request.mode === "check") {
      return checkAction(request, runtimeContext, needsPreparedConfirmation);
    }
    if (request.mode === "prepare") {
      if (!needsPreparedConfirmation) {
        throw runtimeError(
          identity,
          `action "${request.binding.definition.name}" does not support prepared confirmation`,
          undefined,
          { code: "invalid_input" },
        );
      }
      return issuePreparedConfirmation(request, actor, runtimeContext);
    }
    const confirmed = redeemsPreparedConfirmation(
      request.binding.definition,
      request.confirmationToken,
    );
    if (confirmed) {
      await confirmPreparedConfirmation(request, actor, runtimeContext);
    }
    return executeAction(request, runtimeContext, combinedSignal, confirmed);
  }

  /** The workspace's data as its badge and attention read it. */
  async function loadedData(
    actor: StudioWorkspaceActor,
    signal: AbortSignal,
  ): Promise<z.output<typeof definition.data>> {
    const context = await contextFor(actor, signal, undefined);
    const raw = await Promise.resolve(
      executor.load({ ...context, reading: "navigation" }),
    ).catch((error: unknown): never => {
      throw callbackFailure(identity, "data loader failed", error);
    });
    return parseOperatorData(definition.data, raw, identity);
  }

  async function listAttention(
    actor: StudioWorkspaceActor,
  ): Promise<readonly StudioAttentionItem[]> {
    const signal = input.runtimeSignal;
    if (!definition.attention || !(await admitted(actor, signal))) return [];
    const data = await loadedData(actor, signal);
    const items = z
      .array(studioAttentionItemSchema)
      .max(MAX_ATTENTION_ITEMS)
      .safeParse(definition.attention({ data }));
    if (!items.success) {
      throw runtimeError(
        identity,
        `returned invalid attention; use at most ${MAX_ATTENTION_ITEMS} items with a title and a verb`,
        undefined,
        { code: "invalid_response" },
      );
    }
    return items.data;
  }

  async function countBadge(actor: StudioWorkspaceActor): Promise<number> {
    const signal = input.runtimeSignal;
    if (!(await admitted(actor, signal))) return 0;
    const data = await loadedData(actor, signal);
    const badge = definition.badge?.({ data }) ?? 0;
    if (!Number.isInteger(badge) || badge < 0 || badge > 999_999) {
      throw runtimeError(
        identity,
        "returned an invalid badge; use an integer from 0 to 999999",
        undefined,
        { code: "invalid_response" },
      );
    }
    return badge;
  }
}
