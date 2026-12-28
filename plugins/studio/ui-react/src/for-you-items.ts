import type { Room, RoomPerson } from "@brains/contracts";
import type { ChatSession } from "@brains/contracts/chat";
import { studioWorkspacePath } from "../../src/studio-paths";
import {
  studioChatWorkspacePath,
  studioRoomPath,
} from "../../src/chat-workspace";
import { askKey, isQuestion, keptAsks } from "../../src/room-asks";
import type { PlanView } from "../../src/room-plan-contract";
import { getStudioRouterBasePath } from "./studio-router";

/** A promise of theirs on the Board that needs them. */
export interface Commitment {
  id: string;
  title: string;
  project: string;
  updated: string;
  url: string;
}

export interface ForYouItem {
  key: string;
  title: string;
  detail: string;
  url: string;
  at: number;
  /** Whose face goes with it; the first letter of the title otherwise. */
  person?: RoomPerson | undefined;
  /** One that ends when it is handled where it leads, not by a mark. */
  endsByItself?: boolean;
}

/** Where a link opens the private panel of a room at once. */
export const ASK_HASH = "#ask";

/**
 * Everything that waits for them, once: what must be decided first, then
 * what people asked, then what they promised, each newest first.
 */
export function forYouItems({
  rooms,
  plan,
  approvals,
  commitments,
  isMuted,
}: {
  rooms: Room[];
  plan: PlanView | undefined;
  approvals: Pick<ChatSession, "id" | "title" | "lastActiveAt">[];
  commitments: Commitment[];
  isMuted: (room: Room) => boolean;
}): ForYouItem[] {
  const heard = new Map(
    rooms.filter((room) => !isMuted(room)).map((room) => [room.id, room]),
  );
  const done = new Set(plan?.done);
  const decisions = approvals.map((session): ForYouItem => ({
    key: `approval:${session.id}`,
    title: session.title || "Untitled conversation",
    detail: "The brain waits for your approval",
    url: studioChatWorkspacePath("", session.id),
    at: Date.parse(session.lastActiveAt) || 0,
    endsByItself: true,
  }));
  const asks = keptAsks(plan?.asks ?? [], rooms).flatMap(
    (ask): ForYouItem[] => {
      const room = heard.get(ask.roomId);
      if (!room) return [];
      const person = room.people.find(({ id }) => id === ask.from);
      const words = room.recent?.find(({ id }) => id === ask.id)?.preview;
      const what = words && isQuestion(words) ? "asked you" : "mentioned you";
      const where = room.kind === "person" ? "" : ` · ${room.name}`;
      return [
        {
          key: askKey(ask),
          title: `${person?.name.split(" ")[0] ?? "Someone"} ${what}${where}`,
          detail:
            words !== undefined && words !== "" ? words : "Open the message",
          url: studioRoomPath(room.id, ask.id),
          at: ask.sentAt,
          person: person ?? { id: ask.from, name: "Someone" },
        },
      ];
    },
  );
  const promises = commitments.map((card): ForYouItem => ({
    // A change to the card makes it news again.
    key: `commitment:${card.id}@${card.updated}`,
    title: card.title,
    detail: `Your commitment · ${card.project}`,
    url: card.url,
    at: Date.parse(card.updated) || 0,
  }));
  const matches = (plan?.rules ?? []).flatMap((rule): ForYouItem[] => {
    const room = heard.get(rule.roomId);
    return room && rule.match
      ? [
          {
            key: `match:${rule.id}/${rule.match}`,
            title: `News on “${rule.topic}”`,
            detail: room.name,
            url: studioRoomPath(room.id, rule.match),
            at: 0,
          },
        ]
      : [];
  });
  const answers = (plan?.assignments ?? []).flatMap((id): ForYouItem[] => {
    const room = heard.get(id);
    return room
      ? [
          {
            key: `private:${id}`,
            title: "What you asked privately",
            detail: room.name,
            url: `${studioRoomPath(id)}${ASK_HASH}`,
            at: 0,
            endsByItself: true,
          },
        ]
      : [];
  });
  const replies = (plan?.replies ?? []).flatMap((r): ForYouItem[] => {
    const room = heard.get(r.roomId);
    return room?.directRecipient === r.recipient
      ? [
          {
            key: `reply:${r.roomId}/${r.id}`,
            title: `${room.name} replied`,
            detail: "Open the reply to your request",
            at: r.at,
            url: studioRoomPath(r.roomId, r.id),
          },
        ]
      : [];
  });
  const follow = plan?.monitoring;
  const changes: ForYouItem[] =
    follow?.changed && follow.session && follow.expires > Date.now()
      ? [
          {
            key: `evidence:${follow.id}/${follow.changed}`,
            title: "Project evidence changed",
            detail: follow.requirements?.length
              ? `Recheck requirements ${follow.requirements.join(", ")} in Chat`
              : "Check the requirements again in Chat",
            url: studioChatWorkspacePath("", follow.session),
            at: follow.changed,
          },
        ]
      : [];
  return [
    decisions,
    replies,
    changes,
    asks,
    promises,
    briefing(plan),
    matches,
    answers,
  ]
    .flatMap((items) => [...items].sort((a, b) => b.at - a.at))
    .filter(({ key }) => !done.has(key));
}

/** The latest daily briefing, once there is one. */
function briefing(plan: PlanView | undefined): ForYouItem[] {
  const checks = plan?.monitoring;
  if (!checks?.ready) return [];
  return [
    {
      key: `briefing:${checks.id}@${checks.ready}`,
      title: "Your project briefing is ready",
      detail: "Private, on the Projects page",
      url: studioWorkspacePath(getStudioRouterBasePath(), "studio:projects"),
      at: checks.ready,
    },
  ];
}
