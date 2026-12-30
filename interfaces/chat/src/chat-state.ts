import type {
  FirstPartySlotContext,
  MessageTransportSend,
} from "@brains/sdk/internal/interface-runtime";
import type { PluginPackageDefinition } from "@brains/sdk";
import { postToThread } from "./chat-post";
import type { ChatResponseCoordinator } from "./chat-response-coordinator";
import type { ChatSdkAppHost } from "./chat-sdk-app";
import type { MatrixCredentials } from "./chat-sdk";
import type { ChatUploadCoordinator } from "./chat-upload-coordinator";
import type { ChatConfig, chatConfigSchema } from "./config";
import type { DiscordConnection } from "./discord-connection";
import type { DiscordGatewayLoop } from "./discord-gateway-loop";
import type { ChatConnections } from "./owner-chat";
import type { ProgressPlaces } from "./progress-place";
import type { RetryingStart } from "./retrying-start";
import type { RunningCount } from "./running-count";
import type { SlackSocketLoop } from "./slack-socket-loop";
import type { ThreadRegistry } from "./thread-registry";
import type { ToolStatusMessenger } from "./tool-status-messenger";
import type { ChatThread } from "./types";

/** The interface type its progress and tool events are routed to. */
export const CHAT_INTERFACE_ID = "chat";

/** What a running chat interface keeps: the Chat SDK app and what drives it. */
export interface ChatState {
  readonly threadRegistry: ThreadRegistry;
  /** The thread by its id, also when the registry has forgotten it. */
  readonly findThread: (threadId: string) => Promise<ChatThread | undefined>;
  readonly toolStatusMessenger: ToolStatusMessenger;
  /** Tools, by conversation, whose approval Slack is being shown a card of. */
  readonly compactingSlackApprovals: RunningCount;
  readonly uploadCoordinator: ChatUploadCoordinator;
  readonly responseCoordinator: ChatResponseCoordinator;
  /** Whether a job's progress may still be posted where it was started. */
  readonly progressPlaces: ProgressPlaces;
  readonly gatewayLoop: DiscordGatewayLoop;
  readonly discord: DiscordConnection;
  readonly connections: ChatConnections;
  readonly effective: ChatConfig;
  readonly slackSocketLoop: SlackSocketLoop;
  readonly chatApp: ChatSdkAppHost;
  /** The Matrix bot's password, when it comes from the brain's homeserver. */
  readonly matrixCredentials: MatrixCredentials;
  /** Fills in the Matrix bot's password before the app logs in. */
  readonly prepareMatrix: () => Promise<void>;
  /** Starts the configured app, and tries again while a platform is unreachable. */
  readonly appStart: RetryingStart;
  chatAppRunning: boolean;
}

export type ChatSlotContext = FirstPartySlotContext<ChatConfig, ChatState>;

export type ChatInterfaceDefinition = PluginPackageDefinition<
  typeof chatConfigSchema,
  "interface"
>;

/** Send a message to a thread, and the sent message for editing. */
export async function sendWithId(
  state: ChatState,
  { channelId, message }: MessageTransportSend,
): Promise<string | undefined> {
  const thread = state.threadRegistry.get(channelId);
  if (!thread) return undefined;
  const sent = await postToThread(thread, channelId, message, {
    onSent: (posted) => state.threadRegistry.trackMessage(thread.id, posted),
  });
  return sent?.id;
}
