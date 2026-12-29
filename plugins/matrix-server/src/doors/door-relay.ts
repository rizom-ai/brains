import {
  ROOM_FILE_MAX_BYTES,
  type DoorMessage,
  type DoorPlace,
  type DoorPlatform,
  type DoorWords,
} from "@brains/contracts";
import { chunkMessage } from "@brains/utils/chunk-message";
import { encryptMatrixMedia } from "@brains/utils/matrix-media";
import type { MatrixMediaSource } from "@brains/utils/matrix-media";
import type { DeviceProcess } from "../devices/device-client";
import type { RoomMessage } from "../devices/protocol";
import { joinRoom, leaveRoom, type ActingAccount } from "../room-making";
import { fileOf, fileType } from "../room-messages";
import type { TeamPerson } from "../team-rooms";
import {
  channelAccount,
  channelTitle,
  writerAccount,
  writerTitle,
  type DoorAccounts,
} from "./door-accounts";
import { DoorClosedError, type DoorApp } from "./door-app";
import {
  isFromDoor,
  markOf,
  newsOf,
  noteContent,
  relationOf,
  textContent,
  wordsIn,
  type RoomNews,
} from "./door-content";
import type { CameIn, Door, DoorStop, DoorStore, WentOut } from "./door-store";

/** Someone in the room, or invited to it. */
export interface RoomMember {
  id: string;
  isJoined: boolean;
}

export interface DoorRelayDeps {
  /** The brain's bot. */
  brain: ActingAccount;
  app: DoorApp;
  store: DoorStore;
  accounts: Pick<DoorAccounts, "ready" | "act" | "isOurs" | "idOf">;
  /** Everyone on the team, as last known; nobody until it is known. */
  people(): TeamPerson[];
  /** Who has this account of the other app, if they are on the team. */
  personOf(
    platform: DoorPlatform,
    person: string,
  ): Promise<TeamPerson | undefined>;
  /** Act as someone on the team, while the brain's device for them runs. */
  actAs(userId: string): Promise<ActingAccount | undefined>;
  members(roomId: string): Promise<RoomMember[]>;
  devices: Pick<DeviceProcess, "send" | "read" | "find">;
  media: {
    upload(
      account: ActingAccount,
      data: Uint8Array<ArrayBuffer>,
    ): Promise<string>;
    download(
      account: ActingAccount,
      source: MatrixMediaSource,
    ): Promise<Uint8Array<ArrayBuffer>>;
  };
  /** Take what events of the room said out of what the brain remembers. */
  forget(eventIds: string[]): Promise<void>;
  now(): number;
  /** Told of what is left out, or tried again later. */
  failed(message: string, error: unknown): void;
}

const PAGE = 50;
/** How far back it looks for the last event it saw, in pages. */
const PAGES = 200;
/** How long a message that cannot cross holds up the ones after it. */
const STUCK_MS = 30 * 60_000;
/** After this long, a file that does not come over is only named. */
const FILE_WAIT_MS = 2 * 60_000;
/** How long people's own devices may take after the brain starts. */
const START_MS = 2 * 60_000;
/** An event may hold 64 KB, encrypted and written out as text. */
const EVENT_LENGTH = 10_000;
/** How many messages a comparison asks for by themselves. */
const LOOKS = 20;
/** How long a message whose key has not come holds up the ones after it. */
const KEY_WAIT_MS = 2 * 60_000;
/** How long one note to a channel stands for all it is missing. */
const MISSING_NOTE_MS = 60 * 60_000;
/** How far apart the clocks of the two sides may be. */
const CLOCK_MS = 10_000;

const UNFOLLOWED = "Could not follow a change in a channel yet";

const STOPPED: Record<DoorStop, string> = {
  closed:
    "is no longer connected: the channel is not marked as the team's any more, or the brain is not in it",
  outsiders:
    "is no longer connected: someone from outside the team is in this room",
  "no-brain": "is no longer connected: the brain is not in this room any more",
};

interface Round {
  roomId: string;
  door: Door;
  place: DoorPlace;
  /** The account that stands for the channel. */
  channel: ActingAccount;
}

/**
 * Carries what is said between a room and its channel, once each way. Where
 * it stopped is kept, so what one side missed while it was away follows, in
 * order. What it brought in itself never goes back.
 *
 * Its calls for one room must not overlap.
 */
