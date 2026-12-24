import { z } from "@brains/utils/zod";
import type { Room, RoomMessageView } from "@brains/contracts";
import type { AccountRoom } from "./account-rooms";
import type { RoomMessage } from "./devices/protocol";
import { messagesOf } from "./room-messages";

/** What the list says of a room without opening it. */
export interface RoomGlimpse {
  recent?: Room["recent"];
  last?: RoomMessageView | undefined;
  unread?: number | undefined;
  /** While something is new: how far they read, and the first new message. */
  readTo?: string | undefined;
  firstNew?: string | undefined;
}

export interface RoomGlimpsesDeps {
  /** The newest messages of a room, newest first. */
  read(matrixUserId: string, roomId: string): Promise<RoomMessage[]>;
  /** How far they read a room, which all their Matrix apps share. */
  readMark(userId: string, roomId: string): Promise<string | undefined>;
  isDoor(matrixUserId: string): boolean;
}

const mentions = z.object({
  "m.mentions": z.object({ user_ids: z.array(z.string()) }),
});
interface Kept {
  recent: NonNullable<Room["recent"]>;
  /** The room's newest event when it was read. */
  newest: string;
  last?: RoomMessageView | undefined;
  /** Newest first; whether it says something to read. */
  events: { id: string; sender: string; isSaid: boolean }[];
  /** They saw everything up to `newest`. */
  isSeen: boolean;
}

/**
 * The newest message of each room of a person, and how many they have not
 * seen. A room is opened again only once something happened in it.
 */
export class RoomGlimpses {
  private readonly deps: RoomGlimpsesDeps;
  /** By account, then by room. */
  private readonly kept = new Map<string, Map<string, Kept>>();

  constructor(deps: RoomGlimpsesDeps) {
    this.deps = deps;
  }

  async of(
    person: { userId: string; matrixUserId: string; accounts: string[] },
    listed: AccountRoom[],
    people: readonly { accounts: string[] }[],
  ): Promise<Map<string, RoomGlimpse>> {
    const { userId, matrixUserId, accounts } = person;
    const before = this.kept.get(matrixUserId);
    // Rooms they are out of are not in the new list.
    const now = new Map<string, Kept>();
    const glimpses = await Promise.all(
      listed.map(async ({ id, newest }): Promise<[string, RoomGlimpse]> => {
        if (!newest) return [id, { unread: 0 }];
        try {
          const known = before?.get(id);
          const kept =
            known?.newest === newest.id
              ? known
              : await this.look(matrixUserId, id, newest.id, people, accounts);
          // A message whose key is on its way is looked at again.
          if (kept.last?.body.kind !== "unreadable") now.set(id, kept);
          const { last, recent } = kept;
          if (kept.isSeen)
            return [id, { last, unread: 0, ...(recent.length && { recent }) }];
          const mark = await this.deps.readMark(userId, id);
          const read = kept.events.findIndex(
            (event) => event.id === mark || accounts.includes(event.sender),
          );
          kept.isSeen = read === 0;
          const since = read < 0 ? kept.events : kept.events.slice(0, read);
          const fresh = since.filter((event) => event.isSaid);
          const readTo = kept.events[read]?.id ?? mark;
          // Further back than was looked, the first one is not known.
          const isKnown = read >= 0 || mark === undefined;
          return [
            id,
            {
              last,
              unread: fresh.length,
              ...(recent.length && {
                recent: recent.map((item) => ({
                  ...item,
                  fresh: fresh.some((e) => e.id === item.id),
                })),
              }),
              ...(fresh.length > 0 && readTo && { readTo }),
              ...(isKnown && { firstNew: fresh.at(-1)?.id }),
            },
          ];
        } catch {
          // Opening the room says why it cannot be reached; it is still
          // worth listing without a glimpse.
          return [id, {}];
        }
      }),
    );
    this.kept.set(matrixUserId, now);
    return new Map(glimpses);
  }

  private async look(
    matrixUserId: string,
    roomId: string,
    newest: string,
    people: readonly { accounts: string[] }[],
    accounts: string[],
  ): Promise<Kept> {
    const page = await this.deps.read(matrixUserId, roomId);
    const views = messagesOf(page, people, this.deps.isDoor);
    const said = new Set(views.map(({ id }) => id));
    const byId = new Map(views.map((view) => [view.id, view]));
    const recent = page
      .slice(0, 20)
      .flatMap(({ eventId: id, content, sender }) => {
        const view = byId.get(id);
        if (
          !view ||
          accounts.includes(sender) ||
          (view.body.kind !== "text" && view.body.kind !== "file")
        )
          return [];
        const preview = (
          view.body.kind === "text" ? view.body.text : view.body.name
        ).slice(0, 240);
        const mentioned =
          mentions
            .safeParse(content)
            .data?.["m.mentions"].user_ids.some((user) =>
              accounts.includes(user),
            ) ?? false;
        return [
          {
            id,
            from: view.from,
            sentAt: view.sentAt,
            preview,
            mentioned,
            fresh: false,
            ...(view.thread && { thread: view.thread }),
          },
        ];
      });
    return {
      recent,
      newest,
      last: views.at(-1),
      events: page.map(({ eventId: id, sender }) => ({
        id,
        sender,
        isSaid: said.has(id),
      })),
      isSeen: false,
    };
  }
}
