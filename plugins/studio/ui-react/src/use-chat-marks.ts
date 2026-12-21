import { useEffect, useState, useRef, useCallback } from "react";
import type {
  ChatClient,
  ChatContinuityRequest,
  ChatSession,
} from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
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
  const [marks, setMarks] = useState(() => load(key));
  useEffect(() => {
    if (!key) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(marks));
    } catch {
      /* Keep in-memory marks. */
    }
  }, [key, marks]);
  const queue = useRef<Omit<ChatContinuityRequest, "expectedUserId">[]>([]);
  const busy = useRef(false);
  const refresh = useCallback(
    async (
      change?: Omit<ChatContinuityRequest, "expectedUserId">,
    ): Promise<void> => {
      if (!principal || !sync) return;
      if (change) queue.current.push(change);
      if (busy.current) return;
      busy.current = true;
      try {
        do {
          const first = queue.current[0];
          const {
            since,
            pins,
            read,
            bookmarks = [],
          } = await sync({
            ...first,
            expectedUserId: principal,
          });
          if (first) queue.current.shift();
          if (!queue.current.length) setMarks({ since, pins, read, bookmarks });
        } while (queue.current.length);
      } catch {
        /* Local marks remain usable. Retry pending changes on focus. */
      } finally {
        busy.current = false;
      }
    },
    [principal, sync],
  );
  useEffect(() => {
    if (!key || !sync) return;
    const loadRemote = (): void => {
      void refresh();
    };
    loadRemote();
    window.addEventListener("focus", loadRemote);
    return (): void => window.removeEventListener("focus", loadRemote);
  }, [key, sync, refresh]);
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