export class DoorRelay {
  private readonly deps: DoorRelayDeps;
  private readonly startedAt: number;
  /** Since when a message has not come across, by which it is. */
  private readonly stuck = new Map<string, number>();

  constructor(deps: DoorRelayDeps) {
    this.deps = deps;
    this.startedAt = deps.now();
  }

  /**
   * Bring both sides in step: what is new, and what became of the messages
   * that `changed`. `anew` compares the newest page of the channel too, for
   * changes nobody told of.
   */
  async round(
    roomId: string,
    { changed = [], anew = false }: { changed?: string[]; anew?: boolean } = {},
  ): Promise<void> {
    // Until the team is known, everyone in the room is a stranger.
    if (this.deps.people().length === 0) return;
    const door = await this.deps.store.door(roomId);
    if (door?.untold) await this.tellStopped(roomId, door, door.untold);
    if (door?.state !== "open") return;
    const why = await this.reasonToStop(roomId);
    if (why) return this.stop(roomId, why);
    try {
      const { platform, channelId, channel } = door;
      const round: Round = {
        roomId,
        door,
        place: { platform, channelId },
        channel: await this.deps.accounts.ready(
          channelAccount(platform, channelId),
          channelTitle(platform, channel),
        ),
      };
      // What is wrong with one direction does not hold up the other.
      const problems: unknown[] = [];
      const attempt = async (
        work: () => Promise<boolean | void>,
      ): Promise<boolean> => {
        try {
          return (await work()) ?? false;
        } catch (error) {
          if (error instanceof DoorClosedError) throw error;
          problems.push(error);
          return false;
        }
      };
      const isBehind = await attempt(() => this.takeIn(round));
      if (changed.length > 0) await attempt(() => this.follow(round, changed));
      if (anew) await attempt(() => this.compare(round));
      const isAlso = await attempt(() => this.sendOut(round));
      if (problems.length > 0) throw problems[0];
      if (isBehind || isAlso) return await this.round(roomId);
    } catch (error) {
      if (!(error instanceof DoorClosedError)) throw error;
      await this.stop(roomId, "closed");
    }
  }

  /** Who is in the room that should not read or be read there. */
  async reasonToStop(roomId: string): Promise<DoorStop | undefined> {
    const { brain, people, accounts, members } = this.deps;
    const team = people();
    // Not known yet, which says nothing about who is in the room.
    if (team.length === 0) return undefined;
    const present = await members(roomId);
    if (!present.some(({ id }) => id === brain.matrixUserId)) return "no-brain";
    const known = new Set([
      brain.matrixUserId,
      ...team.flatMap((person) => person.accounts),
    ]);
    return present.every(({ id }) => known.has(id) || accounts.isOurs(id))
      ? undefined
      : "outsiders";
  }

  private async stop(roomId: string, why: DoorStop): Promise<void> {
    const stopped = await this.deps.store.moveDoor(roomId, "stop", {
      untold: why,
    });
    if (stopped) await this.tellStopped(roomId, stopped, why);
  }

  private async tellStopped(
    roomId: string,
    door: Door,
    why: DoorStop,
  ): Promise<void> {
    const { platform, channelId, channel } = door;
    const name = channelTitle(platform, channel);
    const account = await this.deps.accounts.ready(
      channelAccount(platform, channelId),
      name,
    );
    await this.deps.devices.send({
      matrixUserId: account.matrixUserId,
      roomId,
      transactionId: `door-stopped-${door.after ?? ""}-${door.heard ?? ""}`,
      type: "m.room.message",
      content: noteContent(platform, name, STOPPED[why]),
    });
    await this.deps.store.noteOnDoor(roomId, door, { untold: undefined });
  }

  /** Bring an account the brain holds into the room. */
  async bringIn(roomId: string, account: ActingAccount): Promise<void> {
    const { members, brain } = this.deps;
    const { matrixUserId: id } = account;
    const member = (await members(roomId)).find((one) => one.id === id);
    if (member?.isJoined) return;
    if (!member) {
      const path = `/rooms/${encodeURIComponent(roomId)}/invite`;
      await brain.request("POST", path, { user_id: id });
    }
    await joinRoom(account, roomId);
  }

  // From the channel into the room.

