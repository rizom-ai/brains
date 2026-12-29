import {
  encryptMatrixMedia,
  type MatrixMediaSource,
} from "@brains/utils/matrix-media";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import {
  ROOM_FILE_MAX_BYTES,
  ROOM_WINDOW,
  roomMarkSchema,
  type RoomMarkInput,
} from "@brains/contracts";
import type {
  Room,
  RoomAddRequest,
  RoomDoorPlate,
  RoomEntry,
  RoomReadersRequest,
  RoomReadersView,
  RoomFile,
  RoomFileRequest,
  RoomFileSendRequest,
  RoomInvitedView,
  RoomKind,
  RoomLeaveRequest,
  RoomWithdrawRequest,
  RoomOpenedView,
  RoomTeam,
  RoomOpenRequest,
  RoomPageView,
  RoomPerson,
  RoomMissedRequest,
  RoomMissedView,
  RoomReadRequest,
  RoomActivityInput,
  RoomActivityView,
  RoomSeenRequest,
  RoomSendRequest,
  SelectedReplyRequest,
  RoomsView,
  RoomWaitRequest,
} from "@brains/contracts";
import { presentIn, localpart } from "./account-rooms";
import type { AccountRoom, AccountRoomMember } from "./account-rooms";
import type { DeviceProcess } from "./devices/device-client";
import type { RoomMessage } from "./devices/protocol";
import { direct, selectedReply } from "./selected-reply";
import { listAsDirect, directAudience } from "./direct-chats";
import { RoomFeed } from "./room-feed";
import { RoomGlimpses } from "./room-glimpses";
import {
  bringInto,
  joinRoom,
  leaveRoom,
  makeDirectChat,
  makeNamedRoom,
  type ActingAccount,
  type Newcomer,
} from "./room-making";
import {
  editsBeyond,
  fileOf,
  fileType,
  messagesOf,
  writerOf,
} from "./room-messages";
import { withoutHearts } from "./display-names";
import { isOther, viewOf, type TeamPerson } from "./team-person";
import { RoomActivity } from "./room-activity";
import { isBrainBot, serverOf, type VisitingTeams } from "./visiting-teams";

export type { TeamPerson };

/** The room of everyone, as the brain last put it in step with its people. */
export interface EveryoneRoom {
  roomId: string;
  /** The Matrix ids that left it, or declined, by themselves. */
  left: readonly string[];
}

export interface RoomAccount {
  matrixUserId: string;
  access: "ready" | "starting" | "keys-elsewhere";
}

export interface TeamRoomsDeps {
  brain(): RoomPerson;
  /** Everyone active on the team, as the brain last knew them. */
  people(): TeamPerson[];
  /** Nothing until the room was first seen to. */
  everyone(): EveryoneRoom | undefined;
  /** Whether an account stands for a connected channel, or someone in it. */
  isDoor(matrixUserId: string): boolean;
  /** The channel of another app each room is connected to. */
  doors(): Promise<ReadonlyMap<string, RoomDoorPlate>>;
  /** Other teams' brains this one trusts: their names by domain. */
  teams(): ReadonlyMap<string, string>;
  /** Rooms shared with them. */
  visiting: Pick<
    VisitingTeams,
    "require" | "invite" | "takeBack" | "invitations" | "leave" | "leftBy"
  >;
  /** Whether a room follows who is in a group. */
  isGroupRoom(roomId: string): boolean;
  /** The person's account here, and whether the brain can read with it. */
  account(userId: string): Promise<RoomAccount | undefined>;
  /** Act as them on the homeserver, where the brain holds their session. */
  actAs(userId: string): Promise<ActingAccount | undefined>;
  /** Every room their account is in or invited to. */
  accountRooms(userId: string): Promise<AccountRoom[]>;
  /** Whether an entry is there to read for people of a level. */
  keepProject?(roomId: string, projectId: string): Promise<void>;
  isReadable(about: RoomEntry, level: TeamPerson["level"]): Promise<boolean>;
  /** Told of what did not work out and is tried again later. */
  failed(error: unknown): void;
  devices: Pick<DeviceProcess, "send" | "read" | "find" | "watch">;
  /** Files as the homeserver keeps them, fetched and given as the person. */
  media: {
    upload(userId: string, data: Uint8Array<ArrayBuffer>): Promise<string>;
    /** Opened too, where its message has a key. */
    download(
      userId: string,
      source: MatrixMediaSource,
    ): Promise<Uint8Array<ArrayBuffer>>;
  };
  /** How far they read a room, which all their Matrix apps share. */
  readMark: {
    get(userId: string, roomId: string): Promise<string | undefined>;
    set(userId: string, roomId: string, messageId: string): Promise<void>;
  };
  /** How long a wait lasts without news. */
  waitMs?: number;
  /** How long a room is followed after the last wait. */
  lingerMs?: number;
  /** How long before following again what stopped. */
  retryMs?: number;
}

