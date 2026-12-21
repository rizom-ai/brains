import { useEffect, useState } from "react";
import type { ChatSession } from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
import { studioPrincipalId } from "./ui-utils";

// Per-account browser preferences only. No prompts, titles, files or tool data.
const marksSchema = z.object({
  since: z.number(),
  pins: z.array(z.string()),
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
  return { since: Date.now(), pins: [], read: [] };
}
export interface ChatMarks {
  pins: readonly string[];
  isUnread: (session: ChatSession) => boolean;
  togglePin: (id: string) => void;
  markRead: (session: ChatSession) => void;
}
export function useChatMarks(basePath: string): ChatMarks {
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
  const read = new Map(marks.read);
  return {
    pins: marks.pins,
    isUnread: (session): boolean => {
      const seen = read.get(session.id);
      return (
        Date.parse(session.lastActiveAt) >
        (seen ? Date.parse(seen) : marks.since)
      );
    },
    togglePin: (id): void => {
      setMarks((previous) => ({
        ...previous,
        pins: previous.pins.includes(id)
          ? previous.pins.filter((pin) => pin !== id)
          : [id, ...previous.pins],
      }));
    },
    markRead: (session): void => {
      setMarks((previous) => {
        if (
          previous.read.some(
            ([id, time]) => id === session.id && time === session.lastActiveAt,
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
