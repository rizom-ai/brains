import { useEffect, useState, useMemo, useCallback } from "react";
import type {
  ChatClient,
  ChatContinuityRequest,
  ChatSession,
} from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
import { ChatRecovery } from "./chat-recovery";
import { studioPrincipalId } from "./ui-utils";

// Per-account browser preferences only. No prompts, titles, files or tool data.
const marksSchema = z.object({
  since: z.number(),
  pins: z.array(z.string()),
  bookmarks: z.array(z.tuple([z.string(), z.string()])).default([]),
  read: z.array(z.tuple([z.string(), z.string()])),
});
type Marks = z.output<typeof marksSchema>;
function load(key: string | null): Marks {
  if (key)
    try {
      const result = marksSchema.safeParse(
        JSON.parse(window.localStorage.getItem(key) ?? "null"),
      );
      if (result.success) return result.data;
    } catch {
      /* Private browsing may disable storage. */
    }
  return { since: Date.now(), pins: [], read: [], bookmarks: [] };
}
export interface ChatMarks {
  pins: readonly string[];
  bookmarks: readonly [string, string][];
  toggleBookmark: (conversationId: string, messageId: string) => void;
  isUnread: (session: ChatSession) => boolean;
  togglePin: (id: string) => void;
  markRead: (session: ChatSession) => void;
}
export function useChatMarks(
  basePath: string,
  sync?: ChatClient["syncChat"],
): ChatMarks {
  const principal = studioPrincipalId();
  const key = principal
    ? `studio.chat.marks:${JSON.stringify([basePath, principal])}`
    : null;
  const [owner, setOwner] = useState(key);
  const [marks, setMarks] = useState(() => load(key));
  if (owner !== key) {
    setOwner(key);
    setMarks(load(key));
  }
  useEffect(() => {
    if (!key) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(marks));
    } catch {
      /* Keep in-memory marks. */
    }
  }, [key, marks]);
  const writer = useMemo(
    () => ({
      key,
      active: false,
      busy: false,
      retry: new ChatRecovery(),
      queue: new Array<Omit<ChatContinuityRequest, "expectedUserId">>(),
    }),
    [key],
  );
  const refresh = useCallback(
    async (
      change?: Omit<ChatContinuityRequest, "expectedUserId">,
    ): Promise<void> => {
      const mounted = (): boolean => writer.active;
      if (!principal || !sync || !mounted()) return;
      if (change) writer.queue.push(change);
      if (writer.busy) return;
      writer.busy = true;
      try {
        do {
          const first = writer.queue[0];
          const {
            since,
            pins,
            read,
            bookmarks = [],
          } = await sync({
            ...first,
            expectedUserId: principal,
          });
          if (!mounted()) return;
          writer.retry.reset();
          if (first) writer.queue.shift();
          if (!writer.queue.length) setMarks({ since, pins, read, bookmarks });
        } while (writer.queue.length);
      } catch (cause) {
        // Retain pending marks locally. Only retry for the mounted account.
        if (mounted()) writer.retry.schedule(cause, () => void refresh());
      } finally {
        writer.busy = false;
      }
    },
    [principal, sync, writer],
  );
  useEffect(() => {
    if (!writer.key || !sync) return;
    writer.active = true;
    const retry = writer.retry;
    const loadRemote = (): void => {
      retry.reset();
      void refresh();
    };
    loadRemote();
    window.addEventListener("focus", loadRemote);
    window.addEventListener("online", loadRemote);
    return (): void => {
      writer.active = false;
      retry.reset();
      window.removeEventListener("focus", loadRemote);
      window.removeEventListener("online", loadRemote);
    };
  }, [writer, sync, refresh]);
  const read = new Map(marks.read);
  return {
    pins: marks.pins,
    bookmarks: marks.bookmarks,
    toggleBookmark: (conversationId, messageId): void => {
      const rest = marks.bookmarks.filter(
        ([thread, id]) => thread !== conversationId || id !== messageId,
      );
      const saved = rest.length === marks.bookmarks.length;
      if (saved) rest.unshift([conversationId, messageId]);
      setMarks((previous) => ({ ...previous, bookmarks: rest.slice(0, 500) }));
      void refresh({ bookmark: { conversationId, messageId, saved } });
    },
    isUnread: (session): boolean => {
      const seen = read.get(session.id);
      return (
        Date.parse(session.lastActiveAt) >
        (seen ? Date.parse(seen) : marks.since)
      );
    },
    togglePin: (id): void => {
      void refresh({
        pin: { id, pinned: !marks.pins.includes(id) },
      });
      setMarks((previous) => ({
        ...previous,
        pins: previous.pins.includes(id)
          ? previous.pins.filter((pin) => pin !== id)
          : [id, ...previous.pins],
      }));
    },
    markRead: (session): void => {
      void refresh({
        read: { id: session.id, at: session.lastActiveAt },
      });
      setMarks((previous) => {
        if (
          previous.read.some(
            ([id, time]) =>
              id === session.id &&
              Date.parse(time) >= Date.parse(session.lastActiveAt),
          )
        )
          return previous;
        const read = previous.read
          .filter(([id]) => id !== session.id)
          .slice(-499);
        read.push([session.id, session.lastActiveAt]);
        return { ...previous, read };
      });
    },
  };
}
