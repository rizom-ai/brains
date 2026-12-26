import type { ChatSession } from "@brains/contracts/chat";
import {
  STUDIO_ENTRY_CONTEXT_SOURCE,
  STUDIO_PROJECT_SOURCE,
  projectEntryItem,
  parseStudioEntryContextItemId,
} from "@brains/contracts/studio-entry-context";
import { STUDIO_PAGE_CONTEXT_SOURCE } from "@brains/contracts/studio-page-context";
import { studioEntityPath, studioWorkspacePath } from "../../src/studio-paths";

type Conversation = Pick<
  ChatSession,
  "lastActiveAt" | "contextHandoff" | "shared"
>;

const DAY = 24 * 60 * 60 * 1000;

/** One reason to return, using only visible session data and local drafts. */
export function pickUpNext(
  sessions: readonly ChatSession[],
  hasDraft: (id: string) => boolean,
  isUnread: (session: ChatSession) => boolean,
): { thread: ChatSession; action: string } | undefined {
  const active = sessions.filter((thread) => !thread.archived);
  const approval = active.find((thread) => thread.pendingApprovals);
  if (approval) return { thread: approval, action: "Review a request" };
  const draft = active.find((thread) => hasDraft(thread.id));
  if (draft) return { thread: draft, action: "Finish your draft" };
  const unread = active.find(isUnread);
  if (unread) return { thread: unread, action: "Read what changed" };
  return undefined;
}

/** The calendar day of a moment, where the reader is, as `YYYY-MM-DD`. */
function dayOf(at: number, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Whole days between two calendar days. */
function daysBetween(earlier: string, later: string): number {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / DAY);
}

type DayLabel = "Today" | "Yesterday" | "This week" | "Earlier";

function dayLabel(at: number, now: number, timeZone?: string): DayLabel {
  const ago = daysBetween(dayOf(at, timeZone), dayOf(now, timeZone));
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago < 7) return "This week";
  return "Earlier";
}

/** Conversations by the day they were last active, newest first. */
export function groupConversations<T extends Conversation>(
  sessions: readonly T[],
  now: number,
  timeZone?: string,
): Array<{ label: DayLabel; sessions: T[] }> {
  const newest = [...sessions].sort((a, b) =>
    b.lastActiveAt.localeCompare(a.lastActiveAt),
  );
  return (["Today", "Yesterday", "This week", "Earlier"] as const)
    .map((label) => ({
      label,
      sessions: newest.filter(
        (session) =>
          dayLabel(Date.parse(session.lastActiveAt), now, timeZone) === label,
      ),
    }))
    .filter((group) => group.sessions.length > 0);
}

/** The Studio entry a conversation is about, when it is about one. */
export function conversationEntry(
  session: Conversation,
): { entityType: string; entityId: string; title: string } | null {
  const handoff = session.contextHandoff;
  if (
    !handoff ||
    (handoff.sourceId !== STUDIO_ENTRY_CONTEXT_SOURCE &&
      handoff.sourceId !== STUDIO_PROJECT_SOURCE)
  )
    return null;
  const entry = parseStudioEntryContextItemId(
    handoff.sourceId === STUDIO_PROJECT_SOURCE
      ? (projectEntryItem(handoff.itemId) ?? "")
      : handoff.itemId,
  );
  return entry ? { ...entry, title: handoff.titleSeed } : null;
}

/** What a conversation is about, an entry or a page, and where Studio shows it. */
export function conversationSubject(
  session: Conversation,
  studioBasePath: string,
): { title: string; href: string } | null {
  const entry = conversationEntry(session);
  if (entry)
    return {
      title: entry.title,
      href: studioEntityPath(studioBasePath, entry.entityType, entry.entityId),
    };
  const handoff = session.contextHandoff;
  return handoff?.sourceId === STUDIO_PAGE_CONTEXT_SOURCE
    ? {
        title: handoff.titleSeed,
        href: studioWorkspacePath(studioBasePath, handoff.itemId),
      }
    : null;
}

/** Under a conversation's title: who shares it, its entry, or when it was. */
export function conversationNote(
  conversation: Conversation,
  now: number,
  timeZone?: string,
): { kind: "entry" | "shared" | "time"; text: string } {
  if (conversation.shared) {
    const { owner } = conversation.shared;
    return { kind: "shared", text: owner ? `Shared by ${owner}` : "Shared" };
  }
  const entry = conversationEntry(conversation);
  if (entry) return { kind: "entry", text: entry.title };
  const at = Date.parse(conversation.lastActiveAt);
  if (Number.isNaN(at)) return { kind: "time", text: "" };
  const minutes = Math.floor((now - at) / 60_000);
  const label = dayLabel(at, now, timeZone);
  if (label === "Today") {
    if (minutes < 1) return { kind: "time", text: "Just now" };
    if (minutes < 60)
      return {
        kind: "time",
        text: `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`,
      };
    const hours = Math.floor(minutes / 60);
    return {
      kind: "time",
      text: `${hours} ${hours === 1 ? "hour" : "hours"} ago`,
    };
  }
  if (label === "Yesterday") return { kind: "time", text: "Yesterday" };
  if (label === "This week")
    return {
      kind: "time",
      text: new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        timeZone,
      }).format(at),
    };
  return {
    kind: "time",
    text: new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      timeZone,
    }).format(at),
  };
}
