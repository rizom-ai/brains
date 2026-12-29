import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";
import { CLOSED_ROOM_STATE } from "./closed-room";

/** Someone the brain knows, and how they can be brought into a room. */
export interface TeamMember {
  name: string;
  /** Whether the room is theirs now. Suspended people lose it, and get it back
   * with their access. */
  active: boolean;
  /** Their Matrix ids: on this homeserver, and any they linked. */
  accounts: string[];
  /** The brain's device on their account, which joins for them. */
  device?:
    { matrixUserId: string; join(roomId: string): Promise<void> } | undefined;
}

/** A room the brain keeps in step with a set of its people. */
export interface KeptRoom {
  /** Its address on the homeserver, by which it is found again. */
  alias: string;
  name: string;
}

export const EVERYONE_ROOM: KeptRoom = { alias: "everyone", name: "Everyone" };

export interface KeepRoomInput {
  room: KeptRoom;
  /** Requests as the brain's bot. */
  request: BotSession["request"];
  botUserId: string;
  serverName: string;
  people: TeamMember[];
  /** Whether an account stands for a connected channel, or someone in it. */
  isDoor?: ((matrixUserId: string) => boolean) | undefined;
  /** Whether this brain is the one to make the room, now that there is none. */
  mayMake(): Promise<boolean>;
  waits: InviteWaits;
  /** Told of what did not work out; the next call tries it again. */
  failed(error: unknown): void;
}

const FIRST_WAIT_MS = 60_000;
const LONGEST_WAIT_MS = 24 * 60 * 60_000;

interface Wait {
  until: number;
  ms: number;
}

/** Someone whose account the brain keeps failing to invite. */
export interface StuckInvite {
  person: string;
  account: string;
  error: unknown;
}

/**
 * How long each invitation that failed waits before the next try: a minute,
 * then twice as long each time, up to a day. What the homeserver answers
 * does not say whether it would work later: a server whose name is mistyped
 * looks the same as one that is down.
 */
export class InviteWaits {
  private readonly now: () => number;
  private readonly stuck: (invite: StuckInvite) => void;
  /** By account, then by room: one can be banned from a single room. */
  private readonly waits = new Map<string, Map<string, Wait>>();
  /** The accounts whose trouble has been told. */
  private readonly told = new Set<string>();

  constructor(now: () => number, stuck: (invite: StuckInvite) => void) {
    this.now = now;
    this.stuck = stuck;
  }

  holds(roomId: string, account: string): boolean {
    const wait = this.waits.get(account)?.get(roomId);
    return wait !== undefined && this.now() < wait.until;
  }

  /** Whether the failure was told as one that needs someone to look at it. */
  failed(roomId: string, invite: StuckInvite): boolean {
    const { account } = invite;
    const rooms = this.waits.get(account) ?? new Map<string, Wait>();
    const before = rooms.get(roomId)?.ms;
    const ms = before ? Math.min(before * 2, LONGEST_WAIT_MS) : FIRST_WAIT_MS;
    rooms.set(roomId, { until: this.now() + ms, ms });
    this.waits.set(account, rooms);
    if (ms < LONGEST_WAIT_MS || this.told.has(account)) return false;
    this.told.add(account);
    this.stuck(invite);
    return true;
  }

  cameIn(roomId: string, account: string): void {
    const rooms = this.waits.get(account);
    rooms?.delete(roomId);
    if (rooms?.size === 0) this.forget(account);
  }

  /** Forget the accounts nobody has any more. */
  keepOnly(accounts: string[]): void {
    const kept = new Set(accounts);
    [...this.waits.keys()]
      .filter((account) => !kept.has(account))
      .forEach((account) => this.forget(account));
  }

  private forget(account: string): void {
    this.waits.delete(account);
    this.told.delete(account);
  }
}

/** Which brain is making the room, and since when. */
export const roomClaimSchema: z.ZodObject<{
  id: z.ZodString;
  since: z.ZodNumber;
}> = z.object({ id: z.string(), since: z.number() });
export type RoomClaim = z.output<typeof roomClaimSchema>;

/** The level of the bot that makes a room; its members have none. */
const BOT_ONLY = 100;

/** How long a claim holds before the brain that made it counts as stopped. */
const CLAIM_MS = 60_000;

/**
 * Claim the making of the room. During a deploy two brains run, and the
 * homeserver gives both a room under the same name if they ask at once.
 */
export async function claimRoomMaking(
  store: {
    get(): Promise<RoomClaim | null>;
    /** Write `value` only while the store still holds `expected`. */
    swap(expected: RoomClaim | null, value: RoomClaim): Promise<boolean>;
  },
  now: () => number,
): Promise<boolean> {
  const held = await store.get();
  if (held && now() - held.since < CLAIM_MS) return false;
  return store.swap(held, { id: crypto.randomUUID(), since: now() });
}

const roomIdSchema = z.object({ room_id: z.string().min(1) });
const stateSchema = z.array(
  z.object({
    type: z.string(),
    state_key: z.string(),
    sender: z.string(),
    content: z.looseObject({
      membership: z.string().optional(),
      name: z.string().optional(),
      invite: z.number().optional(),
    }),
  }),
);
type RoomState = z.output<typeof stateSchema>;

/**
 * Keep a room with the active ones of these people and the brain in it: made
 * when there is none, and its members put in step with them.
 * Only the bot can bring someone in, since a stranger would lower what the
 * brain may say there. Whoever leaves by themselves stays out.
 *
 * Returns the room and which accounts left it by themselves, or nothing while
 * there is no room the brain can vouch for.
 */