  /** A page of what is new; whether there may be more. */
  private async takeIn(round: Round): Promise<boolean> {
    const { place, door } = round;
    const { app } = this.deps;
    const messages = await app.read({
      ...place,
      ...(door.after && { after: door.after }),
    });
    await messages.reduce(async (before, message) => {
      await before;
      await this.orLeaveOut(round, "in", message.id, () =>
        this.takeOne(round, message),
      );
      await this.keep(round, { after: message.id });
    }, Promise.resolve());
    return messages.length > 0;
  }

  /**
   * A message that cannot cross waits, with those after it, so they keep
   * their order. When both sides answer and it still does not, it is left
   * out after a while, and the room is told; so is the channel, of one that
   * was to go there.
   */
  private async orLeaveOut(
    round: Round,
    way: "in" | "out",
    id: string,
    work: () => Promise<void>,
  ): Promise<void> {
    const which = `${way} ${id}`;
    const key = `${round.roomId} ${which}`;
    try {
      await work();
      this.stuck.delete(key);
    } catch (error) {
      if (error instanceof DoorClosedError) throw error;
      const since = this.stuck.get(key) ?? this.deps.now();
      this.stuck.set(key, since);
      if (this.deps.now() - since < STUCK_MS) throw error;
      const name = channelTitle(round.door.platform, round.door.channel);
      await this.deps.devices.send({
        matrixUserId: round.channel.matrixUserId,
        roomId: round.roomId,
        transactionId: `door-left-out-${which}`,
        type: "m.room.message",
        content: noteContent(
          round.door.platform,
          name,
          "is missing a message, or this room is: one could not be brought over",
        ),
      });
      this.deps.failed("Left out a message that could not cross", error);
      this.stuck.delete(key);
      if (way === "out")
        await this.orLater("Could not tell a channel what it is missing", () =>
          this.tellMissing(round),
        );
    }
  }

  /** Once for all that is left out around the same time. */
  private async tellMissing(round: Round): Promise<void> {
    const { roomId, place, door } = round;
    const { app, store, now } = this.deps;
    if (now() - (door.toldMissing ?? -Infinity) < MISSING_NOTE_MS) return;
    const { messageIds } = await app.write({
      ...place,
      text: "This channel is missing something from the room: one or more messages could not be brought over.",
      mentions: [],
    });
    await store.setNotices(roomId, messageIds);
    await this.keep(round, { toldMissing: now() });
  }

  /** How far a round came. Its door may be another brain's to close. */
  private async keep(
    round: Round,
    more: Pick<Door, "after" | "heard" | "toldMissing">,
  ): Promise<void> {
    const { roomId, door } = round;
    const kept = await this.deps.store.noteOnDoor(roomId, door, more);
    if (!kept) throw new Error("The door was closed while it was in use");
    round.door = kept;
  }

  private hasWaited(round: Round, which: string, ms: number): boolean {
    const since = this.stuck.get(`${round.roomId} ${which}`);
    return since !== undefined && this.deps.now() - since >= ms;
  }

  private async takeOne(round: Round, message: DoorMessage): Promise<void> {
    const { roomId, door } = round;
    const { store } = this.deps;
    const { author, files, text, id } = message;
    if (author.isOwn || (!text && files.length === 0)) return;
    if (await store.cameIn(roomId, id)) return;
    const sender = await this.senderOf(round, author);
    const answers =
      message.replyTo && (await store.eventOf(roomId, message.replyTo));
    const relation = {
      mentioned: await this.mentionedIn(round, message, answers),
      ...(answers && { answers }),
    };
    const mark = markOf(door.platform, author.name);
    const send = (
      transactionId: string,
      content: Record<string, unknown>,
    ): Promise<string> =>
      this.deps.devices.send({
        matrixUserId: sender.matrixUserId,
        roomId,
        transactionId,
        type: "m.room.message",
        content: { ...content, ...mark },
      });
    const [first, ...rest] = text ? chunkMessage(text, EVENT_LENGTH) : [];
    const said =
      first &&
      (await send(
        `door-${id}`,
        textContent({ message: { ...message, text: first }, ...relation }),
      ));
    const further = await rest.reduce<Promise<string[]>>(
      async (before, part, index) => [
        ...(await before),
        await send(
          `door-${id}-part-${index + 2}`,
          textContent({ message: { ...message, text: part }, mentioned: [] }),
        ),
      ],
      Promise.resolve([]),
    );
    const events = await files.reduce<Promise<string[]>>(
      async (before, file, index) => {
        const sent = await before;
        const content = {
          ...(await this.fileContent(round, sender, id, file)),
          ...relationOf(said || index > 0 ? { mentioned: [] } : relation),
        };
        return [...sent, await send(`door-${id}-${file.id}`, content)];
      },
      Promise.resolve(said ? [said, ...further] : []),
    );
    await store.setCameIn(roomId, id, {
      way: "in",
      person: author.id,
      sender: sender.matrixUserId,
      events,
      ...(said && { text: said }),
      ...(message.edited && { edited: message.edited }),
    });
  }

