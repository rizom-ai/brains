import type {
  DoorPlace,
  DoorSpeaker,
  RoomDoorChange,
  RoomDoorChanged,
  RoomDoorOutcome,
  RoomDoorPlate,
  RoomDoorsView,
} from "@brains/contracts";
import {
  createExternalActorId,
  DOOR_PLATFORM_NAMES,
  type ActorRef,
} from "@brains/contracts";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import type { AccountRoom } from "../account-rooms";
import { releaseClaim, renewClaim, takeClaim } from "../claim";
import type { ActingAccount } from "../room-making";
import {
  channelAccount,
  channelTitle,
  writerAccount,
  type DoorAccounts,
} from "./door-accounts";
import { noteContent } from "./door-content";
import type { DoorRelay, DoorRelayDeps } from "./door-relay";
import type { Door, DoorStore } from "./door-store";

export interface RoomDoorsDeps extends Pick<
  DoorRelayDeps,
  "app" | "brain" | "devices" | "people" | "actAs" | "now"
> {
  relay: Pick<
    DoorRelay,
    "round" | "reasonToStop" | "bringIn" | "remove" | "leave"
  >;
  store: DoorStore;
  accounts: Pick<DoorAccounts, "ready" | "idOf">;
  /** Who here has this account of another chat app. */
  userOf(platform: string, account: string): Promise<string | undefined>;
  /** Make that account one of theirs, as an admin does under People. */
  link(input: {
    by: string;
    userId: string;
    platform: string;
    account: string;
    name: string;
  }): Promise<void>;
  /** Every room their account is in or invited to. */
  accountRooms(userId: string): Promise<AccountRoom[]>;

  follow(
    input: { matrixUserId: string; roomId: string },
    signal: AbortSignal,
  ): AsyncIterable<unknown>;
  failed(message: string, error: unknown): void;
}

const powerSchema = z.looseObject({
  users: z.record(z.string(), z.number()).default({}),
  redact: z.number().optional(),
});

/** How often the newest page of a channel is compared with the room. */
const COMPARE_MS = 5 * 60_000;
/** How long a door may fail before the brain says so. */
const BEHIND_MS = 2 * 60_000;

const LEFT_TO_READ =
  "What you write here is kept in our team's brain. You can ask me to remove your messages. Notes, decisions, insights and tasks made from them stay until an admin deletes them.";

/** The doors of the rooms: which there are, and what an admin does to them. */
export class RoomDoors {
  private readonly deps: RoomDoorsDeps;
  /** One thing at a time for each room. */
  private readonly turns = new KeyedSerialQueue();
  /** What the next round of a room looks at, while one waits. */
  private readonly waiting = new Map<string, Set<string>>();
  private readonly compared = new Map<string, number>();
  private readonly failingSince = new Map<string, number>();
  private readonly followed = new Map<string, AbortController>();

  constructor(deps: RoomDoorsDeps) {
    this.deps = deps;
  }

  /** See to every door, whether or not anything was told of it. */
  async tend(): Promise<void> {
    const doors = await this.deps.store.doors();
    await Promise.all(
      [...doors].map(async ([roomId, door]) => {
        if (door.state === "open") this.watch(roomId, door);
        if (door.state === "open" || door.untold) await this.poke(roomId);
      }),
    );
  }

  /** Something happened in the room or the channel. Never throws. */
  async poke(roomId: string, changed: string[] = []): Promise<void> {
    const next = this.waiting.get(roomId);
    if (next) {
      changed.forEach((id) => next.add(id));
      return;
    }
    this.waiting.set(roomId, new Set(changed));
    await this.turns.run(roomId, async () => {
      const ids = [...(this.waiting.get(roomId) ?? [])];
      this.waiting.delete(roomId);
      const now = this.deps.now();
      const last = this.compared.get(roomId) ?? Number.NEGATIVE_INFINITY;
      const anew = now - last >= COMPARE_MS;
      try {
        await this.deps.relay.round(roomId, { changed: ids, anew });
        if (anew) this.compared.set(roomId, now);
        this.failingSince.delete(roomId);
      } catch (error) {
        // Its changes are found again by comparing.
        if (ids.length > 0) this.compared.delete(roomId);
        if (this.failingSince.has(roomId)) return;
        this.failingSince.set(roomId, now);
        this.deps.failed(
          "A room and its connected channel are out of step; trying again",
          error,
        );
      }
    });
  }