export async function keepRoom(
  input: KeepRoomInput,
): Promise<{ roomId: string; left: string[] } | undefined> {
  const { request, botUserId, people } = input;
  const existing = await findRoom(input);
  if (!existing && !(await input.mayMake())) return undefined;
  const roomId = existing ?? (await makeRoom(input));
  const state = stateSchema.safeParse(
    await request("GET", `${roomPath(roomId)}/state`, undefined, [403]),
  ).data;
  // Anyone with an account can take the name before the brain does.
  const creator = state?.find(({ type }) => type === "m.room.create")?.sender;
  if (!state || creator !== botUserId) {
    input.failed(
      new Error(`The address of ${input.room.name} is someone else's`),
    );
    return undefined;
  }
  // A brain always has someone; an empty list is no reason to empty the room.
  const members = new Map(membersOf(state));
  const left = [...members]
    .filter(([, { leftByChoice }]) => leftByChoice)
    .map(([id]) => id);
  if (people.length === 0) return { roomId, left };
  const active = people.filter((person) => person.active);
  const wanted = new Set([
    botUserId,
    ...active.flatMap(({ accounts }) => accounts),
  ]);
  const surplus = [...members]
    .filter(
      ([id, { present }]) => present && !wanted.has(id) && !input.isDoor?.(id),
    )
    .map(([id]) => id);
  const attempt = (work: Promise<unknown>): Promise<unknown> =>
    work.catch(input.failed);
  const contentOf = (kind: string): RoomState[number]["content"] | undefined =>
    state.find(({ type }) => type === kind)?.content;
  const levels = contentOf("m.room.power_levels");
  await Promise.all([
    contentOf("m.room.name")?.name !== input.room.name &&
      attempt(
        request("PUT", `${roomPath(roomId)}/state/m.room.name`, {
          name: input.room.name,
        }),
      ),
    // A room that was let go and taken back.
    levels &&
      levels.invite !== BOT_ONLY &&
      attempt(
        request("PUT", `${roomPath(roomId)}/state/m.room.power_levels`, {
          ...levels,
          invite: BOT_ONLY,
        }),
      ),
    ...surplus.map((id) =>
      attempt(request("POST", `${roomPath(roomId)}/kick`, { user_id: id })),
    ),
    ...active.map((person) => attempt(bringIn(input, roomId, person, members))),
  ]);
  return { roomId, left };
}

/** Leave a room to the people in it, who may bring others in from now on. */
export async function letRoomGo(
  request: BotSession["request"],
  roomId: string,
): Promise<void> {
  const path = `${roomPath(roomId)}/state/m.room.power_levels`;
  const levels = z
    .looseObject({})
    .safeParse(await request("GET", path, undefined, [403, 404])).data;
  // The brain is out of it, or it is gone: it is no longer the brain's to give.
  if (levels) await request("PUT", path, { ...levels, invite: 0 });
}

interface Membership {
  present: boolean;
  joined: boolean;
  /** They left, or turned the invitation down, themselves. */
  leftByChoice: boolean;
}

function membersOf(state: RoomState): [string, Membership][] {
  return state
    .filter(({ type }) => type === "m.room.member")
    .map(({ state_key: id, sender, content: { membership } }) => [
      id,
      {
        present: membership === "join" || membership === "invite",
        joined: membership === "join",
        leftByChoice: membership === "leave" && sender === id,
      },
    ]);
}

async function bringIn(
  { request, waits, failed }: KeepRoomInput,
  roomId: string,
  { name, accounts, device }: TeamMember,
  members: ReadonlyMap<string, Membership>,
): Promise<void> {
  const wanted = accounts.filter((id) => !members.get(id)?.leftByChoice);
  const invited = new Set<string>();
  for (const id of wanted) {
    if (members.get(id)?.present) {
      waits.cameIn(roomId, id);
      invited.add(id);
      continue;
    }
    if (waits.holds(roomId, id)) continue;
    // One account that cannot come in does not keep their others out.
    try {
      await request("POST", `${roomPath(roomId)}/invite`, { user_id: id });
      waits.cameIn(roomId, id);
      invited.add(id);
    } catch (error) {
      if (!waits.failed(roomId, { person: name, account: id, error }))
        failed(error);
    }
  }
  if (!device || !invited.has(device.matrixUserId)) return;
  if (!members.get(device.matrixUserId)?.joined) await device.join(roomId);
}

async function findRoom({
  request,
  serverName,
  room,
}: KeepRoomInput): Promise<string | undefined> {
  const alias = encodeURIComponent(`#${room.alias}:${serverName}`);
  const found = await request(
    "GET",
    `/directory/room/${alias}`,
    undefined,
    [404],
  );
  return found ? roomIdSchema.parse(found).room_id : undefined;
}

async function makeRoom({ request, room }: KeepRoomInput): Promise<string> {
  const made = await request("POST", "/createRoom", {
    room_alias_name: room.alias,
    name: room.name,
    preset: "private_chat",
    power_level_content_override: {
      invite: BOT_ONLY,
      kick: BOT_ONLY,
      ban: BOT_ONLY,
    },
    initial_state: CLOSED_ROOM_STATE,
  });
  return roomIdSchema.parse(made).room_id;
}

function roomPath(roomId: string): string {
  return `/rooms/${encodeURIComponent(roomId)}`;
}
