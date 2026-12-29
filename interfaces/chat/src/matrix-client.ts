import type { MatrixHistoryClient } from "./matrix-history";

/**
 * What the brain asks of the bot's running Matrix client beyond what the Chat
 * SDK has words for.
 */
export interface MatrixRoomClient extends MatrixHistoryClient {
  sendTyping(
    roomId: string,
    isTyping: boolean,
    timeoutMs: number,
  ): Promise<unknown>;
  leave?(roomId: string): Promise<unknown>;
}

const METHODS = [
  "getJoinedRooms",
  "roomState",
  "sendStateEvent",
  "sendTyping",
] as const satisfies (keyof MatrixRoomClient)[];

function isRoomClient(client: unknown): client is MatrixRoomClient {
  return (
    typeof client === "object" &&
    client !== null &&
    METHODS.every((method) => typeof Reflect.get(client, method) === "function")
  );
}

/** The client of a Matrix adapter, once it runs. */
export function matrixClientOf(adapter: object): MatrixRoomClient | undefined {
  if (!("getClient" in adapter) || typeof adapter.getClient !== "function")
    return undefined;
  const client: unknown = adapter.getClient();
  return isRoomClient(client) ? client : undefined;
}
