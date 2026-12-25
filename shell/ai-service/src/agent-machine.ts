import { setup, assign, fromPromise } from "xstate";
import type {
  AnyActorRef,
  EventObject,
  MetaObject,
  NonReducibleUnknown,
  ParameterizedObject,
  ProvidedActor,
  StateMachine,
  StateSchema,
} from "xstate";
import { actorRefKey } from "@brains/contracts";
import { isPeerReviewer } from "./peer-reviewer";
import type {
  GuestExecutionPolicy,
  GuestScreening,
} from "@brains/contracts/chat";
import type { UserPermissionLevel } from "@brains/templates";
import type {
  ConversationMessageActor,
  ConversationMessageSource,
} from "@brains/conversation-service";
import type {
  AgentResponse,
  ChatAttachment,
  PendingConfirmation,
} from "./agent-types";
import { getErrorMessage } from "@brains/utils/error";
import { AIProviderDeclinedError } from "./errors";
import { toApprovalCardInput } from "./confirmed-action";
import { isPeerMessageTool } from "@brains/contracts/chat";
import { actingLevelOf, type SharedPlace } from "./shared-place";

export interface PendingConfirmationRequester {
  actorKey?: string;
  peerOrigin?: {
    interfaceType: string;
    interfaceId: string | undefined;
    channelId: string | undefined;
    shared: boolean;
    groupId: string | undefined;
  };
  /** The requester's own level, which whoever approves must meet. */
  userPermissionLevel: UserPermissionLevel;
  /** The level the request was shown at. */
  shownAt: UserPermissionLevel;
  /**
   * The groups whose own records the asking turn read, so the request may
   * show them. Present, if empty, when only the asker reads the answer.
   */
  groupRecordsOf?: readonly string[];
}

export type RuntimePendingConfirmation = PendingConfirmation & {
  requestedAt: number;
  requester: PendingConfirmationRequester;
};

/**
 * Context for the agent state machine.
 * All fields are required (no optionals) to avoid exactOptionalPropertyTypes issues.
 */
export interface AgentMachineContext {
  guestExecution: GuestExecutionPolicy | undefined;
  guestScreening: GuestScreening | undefined;
  conversationId: string;
  message: string;
  interfaceType: string;
  /** The installed interface the turn came through; its progress goes back there. */
  interfaceId: string | undefined;
  channelId: string | undefined;
  channelName: string;
  userPermissionLevel: UserPermissionLevel;
  sharedPlace: SharedPlace | undefined;
  groupReads?: Set<string> | undefined;
  isAnchor: boolean;
  actor: ConversationMessageActor | null;
  source: ConversationMessageSource | null;
  attachments: ChatAttachment[];
  signal: AbortSignal | undefined;
  response: AgentResponse | null;
  pendingConfirmations: RuntimePendingConfirmation[];
  /** Retain only the identifiers until a new message starts a fresh turn. */
  expiredApprovalIds: string[];
  activeConfirmation: RuntimePendingConfirmation | null;
  error: string | null;
  /** The last turn failed because the AI provider declined it on content policy. */
  providerDeclined: boolean;
}

/**
 * Events that the agent machine can receive
 */
