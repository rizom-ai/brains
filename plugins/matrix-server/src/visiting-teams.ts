import {
  BRAIN_BOT_LOCALPART,
  ROOM_NAME_MAX_LENGTH,
  ROOM_NOTE_MARK,
  roomPersonSchema,
  type RoomInvitation,
  type RoomInvitationRequest,
  type RoomPerson,
  type RoomTeam,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { DeviceProcess } from "./devices/device-client";
import {
  bringInto,
  joinRoom,
  leaveRoom,
  type ActingAccount,
  type Newcomer,
} from "./room-making";
import type { TeamPerson } from "./team-person";

export const leftRoomSchema: z.ZodObject<{
  name: z.ZodString;
  leftAt: z.ZodNumber;
  teams: z.ZodArray<z.ZodObject<{ id: z.ZodString; name: z.ZodString }>>;
  userIds: z.ZodArray<z.ZodString>;
  others: z.ZodArray<typeof roomPersonSchema>;
}> = z.object({
  name: z.string(),
  leftAt: z.number(),
  /** The other teams that were in it. */
  teams: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Who of this team was in it, and can still read it. */
  userIds: z.array(z.string()),
  /** The people and brains of the other teams, by the names they had. */
  others: z.array(roomPersonSchema),
});
/** A room this team left together. */
export type LeftRoom = z.output<typeof leftRoomSchema>;

export interface VisitingTeamsDeps {
  /** The brain's own account, once its homeserver answers. */
  bot(): Promise<ActingAccount | undefined>;
  brainName(): string;
  people(): TeamPerson[];
  /** The teams whose brain this one trusts, by their domain. */
  teams(): ReadonlyMap<string, string>;
  actAs(userId: string): Promise<ActingAccount | undefined>;
  devices: Pick<DeviceProcess, "send">;
  left: {
    get(roomId: string): Promise<LeftRoom | null>;
    set(roomId: string, value: LeftRoom): Promise<void>;
    list(): Promise<{ key: string; value: LeftRoom }[]>;
  };
  failed(error: unknown): void;
  now(): number;
}

const strippedSchema = z.object({
  type: z.string(),
  state_key: z.string(),
  sender: z.string(),
  content: z.record(z.string(), z.unknown()),
});
const syncSchema = z.object({
  rooms: z
    .object({
      invite: z
        .record(
          z.string(),
          z.object({
            invite_state: z
              .object({ events: z.array(strippedSchema).default([]) })
              .default({ events: [] }),
          }),
        )
        .default({}),
    })
    .default({ invite: {} }),
});
/** Nothing but the invitations. */
const FILTER = encodeURIComponent(
  JSON.stringify({
    presence: { types: [] },
    account_data: { types: [] },
    room: {
      timeline: { limit: 0 },
      state: { types: [] },
      ephemeral: { types: [] },
      account_data: { types: [] },
    },
  }),
);
/** Studio asks again every few seconds; the homeserver need not. */
const INVITATIONS_MS = 10_000;

export const serverOf = (matrixUserId: string): string =>
  matrixUserId.slice(matrixUserId.indexOf(":") + 1);
export const isBrainBot = (matrixUserId: string): boolean =>
  matrixUserId.startsWith(`@${BRAIN_BOT_LOCALPART}:`);

/**
 * Rooms shared with another team, each side from its own brain. A team is
 * invited through its brain, whose bot holds the invitation until an admin
 * there says who takes part. Only a team whose brain this one trusts can be
 * invited, and only such a team's invitations are shown.
 */
export class VisitingTeams {
  private readonly deps: VisitingTeamsDeps;
  private known: { at: number; invitations: RoomInvitation[] } | undefined;

  constructor(deps: VisitingTeamsDeps) {
    this.deps = deps;
  }

  /** Those whose brain could not be reached. */
  async invite(
    by: ActingAccount,
    roomId: string,
    teamIds: string[],
  ): Promise<string[]> {
    const teams = this.deps.teams();
    if (!teamIds.every((id) => teams.has(id)))
      throw new Error("Not a team whose brain this one trusts");
    const path = `/rooms/${encodeURIComponent(roomId)}/invite`;
    const unreached = await Promise.all(
      teamIds.map(async (id) => {
        try {
          const user_id = `@${BRAIN_BOT_LOCALPART}:${id}`;
          await by.request("POST", path, { user_id });
          return [];
        } catch (error) {
          this.deps.failed(error);
          return [id];
        }
      }),
    );
    const reached = teamIds.filter((id) => !unreached.flat().includes(id));
    if (reached.length > 0) {
      const names = reached.map((id) => teams.get(id) ?? id);
      await this.note(by, roomId, `invited ${inWords(names)}`);
    }
    return unreached.flat();
  }

  /** The invitations to this team that nobody answered yet. */
  async invitations(): Promise<RoomInvitation[]> {
    const { bot, now, teams } = this.deps;
    if (this.known && now() - this.known.at < INVITATIONS_MS)
      return this.known.invitations;
    const account = await bot();
    if (!account) return [];
    const { rooms } = syncSchema.parse(
      await account.request("GET", `/sync?timeout=0&filter=${FILTER}`),
    );
    const trusted = teams();
    const invitations = Object.entries(rooms.invite).flatMap(
      ([roomId, { invite_state: state }]): RoomInvitation[] => {
        const find = (
          type: string,
          key: string,
        ): z.output<typeof strippedSchema> | undefined =>
          state.events.find(
            (event) => event.type === type && event.state_key === key,
          );
        const own = find("m.room.member", account.matrixUserId);
        const team = own && serverOf(own.sender);
        const teamName = team && trusted.get(team);
        // What brains keep between themselves is for them to accept.
        if (!team || !teamName || isBrainBot(own.sender)) return [];
        if (own.content["is_direct"] === true) return [];
        const from = find("m.room.member", own.sender)?.content["displayname"];
        const name = find("m.room.name", "")?.content["name"];
        return [
          {
            roomId,
            name: shown(name) ?? teamName,
            from: shown(from) ?? own.sender,
            team: { id: team, name: teamName },
          },
        ];
      },
    );
    this.known = { at: now(), invitations };
    return invitations;
  }

  /** Come in with these people and the brain, or with nobody. */
  async answer({
    userId,
    roomId,
    people,
  }: RoomInvitationRequest): Promise<void> {
    const asker = this.adminOf(userId);
    this.known = undefined;
    const invitation = (await this.invitations()).find(
      (one) => one.roomId === roomId,
    );
    const bot = await this.deps.bot();
    if (!invitation || !bot) throw new Error("There is no such invitation");
    this.known = undefined;
    if (people.length === 0) return leaveRoom(bot, roomId);
    const chosen = this.deps
      .people()
      .filter(({ accounts }) => people.includes(accounts[0] ?? ""));
    if (chosen.length !== new Set(people).size)
      throw new Error("Not someone on the team");
    // The one who answered first: they tell the others who came.
    const coming = chosen.sort(
      (a, b) => Number(b === asker) - Number(a === asker),
    );
    const newcomers = await Promise.all(
      coming.map(async (person): Promise<Newcomer> => ({
        accounts: person.accounts,
        account: await this.deps.actAs(person.userId),
      })),
    );
    // Whoever asks is in the room; nobody here may be.
    await joinRoom(bot, roomId, invitation.team.id);
    await bringInto({
      by: bot,
      roomId,
      people: newcomers,
      present: new Set(),
      failed: this.deps.failed,
    });
    const teller = newcomers.findIndex(({ account }) => account);
    const account = newcomers[teller]?.account;
    if (!account) return;
    const others = coming
      .filter((_, index) => index !== teller)
      .map(({ name }) => name);
    const with_ = inWords([...others, this.deps.brainName()]);
    await this.note(account, roomId, `joined with ${with_}`);
  }

  /** Everyone of this team and the brain leave a room together. */
  async leave(input: {
    userId: string;
    roomId: string;
    name: string;
    teams: RoomTeam[];
    /** Whoever is there for them. */
    others: RoomPerson[];
    /** The Matrix ids in the room. */
    present: ReadonlySet<string>;
  }): Promise<void> {
    const { userId, roomId, name, teams, others, present } = input;
    const { people, left, now, failed, actAs, bot } = this.deps;
    const asker = this.adminOf(userId);
    const by = await actAs(userId);
    if (!by) throw new Error("The brain cannot act for them");
    const ours = people().filter(({ accounts }) =>
      accounts.some((id) => present.has(id)),
    );
    const before = await left.get(roomId);
    // Kept first: without it, nobody finds what was said there again.
    await left.set(roomId, {
      name,
      teams,
      others,
      leftAt: now(),
      userIds: [
        ...new Set([
          ...(before?.userIds ?? []),
          ...ours.map((person) => person.userId),
        ]),
      ],
    });
    await this.note(
      by,
      roomId,
      `left this room with everyone from ${this.deps.brainName()}`,
    );
    await Promise.all(
      ours
        .filter((person) => person !== asker)
        .map(async (person) => {
          const account = await actAs(person.userId);
          if (account && present.has(account.matrixUserId))
            await leaveRoom(account, roomId);
        }),
    ).catch(failed);
    const brain = await bot();
    if (brain && present.has(brain.matrixUserId))
      await leaveRoom(brain, roomId).catch(failed);
    await leaveRoom(by, roomId);
  }

  /** The rooms someone was in when their team left. */
  async leftBy(userId: string): Promise<(LeftRoom & { roomId: string })[]> {
    return (await this.deps.left.list())
      .filter(({ value }) => value.userIds.includes(userId))
      .map(({ key, value }) => ({ ...value, roomId: key }));
  }

  private adminOf(userId: string): TeamPerson {
    const person = this.deps.people().find((one) => one.userId === userId);
    if (person?.level !== "admin")
      throw new Error("An admin decides this for the team");
    return person;
  }

  /** Something that became of the room, said by whoever did it. */
  private async note(
    { matrixUserId }: ActingAccount,
    roomId: string,
    text: string,
  ): Promise<void> {
    await this.deps.devices
      .send({
        matrixUserId,
        roomId,
        transactionId: `room-note-${crypto.randomUUID()}`,
        type: "m.room.message",
        content: {
          msgtype: "m.emote",
          body: text,
          "m.mentions": {},
          [ROOM_NOTE_MARK]: true,
        },
      })
      .catch(this.deps.failed);
  }
}

/** A name from another server, as long as one here may be. */
function shown(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = [...value.trim()].slice(0, ROOM_NAME_MAX_LENGTH).join("");
  return name === "" ? undefined : name;
}

const inWords = (names: string[]): string =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : (names[0] ?? "");
