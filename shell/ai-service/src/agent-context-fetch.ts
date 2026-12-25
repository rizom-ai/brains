import type { AgentContextItem, AgentContextRequest } from "@brains/contracts";
import { guestInterfaceType } from "@brains/contracts/chat";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { AgentConfig, ChatContext } from "./agent-types";
import { readForTurn } from "./turn-reads";

export interface AgentContextFetchDeps {
  logger: Logger;
  agentContextProvider: AgentConfig["agentContextProvider"];
}

/**
 * The agent context a turn is given, when a provider supplies it. A guest
 * turn never has any.
 */
export async function fetchAgentContext(
  deps: AgentContextFetchDeps,
  params: {
    phase?: "confirmation";
    confirmedAction?: AgentContextRequest["confirmedAction"];
    conversationId: string;
    message: string;
    interfaceType: string;
    channelId: string | undefined;
    channelName: string;
    userPermissionLevel: ChatContext["userPermissionLevel"];
  },
): Promise<AgentContextItem[] | undefined> {
  const { agentContextProvider } = deps;
  if (params.interfaceType === guestInterfaceType || !agentContextProvider)
    return undefined;

  try {
    return await readForTurn(params.interfaceType, () =>
      agentContextProvider({
        ...(params.phase ? { phase: params.phase } : {}),
        ...(params.confirmedAction && {
          confirmedAction: params.confirmedAction,
        }),
        conversationId: params.conversationId,
        message: params.message,
        interfaceType: params.interfaceType,
        channelId: params.channelId,
        channelName: params.channelName,
        userPermissionLevel: params.userPermissionLevel ?? "public",
      }),
    );
  } catch (error) {
    // Agent context is optional enrichment. A provider that fails leaves the
    // turn without extra context rather than dropping the user's message.
    deps.logger.warn("Agent context provider failed", {
      conversationId: params.conversationId,
      error: getErrorMessage(error),
    });
    return undefined;
  }
}
