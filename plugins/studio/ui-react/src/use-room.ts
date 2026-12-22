import type {
  RoomMessageView,
  RoomPageView,
  RoomSendInput,
} from "@brains/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StudioApi } from "./api";

/** What a person says: the text, who it is meant for and what it answers. */
export type RoomDraft = Pick<RoomSendInput, "text" | "mentions" | "replyTo">;

/** A message of the person's that the room does not show yet. */
export interface OutgoingMessage extends RoomDraft {
  sendId: string;
  state: "sending" | "sent" | "failed";
  /** The room's own id for it, once it was sent. */
  messageId?: string | undefined;
}

export interface OpenRoom {
  /** Oldest first; nothing before the room was first read. */
  messages: RoomMessageView[] | undefined;
  outgoing: OutgoingMessage[];
  hasOlder: boolean;
  readingOlder: boolean;
  /** Whether the room could not be reached the last time. */
  away: boolean;
  readOlder: () => void;
  send: (draft: RoomDraft) => void;
  /** Send again what failed; it still arrives once. */
  retry: (sendId: string) => void;
}

const RETRY_MS = 3_000;

type RoomApi = Pick<StudioApi, "readRoom" | "waitForRoom" | "sendToRoom">;

/** Read a room, follow it while it is open, and write in it. */
export function useRoom(
  api: RoomApi,
  roomId: string,
  retryMs: number = RETRY_MS,
): OpenRoom {
  const [messages, setMessages] = useState<RoomMessageView[]>();
  const [before, setBefore] = useState<string>();
  const [outgoing, setOutgoing] = useState<OutgoingMessage[]>([]);
  const [readingOlder, setReadingOlder] = useState(false);
  const [away, setAway] = useState(false);
  /** The newest page read so far. */
  const known = useRef<ReadonlySet<string>>(new Set());

  const take = useCallback((page: RoomPageView): void => {
    // Without a message in common, some in between are missing: start again
    // from this page, which says where the room goes on before it.
    const isNext = page.messages.some(({ id }) => known.current.has(id));
    if (!isNext) setBefore(page.before);
    setMessages((shown) => merged(isNext && shown ? shown : [], page.messages));
    known.current = new Set(page.messages.map(({ id }) => id));
    const arrived = new Set(page.messages.map(({ id }) => id));
    setOutgoing((waiting) =>
      waiting.filter(({ messageId }) => !messageId || !arrived.has(messageId)),
    );
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const follow = async (seen?: string): Promise<void> => {
      const next = await api.waitForRoom(roomId, seen, signal);
      // Asked before reading, so nothing is missed between the two.
      if (next !== seen) take(await api.readRoom(roomId, {}, signal));
      setAway(false);
      return follow(next);
    };
    let retry: ReturnType<typeof setTimeout> | undefined;
    const keepFollowing = async (): Promise<void> => {
      try {
        await follow();
      } catch {
        if (signal.aborted) return;
        setAway(true);
        retry = setTimeout(() => void keepFollowing(), retryMs);
      }
    };
    void keepFollowing();
    return (): void => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [api, roomId, retryMs, take]);

  const deliver = useCallback(
    async (sendId: string, draft: RoomDraft): Promise<void> => {
      const update = (change: Partial<OutgoingMessage>): void =>
        setOutgoing((waiting) =>
          waiting.map((one) =>
            one.sendId === sendId ? { ...one, ...change } : one,
          ),
        );
      update({ state: "sending" });
      try {
        const messageId = await api.sendToRoom({
          roomId,
          sendId,
          ...draft,
        });
        update({ state: "sent", messageId });
        take(await api.readRoom(roomId, {}));
      } catch {
        // Not sent, whatever the reason: the message says so and stays, to be
        // tried again. Once sent, only reading failed, which the room shows.
        setOutgoing((waiting) =>
          waiting.map((one) =>
            one.sendId === sendId && one.state === "sending"
              ? { ...one, state: "failed" }
              : one,
          ),
        );
      }
    },
    [api, roomId, take],
  );

  return {
    messages,
    outgoing,
    hasOlder: before !== undefined,
    readingOlder,
    away,
    readOlder: (): void => {
      if (before === undefined || readingOlder) return;
      setReadingOlder(true);
      api
        .readRoom(roomId, { before })
        .then((page) => {
          setMessages((shown) => merged(page.messages, shown ?? []));
          setBefore(page.before);
        })
        .catch(() => setAway(true))
        .finally(() => setReadingOlder(false));
    },
    send: (draft): void => {
      const sendId = crypto.randomUUID();
      setOutgoing((waiting) => [
        ...waiting,
        { ...draft, sendId, state: "sending" },
      ]);
      void deliver(sendId, draft);
    },
    retry: (sendId): void => {
      const message = outgoing.find((one) => one.sendId === sendId);
      if (!message) return;
      const { text, mentions, replyTo } = message;
      void deliver(sendId, { text, mentions, replyTo });
    },
  };
}

/** Both, in order; a message in both is shown as the later one has it. */
function merged(
  earlier: RoomMessageView[],
  later: RoomMessageView[],
): RoomMessageView[] {
  const inLater = new Set(later.map(({ id }) => id));
  return [...earlier.filter(({ id }) => !inLater.has(id)), ...later];
}