  /** Themselves where they are on the team and in the room, or an account
   * the brain holds under their name. */
  private async senderOf(
    { roomId, door }: Round,
    author: DoorMessage["author"],
  ): Promise<ActingAccount> {
    const { platform } = door;
    const { store, accounts } = this.deps;
    const person = await this.deps.personOf(platform, author.id);
    const known = await store.writer(roomId, author.id);
    const own = person && (await this.deps.actAs(person.userId));
    // Under another account now, it would come in a second time after a crash.
    if (person && !own && this.deps.now() - this.startedAt < START_MS)
      throw new Error("The device of a teammate is still starting");
    const isIn =
      own &&
      (await this.deps.members(roomId)).some(
        ({ id, isJoined }) => isJoined && id === own.matrixUserId,
      );
    const hasAccount = !isIn || (known?.hasAccount ?? false);
    const writer = {
      name: author.name,
      hasAccount,
      userId: person?.userId,
    };
    if (!known) await store.addWriter(roomId, author.id, writer);
    else if (
      known.name !== writer.name ||
      known.hasAccount !== hasAccount ||
      known.userId !== writer.userId
    )
      await store.changeWriter(roomId, author.id, writer);
    if (isIn) return own;
    const account = await accounts.ready(
      writerAccount(platform, author.id),
      writerTitle(platform, author.name),
    );
    await this.bringIn(roomId, account);
    return account;
  }

  /** The accounts of whom a message is for. */
  private async mentionedIn(
    { roomId, door }: Round,
    { mentions, author }: DoorMessage,
    answers: string | undefined,
  ): Promise<string[]> {
    const { store, brain, accounts, people } = this.deps;
    const named = await Promise.all(
      mentions.map(async ({ id, isBrain }) => {
        if (isBrain) return [brain.matrixUserId];
        const person = await this.deps.personOf(door.platform, id);
        if (person) return person.accounts;
        return (await store.writer(roomId, id))?.hasAccount
          ? [accounts.idOf(writerAccount(door.platform, id))]
          : [];
      }),
    );
    // What people of the room say there carries their name and no account, so
    // an answer to it mentions nobody.
    const answered = answers && (await store.wentOut(roomId, answers))?.sender;
    const all = [
      ...named.flat(),
      ...(answered
        ? (people().find((one) => one.accounts.includes(answered))
            ?.accounts ?? [answered])
        : []),
    ];
    return [...new Set(all)].filter(
      (id) => id !== accounts.idOf(writerAccount(door.platform, author.id)),
    );
  }

  private async fileContent(
    { place }: Round,
    sender: ActingAccount,
    messageId: string,
    { id, name, bytes }: DoorMessage["files"][number],
  ): Promise<Record<string, unknown>> {
    const file =
      bytes <= ROOM_FILE_MAX_BYTES
        ? await this.deps.app.file({ ...place, messageId, fileId: id })
        : undefined;
    if (!file)
      return {
        msgtype: "m.text",
        body: `${name} (this file did not come over)`,
      };
    const sealed = await encryptMatrixMedia(file.data);
    const url = await this.deps.media.upload(sender, sealed.data);
    return {
      msgtype: fileType(file.mediaType),
      body: name,
      filename: name,
      info: { mimetype: file.mediaType, size: file.data.byteLength },
      file: { ...sealed.file, url },
    };
  }

  /** See what became of these messages. */
  private async follow(round: Round, messageIds: string[]): Promise<void> {
    const { roomId, place } = round;
    await messageIds.reduce(async (before, messageId) => {
      await before;
      await this.orLater(UNFOLLOWED, async () => {
        const row = await this.deps.store.cameIn(roomId, messageId);
        if (!row) return;
        const message = await this.deps.app.find({ ...place, messageId });
        await this.update(round, messageId, row, message);
      });
    }, Promise.resolve());
  }

