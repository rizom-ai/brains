import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";

/** Someone the brain knows, and how they can be brought into a room. */
export interface TeamMember {
  /** Suspended people lose the room, and get it back with their access. */
  active: boolean;
  /** Their Matrix ids: on this homeserver, and any they linked. */
  accounts: string[];
  /** The brain's device on their account, which joins for them. */
  device?:
    { matrixUserId: string; join(roomId: string): Promise<void> } | undefined;
}

export interface EveryoneRoomInput {
  /** Requests as the brain's bot. */
  request: BotSession["request"];
  botUserId: string;
  serverName: string;
  people: TeamMember[];
  /** Whether this brain is the one to make the room, now that there is none. */
  mayMake(): Promise<boolean>;
  /** Told of what did not work out; the next call tries it again. */
  failed(error: unknown): void;
}

const ALIAS_LOCALPART = "everyone";

/** Which brain is making the room, and since when. */
export const roomClaimSchema: z.ZodObject<{
  id: z.ZodString;
  since: z.ZodNumber;
}> = z.object({ id: z.string(), since: z.number() });
export type RoomClaim = z.output<typeof roomClaimSchema>;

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
    content: z.looseObject({ membership: z.string().optional() }),
  }),
);
type RoomState = z.output<typeof stateSchema>;

/**
 * Keep the team's room, with every active person and the brain in it: made
 * when there is none, and its members put in step with the brain's people.
 * Only the bot can bring someone in, since a stranger would lower what the
 * brain may say there. Whoever leaves by themselves stays out.
 *
 * Returns the room and which accounts left it by themselves, or nothing while
 * there is no room the brain can vouch for.
 */
export async function keepEveryoneRoom(
  input: EveryoneRoomInput,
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
    input.failed(new Error("The name of the team's room is someone else's"));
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
    .filter(([id, { present }]) => present && !wanted.has(id))
    .map(([id]) => id);
  const attempt = (work: Promise<unknown>): Promise<unknown> =>
    work.catch(input.failed);
  await Promise.all([
    ...surplus.map((id) =>
      attempt(request("POST", `${roomPath(roomId)}/kick`, { user_id: id })),
    ),
    ...active.map((person) => attempt(bringIn(input, roomId, person, members))),
  ]);
  return { roomId, left };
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
  { request }: EveryoneRoomInput,
  roomId: string,
  { accounts, device }: TeamMember,
  members: ReadonlyMap<string, Membership>,
): Promise<void> {
  const wanted = accounts.filter((id) => !members.get(id)?.leftByChoice);
  for (const id of wanted) {
    if (members.get(id)?.present) continue;
    await request("POST", `${roomPath(roomId)}/invite`, { user_id: id });
  }
  if (!device || !wanted.includes(device.matrixUserId)) return;
  if (!members.get(device.matrixUserId)?.joined) await device.join(roomId);
}

async function findRoom({
  request,
  serverName,
}: EveryoneRoomInput): Promise<string | undefined> {
  const alias = encodeURIComponent(`#${ALIAS_LOCALPART}:${serverName}`);
  const found = await request(
    "GET",
    `/directory/room/${alias}`,
    undefined,
    [404],
  );
  return found ? roomIdSchema.parse(found).room_id : undefined;
}

async function makeRoom({ request }: EveryoneRoomInput): Promise<string> {
  const state = (type: string, content: Record<string, string>): unknown => ({
    type,
    state_key: "",
    content,
  });
  const made = await request("POST", "/createRoom", {
    room_alias_name: ALIAS_LOCALPART,
    name: "Everyone",
    preset: "private_chat",
    power_level_content_override: { invite: 100, kick: 100, ban: 100 },
    // Explicit, so a homeserver default cannot open or widen the room.
    initial_state: [
      state("m.room.encryption", { algorithm: "m.megolm.v1.aes-sha2" }),
      state("m.room.join_rules", { join_rule: "invite" }),
      state("m.room.history_visibility", { history_visibility: "invited" }),
      state("m.room.guest_access", { guest_access: "forbidden" }),
    ],
  });
  return roomIdSchema.parse(made).room_id;
}

function roomPath(roomId: string): string {
  return `/rooms/${encodeURIComponent(roomId)}`;
}