export type AgentMachineEvent =
  | { type: "EXPIRE"; ids: string[] }
  | {
      type: "RECEIVE_MESSAGE";
      guestExecution?: GuestExecutionPolicy;
      guestScreening?: GuestScreening;
      message: string;
      conversationId: string;
      interfaceType: string;
      interfaceId: string | undefined;
      channelId: string | undefined;
      channelName: string;
      userPermissionLevel: UserPermissionLevel;
      sharedPlace: SharedPlace | undefined;
      groupReads?: Set<string> | undefined;
      isAnchor: boolean;
      actor: ConversationMessageActor | null;
      source: ConversationMessageSource | null;
      attachments: ChatAttachment[];
      signal?: AbortSignal;
    }
  | {
      type: "CONFIRM";
      forPlaybook?: boolean;
      approvalId: string;
      interfaceType: string;
      interfaceId: string | undefined;
      channelId: string | undefined;
      channelName: string;
      userPermissionLevel: UserPermissionLevel;
      sharedPlace: SharedPlace | undefined;
      groupReads?: Set<string> | undefined;
      isAnchor: boolean;
      actor: ConversationMessageActor | null;
      source: ConversationMessageSource | null;
      signal?: AbortSignal;
    }
  | {
      type: "CANCEL";
      approvalId: string;
      interfaceType: string;
      interfaceId: string | undefined;
      channelId: string | undefined;
      channelName: string;
      userPermissionLevel: UserPermissionLevel;
      sharedPlace: SharedPlace | undefined;
      groupReads?: Set<string> | undefined;
      isAnchor: boolean;
      actor: ConversationMessageActor | null;
      source: ConversationMessageSource | null;
      signal?: AbortSignal;
    };

/**
 * Input for the processMessage actor
 */
export interface ProcessMessageInput {
  guestExecution?: GuestExecutionPolicy | undefined;
  guestScreening?: GuestScreening | undefined;
  conversationId: string;
  message: string;
  interfaceType: string;
  interfaceId: string | undefined;
  channelId: string | undefined;
  channelName: string;
  userPermissionLevel: UserPermissionLevel;
  sharedPlace: SharedPlace | undefined;
  groupReads?: Set<string> | undefined;
  isAnchor: boolean;
  actor: ConversationMessageActor | null;
  source: ConversationMessageSource | null;
  attachments: ChatAttachment[];
  signal: AbortSignal | undefined;
}

/**
 * Input for the executeConfirmedAction actor
 */
export interface ExecuteActionInput {
  /** The groups whose own records the request may show. */
  groupRecordsOf?: readonly string[];
  originalMessage?: string;
  conversationId: string;
  pendingConfirmation: PendingConfirmation;
  interfaceType: string;
  interfaceId: string | undefined;
  channelId: string | undefined;
  channelName: string;
  userPermissionLevel: UserPermissionLevel;
  sharedPlace: SharedPlace | undefined;
  groupReads?: Set<string> | undefined;
  isAnchor: boolean;
  actor: ConversationMessageActor | null;
  signal: AbortSignal | undefined;
}

export const emptyUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
};

export function actorKey(
  actor: ConversationMessageActor | null,
): string | undefined {
  return actor ? actorRefKey(actor.identity) : undefined;
}

function withRequester(
  confirmations: PendingConfirmation[],
  context: AgentMachineContext,
): RuntimePendingConfirmation[] {
  const requesterActorKey = actorKey(context.actor);
  const requestedAt = Date.now();
  return confirmations.map((confirmation) => ({
    ...confirmation,
    requestedAt,
    requester: {
      ...(requesterActorKey ? { actorKey: requesterActorKey } : {}),
      ...(isPeerMessageTool(confirmation.toolName) &&
        isPeerReviewer(context.actor) &&
        context.actor?.interfaceType === context.interfaceType && {
          peerOrigin: {
            interfaceType: context.interfaceType,
            interfaceId: context.interfaceId,
            channelId: context.channelId,
            shared: context.sharedPlace !== undefined,
            groupId: context.sharedPlace?.groupId,
          },
        }),
      userPermissionLevel: actingLevelOf(context),
      shownAt: context.userPermissionLevel,
      ...(context.groupReads && { groupRecordsOf: [...context.groupReads] }),
    },
  }));
}

function findPendingConfirmation(
  context: AgentMachineContext,
  approvalId: string,
  forPlaybook = false,
): RuntimePendingConfirmation | null {
  const pending = context.pendingConfirmations.find(
    (item) => item.id === approvalId,
  );
  if (!pending) return null;
  if (forPlaybook || !pending.playbookStep) return pending;
  // A plain approval saves only. Never take a step identifier from the client.
  const { playbookStep: _step, ...saveOnly } = pending;
  return saveOnly;
}