  /** What does not work out here holds up nothing else. */
  private async orLater(
    problem: string,
    work: () => Promise<void>,
  ): Promise<void> {
    try {
      await work();
    } catch (error) {
      if (error instanceof DoorClosedError) throw error;
      this.deps.failed(problem, error);
    }
  }

  private async compare(round: Round): Promise<void> {
    const { roomId, place } = round;
    const page = await this.deps.app.read(place);
    const [oldest] = page;
    if (!oldest) return;
    const rows = await this.deps.store.allCameIn(roomId, oldest.id);
    const here = new Map(page.map((message) => [message.id, message]));
    await rows.reduce(async (before, { messageId, row }) => {
      await before;
      const message = here.get(messageId);
      if (message)
        await this.orLater(UNFOLLOWED, () =>
          this.update(round, messageId, row, message),
        );
    }, Promise.resolve());
    // The newest of those that are not where they were; each is a request.
    const missing = rows
      .map(({ messageId }) => messageId)
      .filter((id) => !here.has(id));
    await this.follow(round, missing.slice(-LOOKS));
  }

  private async update(
    { roomId, door }: Round,
    messageId: string,
    row: CameIn,
    message: DoorMessage | undefined,
  ): Promise<void> {
    if (!message) {
      await this.remove(roomId, messageId, row);
      return;
    }
    if (!message.edited || message.edited === row.edited) return;
    const sender = row.text && (await this.accountOf(row.sender));
    const isHeld = this.deps.accounts.isOurs(row.sender);
    if (sender && isHeld) {
      await this.deps.accounts.ready(
        writerAccount(door.platform, row.person),
        writerTitle(door.platform, message.author.name),
      );
      await this.bringIn(roomId, sender);
    }
    // Someone who left the room cannot change what they said there.
    const mayEdit =
      isHeld ||
      (await this.deps.members(roomId)).some(
        ({ id, isJoined }) => isJoined && id === row.sender,
      );
    const events = [...row.events];
    if (sender && mayEdit) {
      const content = {
        msgtype: "m.text",
        body: message.text.slice(0, EVENT_LENGTH),
      };
      const edit = await this.deps.devices.send({
        matrixUserId: row.sender,
        roomId,
        transactionId: `door-${messageId}-${message.edited}`,
        type: "m.room.message",
        content: {
          ...content,
          "m.new_content": { ...content, "m.mentions": {} },
          "m.mentions": {},
          "m.relates_to": { rel_type: "m.replace", event_id: row.text },
          ...markOf(door.platform, message.author.name),
        },
      });
      // It holds the new words, so it has to go when they do.
      events.push(edit);
    }
    await this.deps.store.setCameIn(roomId, messageId, {
      ...row,
      events,
      edited: message.edited,
    });
  }

  /** Take a message out of the room and out of what the brain remembers. */
  async remove(roomId: string, messageId: string, row: CameIn): Promise<void> {
    const sender = await this.accountOf(row.sender);
    // Whatever becomes of the room's copy, the brain forgets it first.
    await this.deps.forget(row.events);
    if (sender && this.deps.accounts.isOurs(row.sender))
      await this.bringIn(roomId, sender);
    await Promise.all(
      row.events.map((eventId) => this.redact(roomId, eventId, sender)),
    );
    await this.deps.store.dropCameIn(roomId, messageId, row);
  }

  private async redact(
    roomId: string,
    eventId: string,
    sender: ActingAccount | undefined,
  ): Promise<void> {
    const path = `/rooms/${encodeURIComponent(roomId)}/redact/${encodeURIComponent(eventId)}/${encodeURIComponent(`door-gone-${eventId}`)}`;
    // Someone who left the room can no longer do it; the brain may.
    const isDone =
      sender && (await sender.request("PUT", path, {}, [403, 404]));
    if (!isDone) await this.deps.brain.request("PUT", path, {}, [404]);
  }

  /** Any account a message came in under. */
  private async accountOf(
    matrixUserId: string,
  ): Promise<ActingAccount | undefined> {
    const { accounts, people } = this.deps;
    if (accounts.isOurs(matrixUserId))
      return accounts.act(matrixUserId.slice(1).split(":")[0] ?? "");
    const person = people().find((one) => one.accounts.includes(matrixUserId));
    return person && this.deps.actAs(person.userId);
  }

  async leave(roomId: string, account: string): Promise<void> {
    const acting = await this.deps.accounts.act(account);
    const isIn =
      acting &&
      (await this.deps.members(roomId)).some(
        ({ id }) => id === acting.matrixUserId,
      );
    if (isIn) await leaveRoom(acting, roomId);
  }

