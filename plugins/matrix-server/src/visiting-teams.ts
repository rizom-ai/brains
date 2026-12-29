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
import type { AccountRoom } from "./account-rooms";
import type { DeviceProcess } from "./devices/device-client";
import {
  bringInto,
  joinRoom,
  leaveRoom,
  type ActingAccount,
  type Newcomer,
} from "./room-making";
import type { TeamPerson } from "./team-person";
import { visitMachine, type VisitState } from "./visit-machine";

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
  /** The invitations that were accepted, until someone of the team is in. */
  accepted: {
    get(roomId: string): Promise<RoomInvitation | null>;
    set(roomId: string, value: RoomInvitation): Promise<void>;
    delete(roomId: string): Promise<unknown>;
    list(): Promise<{ key: string; value: RoomInvitation }[]>;
  };
  failed(error: unknown): void;
  /** Every room their account is in or invited to. */
  accountRooms(userId: string): Promise<AccountRoom[]>;
  now(): number;
  wait(ms: number): Promise<void>;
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
      invite: z.record(z.string(), z.unknown()).default({}),
    })
    .default({ invite: {} }),
});
/** What another server sends; an event that is no event is left out. */
const inviteSchema = z
  .object({
    invite_state: z.object({ events: z.array(z.unknown()).default([]) }),
  })
  .transform(({ invite_state: state }) =>
    state.events.flatMap((one) => strippedSchema.safeParse(one).data ?? []),
  );