const EVERYONE = "Everyone";
const PAGE_SIZE = 50;
/** How far back what someone missed goes, in pages. */
const MISSED_PAGES = 5;
/** Well under the time after which a proxy gives up on a silent request. */
const WAIT_MS = 25_000;
const LINGER_MS = 60_000;
const RETRY_MS = 1_000;

/**
 * The rooms of this brain's people: the team's, those a few of them opened,
 * and their chats with each other and with the brain. A room opened in
 * another Matrix app is as much theirs as one opened here. Everything goes
 * through the asker's own device, so the homeserver decides what they may
 * read, and what they write is theirs.
 */
export class TeamRooms {
  private readonly deps: TeamRoomsDeps;
  private readonly feeds = new Map<string, RoomFeed>();
  private readonly live = new RoomActivity();
  private readonly glimpses: RoomGlimpses;
  private readonly opening = new KeyedSerialQueue();

  constructor(deps: TeamRoomsDeps) {
    this.deps = deps;
    this.glimpses = new RoomGlimpses({
      isDoor: (id): boolean => deps.isDoor(id),
      read: async (matrixUserId, roomId): Promise<RoomMessage[]> =>
        (await deps.devices.read({ matrixUserId, roomId, limit: ROOM_WINDOW }))
          .messages,
      readMark: (userId, roomId): Promise<string | undefined> =>
        deps.readMark.get(userId, roomId),
    });
  }

  /** How many people's rooms are followed now. */
  get following(): number {
    return this.feeds.size;
  }

  async list(userId: string): Promise<RoomsView> {
    const team = this.deps.people();
    const asker = team.find((person) => person.userId === userId);
    const nothing = { teams: [], invitations: [] };
    if (!asker) return { rooms: [], people: [], ...nothing };
    const people = team
      .filter((person) => person !== asker)
      .map((person) => viewOf(person));
    const account = await this.deps.account(userId);
    const listed =
      account?.access === "ready" ? await this.roomsOf(userId) : [];
    const everyone = this.everyoneRoom(asker, account, listed);
    const teams = [...this.deps.teams()].map(([id, name]) => ({ id, name }));
    const beyond = {
      teams,
      invitations:
        asker.level === "admin" && teams.length > 0
          ? await this.deps.visiting.invitations().catch((error: unknown) => {
              this.deps.failed(error);
              return [];
            })
          : [],
    };
    if (account?.access !== "ready") {
      return {
        rooms: everyone ? [everyone] : [],
        people,
        ...beyond,
        waitsFor: account?.access ?? "starting",
      };
    }
    // Without what they left, there are still the rooms they are in.
    const over = await this.roomsOver(asker, listed).catch((error: unknown) => {
      this.deps.failed(error);
      return [];
    });
    const [glimpses, doors] = await Promise.all([
      this.glimpses.of(
        { ...asker, matrixUserId: account.matrixUserId },
        listed,
        team,
      ),
      this.deps.doors(),
    ]);
    const newest = new Map(
      listed.map((room) => [room.id, room.newest?.sentAt]),
    );
    const others = listed
      .filter(({ id }) => id !== everyone?.id)
      .flatMap((room) => this.describe(room, asker) ?? [])
      .sort((a, b) => (newest.get(b.id) ?? 0) - (newest.get(a.id) ?? 0));
    return {
      rooms: [...(everyone ? [everyone] : []), ...others]
        .map((room) => {
          const door = doors.get(room.id);
          return { ...room, ...(door && { door }), ...glimpses.get(room.id) };
        })
        .concat(over),
      people,
      ...beyond,
    };
  }