  // From the room into the channel.

  /** What is new in the room; whether there may be more. */
  private async sendOut(round: Round): Promise<boolean> {
    const events = [...(await this.since(round, round.door.heard))].reverse();
    const news = events.map((event) => ({ event, news: newsOf(event) }));
    const waits = news.findIndex(
      ({ event, news: { kind } }) =>
        kind === "unreadable" && this.deps.now() - event.sentAt < KEY_WAIT_MS,
    );
    const ready = waits < 0 ? news : news.slice(0, waits);
    await ready.reduce(async (before, { event, news: one }, index) => {
      await before;
      // The brain edits as it writes; only the newest words count.
      const isOutdone =
        one.kind === "edited" &&
        ready
          .slice(index + 1)
          .some(
            ({ event: later, news: next }) =>
              next.kind === "edited" &&
              next.target === one.target &&
              later.sender === event.sender,
          );
      if (!isOutdone)
        await this.orLeaveOut(round, "out", event.eventId, () =>
          this.sendOne(round, event, one),
        );
      await this.keep(round, { heard: event.eventId });
    }, Promise.resolve());
    return ready.length > 0;
  }

  /** Newest first, back to an event. */
  private async since(
    { roomId, channel }: Pick<Round, "roomId" | "channel">,
    heard: string | undefined,
    before?: string,
    pagesLeft = PAGES,
  ): Promise<RoomMessage[]> {
    const page = await this.deps.devices.read({
      matrixUserId: channel.matrixUserId,
      roomId,
      limit: PAGE,
      before,
    });
    const end = page.messages.findIndex(({ eventId }) => eventId === heard);
    if (end >= 0) return page.messages.slice(0, end);
    if (!page.before) return page.messages;
    if (pagesLeft <= 1) {
      this.deps.failed(
        "More was said in a room than can be sent on; the oldest is left out",
        new Error(`Nothing before ${page.messages.at(-1)?.eventId}`),
      );
      return page.messages;
    }
    const older = await this.since(
      { roomId, channel },
      heard,
      page.before,
      pagesLeft - 1,
    );
    return [...page.messages, ...older];
  }

  private async sendOne(
    round: Round,
    event: RoomMessage,
    news: RoomNews,
  ): Promise<void> {
    const { roomId, place } = round;
    const { store, app } = this.deps;
    if (
      news.kind === "nothing" ||
      isFromDoor(event) ||
      this.deps.accounts.isOurs(event.sender) ||
      (await store.messageOf(roomId, event.eventId)) !== undefined
    )
      return;
    if (news.kind === "unreadable") return this.tellMissing(round);
    if (news.kind === "removed") {
      const row = await store.wentOut(roomId, news.target);
      if (!row) return;
      const { as, messages } = row;
      const messageIds = messages ?? (await this.thereOf(round, row));
      await app.delete({ ...place, as, messageIds });
      await store.dropWentOut(roomId, news.target, row);
      return;
    }
    if (news.kind === "edited") {
      const row = await store.wentOut(roomId, news.target);
      // Only its writer can edit a message; apps ignore anyone else's.
      if (!row?.messages?.length || row.sender !== event.sender) return;
      const messages = await app.edit({
        ...place,
        as: row.as,
        text: news.text,
        mentions: await this.namesIn(round, news.mentions),
        messageIds: row.messages,
      });
      await store.setWentOut(roomId, news.target, { ...row, messages });
      return;
    }
    await this.say(round, event, news);
  }

  private async say(
    round: Round,
    event: RoomMessage,
    news: Extract<RoomNews, { kind: "said" }>,
  ): Promise<void> {
    const { roomId, place } = round;
    const { store, app, now } = this.deps;
    const { eventId } = event;
    const tried = await store.wentOut(roomId, eventId);
    if (tried?.messages) return;
    // Some or all may have arrived although nothing said so.
    const there = tried ? await this.thereOf(round, tried) : [];
    const as = this.nameOf(event.sender);
    const row: WentOut = tried ?? {
      way: "out",
      sender: event.sender,
      as,
      startedAt: now(),
    };
    if (!tried) await store.setWentOut(roomId, eventId, row);
    const file = await this.fileIn(round, event);
    const { messageIds, isAll } = await app.write({
      ...place,
      as: row.as,
      sent: there.length,
      text: file ? (file.data ? file.caption : file.text) : news.text,
      mentions: await this.namesIn(round, news.mentions),
      ...(news.answers && {
        answers: await this.answered(round, news.answers),
      }),
      ...(file?.data && { file: file.data }),
    });
    const { partly: _, ...rest } = row;
    const all = [...there, ...messageIds];
    await store.setWentOut(roomId, eventId, {
      ...rest,
      ...(isAll ? { messages: all } : { partly: all }),
    });
    if (!isAll) throw new Error("Only a part of a message was sent yet");
  }