function remainingPendingConfirmations(
  context: AgentMachineContext,
  approvalId: string,
): RuntimePendingConfirmation[] {
  return context.pendingConfirmations.filter(
    (confirmation) => confirmation.id !== approvalId,
  );
}

function hasRemainingPendingConfirmations({
  context,
  event,
}: {
  context: AgentMachineContext;
  event: AgentMachineEvent;
}): boolean {
  if (event.type !== "CONFIRM" && event.type !== "CANCEL") return false;
  return remainingPendingConfirmations(context, event.approvalId).length > 0;
}

export function buildCancelledResponse(
  confirmation: PendingConfirmation | null,
): AgentResponse {
  const summary = confirmation?.summary ?? "unknown action";
  const input = toApprovalCardInput(confirmation?.args);
  return {
    text:
      confirmation && isPeerMessageTool(confirmation.toolName)
        ? "Message declined. Nothing sent."
        : `Action cancelled: ${summary}`,
    ...(confirmation
      ? {
          cards: [
            {
              kind: "tool-approval",
              id: confirmation.id,
              ...(confirmation.toolCallId
                ? { toolCallId: confirmation.toolCallId }
                : {}),
              toolName: confirmation.toolName,
              ...(input ? { input } : {}),
              summary,
              ...(confirmation.preview !== undefined && {
                preview: confirmation.preview,
              }),
              state: "output-denied",
            },
          ],
        }
      : {}),
    usage: emptyUsage,
  };
}

/**
 * Create the agent state machine.
 *
 * The machine delegates actual work to injected actors:
 * - processMessage: handles chat flow (load history → call agent → save response)
 * - executeConfirmedAction: runs a confirmed destructive tool
 *
 * This keeps the machine pure — all side effects live in the actors.
 */
type AgentMachine = StateMachine<
  AgentMachineContext,
  AgentMachineEvent,
  Record<string, AnyActorRef | undefined>,
  ProvidedActor,
  ParameterizedObject,
  ParameterizedObject,
  string,
  "idle" | "processing" | "awaitingConfirmation" | "executing",
  string,
  NonReducibleUnknown,
  NonReducibleUnknown,
  EventObject,
  MetaObject,
  StateSchema
>;

