import type { AgentResponse } from "@brains/contracts";
import {
  interfaceRuntime,
  withMessageTransport,
  type JobProgressEvent,
  type MessageInterfaceOutput,
  type MessageTransport,
  type MessageTransportEdit,
  type MessageTransportSend,
  type ToolStatusUpdate,
} from "@brains/sdk/internal/interface-runtime";
import { buildProgressCard } from "./chat-cards";
import { toPlatformPostOutput } from "./chat-output";
import { parseChatPlatform, toPlatformText } from "./chat-platform";
import { postToThread } from "./chat-post";
import {
  CHAT_INTERFACE_ID,
  sendWithId,
  type ChatInterfaceDefinition,
  type ChatSlotContext,
} from "./chat-state";
import { isEnabledChatPlatform } from "./chat-turn-controller";

/**
 * How chat posts, edits and renders what the runtime coordinates: replies
 * and progress as platform cards or text chunks, in the thread they belong
 * to, and job and tool events of either platform routed as chat's own.
 */
export function withChatTransport(
  chat: ChatInterfaceDefinition,
): ChatInterfaceDefinition {
  return withMessageTransport(
    chat,
    (context: ChatSlotContext): MessageTransport => {
      const { state } = context;
      const config = state.effective;
      const runtime = interfaceRuntime(context);
      const { logger } = runtime;
      return {
        send: ({ channelId, message }: MessageTransportSend): void => {
          const thread = state.threadRegistry.get(channelId);
          if (!thread) return;
          postToThread(thread, channelId, message).catch((error: unknown) =>
            logger.error("Failed to send chat message", { error, channelId }),
          );
        },
        sendWithId: (request) => sendWithId(state, request),
        edit: async ({
          channelId,
          messageId,
          message,
        }: MessageTransportEdit): Promise<boolean> => {
          const sent = state.threadRegistry.getMessage(channelId, messageId);
          // A thread that was forgotten and found again has none of the
          // messages sent there, but its platform still has them.
          const thread = sent ? undefined : state.threadRegistry.get(channelId);
          if (!sent && !thread) return false;
          const output =
            toPlatformPostOutput(channelId, message) ??
            toPlatformText(
              channelId,
              typeof message === "string" ? message : "",
            );
          try {
            if (!sent) {
              await thread?.adapter.editMessage(thread.id, messageId, output);
              return true;
            }
            const edited = await sent.edit(output);
            if (channelId) state.threadRegistry.trackMessage(channelId, edited);
            return true;
          } catch {
            // The platform rejected the edit. The boolean is the contract
            // here; callers retry or fall back rather than inspect a reason.
            return false;
          }
        },
        formatProgress: (event: JobProgressEvent): MessageInterfaceOutput =>
          buildProgressCard(event),
        formatCompletion: (event: JobProgressEvent): MessageInterfaceOutput =>
          buildProgressCard(event),
        progressEvent: async (event, next): Promise<void> => {
          const interfaceType = event.metadata.interfaceType;
          let routedEvent = event;
          if (interfaceType && interfaceType !== CHAT_INTERFACE_ID) {
            if (!isEnabledChatPlatform(config, interfaceType)) return;
            routedEvent = {
              ...event,
              metadata: {
                ...event.metadata,
                interfaceType: CHAT_INTERFACE_ID,
              },
            };
          }

          // Only the end of a job is worth finding a forgotten thread for.
          const { channelId } = routedEvent.metadata;
          const ended =
            routedEvent.status === "completed" ||
            routedEvent.status === "failed";
          const thread =
            channelId && interfaceType && ended
              ? await state.findThread(channelId)
              : state.threadRegistry.get(channelId ?? null);
          if (
            thread &&
            !(await state.progressPlaces.mayPost(routedEvent, thread))
          ) {
            if (ended)
              await state.responseCoordinator.holdBackJob(
                routedEvent.id,
                thread,
              );
            return;
          }
          await next(routedEvent);
          await state.responseCoordinator.deliverCompletedJobArtifacts(
            routedEvent,
          );
        },
        toolActivity: async (event, next): Promise<void> => {
          if (event.interfaceType === CHAT_INTERFACE_ID) {
            await next(event);
            return;
          }
          if (!isEnabledChatPlatform(config, event.interfaceType)) return;

          await next({ ...event, interfaceType: CHAT_INTERFACE_ID });
        },
        toolStatus: async (update: ToolStatusUpdate): Promise<void> => {
          if (update.interfaceType !== CHAT_INTERFACE_ID || !update.channelId)
            return;
          const platform = parseChatPlatform(update.channelId);
          // In a room each status is a message to everyone, and stays one. The
          // brain is seen typing, and its answer says what came of it.
          if (platform === "matrix") return;
          const isSlack = platform === "slack";
          const isActiveSlackConfirmation =
            isSlack &&
            state.responseCoordinator.isActiveSlackConfirmation(
              update.conversationId,
            );
          const isCompactedApprovalStatus =
            isSlack &&
            state.compactingSlackApprovals.has(
              toolOf(update.conversationId, update.toolName),
            );
          if (
            isCompactedApprovalStatus ||
            isActiveSlackConfirmation ||
            (isSlack && update.state === "completed")
          ) {
            await state.toolStatusMessenger.dismiss(update);
            return;
          }
          await state.toolStatusMessenger.handle(update);
        },
        agentResponseToolStatuses: async (
          response: Pick<AgentResponse, "cards" | "pendingConfirmations">,
          conversationId: string,
          next: () => Promise<void>,
        ): Promise<void> => {
          const toolNames = new Set([
            ...(response.pendingConfirmations ?? []).map(
              (confirmation) => confirmation.toolName,
            ),
            ...(response.cards ?? [])
              .filter((card) => card.kind === "tool-approval")
              .map((card) => card.toolName),
          ]);
          const ended = conversationId.startsWith("slack-")
            ? [...toolNames].map((toolName) =>
                state.compactingSlackApprovals.begin(
                  toolOf(conversationId, toolName),
                ),
              )
            : [];
          try {
            await next();
          } finally {
            ended.forEach((end) => end());
          }
        },
      };
    },
  );
}

/** A tool in a conversation, whichever call of it: approvals go by the name. */
function toolOf(conversationId: string, toolName: string): string {
  return `${conversationId}:${toolName}`;
}
