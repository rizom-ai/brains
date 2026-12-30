/**
 * Confirmation Coordinator
 *
 * Resolution of approval-gated pending actions: who may confirm a
 * pending confirmation, how caller context is reconciled with the
 * machine's, and driving the machine through CONFIRM/CANCEL until the
 * confirmation leaves the pending set.
 *
 * Callers are responsible for routing through the per-conversation
 * serialized queue; this module assumes it already holds the slot.
 */

import { waitFor, type createActor } from "xstate";
import { APPROVAL_LIFETIME_MS } from "@brains/mcp-service";
import { PermissionService } from "@brains/templates";
import { isPeerReviewer } from "./peer-reviewer";
import { isPeerMessageTool } from "@brains/contracts/chat";
import type {
  ConversationMessageActor,
  ConversationMessageSource,
} from "@brains/conversation-service";
import {
  actorKey,
  buildCancelledResponse,
  emptyUsage,
  type agentMachine,
  type AgentMachineContext,
  type RuntimePendingConfirmation,
} from "./agent-machine";
import type {
  AgentResponse,
  AgentTurnResponse,
  ChatContext,
} from "./agent-types";
import { actingLevelOf, turnLevels, type SharedPlace } from "./shared-place";

type ConversationActor = ReturnType<typeof createActor<typeof agentMachine>>;

export interface ConfirmationContext {
  forPlaybook?: boolean;
  interfaceType: string;
  interfaceId: string | undefined;
  channelId: string | undefined;
  channelName: string;
  userPermissionLevel: NonNullable<ChatContext["userPermissionLevel"]>;
  sharedPlace: SharedPlace | undefined;
  groupReads?: Set<string> | undefined;
  isAnchor: boolean;
  actor: ConversationMessageActor | null;
  source: ConversationMessageSource | null;
}

/**
 * Only the original caller in the same place can release a peer message. For other
 * actions an administrator may override; otherwise require the requester (when
 * one is recorded) and meet the requester's permission level.
 */
export function canConfirmPendingAction(
  pendingConfirmation: RuntimePendingConfirmation,
  context: {
    userPermissionLevel: NonNullable<ChatContext["userPermissionLevel"]>;
    sharedPlace?: SharedPlace | undefined;
    actor: ConversationMessageActor | null;
    interfaceType?: string;
    interfaceId?: string | undefined;
    channelId?: string | undefined;
  },
): boolean {
  const acting = actingLevelOf(context);
  const requesterActorKey = pendingConfirmation.requester.actorKey;
  if (isPeerMessageTool(pendingConfirmation.toolName)) {
    const origin = pendingConfirmation.requester.peerOrigin;
    if (
      !requesterActorKey ||
      !isPeerReviewer(context.actor) ||
      !origin ||
      context.actor?.interfaceType !== origin.interfaceType ||
      context.interfaceType !== origin.interfaceType ||
      context.interfaceId !== origin.interfaceId ||
      context.channelId !== origin.channelId ||
      (context.sharedPlace !== undefined) !== origin.shared ||
      context.sharedPlace?.groupId !== origin.groupId ||
      !PermissionService.hasPermission(
        context.userPermissionLevel,
        pendingConfirmation.requester.shownAt,
      )
    )
      return false;
  } else if (acting === "admin") return true;

  if (requesterActorKey) {
    const callerActorKey = actorKey(context.actor);
    if (callerActorKey !== requesterActorKey) return false;
  }

  return PermissionService.hasPermission(
    acting,
    pendingConfirmation.requester.userPermissionLevel,
  );
}

/** Whether an action waits because this actor asked for it. */
export function askedFor(
  { requester }: RuntimePendingConfirmation,
  actor: ConversationMessageActor | null,
): boolean {
  return (
    requester.actorKey === undefined || requester.actorKey === actorKey(actor)
  );
}

/**
 * Build the confirmation context for a caller, filling transport fields
 * from the machine's previous context. Returns null when the caller did
 * not state its permission level.
 */
export function resolveConfirmationContext(
  context: ChatContext | undefined,
  previousContext: AgentMachineContext,
): ConfirmationContext | null {
  if (!context?.userPermissionLevel) return null;

  return {
    ...(context.forPlaybook === true ? { forPlaybook: true } : {}),
    interfaceType: context.interfaceType ?? previousContext.interfaceType,
    interfaceId: context.interfaceId ?? previousContext.interfaceId,
    channelId: context.channelId ?? previousContext.channelId,
    channelName: context.channelName ?? previousContext.channelName,
    ...turnLevels(context),
    isAnchor: context.isAnchor ?? false,
    actor: context.actor ?? null,
    source: context.source ?? null,
  };
}