  health(): { status: "healthy" | "degraded"; message: string } {
    const now = this.deps.now();
    const behind = [...this.failingSince.values()].filter(
      (since) => now - since > BEHIND_MS,
    ).length;
    return behind > 0
      ? {
          status: "degraded",
          message: `${behind} of the connected channels are behind`,
        }
      : { status: "healthy", message: "Connected channels are in step" };
  }

  /** A room's messages go out as they are said, not a round later. */
  private watch(roomId: string, { platform, channelId }: Door): void {
    if (this.followed.has(roomId)) return;
    const stop = new AbortController();
    this.followed.set(roomId, stop);
    const matrixUserId = this.deps.accounts.idOf(
      channelAccount(platform, channelId),
    );
    const listen = async (): Promise<void> => {
      for await (const _ of this.deps.follow(
        { matrixUserId, roomId },
        stop.signal,
      ))
        void this.poke(roomId);
    };
    void listen()
      .catch(() => undefined)
      // The next round follows it again.
      .finally(() => this.followed.delete(roomId));
  }

  async view(userId: string, roomId: string): Promise<RoomDoorsView> {
    await this.enter(userId, roomId);
    const { store, app, relay } = this.deps;
    const doors = await store.doors();
    const door = doors.get(roomId);
    const why = await relay.reasonToStop(roomId);
    const writers = await store.writers(roomId);
    const cameIn = door ? await store.allCameIn(roomId) : [];
    const accountOf = (id?: string): string | undefined =>
      this.deps.people().find((one) => one.userId === id)?.accounts[0];
    const channels =
      door?.state === "open"
        ? []
        : await app.channels().catch((error: unknown) => {
            this.deps.failed("Could not list the channels to connect", error);
            return [];
          });
    return {
      ...(door && {
        door: {
          state: door.state,
          platform: door.platform,
          channel: door.channel,
          people: writers.map(({ person: id, writer }) => {
            const linkedTo = accountOf(writer.userId);
            return {
              id,
              name: writer.name,
              ...(linkedTo && { linkedTo }),
              hasAsked: writer.hasAsked ?? false,
              messages: cameIn.filter(({ row }) => row.person === id).length,
            };
          }),
        },
      }),
      channels: channels.map((channel) => ({
        ...channel,
        isTaken: isTaken(doors, roomId, channel),
      })),
      ...((why === "no-brain" || why === "outsiders") && { shut: why }),
    };
  }

  change(
    userId: string,
    roomId: string,
    change: RoomDoorChange,
  ): Promise<RoomDoorChanged> {
    return this.turns.run(roomId, async () => {
      const { by, room } = await this.enter(userId, roomId);
      if (change.kind === "connect") return this.connect(by, room, change);
      const door = await this.deps.store.door(roomId);
      if (!door) return { outcome: "done" };
      if (change.kind === "link-person") {
        await this.linkPerson(userId, room, door, change);
        return { outcome: "done" };
      }
      return {
        outcome: await (change.kind === "disconnect"
          ? this.disconnect(by, roomId, door, change.keep)
          : this.removePerson(by, roomId, door, change.person)),
      };
    });
  }

  /**
   * Someone who writes from a channel wants their messages removed: an admin
   * then sees so where they do that. Whether they wrote from one at all.
   */
  async askRemoval(asker: ActorRef): Promise<boolean> {
    const { store, accounts } = this.deps;
    const doors = [...(await store.doors())];
    const found = await Promise.all(
      doors.map(async ([roomId, { platform }]) => {
        const isAsker = (person: string, userId?: string): boolean =>
          asker.kind === "user"
            ? asker.userId === userId
            : asker.kind === "external" &&
              asker.externalActorId ===
                createExternalActorId(
                  "matrix",
                  accounts.idOf(writerAccount(platform, person)),
                );
        const theirs = (await store.writers(roomId)).filter(
          ({ person, writer }) => isAsker(person, writer.userId),
        );
        await Promise.all(
          theirs.map(({ person }) =>
            store.changeWriter(roomId, person, { hasAsked: true }),
          ),
        );
        return theirs.length > 0;
      }),
    );
    return found.some(Boolean);
  }

