import type {
  RoomEditView,
  RoomMarkEvent,
  RoomMessageView,
  RoomPageView,
  RoomSendInput,
} from "@brains/contracts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StudioRoomsApi } from "./api-rooms";
import { searchHistory } from "./room-history";

/** What a person says: the text, who it is meant for and what it answers. */
export type RoomDraft = Pick<
  RoomSendInput,
  "text" | "mentions" | "replyTo" | "audience" | "thread"
> & {
  /** Sent on its own; the text is its name. */
  file?: File;
};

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
  marks: RoomMarkEvent[];
  acceptedMark: (mark: RoomMarkEvent) => void;
  hasOlder: boolean;
  readingOlder: boolean;
  /** Whether the room could not be reached the last time. */
  away: boolean;
  readOlder: () => void;
  scan: () => void;
  stopScan: () => void;
  scanning: boolean;
  incomplete: boolean;
  send: (draft: RoomDraft) => void;
  /** Send again what failed; it still arrives once. */
  retry: (sendId: string) => void;
}

/** Newest first. Keep an off event so paging back cannot resurrect it. */
export function currentMarks(events: RoomMarkEvent[]): RoomMarkEvent[] {
  const seen = new Set<string>();
  return events.filter((m) => {
    const key = JSON.stringify([m.target, m.symbol, m.from]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Newest first; only the newest edit of a message counts. */
function currentEdits(edits: RoomEditView[]): RoomEditView[] {
  const seen = new Set<string>();
  return edits.filter(({ from, target }) => {
    const key = `${from} ${target}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** An edit from a later page is newer than what a message's own page says. */
function withEdits(
  messages: RoomMessageView[] | undefined,
  edits: RoomEditView[],
): RoomMessageView[] | undefined {
  if (edits.length === 0) return messages;
  return messages?.map((message) => {
    const edit =
      message.body.kind === "text" &&
      edits.find(
        ({ target, from }) => target === message.id && from === message.from,
      );
    return edit
      ? { ...message, body: { kind: "text", text: edit.text, edited: true } }
      : message;
  });
}
const RETRY_MS = 3_000;

type RoomApi = Pick<
  StudioRoomsApi,
  "readRoom" | "waitForRoom" | "sendToRoom" | "sendRoomFile"
>;

/** Read a room, follow it while it is open, and write in it. */
export function useRoom(
  api: RoomApi,
  roomId: string,
  retryMs: number = RETRY_MS,
): OpenRoom {
  const [messages, setMessages] = useState<RoomMessageView[]>();
  const [before, setBefore] = useState<string>();
  const [marks, setMarks] = useState<RoomMarkEvent[]>([]);
  const [edits, setEdits] = useState<RoomEditView[]>([]);
  const [outgoing, setOutgoing] = useState<OutgoingMessage[]>([]);
  const [readingOlder, setReadingOlder] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const history = useRef<AbortController | undefined>(undefined);
  const stopScan = useCallback((): void => {
    history.current?.abort();
    history.current = undefined;
    setReadingOlder(false);
    setScanning(false);
  }, []);
  const [away, setAway] = useState(false);
  /** Settles once everything handed over so far was sent, or failed. */
  const delivered = useRef(Promise.resolve());
  /** The newest page read so far. */
  const known = useRef<ReadonlySet<string>>(new Set());

  const take = useCallback(
    (page: RoomPageView): void => {
      // Without a message in common, some in between are missing: start again
      // from this page, which says where the room goes on before it.
      // So does news of the room itself: messages may have been removed anywhere.
      const isNext =
        page.messages.some(({ id }) => known.current.has(id)) &&
        !page.messages.some(
          ({ id, body }) => body.kind === "note" && !known.current.has(id),
        );
      if (!isNext) {
        stopScan();
        setBefore(page.before);
      }
      setMarks((previous) =>
        currentMarks([...(page.marks ?? []), ...(isNext ? previous : [])]),
      );
      setEdits((previous) =>
        currentEdits([...(page.edits ?? []), ...(isNext ? previous : [])]),
      );
      setMessages((shown) =>
        merged(
          isNext && shown ? shownBefore(shown, page.messages) : [],
          page.messages,
        ),
      );
      known.current = new Set(page.messages.map(({ id }) => id));
      const arrived = new Set(page.messages.map(({ id }) => id));
      setOutgoing((waiting) =>
        waiting.filter(
          ({ messageId }) => !messageId || !arrived.has(messageId),
        ),
      );
    },
    [stopScan],
  );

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
      history.current?.abort();
      clearTimeout(retry);
    };
  }, [api, roomId, retryMs, take]);

  const deliver = useCallback(
    async (sendId: string, { file, ...said }: RoomDraft): Promise<void> => {
      const update = (change: Partial<OutgoingMessage>): void =>
        setOutgoing((waiting) =>
          waiting.map((one) =>
            one.sendId === sendId ? { ...one, ...change } : one,
          ),
        );
      update({ state: "sending" });
      try {
        const messageId = file
          ? await api.sendRoomFile({ roomId, sendId, file })
          : await api.sendToRoom({ roomId, sendId, ...said });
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

  const load = (scan: boolean): void => {
    if (!before || history.current) return;
    const controller = new AbortController();
    history.current = controller;
    const { signal } = controller;
    setReadingOlder(true);
    setScanning(scan);
    setIncomplete(false);
    const read = (cursor: string): Promise<RoomPageView> =>
      api.readRoom(roomId, { before: cursor }, signal);
    const append = (page: RoomPageView): void => {
      if (signal.aborted) return;
      setMessages((shown) => merged(page.messages, shown ?? []));
      setMarks((previous) =>
        currentMarks([...previous, ...(page.marks ?? [])]),
      );
      setEdits((previous) =>
        currentEdits([...previous, ...(page.edits ?? [])]),
      );
      setBefore(page.before);
    };
    const loading = scan
      ? searchHistory(before, read, append, signal)
      : read(before).then((page) => {
          if (page.before === before)
            throw new Error("Room history did not advance");
          append(page);
        });
    void loading
      .catch(() => {
        if (!signal.aborted) setIncomplete(true);
      })
      .finally(() => {
        if (history.current === controller) stopScan();
      });
  };
  return {
    messages: useMemo(() => withEdits(messages, edits), [messages, edits]),
    marks,
    acceptedMark: (mark) =>
      setMarks((previous) => currentMarks([mark, ...previous])),
    outgoing,
    hasOlder: before !== undefined,
    readingOlder,
    away,
    readOlder: () => load(false),
    scan: () => load(true),
    stopScan,
    scanning,
    incomplete,
    send: (draft): void => {
      const sendId = crypto.randomUUID();
      setOutgoing((waiting) => [
        ...waiting,
        { ...draft, sendId, state: "sending" },
      ]);
      // One after the other, so the room has them in the order they were said.
      delivered.current = delivered.current.then(() => deliver(sendId, draft));
    },
    retry: (sendId): void => {
      const message = outgoing.find((one) => one.sendId === sendId);
      if (!message) return;
      const { text, mentions, replyTo, file, audience, thread } = message;
      void deliver(sendId, {
        text,
        ...(audience && { audience }),
        ...(thread && { thread }),
        mentions,
        replyTo,
        ...(file && { file }),
      });
    },
  };
}

/** What was shown from before a page; the rest of it is as the page has it. */
function shownBefore(
  shown: RoomMessageView[],
  page: RoomMessageView[],
): RoomMessageView[] {
  const inPage = new Set(page.map(({ id }) => id));
  const first = shown.findIndex(({ id }) => inPage.has(id));
  return first < 0 ? shown : shown.slice(0, first);
}

/** Both, in order; a message in both is shown as the later one has it. */
function merged(
  earlier: RoomMessageView[],
  later: RoomMessageView[],
): RoomMessageView[] {
  const inLater = new Set(later.map(({ id }) => id));
  return [...earlier.filter(({ id }) => !inLater.has(id)), ...later];
}
