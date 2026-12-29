import {
  withDaemon,
  type DaemonHealth,
} from "@brains/sdk/internal/interface-runtime";
import {
  CHAT_INTERFACE_ID,
  type ChatInterfaceDefinition,
  type ChatSlotContext,
} from "./chat-state";

/** chat:chat, the Chat SDK app and its gateway and socket listeners. */
export function withChatApp(
  chat: ChatInterfaceDefinition,
): ChatInterfaceDefinition {
  return withDaemon(chat, ({ config, state }: ChatSlotContext) => {
    const discordEnabled = Boolean(config.adapters.discord);
    const slackSocketEnabled = config.adapters.slack?.mode === "socket";
    const hasStaticApp =
      discordEnabled ||
      Boolean(config.adapters.slack ?? config.adapters.matrix);

    return {
      id: CHAT_INTERFACE_ID,
      start: async (): Promise<void> => {
        await state.discord.start();
        await state.connections.start();
        if (!hasStaticApp) return;
        // A platform may be unreachable when the brain starts: a network
        // failure, or a homeserver started beside the brain that comes up
        // after it, as on a first deploy. The app keeps trying instead of
        // staying silent until a restart; health says so meanwhile.
        await state.appStart.start();
        if (state.appStart.status === "failed") {
          throw new Error(
            "Chat cannot start with its current settings; check the platform credentials",
          );
        }
      },
      stop: async (): Promise<void> => {
        state.appStart.stop();
        await state.appStart.settled();
        await state.chatApp.leave();
        await state.connections.stop();
        await state.discord.stop();
        await state.gatewayLoop.stop();
        await state.slackSocketLoop.stop();
        state.threadRegistry.clear();
        state.uploadCoordinator.clear();
        state.responseCoordinator.clear();
        state.progressPlaces.clear();
        state.toolStatusMessenger.clear();
        await state.chatApp.shutdown();
        state.chatAppRunning = false;
      },
      healthCheck: async (): Promise<DaemonHealth> => {
        const healthy =
          state.discord.ready &&
          state.connections.ready() &&
          (!hasStaticApp || state.chatAppRunning) &&
          (!discordEnabled || state.gatewayLoop.isRunning()) &&
          (!slackSocketEnabled || state.slackSocketLoop.isRunning());
        const retrying =
          state.appStart.status === "retrying" ||
          state.connections.retrying() ||
          state.discord.retrying;
        return {
          status: healthy ? "healthy" : "error",
          message: !healthy
            ? retrying
              ? "Chat not connected; retrying"
              : "Chat SDK app stopped"
            : hasStaticApp ||
                state.discord.active ||
                state.effective.adapters.slack ||
                state.effective.adapters.matrix
              ? "Chat SDK app running"
              : "Chat ready for configuration",
          lastCheck: new Date(),
        };
      },
    };
  });
}