  /** Connect a channel, which one room at a time can ask for. */
  private async connect(
    by: ActingAccount,
    room: AccountRoom,
    place: DoorPlace,
  ): Promise<RoomDoorChanged> {
    const { store, now } = this.deps;
    const claims = store.claimOn(place);
    const claim = await takeClaim(claims, now);
    if (claim === undefined) return { outcome: "closed" };
    try {
      return await this.connectClaimed(by, room, place, () =>
        renewClaim(claims, claim, now),
      );
    } finally {
      // From here on the open door says that the channel is taken.
      await releaseClaim(claims, claim);
    }
  }

  private async connectClaimed(
    by: ActingAccount,
    room: AccountRoom,
    { platform, channelId }: DoorPlace,
    isStillClaimed: () => Promise<boolean>,
  ): Promise<RoomDoorChanged> {
    const { store, app, relay, accounts, devices } = this.deps;
    const { id: roomId } = room;
    const doors = await store.doors();
    const before = doors.get(roomId);
    if (
      before?.state === "open" ||
      isTaken(doors, roomId, { platform, channelId }) ||
      (await relay.reasonToStop(roomId))
    )
      return { outcome: "closed" };
    const opened = await app.open({ platform, channelId });
    if (opened.status === "closed") return { outcome: "closed" };
    if (opened.status === "not-allowed")
      return { outcome: "not-allowed", missing: opened.missing };
    // What another channel left here can no longer be told apart from this one.
    if (before && before.channelId !== channelId) {
      if ((await store.writers(roomId)).length > 0)
        return { outcome: "closed" };
      await store.drop(roomId);
    }
    const { name: channel, newest: after } = opened;
    const title = channelTitle(platform, channel);
    const account = await accounts.ready(
      channelAccount(platform, channelId),
      title,
    );
    await relay.bringIn(roomId, account);
    await this.letBrainRemove(by, roomId);
    const heard = await devices.send({
      matrixUserId: by.matrixUserId,
      roomId,
      transactionId: `door-connected-${crypto.randomUUID()}`,
      type: "m.room.message",
      content: noteContent(platform, title, `connected ${title} to this room`),
    });
    const isOpen =
      (await isStillClaimed()) &&
      (await store.openDoor(roomId, {
        platform,
        channelId,
        channel,
        // An empty channel has no newest message; every later one is news.
        after: after ?? "0",
        heard,
      }));
    if (!isOpen) {
      // This took so long that another brain went ahead. The channel's
      // account goes again, unless it is this room that was connected.
      if (roomBehind(await store.doors(), { platform, channelId }) !== roomId)
        await relay.leave(roomId, channelAccount(platform, channelId));
      return { outcome: "closed" };
    }
    this.compared.set(roomId, this.deps.now());
    // Before anyone's words go over, those in the channel are told.
    await app
      .write({
        platform,
        channelId,
        text: `This channel is now connected to the room ${room.name}. ${LEFT_TO_READ}`,
        mentions: [],
      })
      .then(({ messageIds }) => store.setNotices(roomId, messageIds))
      .catch(async (error: unknown) => {
        await store.moveDoor(roomId, "disconnect");
        await this.end(roomId);
        throw error;
      });
    void this.tend();
    return { outcome: "done" };
  }