const membersSchema = z.object({
  chunk: z.array(
    z.object({
      state_key: z.string(),
      content: z.object({ membership: z.string().optional() }),
    }),
  ),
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
const BRING_IN_TRIES = 2;
const BRING_IN_WAIT_MS = 2_000;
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
  /** The rooms people are being brought into now. */
  private readonly comingInto = new Set<string>();

  constructor(deps: VisitingTeamsDeps) {
    this.deps = deps;
  }

  /** Throws unless this brain trusts the brain of each. */
  require(teamIds: string[]): void {
    const teams = this.deps.teams();
    if (!teamIds.every((id) => teams.has(id)))
      throw new Error("Not a team whose brain this one trusts");
  }

  /** Those whose brain could not be reached. */
  async invite(
    by: ActingAccount,
    roomId: string,
    teamIds: string[],
  ): Promise<string[]> {
    this.require(teamIds);
    const teams = this.deps.teams();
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
    const asked = Object.entries(rooms.invite).flatMap(
      ([roomId, invite]): RoomInvitation[] => {
        const events = inviteSchema.safeParse(invite).data ?? [];
        const find = (
          type: string,
          key: string,
        ): z.output<typeof strippedSchema> | undefined =>
          events.find(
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
    const open = new Set(Object.keys(rooms.invite));
    const invitations = [...asked, ...(await this.unfinished(account, open))];
    this.known = { at: now(), invitations };
    return invitations;
  }

  /**
   * Invitations the brain accepted, and then stopped before it brought anyone
   * in: it is in the room by itself, and an admin can still answer.
   */
  private async unfinished(
    bot: ActingAccount,
    /** Those the homeserver still has. */
    open: ReadonlySet<string>,
  ): Promise<RoomInvitation[]> {
    const { accepted, people, teams, failed } = this.deps;
    const ours = people().flatMap(({ accounts }) => accounts);
    const found = await Promise.all(
      (await accepted.list()).map(async ({ key: roomId, value }) => {
        if (open.has(roomId) || this.comingInto.has(roomId)) return [];
        const present = await presentIn(bot, roomId, [403, 404]);
        // They came in after all, or the brain is out of it.
        if (
          !present.has(bot.matrixUserId) ||
          ours.some((id) => present.has(id))
        ) {
          await accepted.delete(roomId);
          return [];
        }
        const name = teams().get(value.team.id);
        return name ? [{ ...value, team: { ...value.team, name } }] : [];
      }),
    ).catch((error: unknown) => {
      failed(error);
      return [];
    });
    return found.flat();
  }

  /** Keep how far the answer is; once it is through, there is no need to. */
  private async move(
    invitation: RoomInvitation,
    from: VisitState,
    step: "accept" | "arrive" | "turn-down",
  ): Promise<VisitState> {
    const { accepted } = this.deps;
    const { roomId } = invitation;
    const state = visitMachine.take(from, step);
    await (state === "coming-in"
      ? accepted.set(roomId, invitation)
      : accepted.delete(roomId));
    return state;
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
    const state: VisitState = (await this.deps.accepted.get(roomId))
      ? "coming-in"
      : "invited";
    if (people.length === 0) {
      await leaveRoom(bot, roomId);
      await this.move(invitation, state, "turn-down");
      return;
    }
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
    const came = await this.comeIn(bot, invitation, state, newcomers);
    const teller = newcomers.findIndex(({ account }, i) => account && came[i]);
    const account = newcomers[teller]?.account;
    if (!account) return;
    const others = coming
      .filter((_, index) => index !== teller && came[index])
      .map(({ name }) => name);
    const with_ = inWords([...others, this.deps.brainName()]);
    await this.note(account, roomId, `joined with ${with_}`);
  }

  /** The brain and then these people; which of them could be brought in. */
  private async comeIn(
    bot: ActingAccount,
    invitation: RoomInvitation,
    from: VisitState,
    newcomers: Newcomer[],
  ): Promise<boolean[]> {
    const { failed } = this.deps;
    const { roomId, team } = invitation;
    this.comingInto.add(roomId);
    try {
      // Kept first: the homeserver forgets the invitation as the brain joins.
      const state = await this.move(invitation, from, "accept");
      // Whoever asks is in the room; nobody here may be.
      await joinRoom(bot, roomId, team.id);
      const came = await Promise.all(
        newcomers.map((one) => this.bringIn(bot, roomId, one)),
      );
      if (!came.some(Boolean)) {
        // The brain does not stay where nobody of the team is.
        await leaveRoom(bot, roomId)
          .then(() => this.move(invitation, state, "turn-down"))
          .catch(failed);
        throw new Error("Nobody of the team could be brought in");
      }
      await this.move(invitation, state, "arrive").catch(failed);
      return came;
    } finally {
      this.comingInto.delete(roomId);
    }
  }

  /** One person, whoever else could not come; whether they are in or asked. */
  private async bringIn(
    by: ActingAccount,
    roomId: string,
    person: Newcomer,
    triesLeft = BRING_IN_TRIES,
  ): Promise<boolean> {
    const { failed, wait } = this.deps;
    try {
      const present = await presentIn(by, roomId);
      await bringInto({ by, roomId, people: [person], present, failed });
      return true;
    } catch (error) {
      failed(error);
      if (triesLeft <= 1) return false;
      await wait(BRING_IN_WAIT_MS);
      return this.bringIn(by, roomId, person, triesLeft - 1);
    }
  }

  /** Take back one invitation, while its team has not answered. */
  async takeBack(input: {
    userId: string;
    by: ActingAccount;
    room: AccountRoom;
    teamId: string;
  }): Promise<void> {
    const { userId, by, room, teamId } = input;
    const bot = `@${BRAIN_BOT_LOCALPART}:${teamId}`;
    if (!room.members.some((one) => one.id === bot && one.invited))
      throw new Error("That team has no open invitation here");
    // The homeserver lets whoever made the room do it, who is not always the
    // one who asks.
    const inRoom = this.deps
      .people()
      .filter((person) => person.userId !== userId)
      .filter(({ accounts }) =>
        room.members.some((one) => one.present && accounts.includes(one.id)),
      );
    const path = `/rooms/${encodeURIComponent(room.id)}/kick`;
    const isDoneBy = async (account?: ActingAccount): Promise<boolean> =>
      (await account?.request("POST", path, { user_id: bot }, [403])) !==
      undefined;
    let isDone = await isDoneBy(by);
    for (const person of inRoom)
      isDone ||= await isDoneBy(await this.deps.actAs(person.userId));
    if (!isDone) throw new Error("Whoever made the room has to take it back");
    const name = this.deps.teams().get(teamId) ?? teamId;
    await this.note(by, room.id, `withdrew the invitation to ${name}`);
  }

  /**
   * Take back what a team was asked and did not answer: its brain is not
   * trusted any more. Whoever is in a room by then stays.
   */
  async withdraw(teamId: string): Promise<void> {
    const { people, accountRooms, actAs, failed } = this.deps;
    const bot = `@${BRAIN_BOT_LOCALPART}:${teamId}`;
    const done = new Set<string>();
    for (const { userId } of people()) {
      const by = await actAs(userId);
      const asked = by ? await accountRooms(userId) : [];
      for (const { id, joined, members } of asked) {
        const isAsked = members.some(
          (one) => one.id === bot && one.invited === true,
        );
        if (!by || !joined || !isAsked || done.has(id)) continue;
        try {
          // Refused to all but whoever made the room.
          const path = `/rooms/${encodeURIComponent(id)}/kick`;
          const answer = await by.request(
            "POST",
            path,
            { user_id: bot },
            [403],
          );
          if (answer !== undefined) done.add(id);
        } catch (error) {
          failed(error);
        }
      }
    }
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
    await Promise.all(
      ours
        .filter((person) => person !== asker)
        .map(async (person) => {
          const account = await actAs(person.userId);
          if (account && present.has(account.matrixUserId))
            await leaveRoom(account, roomId).catch(failed);
        }),
    );
    // Accounts the brain cannot act for: an app holds their keys, or another
    // server runs them. Whoever made the room can still take them out.
    const still = await presentIn(by, roomId);
    const left_ = ours
      .filter((person) => person !== asker)
      .flatMap(({ accounts }) => accounts.filter((id) => still.has(id)));
    const path = `/rooms/${encodeURIComponent(roomId)}/kick`;
    const stayed = await Promise.all(
      left_.map(async (user_id) => {
        const answer = await by
          .request("POST", path, { user_id }, [403])
          .catch(failed);
        return answer === undefined ? [user_id] : [];
      }),
    );
    if (stayed.flat().length > 0)
      // The one who asked and the brain stay with them, and can ask again.
      throw new Error(`Still in the room: ${stayed.flat().join(", ")}`);
    await this.note(
      by,
      roomId,
      `left this room with everyone from ${this.deps.brainName()}`,
    );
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

/** The accounts in a room or invited to it, as someone in it sees them. */
async function presentIn(
  by: ActingAccount,
  roomId: string,
  /** Statuses that say that they are not in it. */
  outside: readonly number[] = [],
): Promise<ReadonlySet<string>> {
  const path = `/rooms/${encodeURIComponent(roomId)}/members`;
  const { chunk } = membersSchema.parse(
    (await by.request("GET", path, undefined, outside)) ?? { chunk: [] },
  );
  return new Set(
    chunk
      .filter(({ content: { membership = "" } }) =>
        ["join", "invite"].includes(membership),
      )
      .map(({ state_key: id }) => id),
  );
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