  /** What their team left, to read back. */
  private async roomsOver(
    asker: TeamPerson,
    listed: AccountRoom[],
  ): Promise<Room[]> {
    return (await this.deps.visiting.leftBy(asker.userId))
      .filter(({ roomId }) => !listed.some(({ id }) => id === roomId))
      .sort((a, b) => b.leftAt - a.leftAt)
      .map(({ roomId, name, teams, userIds, others }) => ({
        id: roomId,
        kind: "room",
        name,
        access: "over",
        teams,
        people: [
          { ...this.deps.brain(), is: "brain" },
          ...this.deps
            .people()
            .filter((person) => userIds.includes(person.userId))
            .map((person) => viewOf(person, asker)),
          ...others,
        ],
      }));
  }

  async open({ userId, open }: RoomOpenRequest): Promise<RoomOpenedView> {
    if (open.kind === "person")
      return {
        roomId: await this.openChat(userId, open.person),
        unreached: [],
      };
    const { about, teams = [] } = open;
    // Before there is a room: an attempt that fails leaves none behind.
    this.deps.visiting.require(teams);
    if (about) await this.requireReaders(about, userId, open.people);
    if (
      about?.projectPickup &&
      (teams.length > 0 ||
        !this.deps.keepProject ||
        !open.brain ||
        about.entityType !== "project" ||
        !(await this.deps.isReadable(about, "trusted")))
    )
      throw new Error(
        "Project pickup needs a team-readable project with the brain and only this team.",
      );
    const by = await this.actor(userId);
    const roomId = await makeNamedRoom({
      by,
      name: open.name,
      ...(about && { about }),
      people: await this.newcomers(userId, open.people),
      // Their brain keeps to what both teams may see; so does this one.
      ...((open.brain || teams.length > 0) && { brain: this.deps.brain().id }),
      failed: this.deps.failed,
    });
    if (about?.projectPickup)
      await this.deps.keepProject?.(roomId, about.entityId);
    const unreached =
      teams.length > 0
        ? await this.deps.visiting.invite(by, roomId, teams)
        : [];
    return { roomId, unreached };
  }

  private async openChat(userId: string, other: string): Promise<string> {
    const by = await this.actor(userId);
    const { failed } = this.deps;
    const [person] = await this.newcomers(userId, [other]);
    if (!person) throw new Error("A chat with someone needs someone else");
    // Both may start at once, and would each make one.
    const pair = [by.matrixUserId, other].sort().join(" ");
    return this.opening.run(pair, async () => {
      const existing = (await this.deps.accountRooms(userId)).find((room) => {
        const chat = this.describe(room, this.personOf(userId));
        return (
          room.joined &&
          chat?.kind === "person" &&
          room.members.some(({ id }) => person.accounts.includes(id))
        );
      });
      if (!existing) return makeDirectChat({ by, person, failed });
      await bringInto({
        by,
        roomId: existing.id,
        people: [person],
        present: presentIn(existing),
        failed,
      });
      return existing.id;
    });
  }

  /** Who can be in a room about an entry, for someone who can read it. */
  async readers({
    userId,
    about,
  }: RoomReadersRequest): Promise<RoomReadersView> {
    const reads = await this.readersOf(about);
    if (!reads(this.personOf(userId))) throw new Error(CLOSED);
    return {
      people: this.deps
        .people()
        .filter((person) => person.userId !== userId && reads(person))
        .map((person) => viewOf(person)),
      brainReads: await this.deps.isReadable(about, "trusted"),
    };
  }

  private async readersOf(
    about: RoomEntry,
  ): Promise<(person: TeamPerson) => boolean> {
    const [trusted, admin] = await Promise.all([
      this.deps.isReadable(about, "trusted"),
      this.deps.isReadable(about, "admin"),
    ]);
    return ({ level }) => (level === "admin" ? admin : trusted);
  }