  /**
   * In a room somebody made, the brain can remove nobody's messages but its
   * own. What comes through the door has to be removable, also when its
   * writer left. Only who made the room can give that right.
   */
  private async letBrainRemove(
    by: ActingAccount,
    roomId: string,
  ): Promise<void> {
    const path = `/rooms/${encodeURIComponent(roomId)}/state/m.room.power_levels/`;
    const brain = this.deps.brain.matrixUserId;
    try {
      const levels = powerSchema.parse(await by.request("GET", path));
      if ((levels.users[brain] ?? 0) >= (levels.redact ?? 50)) return;
      const users = { ...levels.users, [brain]: levels.redact ?? 50 };
      await by.request("PUT", path, { ...levels, users }, [403]);
    } catch (error) {
      this.deps.failed("The brain may not remove messages in a room", error);
    }
  }

  private async disconnect(
    by: ActingAccount,
    roomId: string,
    door: Door,
    keep: boolean,
  ): Promise<RoomDoorOutcome> {
    const { store, app } = this.deps;
    const { platform, channelId, channel } = door;
    const wasConnected = await store.moveDoor(roomId, "disconnect", {
      untold: undefined,
    });
    if (wasConnected) {
      this.followed.get(roomId)?.abort();
      if (door.state === "open")
        await app
          .write({
            platform,
            channelId,
            text: "This channel is no longer connected to our team's brain. What you write here from now on stays here.",
            mentions: [],
          })
          .catch((error: unknown) =>
            this.deps.failed("Could not tell a channel it was let go", error),
          );
    }
    const isAll = keep || (await this.removeFrom(roomId));
    // Last, so whoever has the room open then sees it as it is now.
    const title = channelTitle(platform, channel);
    if (wasConnected)
      await this.note(
        by,
        roomId,
        door,
        `disconnected ${title} from this room${keep || !isAll ? "" : " and deleted its messages"}`,
      );
    else if (!keep && isAll)
      await this.note(by, roomId, door, `deleted the messages of ${title}`);
    await this.end(roomId);
    return isAll ? "done" : "partly";
  }

  private async linkPerson(
    by: string,
    room: AccountRoom,
    { platform }: Door,
    { person, account }: { person: string; account: string },
  ): Promise<void> {
    const { store, people, userOf, link } = this.deps;
    const writer = await store.writer(room.id, person);
    const teammate = people().find((one) => one.accounts.includes(account));
    if (!writer || !teammate)
      throw new Error("Only someone on the team can be linked, to a writer");
    const { userId } = teammate;
    if ((await userOf(platform, person)) !== userId)
      await link({ by, userId, platform, account: person, name: writer.name });
    await store.changeWriter(room.id, person, { userId });
  }

  private async removePerson(
    by: ActingAccount,
    roomId: string,
    door: Door,
    person: string,
  ): Promise<RoomDoorOutcome> {
    const writer = await this.deps.store.writer(roomId, person);
    if (!writer) return "done";
    if (!(await this.removeFrom(roomId, person))) return "partly";
    await this.note(
      by,
      roomId,
      door,
      `removed the ${DOOR_PLATFORM_NAMES[door.platform]} messages of ${writer.name}`,
    );
    if (door.state === "ended") await this.end(roomId);
    return "done";
  }

  /** Remove what one person wrote, or everybody; whether all of it went. */
  private async removeFrom(roomId: string, person?: string): Promise<boolean> {
    const { store, relay } = this.deps;
    const rows = (await store.allCameIn(roomId)).filter(
      ({ row }) => person === undefined || row.person === person,
    );
    const left = await rows.reduce<Promise<Set<string>>>(
      async (before, { messageId, row }) => {
        const failed = await before;
        try {
          await relay.remove(roomId, messageId, row);
        } catch (error) {
          if (failed.size === 0)
            this.deps.failed("Could not remove a message yet", error);
          failed.add(row.person);
        }
        return failed;
      },
      Promise.resolve(new Set()),
    );
    const gone = (await store.writers(roomId)).filter(
      (one) =>
        !left.has(one.person) &&
        (person === undefined || one.person === person),
    );
    await Promise.all(
      gone.map(async ({ person: id, writer }) => {
        if (writer.hasAccount) await this.leave(roomId, id);
        await store.dropWriter(roomId, id);
      }),
    );
    return left.size === 0;
  }