export const agentMachine: AgentMachine = setup({
  types: {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- xstate `setup` takes types as values; `{} as T` is the documented way to declare them and no value is produced at runtime
    context: {} as AgentMachineContext,
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- same xstate types-as-values declaration
    events: {} as AgentMachineEvent,
  },
  actors: {
    processMessage: fromPromise<AgentResponse, ProcessMessageInput>(
      async () => {
        throw new Error("processMessage actor not provided");
      },
    ),
    executeConfirmedAction: fromPromise<AgentResponse, ExecuteActionInput>(
      async () => {
        throw new Error("executeConfirmedAction actor not provided");
      },
    ),
  },
}).createMachine({
  id: "agent",
  initial: "idle",
  context: {
    guestExecution: undefined,
    guestScreening: undefined,
    conversationId: "",
    message: "",
    interfaceType: "agent",
    interfaceId: undefined,
    channelId: undefined,
    channelName: "",
    userPermissionLevel: "public",
    sharedPlace: undefined,
    groupReads: undefined,
    isAnchor: false,
    actor: null,
    source: null,
    attachments: [],
    signal: undefined,
    response: null,
    pendingConfirmations: [],
    expiredApprovalIds: [],
    activeConfirmation: null,
    error: null,
    providerDeclined: false,
  },
  states: {
    idle: {
      on: {
        RECEIVE_MESSAGE: {
          target: "processing",
          actions: assign(({ event }) => ({
            message: event.message,
            conversationId: event.conversationId,
            interfaceType: event.interfaceType,
            interfaceId: event.interfaceId,
            channelId: event.channelId,
            channelName: event.channelName,
            userPermissionLevel: event.userPermissionLevel,
            sharedPlace: event.sharedPlace,
            groupReads: event.groupReads,
            isAnchor: event.isAnchor,
            actor: event.actor,
            source: event.source,
            attachments: event.attachments,
            guestExecution: event.guestExecution,
            guestScreening: event.guestScreening,
            signal: event.signal,
            response: null,
            pendingConfirmations: [],
            expiredApprovalIds: [],
            activeConfirmation: null,
            error: null,
            providerDeclined: false,
          })),
        },
      },
    },

    processing: {
      invoke: {
        src: "processMessage",
        input: ({ context }) => ({
          conversationId: context.conversationId,
          message: context.message,
          interfaceType: context.interfaceType,
          interfaceId: context.interfaceId,
          channelId: context.channelId,
          channelName: context.channelName,
          userPermissionLevel: context.userPermissionLevel,
          sharedPlace: context.sharedPlace,
          groupReads: context.groupReads,
          isAnchor: context.isAnchor,
          actor: context.actor,
          source: context.source,
          attachments: context.attachments,
          guestExecution: context.guestExecution,
          guestScreening: context.guestScreening,
          signal: context.signal,
        }),
        onDone: [
          {
            guard: ({ event }): boolean =>
              (event.output.pendingConfirmations ?? []).length > 0,
            target: "awaitingConfirmation",
            actions: assign(({ context, event }) => ({
              response: event.output,
              // Only one proposal can own a follow-up question unambiguously.
              message:
                event.output.pendingConfirmations?.length === 1
                  ? context.message
                  : "",
              pendingConfirmations: withRequester(
                event.output.pendingConfirmations ?? [],
                context,
              ),
              activeConfirmation: null,
              attachments: [],
              signal: undefined,
            })),
          },
          {
            target: "idle",
            actions: assign(({ event }) => ({
              response: event.output,
              attachments: [],
              signal: undefined,
            })),
          },
        ],
        onError: {
          target: "idle",
          actions: assign(({ event }) => ({
            error: getErrorMessage(event.error, "Unknown error"),
            providerDeclined: event.error instanceof AIProviderDeclinedError,
            response: {
              error: getErrorMessage(event.error, "Unknown error"),
              text:
                event.error instanceof AIProviderDeclinedError
                  ? event.error.message
                  : event.error instanceof Error
                    ? `Error: ${event.error.message}`
                    : "An unexpected error occurred.",
              usage: emptyUsage,
            },
            attachments: [],
            signal: undefined,
          })),
        },
      },
    },

    awaitingConfirmation: {
      always: {
        guard: ({ context }): boolean =>
          context.pendingConfirmations.length === 0,
        target: "idle",
      },
      on: {
        EXPIRE: {
          actions: assign(({ context, event }) => ({
            pendingConfirmations: context.pendingConfirmations.filter(
              (action) => !event.ids.includes(action.id),
            ),
            expiredApprovalIds: [...context.expiredApprovalIds, ...event.ids],
            response: null,
          })),
        },
        CONFIRM: {
          target: "executing",
          actions: assign(({ context, event }) => ({
            interfaceType: event.interfaceType,
            interfaceId: event.interfaceId,
            channelId: event.channelId,
            channelName: event.channelName,
            userPermissionLevel: event.userPermissionLevel,
            sharedPlace: event.sharedPlace,
            groupReads: event.groupReads,
            isAnchor: event.isAnchor,
            actor: event.actor,
            source: event.source,
            signal: event.signal,
            activeConfirmation: findPendingConfirmation(
              context,
              event.approvalId,
              event.forPlaybook,
            ),
            pendingConfirmations: remainingPendingConfirmations(
              context,
              event.approvalId,
            ),
          })),
        },
        CANCEL: [
          {
            guard: hasRemainingPendingConfirmations,
            target: "awaitingConfirmation",
            actions: assign(({ context, event }) => ({
              interfaceType: event.interfaceType,
              interfaceId: event.interfaceId,
              channelId: event.channelId,
              channelName: event.channelName,
              userPermissionLevel: event.userPermissionLevel,
              sharedPlace: event.sharedPlace,
              groupReads: event.groupReads,
              isAnchor: event.isAnchor,
              actor: event.actor,
              source: event.source,
              response: buildCancelledResponse(
                findPendingConfirmation(context, event.approvalId),
              ),
              pendingConfirmations: remainingPendingConfirmations(
                context,
                event.approvalId,
              ),
              activeConfirmation: null,
              signal: undefined,
            })),
          },
          {
            target: "idle",
            actions: assign(({ context, event }) => ({
              interfaceType: event.interfaceType,
              interfaceId: event.interfaceId,
              channelId: event.channelId,
              channelName: event.channelName,
              userPermissionLevel: event.userPermissionLevel,
              sharedPlace: event.sharedPlace,
              groupReads: event.groupReads,
              isAnchor: event.isAnchor,
              actor: event.actor,
              source: event.source,
              response: buildCancelledResponse(
                findPendingConfirmation(context, event.approvalId),
              ),
              pendingConfirmations: [],
              activeConfirmation: null,
              signal: undefined,
            })),
          },
        ],
      },
    },

    executing: {
      invoke: {
        src: "executeConfirmedAction",
        input: ({ context }): ExecuteActionInput => {
          if (!context.activeConfirmation) {
            throw new Error("No pending confirmation in executing state");
          }
          const { requester } = context.activeConfirmation;
          return {
            ...(context.message &&
              requester.shownAt === context.userPermissionLevel &&
              requester.actorKey === actorKey(context.actor) && {
                originalMessage: context.message,
              }),
            conversationId: context.conversationId,
            pendingConfirmation: context.activeConfirmation,
            interfaceType: context.interfaceType,
            interfaceId: context.interfaceId,
            channelId: context.channelId,
            channelName: context.channelName,
            userPermissionLevel: context.userPermissionLevel,
            sharedPlace: context.sharedPlace,
            // Only what was asked where nobody else reads along goes on so.
            ...(requester.groupRecordsOf && {
              groupReads: context.groupReads,
              groupRecordsOf: requester.groupRecordsOf,
            }),
            isAnchor: context.isAnchor,
            actor: context.actor,
            signal: context.signal,
          };
        },
        onDone: [
          {
            guard: ({ context, event }): boolean =>
              context.pendingConfirmations.length > 0 ||
              (event.output.pendingConfirmations ?? []).length > 0,
            target: "awaitingConfirmation",
            actions: assign(({ context, event }) => ({
              response: event.output,
              message: "",
              pendingConfirmations: [
                ...context.pendingConfirmations,
                ...withRequester(
                  event.output.pendingConfirmations ?? [],
                  context,
                ),
              ],
              activeConfirmation: null,
              signal: undefined,
            })),
          },
          {
            target: "idle",
            actions: assign(({ event }) => ({
              response: event.output,
              pendingConfirmations: [],
              activeConfirmation: null,
              signal: undefined,
            })),
          },
        ],
        onError: [
          {
            guard: ({ context }): boolean =>
              context.pendingConfirmations.length > 0,
            target: "awaitingConfirmation",
            actions: assign(({ context, event }) => ({
              error: getErrorMessage(event.error, "Unknown error"),
              response: {
                error: getErrorMessage(event.error, "Unknown error"),
                text: `Error executing ${context.activeConfirmation?.toolName ?? "action"}: ${getErrorMessage(
                  event.error,
                  "Unknown error",
                )}`,
                usage: emptyUsage,
              },
              activeConfirmation: null,
              signal: undefined,
            })),
          },
          {
            target: "idle",
            actions: assign(({ context, event }) => ({
              error: getErrorMessage(event.error, "Unknown error"),
              response: {
                error: getErrorMessage(event.error, "Unknown error"),
                text: `Error executing ${context.activeConfirmation?.toolName ?? "action"}: ${getErrorMessage(
                  event.error,
                  "Unknown error",
                )}`,
                usage: emptyUsage,
              },
              pendingConfirmations: [],
              activeConfirmation: null,
              signal: undefined,
            })),
          },
        ],
      },
    },
  },
});