  /** The room says what the entry is called, and people quote from it. */
  private async requireReaders(
    about: RoomEntry,
    userId: string,
    ids: string[],
  ): Promise<void> {
    const reads = await this.readersOf(about);
    const chosen = this.deps
      .people()
      .filter(
        (person) =>
          person.userId === userId || ids.includes(person.accounts[0] ?? ""),
      );
    if (!chosen.every(reads)) throw new Error("Not everyone reads this entry");
  }

  async add(input: RoomAddRequest): Promise<RoomInvitedView> {
    const { userId, roomId, people, teams = [] } = input;
    this.deps.visiting.require(teams);
    const { by, room } = await this.ownRoom(userId, roomId);
    if (room.about) {
      if (teams.length > 0) throw new Error("Only this team reads the entry");
      await this.requireReaders(room.about, userId, people);
    }
    await bringInto({
      by,
      roomId,
      people: await this.newcomers(userId, people),
      present: presentIn(room),
      failed: this.deps.failed,
    });
    return {
      unreached:
        teams.length > 0
          ? await this.deps.visiting.invite(by, roomId, teams)
          : [],
    };
  }

  /** Whoever may invite a team here may also take that back. */
  async withdraw(input: RoomWithdrawRequest): Promise<void> {
    const { userId, roomId, teamId } = input;
    const { by, room } = await this.ownRoom(userId, roomId);
    await this.deps.visiting.takeBack({ userId, by, room, teamId });
  }

  async leave({ userId, roomId, withTeam }: RoomLeaveRequest): Promise<void> {
    const { by, room } = await this.ownRoom(userId, roomId);
    if (!withTeam) return leaveRoom(by, roomId);
    const view = this.describe(room, this.personOf(userId));
    await this.deps.visiting.leave({
      userId,
      roomId,
      name: view?.name ?? roomId,
      teams: view?.teams ?? [],
      // Also those whose team is no longer trusted.
      others:
        view?.people.filter(
          ({ id, is }) =>
            is !== "you" &&
            is !== "brain" &&
            !this.deps.people().some(({ accounts }) => accounts.includes(id)),
        ) ?? [],
      present: presentIn(room),
    });
  }

  /** A room its members decide about: no chat of two, and not the team's. */
  private async ownRoom(
    userId: string,
    roomId: string,
  ): Promise<{ by: ActingAccount; room: AccountRoom }> {
    const by = await this.actor(userId);
    const room = (await this.deps.accountRooms(userId)).find(
      ({ id, joined }) => id === roomId && joined,
    );
    const isTeams = this.deps.everyone()?.roomId === roomId;
    if (
      !room ||
      isTeams ||
      this.describe(room, this.personOf(userId))?.kind !== "room"
    ) {
      throw new Error("Who is in this room is not theirs to change");
    }
    return { by, room };
  }

  private personOf(userId: string): TeamPerson {
    const person = this.deps.people().find((one) => one.userId === userId);
    if (!person) throw new Error(CLOSED);
    return person;
  }

  private async actor(userId: string): Promise<ActingAccount> {
    this.personOf(userId);
    const account = await this.deps.actAs(userId);
    if (!account) throw new Error(CLOSED);
    return account;
  }

  /** Only people of the team: anyone else would be let in unseen. */
  private newcomers(userId: string, ids: string[]): Promise<Newcomer[]> {
    const chosen = [...new Set(ids)].map((id) => {
      const person = this.deps.people().find((one) => one.accounts[0] === id);
      if (!person) throw new Error("Not someone on the team");
      return person;
    });
    return Promise.all(
      chosen
        .filter((person) => person.userId !== userId)
        .map(async ({ userId: id, accounts }) => ({
          accounts,
          account: await this.deps.actAs(id),
        })),
    );
  }