  /** Let the held accounts out, and forget the door once nothing is left. */
  private async end(roomId: string): Promise<void> {
    const { store, relay } = this.deps;
    const door = await store.door(roomId);
    if (!door) return;
    const writers = await store.writers(roomId);
    await Promise.all(
      writers
        .filter(({ writer }) => writer.hasAccount)
        .map(({ person }) => this.leave(roomId, person)),
    );
    await relay
      .leave(roomId, channelAccount(door.platform, door.channelId))
      .catch((error: unknown) => this.deps.failed(LEAVING, error));
    if (writers.length === 0) await store.drop(roomId);
  }

  private async leave(roomId: string, person: string): Promise<void> {
    const door = await this.deps.store.door(roomId);
    if (!door) return;
    await this.deps.relay
      .leave(roomId, writerAccount(door.platform, person))
      .catch((error: unknown) => this.deps.failed(LEAVING, error));
  }

  private async note(
    by: ActingAccount,
    roomId: string,
    { platform, channel }: Door,
    text: string,
  ): Promise<void> {
    await this.deps.devices.send({
      matrixUserId: by.matrixUserId,
      roomId,
      transactionId: `door-note-${crypto.randomUUID()}`,
      type: "m.room.message",
      content: noteContent(platform, channelTitle(platform, channel), text),
    });
  }

  /** Only an admin who is in the room, and no chat of two or about an entry. */
  private async enter(
    userId: string,
    roomId: string,
  ): Promise<{ by: ActingAccount; room: AccountRoom }> {
    const person = this.deps.people().find((one) => one.userId === userId);
    const by =
      person?.level === "admin" ? await this.deps.actAs(userId) : undefined;
    const room =
      by &&
      (await this.deps.accountRooms(userId)).find(
        ({ id, joined }) => id === roomId && joined,
      );
    if (!by || !room?.name || room.about)
      throw new Error("This room's connections are not theirs to change");
    return { by, room };
  }
}

const LEAVING = "Could not take a connected channel's account out of a room";

/** Every account the doors use; those of an ended one rest. */
export async function doorAccountsOf(
  store: DoorStore,
): Promise<{ account: string; isActive: boolean }[]> {
  const doors = [...(await store.doors())];
  const all = await Promise.all(
    doors.map(async ([roomId, { platform, channelId, state, untold }]) => {
      const isActive = state === "open" || untold !== undefined;
      const writers = await store.writers(roomId);
      return [
        { account: channelAccount(platform, channelId), isActive },
        ...writers
          .filter(({ writer }) => writer.hasAccount)
          .map(({ person }) => ({
            account: writerAccount(platform, person),
            isActive,
          })),
      ];
    }),
  );
  return all.flat();
}

export function plateOf(door: Door | undefined): RoomDoorPlate | undefined {
  return door?.state === "open"
    ? { app: DOOR_PLATFORM_NAMES[door.platform], channel: door.channel }
    : undefined;
}

/** Who writes with a door's account in a room, while its channel is open. */
export async function speakerIn(
  store: DoorStore,
  accounts: Pick<DoorAccounts, "idOf">,
  { roomId, account }: { roomId: string; account: string },
): Promise<DoorSpeaker | undefined> {
  const door = await store.door(roomId);
  if (door?.state !== "open") return undefined;
  const { platform, channelId } = door;
  const writer = (await store.writers(roomId)).find(
    ({ person }) => accounts.idOf(writerAccount(platform, person)) === account,
  );
  return writer && { platform, channelId, person: writer.person };
}

/** One channel leads to one room. */
function isTaken(
  doors: ReadonlyMap<string, Door>,
  roomId: string,
  place: DoorPlace,
): boolean {
  const leadsTo = roomBehind(doors, place);
  return leadsTo !== undefined && leadsTo !== roomId;
}

/** The room a channel leads to, while it does. */
export function roomBehind(
  doors: ReadonlyMap<string, Door>,
  { platform, channelId }: DoorPlace,
): string | undefined {
  const account = channelAccount(platform, channelId);
  return [...doors].find(
    ([, door]) =>
      door.state === "open" &&
      channelAccount(door.platform, door.channelId) === account,
  )?.[0];
}