  /** What of a message is in the channel, in order. */
  private async thereOf(round: Round, row: WentOut): Promise<string[]> {
    const arrived = await this.arrivedSince(round, row);
    return [...new Set([...(row.partly ?? []), ...arrived])];
  }

  private async arrivedSince(
    { roomId, place }: Round,
    { startedAt, as }: WentOut,
  ): Promise<string[]> {
    const recent = (await this.deps.app.read(place)).filter(
      ({ author, sentAt }) => author.isOwn && sentAt >= startedAt - CLOCK_MS,
    );
    const unknown = await Promise.all(
      recent.map(async ({ id, author }) =>
        !(await this.deps.store.isKnown(roomId, id)) &&
        (as === undefined || author.name === as)
          ? [id]
          : [],
      ),
    );
    return unknown.flat();
  }

  /** Their name; none for the brain, whose bot has its own. */
  private nameOf(sender: string): string | undefined {
    if (sender === this.deps.brain.matrixUserId) return undefined;
    const person = this.deps
      .people()
      .find(({ accounts }) => accounts.includes(sender));
    return person?.name ?? sender.replace(/^@/, "").split(":")[0];
  }

  private async answered(
    { roomId, channel }: Round,
    eventId: string,
  ): Promise<DoorWords["answers"]> {
    const { store, devices } = this.deps;
    const messageId = await store.messageOf(roomId, eventId);
    if (!messageId) return undefined;
    const event = await devices
      .find({ matrixUserId: channel.matrixUserId, roomId, eventId })
      .catch(() => undefined);
    const row = await store.cameIn(roomId, messageId);
    const writer = row && (await store.writer(roomId, row.person));
    const name =
      writer?.name ?? (event && this.nameOf(event.sender)) ?? "the brain";
    return { messageId, name, text: event ? wordsIn(event) : "" };
  }

  /** Whom a message names, as the other app knows them. */
  private async namesIn(
    { roomId, door }: Round,
    mentioned: string[],
  ): Promise<DoorWords["mentions"]> {
    if (mentioned.length === 0) return [];
    const { store, accounts, people } = this.deps;
    const writers = await store.writers(roomId);
    return writers.flatMap(({ person: id, writer }) => {
      const here = people().find(({ userId }) => userId === writer.userId);
      const ids = [
        accounts.idOf(writerAccount(door.platform, id)),
        ...(here?.accounts ?? []),
      ];
      if (!ids.some((one) => mentioned.includes(one))) return [];
      return [
        writerTitle(door.platform, writer.name),
        writer.name,
        ...(here ? [here.name] : []),
      ].map((name) => ({ id, name }));
    });
  }

  private async fileIn(
    round: Round,
    event: RoomMessage,
  ): Promise<
    | {
        text: string;
        /** What its sender says about it. */
        caption: string;
        data?: {
          name: string;
          mediaType: string;
          data: Uint8Array<ArrayBuffer>;
        };
      }
    | undefined
  > {
    const { channel } = round;
    const file = fileOf(event);
    if (!file) return undefined;
    const { name, mediaType = "application/octet-stream", bytes } = file.view;
    const words = wordsIn(event);
    const caption = words === name ? "" : words;
    const named = (why: string): string =>
      [`${name} (${why}; it is in the room)`, caption]
        .filter(Boolean)
        .join("\n");
    const text = named("too large to come over");
    if ((bytes ?? 0) > ROOM_FILE_MAX_BYTES) return { text, caption };
    try {
      const data = await this.deps.media.download(channel, file.source);
      return { text, caption, data: { name, mediaType, data } };
    } catch (error) {
      if (!this.hasWaited(round, `out ${event.eventId}`, FILE_WAIT_MS))
        throw error;
      return { text: named("this file could not come over"), caption };
    }
  }
}