  /** Their rooms, once in every room a colleague invited them to. */
  private async roomsOf(userId: string): Promise<AccountRoom[]> {
    const rooms = await this.deps.accountRooms(userId);
    const joined = rooms.filter((room) => room.joined);
    const invited = rooms.filter(
      ({ invitedBy }) =>
        invitedBy !== undefined &&
        // The brain invites into rooms an admin said they take part in.
        (invitedBy === this.deps.brain().id ||
          this.deps
            .people()
            .some(({ accounts }) => accounts.includes(invitedBy))),
    );
    const account = invited.length > 0 && (await this.deps.actAs(userId));
    if (!account) return joined;
    await Promise.all(
      invited.map(async (room) => {
        await joinRoom(account, room.id);
        const isChat =
          this.describe(room, this.personOf(userId))?.kind === "person";
        if (!isChat || !room.invitedBy) return;
        const { matrixUserId, request } = account;
        await listAsDirect(request, matrixUserId, room.invitedBy, room.id);
      }),
    ).catch(this.deps.failed);
    return (await this.deps.accountRooms(userId)).filter((room) => room.joined);
  }

  /** The team's room, also while they are not in it. */
  private everyoneRoom(
    asker: TeamPerson,
    account: RoomAccount | undefined,
    listed: AccountRoom[],
  ): Room | undefined {
    const everyone = this.deps.everyone();
    if (!everyone) return undefined;
    const { roomId, left } = everyone;
    const isIn = listed.some(({ id }) => id === roomId);
    const hasLeft = account && left.includes(account.matrixUserId);
    const access = account?.access ?? "starting";
    return {
      id: roomId,
      kind: "team",
      name: EVERYONE,
      access:
        access === "keys-elsewhere"
          ? access
          : isIn
            ? "ready"
            : hasLeft
              ? "left"
              : "starting",
      people: [
        { ...this.deps.brain(), is: "brain" },
        ...this.deps.people().map((person) => viewOf(person, asker)),
      ],
    };
  }

  /** The other teams with someone in the room, or invited to it. */
  private teamsOf(members: AccountRoomMember[]): RoomTeam[] {
    const teams = this.deps.teams();
    // Someone of this team may have an account there too.
    const ours = new Set(
      this.deps.people().flatMap(({ accounts }) => accounts),
    );
    const present = new Set(
      members
        .filter((one) => one.present && !ours.has(one.id))
        .map(({ id }) => serverOf(id)),
    );
    return [...teams]
      .filter(([id]) => present.has(id))
      .map(([id, name]) => ({ id, name }));
  }

  /** Nothing for a room there is nothing to say about. */
  private describe(room: AccountRoom, asker: TeamPerson): Room | undefined {
    const brain = this.deps.brain();
    const present = room.members.filter((member) => member.present);
    const hasBrain = present.some(({ id }) => id === brain.id);
    const others = this.peopleOf(present, asker).filter(isOther);
    // Who left a chat of two still says whose chat it was.
    const ever = this.peopleOf(room.members, asker).filter(isOther);
    const kind: RoomKind | undefined = this.deps.isGroupRoom(room.id)
      ? "group"
      : room.name
        ? "room"
        : hasBrain
          ? others.length === 0
            ? "brain"
            : "room"
          : ever.length > 1
            ? "room"
            : ever.length === 1
              ? "person"
              : undefined;
    if (!kind) return undefined;
    const names = (others.length > 0 ? others : ever).map(({ name }) => name);
    const teams = kind === "room" ? this.teamsOf(present) : [];
    return {
      id: room.id,
      kind,
      name: room.name ?? (kind === "brain" ? brain.name : names.join(", ")),
      access: "ready",
      ...(kind === "person" &&
        directAudience(
          present,
          asker.accounts,
          others[0],
          (id) => isBrainBot(id) || this.deps.isDoor(id),
        )),
      ...(room.about && { about: room.about }),
      ...(teams.length > 0 && { teams }),
      people: [
        ...(hasBrain ? [{ ...brain, is: "brain" as const }] : []),
        viewOf(asker, asker),
        ...others,
      ],
    };
  }

  /** Each person once, whichever of their accounts are in the room. */
  private peopleOf(
    members: AccountRoomMember[],
    asker: TeamPerson,
  ): RoomPerson[] {
    const brain = this.deps.brain().id;
    const found = members
      .filter(({ id }) => id !== brain && !this.deps.isDoor(id))
      .map(({ id, name }): [string, RoomPerson] => {
        const known = this.deps
          .people()
          .find(({ accounts }) => accounts.includes(id));
        const view = known ? viewOf(known, asker) : this.stranger(id, name);
        return [view.id, view];
      });
    return [...new Map(found).values()];
  }

