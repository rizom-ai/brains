import type { ChatClient } from "@brains/contracts/chat";
import { useMemo, useSyncExternalStore } from "react";
import type { EntityDetail } from "./api";
import { CanvasSession } from "./chat-canvas-session";
import { useStudioApi } from "./studio-api-context";

export interface ChatCanvas {
  canvas: CanvasSession;
  canvasOpen: boolean;
  /** It holds edits that leaving could lose. */
  dirtyCanvas: boolean;
}

/** The canvas of the open conversation: one session for each, and its state. */
export function useChatCanvas(input: {
  chatClient: ChatClient;
  principal: string | undefined;
  session: string | null;
}): ChatCanvas {
  const { chatClient, principal, session } = input;
  const api = useStudioApi();
  const canvas = useMemo(
    () =>
      new CanvasSession(
        principal && session
          ? {
              expectedUserId: principal,
              session,
              sync: chatClient.syncCanvas,
              load: (type, id): Promise<EntityDetail> =>
                api.fetchEntity(type, id),
            }
          : undefined,
      ),
    [principal, session, chatClient, api],
  );
  const canvasOpen = useSyncExternalStore(canvas.subscribe, canvas.hasDocument);
  const dirtyCanvas = useSyncExternalStore(canvas.subscribe, canvas.atRisk);
  return { canvas, canvasOpen, dirtyCanvas };
}