function expiredResponse(): AgentResponse {
  return {
    text: "That approval has expired. Please request the action again.",
    approvalState: "expired",
    usage: emptyUsage,
  };
}

export class ConfirmationCoordinator {
  private readonly approvalTtlMs: number;
  private readonly actors: {
    peek(conversationId: string): ConversationActor | undefined;
    scheduleEviction(conversationId: string): void;
  };
  private readonly persistCancelledAction: (
    conversationId: string,
    response: AgentResponse,
    context: ConfirmationContext,
    groupRecordsOf?: readonly string[],
  ) => Promise<void>;

  constructor(
    actors: {
      peek(conversationId: string): ConversationActor | undefined;
      scheduleEviction(conversationId: string): void;
    },
    persistCancelledAction: (
      conversationId: string,
      response: AgentResponse,
      context: ConfirmationContext,
      groupRecordsOf?: readonly string[],
    ) => Promise<void>,
    approvalTtlMs?: number,
  ) {
    this.approvalTtlMs = approvalTtlMs ?? APPROVAL_LIFETIME_MS;
    this.actors = actors;
    this.persistCancelledAction = persistCancelledAction;
  }

  /** Never let a message or the resolution of a sibling extend an approval. */
  public remainingLifetime(actor: ConversationActor): number {
    const ttl = this.approvalTtlMs;
    const now = Date.now();
    return actor
      .getSnapshot()
      .context.pendingConfirmations.reduce(
        (remaining, action) =>
          Math.min(remaining, action.requestedAt + ttl - now),
        Infinity,
      );
  }

  /**
   * Runs inside the conversation queue, before interpreting a click or a
   * reply. A request shown when the place was held to a higher level expires
   * too: its outcome would show what not everyone there may see any more. So
   * does one that may show a group's own records, unless `place` still says
   * only the asker reads along. Without a place, only age counts.
   */
  public async expire(
    actor: ConversationActor,
    place?: Pick<ChatContext, "audience" | "onlyAskerReads">,
  ): Promise<void> {
    const audience = place?.audience;
    const othersRead = place !== undefined && !turnLevels(place).groupReads;
    const ttl = this.approvalTtlMs;
    const snapshot = actor.getSnapshot();
    if (!snapshot.matches("awaitingConfirmation")) return;
    const context = snapshot.context;
    const cutoff = Date.now() - ttl;
    const expired = context.pendingConfirmations.filter(
      (action) =>
        action.requestedAt <= cutoff ||
        (othersRead && Boolean(action.requester.groupRecordsOf?.length)) ||
        (audience !== undefined &&
          !PermissionService.hasPermission(
            audience.permissionLevel,
            action.requester.shownAt,
          )),
    );
    if (!expired.length) return;

    // Expiration isn't a caller's decision: keep the conversation's routing
    // and never send the previous action's arguments back to a late caller.
    actor.send({ type: "EXPIRE", ids: expired.map(({ id }) => id) });
    const cards = expired.flatMap(
      (action) => buildCancelledResponse(action).cards ?? [],
    );
    await this.persistCancelledAction(
      context.conversationId,
      { ...expiredResponse(), cards },
      context,
      expired.flatMap(({ requester }) => requester.groupRecordsOf ?? []),
    );
  }

  /** A bare yes must not be silently redirected to a younger sibling. */
  public expiredReply(actor: ConversationActor): AgentResponse | undefined {
    return actor.getSnapshot().context.expiredApprovalIds.length > 0
      ? expiredResponse()
      : undefined;
  }