  /** Someone from another team, or from who knows where. */
  private stranger(id: string, shown: string | undefined): RoomPerson {
    const name = shown && withoutHearts(shown);
    const team = serverOf(id);
    const teamName = this.deps.teams().get(team);
    if (!teamName) return { id, name: name ?? localpart(id) };
    return isBrainBot(id)
      ? { id, name: name ?? teamName, team, is: "their-brain" }
      : { id, name: name ?? localpart(id), team };
  }

  async read({
    userId,
    roomId,
    before,
  }: RoomReadRequest): Promise<RoomPageView> {
    const matrixUserId = await this.enter(userId);
    const page = await this.deps.devices.read({
      matrixUserId,
      roomId,
      limit: PAGE_SIZE,
      before,
    });
    const messages = messagesOf(page.messages, this.deps.people(), (id) =>
      this.deps.isDoor(id),
    );
    const marks = page.messages.flatMap((event) => {
      if (event.type !== "ai.rizom.room.mark") return [];
      const data = roomMarkSchema.safeParse(event.content).data;
      const from = writerOf(event.sender, this.deps.people());
      return data ? [{ ...data, from, id: event.eventId }] : [];
    });
    const edits = editsBeyond(page.messages, this.deps.people());
    // Include marks and edits even on pages without visible messages.
    const visible: RoomPageView =
      messages.length === 0 && page.before && page.before !== before
        ? await this.read({ userId, roomId, before: page.before })
        : { messages, before: page.before };
    return {
      ...visible,
      ...(marks.length && { marks: [...marks, ...(visible.marks ?? [])] }),
      ...(edits.length && { edits: [...edits, ...(visible.edits ?? [])] }),
    };
  }

  /** What was said since they last read, unless the brain is not there. */
  async missed(input: RoomMissedRequest): Promise<RoomMissedView> {
    const { userId, roomId, after } = input;
    const matrixUserId = await this.enter(userId);
    const asker = this.personOf(userId);
    const listed = (await this.deps.accountRooms(userId)).find(
      ({ id, joined }) => id === roomId && joined,
    );
    const people = listed ? (this.describe(listed, asker)?.people ?? []) : [];
    const hasBrain =
      listed?.members.some(
        (m) => m.id === this.deps.brain().id && m.present && !m.invited,
      ) ?? false;
    if (!listed || !hasBrain)
      return { hasBrain, you: asker.name, said: [], isAll: true };
    const { events, isAll } = await this.since(matrixUserId, roomId, after);
    const team = this.deps.people();
    const views = messagesOf(events, team, (id) => this.deps.isDoor(id));
    const names = [
      { ...this.deps.brain(), is: undefined },
      ...team.map((person) => viewOf(person, asker)),
      ...people,
    ];
    return {
      hasBrain,
      you: asker.name,
      said: views.flatMap(({ id, from, name, sentAt, body }) => {
        const text =
          body.kind === "text"
            ? body.text
            : body.kind === "file"
              ? `[file: ${body.name}]`
              : undefined;
        const who = names.find(({ id }) => id === from);
        return text === undefined
          ? []
          : [
              {
                id,
                from: name ?? who?.name ?? localpart(from),
                ...(asker.accounts.includes(from) && { own: true }),
                sentAt,
                text,
              },
            ];
      }),
      isAll: isAll && !views.some(({ body }) => body.kind === "unreadable"),
      reaches: events.at(-1)?.sentAt,
    };
  }

  /** Newest first, back to an event, or as far as is worth telling. */
  private async since(
    matrixUserId: string,
    roomId: string,
    after: string | undefined,
    before?: string,
    pagesLeft = MISSED_PAGES,
  ): Promise<{ events: RoomMessage[]; isAll: boolean }> {
    const page = await this.deps.devices.read({
      matrixUserId,
      roomId,
      limit: PAGE_SIZE,
      before,
    });
    const end = page.messages.findIndex(({ eventId }) => eventId === after);
    if (end >= 0) return { events: page.messages.slice(0, end), isAll: true };
    if (!page.before) return { events: page.messages, isAll: true };
    if (pagesLeft <= 1) return { events: page.messages, isAll: false };
    const older = await this.since(
      matrixUserId,
      roomId,
      after,
      page.before,
      pagesLeft - 1,
    );
    return { ...older, events: [...page.messages, ...older.events] };
  }

