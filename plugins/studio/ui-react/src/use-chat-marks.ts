import { useEffect, useRef, useState } from "react";
import type { ChatClient, ChatSession } from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
import { ChatMarksSender } from "./chat-marks-sender";
import { UnsentMarks, type ChatMark } from "./chat-marks-unsent";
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
  const sender = useRef<ChatMarksSender | null>(null);
  const send = (mark: ChatMark): void => sender.current?.mark(mark);
  useEffect(() => {
    if (!principal || !sync) return;
    const own = new ChatMarksSender({
      owner: principal,
      unsent: new UnsentMarks(basePath, principal),
      sync,
      show: ({ since, pins, read, bookmarks = [] }): void =>
        setMarks({ since, pins, read, bookmarks }),
    });
    sender.current = own;
    own.look();
    window.addEventListener("focus", own.look);
    window.addEventListener("online", own.look);
    return (): void => {
      sender.current = null;
      own.stop();
      window.removeEventListener("focus", own.look);
      window.removeEventListener("online", own.look);
    };
  }, [basePath, principal, sync]);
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
      const at = new Date().toISOString();
      send({ bookmark: { conversationId, messageId, saved, at } });
    },
    isUnread: (session): boolean => {
      const seen = read.get(session.id);
      return (
        Date.parse(session.lastActiveAt) >
        (seen ? Date.parse(seen) : marks.since)
      );
    },
    togglePin: (id): void => {
      const at = new Date().toISOString();
      send({ pin: { id, pinned: !marks.pins.includes(id), at } });
      setMarks((previous) => ({
        ...previous,
        pins: previous.pins.includes(id)
          ? previous.pins.filter((pin) => pin !== id)
          : [id, ...previous.pins],
      }));
    },
    markRead: (session): void => {
      send({ read: { id: session.id, at: session.lastActiveAt } });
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