  /**
   * Confirm or cancel a pending action addressed by approval id,
   * validating existence, caller context, and authorization.
   */
  public async run(
    conversationId: string,
    confirmed: boolean,
    approvalId: string,
    context: ChatContext | undefined,
    signal?: AbortSignal,
  ): Promise<AgentTurnResponse> {
    signal?.throwIfAborted();
    const actor = this.actors.peek(conversationId);
    if (!actor) {
      return {
        text: "No pending action to confirm.",
        approvalState: "expired",
        usage: emptyUsage,
      };
    }

    await this.expire(actor, context ?? {});
    const snapshotBeforeConfirm = actor.getSnapshot();
    if (snapshotBeforeConfirm.context.expiredApprovalIds.includes(approvalId))
      return expiredResponse();

    if (!snapshotBeforeConfirm.matches("awaitingConfirmation")) {
      return {
        text: "No pending action to confirm.",
        approvalState: "expired",
        usage: emptyUsage,
      };
    }

    const pendingConfirmation =
      snapshotBeforeConfirm.context.pendingConfirmations.find(
        (confirmation) => confirmation.id === approvalId,
      ) ?? null;
    if (!pendingConfirmation) {
      return {
        text: `No pending action matches approval id '${approvalId}'.`,
        approvalState: "expired",
        usage: emptyUsage,
      };
    }

    const confirmationContext = resolveConfirmationContext(
      context,
      snapshotBeforeConfirm.context,
    );
    if (!confirmationContext) {
      return {
        text: "Confirmation requires caller context.",
        approvalState: "waiting",
        usage: emptyUsage,
      };
    }

    // A different transport must not borrow routing fields from the last
    // turn to authorize delivery. Compare the caller's own routing data.
    const peer = isPeerMessageTool(pendingConfirmation.toolName);
    if (
      !canConfirmPendingAction(
        pendingConfirmation,
        peer
          ? {
              ...confirmationContext,
              interfaceType: context?.interfaceType ?? "",
              interfaceId: context?.interfaceId,
              channelId: context?.channelId,
            }
          : confirmationContext,
      )
    ) {
      return {
        text: "You are not authorized to confirm this pending action.",
        approvalState: "waiting",
        pendingConfirmations:
          snapshotBeforeConfirm.context.pendingConfirmations.filter(
            (item) => !isPeerMessageTool(item.toolName),
          ),
        usage: emptyUsage,
      };
    }

    if (
      confirmed &&
      confirmationContext.forPlaybook &&
      !pendingConfirmation.playbookStep
    ) {
      return {
        text: "This approval has no guide action. Review the pending action again.",
        approvalState: "waiting",
        usage: emptyUsage,
      };
    }

    return this.resolve(
      conversationId,
      actor,
      pendingConfirmation,
      confirmed,
      confirmationContext,
      signal,
    );
  }

  /**
   * Drive the machine through CONFIRM/CANCEL and wait until this
   * confirmation has left the pending set.
   */
  public async resolve(
    conversationId: string,
    actor: ConversationActor,
    pendingConfirmation: RuntimePendingConfirmation,
    confirmed: boolean,
    confirmationContext: ConfirmationContext,
    signal?: AbortSignal,
  ): Promise<AgentTurnResponse> {
    signal?.throwIfAborted();
    try {
      const event = {
        approvalId: pendingConfirmation.id,
        interfaceType: confirmationContext.interfaceType,
        interfaceId: confirmationContext.interfaceId,
        channelId: confirmationContext.channelId,
        channelName: confirmationContext.channelName,
        userPermissionLevel: confirmationContext.userPermissionLevel,
        sharedPlace: confirmationContext.sharedPlace,
        groupReads: confirmationContext.groupReads,
        isAnchor: confirmationContext.isAnchor,
        actor: confirmationContext.actor,
        source: confirmationContext.source,
        ...(signal ? { signal } : {}),
      };
      if (confirmed) {
        // Saving another expired card may have awaited storage. Check the
        // selected action at dispatch too, not just when the call was queued.
        if (
          pendingConfirmation.requestedAt + this.approvalTtlMs <=
          Date.now()
        ) {
          await this.expire(actor);
          return expiredResponse();
        }
        actor.send({
          type: "CONFIRM",
          ...event,
          forPlaybook: confirmationContext.forPlaybook === true,
        });
      } else {
        actor.send({ type: "CANCEL", ...event });
      }

      const snapshot = await waitFor(
        actor,
        (s) =>
          (s.matches("idle") || s.matches("awaitingConfirmation")) &&
          !s.context.pendingConfirmations.some(
            (confirmation) => confirmation.id === pendingConfirmation.id,
          ),
      );
      if (confirmed) signal?.throwIfAborted();

      const response = snapshot.context.response ?? {
        text: "Action completed.",
        usage: emptyUsage,
      };
      if (!confirmed) {
        // Cancellation has already left the pending set, so its durable
        // terminal card must drain even if the requesting client disconnects.
        await this.persistCancelledAction(
          conversationId,
          response,
          confirmationContext,
          pendingConfirmation.requester.groupRecordsOf,
        );
        signal?.throwIfAborted();
      }
      return response;
    } finally {
      this.actors.scheduleEviction(conversationId);
    }
  }
}