  /** Invitations count for the roster but never for notifications or activity. */
  private async joinedPeople(
    userId: string,
    roomId: string,
    matrixUserId: string,
    broadcast = false,
  ): Promise<{ joined: Set<string>; newest: string | undefined }> {
    const room = (await this.deps.accountRooms(userId)).find(
      (r) => r.id === roomId && r.joined,
    );
    if (!room) throw new Error(CLOSED);
    const kind = this.describe(room, this.personOf(userId))?.kind;
    if (
      broadcast &&
      this.deps.everyone()?.roomId !== roomId &&
      kind !== "group" &&
      kind !== "room"
    )
      throw new Error(CLOSED);
    const inRoom = new Set(
      room.members.filter((m) => m.present && !m.invited).map((m) => m.id),
    );
    if (!inRoom.has(matrixUserId)) throw new Error(CLOSED);
    const brain = this.deps.brain().id;
    return {
      newest: room.newest?.id,
      joined: new Set(
        [...inRoom].filter(
          (id) => id !== brain && !isBrainBot(id) && !this.deps.isDoor(id),
        ),
      ),
    };
  }

  async activity({
    userId,
    roomId,
    expectedPerson,
    update,
  }: RoomActivityInput & { userId: string }): Promise<RoomActivityView[]> {
    const account = await this.enter(userId);
    const { joined, newest } = await this.joinedPeople(userId, roomId, account);
    if (
      !joined.has(account) ||
      viewOf(this.personOf(userId)).id !== expectedPerson
    )
      throw new Error(CLOSED);
    if (update)
      this.live.update(roomId, account, {
        ...update,
        read: update.read === newest ? newest : undefined,
      });
    const own = this.personOf(userId).accounts;
    return this.live
      .list(roomId, joined)
      .filter(({ id }) => !own.includes(id))
      .filter(
        (entry) =>
          entry.status !== undefined ||
          entry.typing === true ||
          (entry.read !== undefined && entry.read === newest),
      )
      .map(({ read, ...entry }) => ({
        ...entry,
        ...(read && read === newest && { read }),
        id:
          this.deps.people().find((p) => p.accounts.includes(entry.id))
            ?.accounts[0] ?? entry.id,
      }));
  }

  private async target(
    matrixUserId: string,
    roomId: string,
    eventId: string,
  ): Promise<void> {
    const original = await this.deps.devices.find({
      matrixUserId,
      roomId,
      eventId,
    });
    const view = messagesOf([original], this.deps.people(), (id) =>
      this.deps.isDoor(id),
    )[0];
    if (
      view?.id !== eventId ||
      (view.body.kind !== "text" && view.body.kind !== "file")
    )
      throw new Error(CLOSED);
  }

  async mark({
    userId,
    roomId,
    mark,
    sendId,
  }: RoomMarkInput & { userId: string }): Promise<string> {
    const matrixUserId = await this.enter(userId);
    await this.target(matrixUserId, roomId, mark.target);
    return this.deps.devices.send({
      matrixUserId,
      roomId,
      transactionId: `studio-mark-${sendId}`,
      type: "ai.rizom.room.mark",
      content: { ...mark },
    });
  }

