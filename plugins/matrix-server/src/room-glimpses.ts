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
  now?(): number;
  isDoor(matrixUserId: string): boolean;
}

const mentions = z.object({
  "m.mentions": z.object({ user_ids: z.array(z.string()) }),
});
interface Kept {
  recent: NonNullable<Room["recent"]>;
  last?: RoomMessageView | undefined;
  /** Newest first; whether it says something to read. */
  events: { id: string; sender: string; isSaid: boolean }[];
  /** A key is still missing for a message in this window. */
  waiting: boolean;
  /** They saw everything up to the newest event. */
  isSeen: boolean;
}

interface WindowRead {
  newest: string;
  result: Promise<Kept | undefined>;
  retryAt?: number;
}

/**
 * The newest message of each room of a person, and how many they have not
 * seen. Reuse readable windows until events or account links change.
 */
export class RoomGlimpses {
  private readonly deps: RoomGlimpsesDeps;
  /** By account, then by room. */
  private readonly kept = new Map<
    string,
    { roster: string; rooms: Map<string, WindowRead> }
  >();

  constructor(deps: RoomGlimpsesDeps) {
    this.deps = deps;
  }

  async of(
    person: { userId: string; matrixUserId: string; accounts: string[] },
    listed: AccountRoom[],
    people: readonly { accounts: string[] }[],
  ): Promise<Map<string, RoomGlimpse>> {
    const { userId, matrixUserId, accounts } = person;
    // Account links determine who wrote a message, who it mentions and
    // which messages count as the reader's own, even without a new event.
    const roster = JSON.stringify([
      userId,
      accounts,
      people.map((p) => p.accounts),
    ]);
    const previous = this.kept.get(matrixUserId);
    const before = previous?.roster === roster ? previous.rooms : undefined;
    // Rooms they are out of are not in the new list.
    const now = new Map<string, WindowRead>();
    // Publish the new windows before awaiting any reads. Overlapping lists
    // share the same work; a late completion cannot replace a newer window.
    this.kept.set(matrixUserId, { roster, rooms: now });
    const glimpses = await Promise.all(
      listed.map(async ({ id, newest }): Promise<[string, RoomGlimpse]> => {
        if (!newest) return [id, { unread: 0 }];
        try {
          const known = before?.get(id);
          const same = known?.newest === newest.id;
          const readWindow: WindowRead =
            same && (known.retryAt === undefined || this.time() < known.retryAt)
              ? known
              : {
                  newest: newest.id,
                  result: this.look(matrixUserId, id, people, accounts)
                    .catch(() => undefined)
                    .then((result) => {
                      // Retry once on the next refresh, then at most twice a
                      // minute. Never serve a previous read after a failure.
                      if (!result || result.waiting)
                        readWindow.retryAt = same ? this.time() + 30_000 : 0;
                      return result;
                    }),
                };
          now.set(id, readWindow);
          const kept = await readWindow.result;
          if (!kept) return [id, {}];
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
    return new Map(glimpses);
  }

  private time(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private async look(
    matrixUserId: string,
    roomId: string,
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
      last: views.at(-1),
      waiting: views.some(({ body }) => body.kind === "unreadable"),
      events: page.map(({ eventId: id, sender }) => ({
        id,
        sender,
        isSaid: said.has(id),
      })),
      isSeen: false,
    };
  }
}