  async selectedReply(
    input: SelectedReplyRequest,
  ): Promise<{ text: string } | null> {
    const id = await this.enter(input.userId);
    return selectedReply(
      this.deps,
      input,
      id,
      (room) =>
        this.describe(room, this.personOf(input.userId))?.directRecipient,
    );
  }
  async send(input: RoomSendRequest): Promise<string> {
    const { userId, roomId, sendId, text, mentions = [], replyTo } = input;
    const matrixUserId = await this.enter(userId);
    if (
      input.directRecipient &&
      !(await direct(
        this.deps,
        userId,
        roomId,
        matrixUserId,
        input.directRecipient,
        (room) => this.describe(room, this.personOf(userId))?.directRecipient,
      ))
    )
      throw new Error(CLOSED);
    if (input.thread) await this.target(matrixUserId, roomId, input.thread);
    const mentioned = mentions.flatMap(
      (id) =>
        this.deps.people().find(({ accounts }) => accounts.includes(id))
          ?.accounts ?? id,
    );
    if (input.audience) {
      const { joined } = await this.joinedPeople(
        userId,
        roomId,
        matrixUserId,
        true,
      );
      const own = this.personOf(userId).accounts;
      const active = new Set(
        this.live
          .list(roomId, joined)
          .filter((p) => p.status === "active")
          .map((p) => p.id),
      );
      for (const id of joined) {
        if (
          !own.includes(id) &&
          (input.audience === "everyone" || active.has(id))
        )
          mentioned.push(id);
      }
    }
    return this.deps.devices.send({
      matrixUserId,
      roomId,
      transactionId: `studio-${sendId}`,
      type: "m.room.message",
      content: {
        msgtype: "m.text",
        body: text,
        // Also when there is nobody: without it, apps guess from the text.
        "m.mentions":
          mentioned.length > 0 ? { user_ids: [...new Set(mentioned)] } : {},
        ...((replyTo ?? input.thread) && {
          "m.relates_to": {
            ...(input.thread && {
              rel_type: "m.thread",
              event_id: input.thread,
              ...(!replyTo && { is_falling_back: true }),
            }),
            "m.in_reply_to": { event_id: replyTo ?? input.thread },
          },
        }),
      },
    });
  }

  async sendFile(input: RoomFileSendRequest): Promise<string> {
    const { userId, roomId, sendId, name, mediaType, data } = input;
    const matrixUserId = await this.enter(userId);
    const sealed = await encryptMatrixMedia(data);
    const url = await this.deps.media.upload(userId, sealed.data);
    return this.deps.devices.send({
      matrixUserId,
      roomId,
      transactionId: `studio-${sendId}`,
      type: "m.room.message",
      content: {
        msgtype: fileType(mediaType),
        body: name,
        filename: name,
        info: { mimetype: mediaType, size: data.byteLength },
        file: { ...sealed.file, url },
        "m.mentions": {},
      },
    });
  }

  /** Nothing for a message without a file, or with one that is too large. */
  async file({
    userId,
    roomId,
    messageId,
  }: RoomFileRequest): Promise<RoomFile | undefined> {
    const matrixUserId = await this.enter(userId);
    const message = await this.deps.devices.find({
      matrixUserId,
      roomId,
      eventId: messageId,
    });
    const file = fileOf(message);
    if (!file || (file.view.bytes ?? 0) > ROOM_FILE_MAX_BYTES) return undefined;
    const { name, mediaType = "application/octet-stream" } = file.view;
    const data = await this.deps.media.download(userId, file.source);
    return { name, mediaType, data };
  }

  async seen({ userId, roomId, messageId }: RoomSeenRequest): Promise<void> {
    await this.enter(userId);
    await this.deps.readMark.set(userId, roomId, messageId);
  }

  async wait({ userId, roomId, seen }: RoomWaitRequest): Promise<string> {
    const matrixUserId = await this.enter(userId);
    const key = JSON.stringify([matrixUserId, roomId]);
    const { devices, lingerMs = LINGER_MS, retryMs = RETRY_MS } = this.deps;
    const feed =
      this.feeds.get(key) ??
      new RoomFeed({
        follow: (signal): AsyncIterable<unknown> =>
          devices.watch({ matrixUserId, roomId }, signal),
        lingerMs,
        retryMs,
        stopped: (): void => void this.feeds.delete(key),
      });
    this.feeds.set(key, feed);
    return feed.wait(seen, this.deps.waitMs ?? WAIT_MS);
  }

  /** Their account; whether they are in the room, the homeserver knows. */
  private async enter(userId: string): Promise<string> {
    this.personOf(userId);
    const account = await this.deps.account(userId);
    if (!account) throw new Error(CLOSED);
    return account.matrixUserId;
  }
}

const CLOSED = "This room is not open to you";
